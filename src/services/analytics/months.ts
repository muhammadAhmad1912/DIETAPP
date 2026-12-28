import { loadDays } from '@/services/analytics/coaching';
import { localRepo } from '@/services/local/repository';
import { cacheGet, cacheSet } from '@/services/storage/cache';
import { StorageKeys } from '@/services/storage/keys';
import { isSupabaseConfigured, supabase } from '@/services/supabase/client';
import { toDateKey } from '@/utils/dates';
import { mergeMonths, monthsFromLogs, type MonthSummary } from '@/utils/months';
import { buildWeightSeries } from '@/utils/weightTrend';

type Stored = { uid: string; rows: MonthSummary[] };

const num = (v: unknown) => (v == null ? null : Number(v));

/** Months the account keeps after the daily logs pass 2 years; last copy when offline. */
async function condensedMonths(uid: string): Promise<MonthSummary[]> {
  const stored = await cacheGet<Stored>(StorageKeys.MONTHS);
  const saved = stored?.uid === uid ? stored.rows : [];
  if (!isSupabaseConfigured) return saved;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const { data, error } = await supabase
      .from('monthly_summaries')
      .select(
        'month,days_logged,avg_calories,avg_protein_g,avg_carbs_g,avg_fat_g,avg_water_ml,weight_start_kg,weight_end_kg,top_foods',
      )
      .eq('user_id', uid)
      .order('month', { ascending: false })
      .abortSignal(abort.signal);
    if (error) throw error;
    const rows = data.map((r) => ({
      ...r,
      avg_calories: num(r.avg_calories),
      avg_protein_g: num(r.avg_protein_g),
      avg_carbs_g: num(r.avg_carbs_g),
      avg_fat_g: num(r.avg_fat_g),
      avg_water_ml: num(r.avg_water_ml),
      weight_start_kg: num(r.weight_start_kg),
      weight_end_kg: num(r.weight_end_kg),
      top_foods: Array.isArray(r.top_foods) ? r.top_foods : [],
    }));
    await cacheSet<Stored>(StorageKeys.MONTHS, { uid, rows });
    return rows;
  } catch {
    return saved;
  } finally {
    clearTimeout(timer);
  }
}

/** Calls back at once with what's on the phone, then again with older months. */
export async function loadMonths(uid: string | null, onRows: (rows: MonthSummary[]) => void) {
  const [{ days, eaten }, weights] = await Promise.all([loadDays(), localRepo.getWeightLogs()]);
  const local = monthsFromLogs(days, buildWeightSeries(weights, 5000), eaten, toDateKey());
  onRows(mergeMonths(local, []));
  if (!uid) return;
  const older = await condensedMonths(uid);
  if (older.length) onRows(mergeMonths(local, older));
}
