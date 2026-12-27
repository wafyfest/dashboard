import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Fetches all published rows from `results` in 1,000-row pages so Supabase's
 * default PostgREST row limit never truncates championship or star tallies.
 */
export async function fetchAllPublishedResults<T = any>(
  supabase: SupabaseClient,
  selectCols: string
): Promise<{ data: T[]; error: { message: string } | null }> {
  const all: T[] = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('results')
      .select(selectCols)
      .eq('published', true)
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      return { data: all, error: { message: error.message } };
    }
    if (!data || data.length === 0) break;
    all.push(...(data as T[]));
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return { data: all, error: null };
}
