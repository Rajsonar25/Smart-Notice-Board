import { NextResponse } from "next/server";
import { requireSuperadmin } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

const BOARD_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,62}$/;

export async function POST(request) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const boardId = typeof body?.boardId === "string" ? body.boardId.trim().toLowerCase() : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const location = typeof body?.location === "string" ? body.location.trim() : "";

  if (!BOARD_ID_PATTERN.test(boardId)) {
    return NextResponse.json(
      { error: "Board ID must start with a letter or number and contain only letters, numbers, hyphens, or underscores." },
      { status: 400 }
    );
  }
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "Board name is required and must be 100 characters or fewer." }, { status: 400 });
  }
  if (location.length > 160) {
    return NextResponse.json({ error: "Location must be 160 characters or fewer." }, { status: 400 });
  }

  const { data: existingBoard, error: existingBoardError } = await supabaseAdmin
    .from("boards")
    .select("board_id,is_deleted")
    .eq("board_id", boardId)
    .maybeSingle();

  if (existingBoardError) {
    return NextResponse.json({ error: existingBoardError.message }, { status: 500 });
  }
  if (existingBoard && !existingBoard.is_deleted) {
    return NextResponse.json({ error: "That board ID is already in use." }, { status: 409 });
  }

  const boardValues = {
    name,
    location: location || null,
    status: "offline",
    last_seen: null,
    metadata: { onboarded_by: auth.user.id },
    is_deleted: false,
    updated_at: new Date().toISOString(),
  };
  const query = existingBoard
    ? supabaseAdmin.from("boards").update(boardValues).eq("board_id", boardId)
    : supabaseAdmin.from("boards").insert({ ...boardValues, board_id: boardId });
  const { data, error } = await query
    .select("board_id,name,location,status,last_seen,metadata")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "That board ID is already in use." }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ board: data }, { status: 201 });
}
