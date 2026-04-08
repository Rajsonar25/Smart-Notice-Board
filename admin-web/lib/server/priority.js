import { supabaseAdmin } from "./supabase";
import { purgeExpiredNotices } from "./notices";

export function sortNoticesForDisplay(items) {
  const now = Date.now();
  return [...(items || [])].sort((a, b) => {
    const priorityA = Number(a.priority || 1);
    const priorityB = Number(b.priority || 1);
    if (priorityB !== priorityA) {
      return priorityB - priorityA;
    }

    const aEnd = a.end_at ? new Date(a.end_at).getTime() : Number.POSITIVE_INFINITY;
    const bEnd = b.end_at ? new Date(b.end_at).getTime() : Number.POSITIVE_INFINITY;

    const aHasDeadline = Number.isFinite(aEnd);
    const bHasDeadline = Number.isFinite(bEnd);

    if (aHasDeadline && bHasDeadline && aEnd !== bEnd) {
      return aEnd - bEnd;
    }

    if (aHasDeadline !== bHasDeadline) {
      return aHasDeadline ? -1 : 1;
    }

    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export async function getActiveDisplayState(boardId = null) {
  await purgeExpiredNotices(30);

  const { data: fireAlert } = await supabaseAdmin
    .from("alerts")
    .select("*")
    .eq("alert_type", "fire")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fireAlert) {
    return { mode: "fire", alert: fireAlert, notices: [] };
  }

  const { data: manualAlert } = await supabaseAdmin
    .from("alerts")
    .select("*")
    .eq("alert_type", "manual")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (manualAlert) {
    return { mode: "manual", alert: manualAlert, notices: [] };
  }

  const now = new Date().toISOString();
  const { data: notices } = await supabaseAdmin
    .from("notices")
    .select("*")
    .eq("is_active", true)
    .or(`start_at.is.null,start_at.lte.${now}`)
    .or(`end_at.is.null,end_at.gte.${now}`)
    .order("created_at", { ascending: false });

  let filteredNotices = notices || [];
  if (boardId) {
    const normalizedBoardId = String(boardId).trim().toLowerCase();
    filteredNotices = filteredNotices.filter((notice) => {
      const boards = notice.target_board_ids;
      if (!boards || boards.length === 0) {
        return true;
      }

      return boards.some((targetBoardId) => {
        return String(targetBoardId).trim().toLowerCase() === normalizedBoardId;
      });
    });
  }

  return { mode: "normal", alert: null, notices: sortNoticesForDisplay(filteredNotices) };
}
