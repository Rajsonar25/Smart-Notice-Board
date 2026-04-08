import { supabaseAdmin } from "./supabase";

const DEFAULT_EXPIRY_GRACE_SECONDS = 30;

export async function purgeExpiredNotices(graceSeconds = DEFAULT_EXPIRY_GRACE_SECONDS) {
  const cutoffIso = new Date(Date.now() - graceSeconds * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from("notices")
    .delete()
    .not("end_at", "is", null)
    .lt("end_at", cutoffIso)
    .select("id");

  if (error) {
    return { deletedCount: 0, error };
  }

  return { deletedCount: (data || []).length, error: null };
}
