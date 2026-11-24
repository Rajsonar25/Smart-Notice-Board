import { supabaseAdmin } from "./supabase";
import { getNoticeAttachments, removeNoticeAttachments } from "./notice-attachments";

const DEFAULT_EXPIRY_GRACE_SECONDS = 30;

export async function purgeExpiredNotices(graceSeconds = DEFAULT_EXPIRY_GRACE_SECONDS) {
  const cutoffIso = new Date(Date.now() - graceSeconds * 1000).toISOString();

  const { data: expiredNotices, error: lookupError } = await supabaseAdmin
    .from("notices")
    .select("id, attachments, image_url")
    .not("end_at", "is", null)
    .lt("end_at", cutoffIso);

  if (lookupError) {
    return { deletedCount: 0, error: lookupError };
  }
  if (!expiredNotices?.length) return { deletedCount: 0, error: null };

  const { data, error } = await supabaseAdmin
    .from("notices")
    .delete()
    .in("id", expiredNotices.map((notice) => notice.id))
    .select("id");
  if (error) {
    return { deletedCount: 0, error };
  }

  try {
    await removeNoticeAttachments(expiredNotices.flatMap(getNoticeAttachments));
  } catch (cleanupError) {
    return { deletedCount: (data || []).length, error: cleanupError };
  }

  return { deletedCount: (data || []).length, error: null };
}
