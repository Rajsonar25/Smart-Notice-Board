import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("boards")
    .select("board_id,name,status,last_seen,metadata")
    .order("last_seen", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const cutoff = Date.now() - 90 * 1000;
  const boards = (data || []).filter((board) => {
    if (!board?.board_id) return false;
    const lastSeen = board.last_seen ? new Date(board.last_seen).getTime() : 0;
    return board.status === "online" && lastSeen >= cutoff;
  });

  return NextResponse.json({ boards });
}
