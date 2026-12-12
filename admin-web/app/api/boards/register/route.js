import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const {
    boardId,
    name,
    location,
    metadata = null,
  } = body;

  if (!boardId) {
    return NextResponse.json({ error: "boardId is required" }, { status: 400 });
  }

  const nowIso = new Date().toISOString();

  const { data: previousBoard, error: previousBoardError } = await supabaseAdmin
    .from("boards")
    .select("board_id,name,location,status,last_seen,is_deleted")
    .eq("board_id", boardId)
    .maybeSingle();

  if (previousBoardError) {
    return NextResponse.json({ error: previousBoardError.message }, { status: 500 });
  }
  if (previousBoard?.is_deleted) {
    return NextResponse.json({ error: "This display has been retired." }, { status: 410 });
  }

  const { data, error } = await supabaseAdmin
    .from("boards")
    .upsert(
      {
        board_id: boardId,
        name: previousBoard?.name || name || boardId,
        location: previousBoard?.location || location || null,
        status: "online",
        last_seen: nowIso,
        metadata,
        updated_at: nowIso,
      },
      { onConflict: "board_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const wasMissing = !previousBoard;
  const wasStale = previousBoard?.last_seen
    ? Date.now() - new Date(previousBoard.last_seen).getTime() > 90 * 1000
    : false;

  if (wasMissing || wasStale || previousBoard?.status !== "online") {
    const message = wasMissing
      ? `Board ${boardId} registered and is online.`
      : `Board ${boardId} is back online.`;

    await supabaseAdmin.from("notifications").insert({
      type: wasMissing ? "board_registered" : "board_online",
      severity: "low",
      board_id: boardId,
      message,
      payload: {
        boardId,
        source: "register",
      },
      delivered_channels: ["dashboard"],
    });
  }

  return NextResponse.json({ registered: true, board: data });
}
