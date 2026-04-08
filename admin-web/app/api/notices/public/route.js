import { NextResponse } from "next/server";
import { purgeExpiredNotices } from "../../../../lib/server/notices";
import { supabaseAdmin } from "../../../../lib/server/supabase";
import { sortNoticesForDisplay } from "../../../../lib/server/priority";

export async function GET(request) {
  const purgeResult = await purgeExpiredNotices(30);
  if (purgeResult.error) {
    return NextResponse.json({ error: purgeResult.error.message }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const boardId = searchParams.get("boardId");
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("notices")
    .select("*")
    .eq("is_active", true)
    .or(`start_at.is.null,start_at.lte.${now}`)
    .or(`end_at.is.null,end_at.gte.${now}`)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let filteredNotices = data || [];
  if (boardId) {
    filteredNotices = filteredNotices.filter((notice) => {
      const boards = notice.target_board_ids;
      if (!boards || boards.length === 0) {
        return true;
      }
      return boards.includes(boardId);
    });
  }

  return NextResponse.json({ notices: sortNoticesForDisplay(filteredNotices) });
}
