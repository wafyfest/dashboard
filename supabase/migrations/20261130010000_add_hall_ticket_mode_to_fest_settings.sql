-- Migration: 20261130010000_add_hall_ticket_mode_to_fest_settings.sql
-- Description: Add hall_ticket_mode ('offstage' | 'onstage' | 'both') to fest_settings

ALTER TABLE public.fest_settings
ADD COLUMN IF NOT EXISTS hall_ticket_mode TEXT NOT NULL DEFAULT 'offstage';

ALTER TABLE public.fest_settings
DROP CONSTRAINT IF EXISTS fest_settings_hall_ticket_mode_check;

ALTER TABLE public.fest_settings
ADD CONSTRAINT fest_settings_hall_ticket_mode_check
CHECK (hall_ticket_mode IN ('offstage', 'onstage', 'both'));

COMMENT ON COLUMN public.fest_settings.hall_ticket_mode IS 'Controls which events are included in Hall Ticket downloads: offstage, onstage, or both';
