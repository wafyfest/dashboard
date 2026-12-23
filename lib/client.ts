// Re-export the shared browser Supabase singleton so only one GoTrueClient exists app-wide.
export { createClient } from '@/lib/supabase/client';
