import { NextResponse } from "next/server";
import { getActiveDisplayState } from "../../../../lib/server/priority";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const boardId = searchParams.get("boardId");
  if (boardId) {
    const { data: board, error } = await supabaseAdmin
      .from("boards")
      .select("is_deleted")
      .eq("board_id", boardId)
      .maybeSingle();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (board?.is_deleted) {
      return NextResponse.json({ error: "This display has been retired." }, { status: 410 });
    }
  }

  const state = await getActiveDisplayState(boardId);
  return NextResponse.json(state);
}
