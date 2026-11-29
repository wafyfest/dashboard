-- Migration: 20261129120000_ensure_all_activity_in_system_audit_logs.sql
-- Description: Comprehensive audit logging trigger covering all system activities,
--              including manual administrative fines, waivers, payments, fest settings,
--              event deadlines, disciplinary student blocks, topics, and submissions.

BEGIN;

-- 1. Enhanced trigger function to log ALL system activities
CREATE OR REPLACE FUNCTION public.log_system_event_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_role text;
  v_item_code text;
  v_col_name text;
  v_item_name text;
BEGIN
  BEGIN
    v_actor_role := (SELECT public.auth_user_role());
  EXCEPTION WHEN OTHERS THEN
    v_actor_role := 'system';
  END;
  IF v_actor_role IS NULL THEN
    v_actor_role := 'system';
  END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 1. REGISTRATIONS
  -- ──────────────────────────────────────────────────────────────────────────
  IF TG_TABLE_NAME = 'registrations' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT item_code, name_eng INTO v_item_code, v_item_name FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'REGISTRATION_ADD',
        'REGISTRATION',
        'success',
        v_actor_role,
        COALESCE(v_col_name, 'Affl ' || NEW.college_affl_no::text),
        NEW.college_affl_no,
        NEW.item_id,
        NEW.chest_no,
        'Registered candidate (Chest: ' || NEW.chest_no || ') for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || ' - ' || COALESCE(v_item_name, ''),
        jsonb_build_object('chest_no', NEW.chest_no, 'item_id', NEW.item_id, 'college_affl_no', NEW.college_affl_no)
      );
      RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
      SELECT item_code, name_eng INTO v_item_code, v_item_name FROM public.items WHERE item_id = OLD.item_id LIMIT 1;
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = OLD.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'REGISTRATION_REMOVE',
        'REGISTRATION',
        'warning',
        v_actor_role,
        COALESCE(v_col_name, 'Affl ' || OLD.college_affl_no::text),
        OLD.college_affl_no,
        OLD.item_id,
        OLD.chest_no,
        'Unregistered candidate (Chest: ' || OLD.chest_no || ') from ' || COALESCE(v_item_code, 'Item #' || OLD.item_id::text) || ' - ' || COALESCE(v_item_name, ''),
        jsonb_build_object('chest_no', OLD.chest_no, 'item_id', OLD.item_id, 'college_affl_no', OLD.college_affl_no)
      );
      RETURN OLD;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 2. ENTRY LOCKS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'entry_locks' THEN
    IF TG_OP = 'UPDATE' AND (OLD.is_open IS DISTINCT FROM NEW.is_open) THEN
      SELECT item_code, name_eng INTO v_item_code, v_item_name FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, description, details
      ) VALUES (
        CASE WHEN NEW.is_open THEN 'LOCK_OPENED' ELSE 'LOCK_CLOSED' END,
        'LOCKS',
        CASE WHEN NEW.is_open THEN 'info' ELSE 'warning' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.item_id,
        CASE WHEN NEW.is_open THEN 'Unlocked entry for ' ELSE 'Locked entry for ' END ||
          COALESCE(v_col_name, 'Affl ' || NEW.college_affl_no::text) || ' in ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text),
        jsonb_build_object('item_id', NEW.item_id, 'college_affl_no', NEW.college_affl_no, 'is_open', NEW.is_open, 'previous', OLD.is_open)
      );
    END IF;
    RETURN NEW;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 3. COLLEGES (Manual Fines, Waivers & Overrides)
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'colleges' THEN
    IF TG_OP = 'UPDATE' THEN
      -- A. Manual lock override
      IF (OLD.manual_lock_override IS DISTINCT FROM NEW.manual_lock_override) THEN
        INSERT INTO public.system_audit_logs (
          action_type, category, severity, actor_role, actor_name,
          college_affl_no, description, details
        ) VALUES (
          CASE WHEN NEW.manual_lock_override THEN 'OVERRIDE_ENABLED' ELSE 'OVERRIDE_DISABLED' END,
          'LOCKS',
          CASE WHEN NEW.manual_lock_override THEN 'warning' ELSE 'info' END,
          v_actor_role,
          'Admin',
          NEW.affl_no,
          'Manual lock override ' || (CASE WHEN NEW.manual_lock_override THEN 'GRANTED to ' ELSE 'REVOKED from ' END) || NEW.name || ' (#' || NEW.affl_no || ')',
          jsonb_build_object('manual_lock_override', NEW.manual_lock_override, 'college_affl_no', NEW.affl_no)
        );
      END IF;

      -- B. Administrative Fine Applied or Modified
      IF (COALESCE(NEW.manual_fine_amount, 0) > 0 AND (
            COALESCE(OLD.manual_fine_amount, 0) IS DISTINCT FROM COALESCE(NEW.manual_fine_amount, 0) OR
            COALESCE(OLD.fine_reason, '') IS DISTINCT FROM COALESCE(NEW.fine_reason, '')
         )) THEN
        INSERT INTO public.system_audit_logs (
          action_type, category, severity, actor_role, actor_name,
          college_affl_no, description, details
        ) VALUES (
          'ADMIN_FINE_APPLIED',
          'SETTINGS',
          'danger',
          v_actor_role,
          'Admin',
          NEW.affl_no,
          'Administrative fine of ₹' || NEW.manual_fine_amount || ' applied to ' || NEW.name || ' (Reason: ' || COALESCE(NEW.fine_reason, 'Administrative Penalty') || ')',
          jsonb_build_object(
            'college_affl_no', NEW.affl_no,
            'amount', NEW.manual_fine_amount,
            'reason', NEW.fine_reason,
            'previous_amount', OLD.manual_fine_amount
          )
        );
      -- C. Administrative Fine Waived / Reset to 0
      ELSIF (COALESCE(OLD.manual_fine_amount, 0) > 0 AND COALESCE(NEW.manual_fine_amount, 0) = 0) THEN
        INSERT INTO public.system_audit_logs (
          action_type, category, severity, actor_role, actor_name,
          college_affl_no, description, details
        ) VALUES (
          'ADMIN_FINE_WAIVED',
          'SETTINGS',
          'success',
          v_actor_role,
          'Admin',
          NEW.affl_no,
          'Administrative fine of ₹' || OLD.manual_fine_amount || ' WAIVED for ' || NEW.name,
          jsonb_build_object(
            'college_affl_no', NEW.affl_no,
            'waived_amount', OLD.manual_fine_amount,
            'previous_reason', OLD.fine_reason
          )
        );
      END IF;

      -- D. Late Fine Flag Toggled
      IF (OLD.fine_status IS DISTINCT FROM NEW.fine_status) THEN
        INSERT INTO public.system_audit_logs (
          action_type, category, severity, actor_role, actor_name,
          college_affl_no, description, details
        ) VALUES (
          CASE WHEN NEW.fine_status THEN 'FINE_LEVIED' ELSE 'FINE_CLEARED' END,
          'SETTINGS',
          CASE WHEN NEW.fine_status THEN 'danger' ELSE 'success' END,
          v_actor_role,
          'Admin',
          NEW.affl_no,
          'Late fine status changed to ' || (CASE WHEN NEW.fine_status THEN 'FLAGGED (Active Fine)' ELSE 'CLEARED' END) || ' for ' || NEW.name,
          jsonb_build_object('fine_status', NEW.fine_status, 'college_affl_no', NEW.affl_no)
        );
      END IF;
    END IF;
    RETURN NEW;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 4. APPEALS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'appeals' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'APPEAL_SUBMITTED',
        'APPEALS',
        'warning',
        'college',
        COALESCE(v_col_name, 'College'),
        NEW.college_affl_no,
        NEW.item_id,
        NEW.id::text,
        'Appeal filed for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || ' by ' || COALESCE(v_col_name, 'College') || ': ' || LEFT(NEW.reason_for_appeal, 100),
        jsonb_build_object('appeal_id', NEW.id, 'status', NEW.current_status, 'reason', NEW.reason_for_appeal, 'tx_no', NEW.transaction_number)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.current_status IS DISTINCT FROM NEW.current_status OR OLD.admin_remarks IS DISTINCT FROM NEW.admin_remarks) THEN
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'APPEAL_STATUS_UPDATE',
        'APPEALS',
        CASE WHEN NEW.current_status = 'Approved' THEN 'success' WHEN NEW.current_status = 'Rejected' THEN 'danger' ELSE 'info' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.item_id,
        NEW.id::text,
        'Appeal status updated to ' || NEW.current_status || ' for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || (CASE WHEN NEW.admin_remarks IS NOT NULL THEN ' (Remarks: ' || NEW.admin_remarks || ')' ELSE '' END),
        jsonb_build_object('appeal_id', NEW.id, 'old_status', OLD.current_status, 'new_status', NEW.current_status, 'remarks', NEW.admin_remarks)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 5. REPLACEMENTS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'replacements' THEN
    IF TG_OP = 'INSERT' THEN
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        target_id, description, details
      ) VALUES (
        'REPLACEMENT_REQUESTED',
        'APPEALS',
        'warning',
        'college',
        'College',
        NEW.id::text,
        'Candidate replacement requested: ' || LEFT(NEW.reason, 120),
        jsonb_build_object(
          'replacement_id', NEW.id,
          'status', NEW.status,
          'reason', NEW.reason,
          'fee_amount', NEW.fee_amount,
          'payment_status', NEW.payment_status
        )
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
      IF (OLD.status IS DISTINCT FROM NEW.status) THEN
        INSERT INTO public.system_audit_logs (
          action_type, category, severity, actor_role, actor_name,
          target_id, description, details
        ) VALUES (
          'REPLACEMENT_STATUS_UPDATE',
          'APPEALS',
          CASE WHEN NEW.status = 'Approved' THEN 'success' WHEN NEW.status = 'Rejected' THEN 'danger' ELSE 'info' END,
          v_actor_role,
          'Admin',
          NEW.id::text,
          'Candidate replacement status changed from ' || OLD.status || ' to ' || NEW.status || (CASE WHEN NEW.admin_remarks IS NOT NULL THEN ' (Remarks: ' || NEW.admin_remarks || ')' ELSE '' END),
          jsonb_build_object('replacement_id', NEW.id, 'old_status', OLD.status, 'new_status', NEW.status, 'remarks', NEW.admin_remarks)
        );
      END IF;

      IF (OLD.payment_status IS DISTINCT FROM NEW.payment_status) THEN
        INSERT INTO public.system_audit_logs (
          action_type, category, severity, actor_role, actor_name,
          target_id, description, details
        ) VALUES (
          'REPLACEMENT_PAYMENT_UPDATE',
          'APPEALS',
          CASE WHEN NEW.payment_status = 'verified' THEN 'success' ELSE 'info' END,
          v_actor_role,
          'System',
          NEW.id::text,
          'Replacement fee payment status updated to ' || NEW.payment_status || ' for Replacement #' || LEFT(NEW.id::text, 8),
          jsonb_build_object('replacement_id', NEW.id, 'old_payment_status', OLD.payment_status, 'new_payment_status', NEW.payment_status, 'payment_id', NEW.payment_id)
        );
      END IF;
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 6. COLLEGE PAYMENTS (Ledger Transactions)
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'college_payments' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, target_id, description, details
      ) VALUES (
        'PAYMENT_RECORDED',
        'SETTINGS',
        'info',
        v_actor_role,
        COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text),
        NEW.college_affl_no,
        NEW.id::text,
        'Payment of ₹' || NEW.amount || ' (' || NEW.payment_reason || ') recorded for ' || COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text) || ' via ' || NEW.payment_method || ' [Status: ' || NEW.status || ']',
        jsonb_build_object(
          'payment_id', NEW.id,
          'amount', NEW.amount,
          'payment_reason', NEW.payment_reason,
          'payment_method', NEW.payment_method,
          'status', NEW.status,
          'razorpay_payment_id', NEW.razorpay_payment_id,
          'tracking_token', NEW.tracking_token
        )
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, target_id, description, details
      ) VALUES (
        'PAYMENT_STATUS_UPDATE',
        'SETTINGS',
        CASE WHEN NEW.status = 'verified' THEN 'success' WHEN NEW.status = 'rejected' THEN 'danger' ELSE 'info' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.id::text,
        'Payment #' || LEFT(NEW.id::text, 8) || ' of ₹' || NEW.amount || ' status changed from ' || OLD.status || ' to ' || NEW.status || ' for ' || COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text),
        jsonb_build_object(
          'payment_id', NEW.id,
          'old_status', OLD.status,
          'new_status', NEW.status,
          'amount', NEW.amount,
          'razorpay_payment_id', NEW.razorpay_payment_id
        )
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 7. LATE REGISTRATIONS (Waivers & Penalties)
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'late_registrations' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'LATE_REGISTRATION_FLAGGED',
        'REGISTRATION',
        'warning',
        v_actor_role,
        COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text),
        NEW.college_affl_no,
        NEW.item_id,
        NEW.chest_no,
        'Late registration fine (₹' || COALESCE(NEW.fine_amount, 0) || ') levied for Chest ' || NEW.chest_no || ' in ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text),
        jsonb_build_object('item_id', NEW.item_id, 'chest_no', NEW.chest_no, 'fine_amount', NEW.fine_amount, 'tier', NEW.fine_tier)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.is_waived IS DISTINCT FROM NEW.is_waived) THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        CASE WHEN NEW.is_waived THEN 'LATE_FINE_WAIVED' ELSE 'LATE_FINE_RESTORED' END,
        'SETTINGS',
        CASE WHEN NEW.is_waived THEN 'success' ELSE 'warning' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.item_id,
        NEW.chest_no,
        'Late fine of ₹' || COALESCE(NEW.fine_amount, 0) || (CASE WHEN NEW.is_waived THEN ' WAIVED' ELSE ' RESTORED' END) || ' for Chest ' || NEW.chest_no || ' in ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text),
        jsonb_build_object('item_id', NEW.item_id, 'chest_no', NEW.chest_no, 'is_waived', NEW.is_waived, 'fine_amount', NEW.fine_amount)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 8. BLOCKED STUDENTS (Disciplinary Action)
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'blocked_students' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, target_id, description, details
      ) VALUES (
        'STUDENT_BLOCKED',
        'SYSTEM',
        'danger',
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.cic_no::text,
        'Student (CIC: ' || NEW.cic_no || ') from ' || COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text) || ' was BLOCKED. Reason: ' || NEW.reason,
        jsonb_build_object('cic_no', NEW.cic_no, 'reason', NEW.reason, 'notes', NEW.notes, 'blocked_by', NEW.blocked_by)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.is_active IS DISTINCT FROM NEW.is_active) THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, target_id, description, details
      ) VALUES (
        CASE WHEN NEW.is_active THEN 'STUDENT_BLOCK_ACTIVATED' ELSE 'STUDENT_UNBLOCKED' END,
        'SYSTEM',
        CASE WHEN NEW.is_active THEN 'danger' ELSE 'success' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.cic_no::text,
        'Disciplinary block ' || (CASE WHEN NEW.is_active THEN 'ACTIVATED' ELSE 'DEACTIVATED (Unblocked)' END) || ' for Student (CIC: ' || NEW.cic_no || ') from ' || COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text),
        jsonb_build_object('cic_no', NEW.cic_no, 'is_active', NEW.is_active, 'reason', NEW.reason)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 9. EVENT DEADLINE SETTINGS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'event_deadline_settings' THEN
    IF TG_OP = 'UPDATE' THEN
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        description, details
      ) VALUES (
        'EVENT_DEADLINE_UPDATED',
        'SETTINGS',
        'warning',
        v_actor_role,
        'Admin',
        'Deadlines & fine policies updated for ' || NEW.display_name || ' (No Fine: ' || COALESCE(NEW.no_fine_deadline::text, 'None') || ', Fine: ' || COALESCE(NEW.fine_deadline::text, 'None') || ', Amount: ₹' || COALESCE(NEW.fine_amount, 0) || ')',
        jsonb_build_object(
          'event_kind', NEW.event_kind,
          'no_fine_deadline', NEW.no_fine_deadline,
          'fine_deadline', NEW.fine_deadline,
          'fine_amount', NEW.fine_amount,
          'has_super_fine', NEW.has_super_fine,
          'super_fine_deadline', NEW.super_fine_deadline,
          'link_no_fine_deadline', NEW.link_no_fine_deadline,
          'link_fine_deadline', NEW.link_fine_deadline
        )
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 10. TOPICS (Outing & Visibility)
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'topics' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        item_id, target_id, description, details
      ) VALUES (
        'TOPIC_CREATED',
        'SCHEDULE',
        'info',
        v_actor_role,
        'Admin',
        NEW.item_id,
        NEW.id::text,
        'Topic created for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || ' (Outing: ' || COALESCE(NEW.outing_time::text, 'Immediate') || ')',
        jsonb_build_object('item_id', NEW.item_id, 'outing_time', NEW.outing_time, 'hide', NEW.hide)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.hide IS DISTINCT FROM NEW.hide) THEN
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        item_id, target_id, description, details
      ) VALUES (
        'TOPIC_VISIBILITY_CHANGED',
        'SCHEDULE',
        CASE WHEN NEW.hide THEN 'warning' ELSE 'success' END,
        v_actor_role,
        'Admin',
        NEW.item_id,
        NEW.id::text,
        'Competition topic for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || (CASE WHEN NEW.hide THEN ' HIDDEN from participants' ELSE ' REVEALED to participants' END),
        jsonb_build_object('item_id', NEW.item_id, 'hide', NEW.hide, 'outing_time', NEW.outing_time)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 11. SUBMISSION ENTRIES
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'submission_entries' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'SUBMISSION_LINK_UPLOADED',
        'REGISTRATION',
        'info',
        v_actor_role,
        COALESCE(v_col_name, 'Affl #' || NEW.college_affl_no::text),
        NEW.college_affl_no,
        NEW.item_id,
        NEW.chest_no,
        'Digital submission link uploaded for Chest ' || NEW.chest_no || ' in ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text),
        jsonb_build_object('item_id', NEW.item_id, 'chest_no', NEW.chest_no, 'status', NEW.status::text, 'file_url', NEW.file_url)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      SELECT item_code INTO v_item_code FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, target_id, description, details
      ) VALUES (
        'SUBMISSION_STATUS_UPDATED',
        'REGISTRATION',
        'info',
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.item_id,
        NEW.chest_no,
        'Submission status changed from ' || OLD.status::text || ' to ' || NEW.status::text || ' for Chest ' || NEW.chest_no || ' in ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text),
        jsonb_build_object('item_id', NEW.item_id, 'chest_no', NEW.chest_no, 'old_status', OLD.status::text, 'new_status', NEW.status::text)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 12. RESULTS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'results' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT item_code, name_eng INTO v_item_code, v_item_name FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, description, details
      ) VALUES (
        'RESULT_RECORDED',
        'RESULTS',
        'info',
        v_actor_role,
        'Result Entry',
        NEW.college_affl_no,
        NEW.item_id,
        'Result recorded for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || ' - Grade ' || COALESCE(NEW.grade, 'N/A') || ', Rank ' || COALESCE(NEW.rank::text, 'N/A'),
        jsonb_build_object('item_id', NEW.item_id, 'grade', NEW.grade, 'rank', NEW.rank, 'published', NEW.published)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.published IS DISTINCT FROM NEW.published) THEN
      SELECT item_code, name_eng INTO v_item_code, v_item_name FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, item_id, description, details
      ) VALUES (
        CASE WHEN NEW.published THEN 'RESULT_PUBLISHED' ELSE 'RESULT_UNPUBLISHED' END,
        'RESULTS',
        CASE WHEN NEW.published THEN 'success' ELSE 'warning' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.item_id,
        'Results ' || (CASE WHEN NEW.published THEN 'PUBLISHED to public' ELSE 'UNPUBLISHED (Hidden)' END) || ' for ' || COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || ' - ' || COALESCE(v_item_name, ''),
        jsonb_build_object('item_id', NEW.item_id, 'published', NEW.published)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 13. SCHEDULES
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'schedules' THEN
    IF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.stage_number IS DISTINCT FROM NEW.stage_number) THEN
      SELECT item_code, name_eng INTO v_item_code, v_item_name FROM public.items WHERE item_id = NEW.item_id LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        item_id, description, details
      ) VALUES (
        'SCHEDULE_STATUS_UPDATE',
        'SCHEDULE',
        'info',
        v_actor_role,
        'Stage Controller',
        NEW.item_id,
        COALESCE(v_item_code, 'Item #' || NEW.item_id::text) || ' stage status shifted to ' || NEW.status::text || ' on Stage ' || NEW.stage_number,
        jsonb_build_object('item_id', NEW.item_id, 'stage_number', NEW.stage_number, 'old_status', OLD.status::text, 'new_status', NEW.status::text)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 14. ANNOUNCEMENTS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'announcements' THEN
    IF TG_OP = 'INSERT' THEN
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        target_id, description, details
      ) VALUES (
        'ANNOUNCEMENT_POSTED',
        'ANNOUNCEMENTS',
        'info',
        v_actor_role,
        'Admin',
        NEW.id::text,
        'Broadcast alert posted: "' || LEFT(NEW.title, 80) || '" (Target: ' || NEW.target_type || ')',
        jsonb_build_object('title', NEW.title, 'priority', NEW.priority, 'target_type', NEW.target_type)
      );
      RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        target_id, description, details
      ) VALUES (
        'ANNOUNCEMENT_DELETED',
        'ANNOUNCEMENTS',
        'warning',
        v_actor_role,
        'Admin',
        OLD.id::text,
        'Broadcast alert removed: "' || LEFT(OLD.title, 80) || '"',
        jsonb_build_object('title', OLD.title)
      );
      RETURN OLD;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 15. VOLUNTEERS
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'volunteers' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, target_id, description, details
      ) VALUES (
        'VOLUNTEER_REGISTERED',
        'VOLUNTEERS',
        'info',
        v_actor_role,
        COALESCE(v_col_name, 'College'),
        NEW.college_affl_no,
        NEW.id::text,
        'Volunteer registered for ' || COALESCE(v_col_name, 'Affl ' || NEW.college_affl_no::text) || ' (Preference: ' || COALESCE(NEW.duty_preference, 'Any') || ')',
        jsonb_build_object('volunteer_id', NEW.id, 'status', NEW.status, 'tshirt_size', NEW.tshirt_size)
      );
      RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
      SELECT short_name INTO v_col_name FROM public.colleges WHERE affl_no = NEW.college_affl_no LIMIT 1;
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        college_affl_no, target_id, description, details
      ) VALUES (
        'VOLUNTEER_STATUS_UPDATE',
        'VOLUNTEERS',
        CASE WHEN NEW.status = 'Approved' THEN 'success' ELSE 'info' END,
        v_actor_role,
        'Admin',
        NEW.college_affl_no,
        NEW.id::text,
        'Volunteer status updated to ' || NEW.status || ' for ' || COALESCE(v_col_name, 'College #' || NEW.college_affl_no::text),
        jsonb_build_object('volunteer_id', NEW.id, 'old_status', OLD.status, 'new_status', NEW.status)
      );
      RETURN NEW;
    END IF;

  -- ──────────────────────────────────────────────────────────────────────────
  -- 16. FEST SETTINGS (Locks, Mode Switches, Fees & Deadlines)
  -- ──────────────────────────────────────────────────────────────────────────
  ELSIF TG_TABLE_NAME = 'fest_settings' THEN
    IF TG_OP = 'UPDATE' THEN
      INSERT INTO public.system_audit_logs (
        action_type, category, severity, actor_role, actor_name,
        description, details
      ) VALUES (
        'SETTINGS_UPDATED',
        'SETTINGS',
        'warning',
        v_actor_role,
        'Admin',
        'Fest settings updated (Global Replacements Lock: ' || (CASE WHEN NEW.replacement_locked THEN 'LOCKED' ELSE 'OPEN' END) ||
          ', Replacement Fee: ₹' || COALESCE(NEW.replacement_fee::text, '0') ||
          ', Volunteers: ' || (CASE WHEN NEW.volunteer_reg_locked THEN 'LOCKED' ELSE 'OPEN' END) ||
          ', Hall Tickets: ' || (CASE WHEN NEW.hall_ticket_download_enabled THEN 'UNLOCKED' ELSE 'LOCKED' END) || ')',
        jsonb_build_object(
          'reg_deadline', NEW.reg_deadline,
          'fine_deadline', NEW.fine_deadline,
          'fest_name', NEW.fest_name,
          'replacement_locked', NEW.replacement_locked,
          'replacement_fee', NEW.replacement_fee,
          'replacement_locked_onstage', NEW.replacement_locked_onstage,
          'replacement_locked_offstage', NEW.replacement_locked_offstage,
          'replacement_locked_submission', NEW.replacement_locked_submission,
          'replacement_locked_screening', NEW.replacement_locked_screening,
          'replacement_locked_general', NEW.replacement_locked_general,
          'replacement_locked_special', NEW.replacement_locked_special,
          'volunteer_reg_locked', NEW.volunteer_reg_locked,
          'hall_ticket_download_enabled', NEW.hall_ticket_download_enabled
        )
      );
      RETURN NEW;
    END IF;

  END IF;

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Audit log trigger exception: %', SQLERRM;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- 2. Attach triggers to newly tracked tables

-- College Payments
DROP TRIGGER IF EXISTS trg_audit_college_payments ON public.college_payments;
CREATE TRIGGER trg_audit_college_payments
  AFTER INSERT OR UPDATE ON public.college_payments
  FOR EACH ROW EXECUTE FUNCTION public.log_system_event_trigger();

-- Late Registrations
DROP TRIGGER IF EXISTS trg_audit_late_registrations ON public.late_registrations;
CREATE TRIGGER trg_audit_late_registrations
  AFTER INSERT OR UPDATE ON public.late_registrations
  FOR EACH ROW EXECUTE FUNCTION public.log_system_event_trigger();

-- Blocked Students
DROP TRIGGER IF EXISTS trg_audit_blocked_students ON public.blocked_students;
CREATE TRIGGER trg_audit_blocked_students
  AFTER INSERT OR UPDATE ON public.blocked_students
  FOR EACH ROW EXECUTE FUNCTION public.log_system_event_trigger();

-- Event Deadline Settings
DROP TRIGGER IF EXISTS trg_audit_event_deadline_settings ON public.event_deadline_settings;
CREATE TRIGGER trg_audit_event_deadline_settings
  AFTER UPDATE ON public.event_deadline_settings
  FOR EACH ROW EXECUTE FUNCTION public.log_system_event_trigger();

-- Topics
DROP TRIGGER IF EXISTS trg_audit_topics ON public.topics;
CREATE TRIGGER trg_audit_topics
  AFTER INSERT OR UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.log_system_event_trigger();

-- Submission Entries
DROP TRIGGER IF EXISTS trg_audit_submission_entries ON public.submission_entries;
CREATE TRIGGER trg_audit_submission_entries
  AFTER INSERT OR UPDATE ON public.submission_entries
  FOR EACH ROW EXECUTE FUNCTION public.log_system_event_trigger();

COMMIT;
