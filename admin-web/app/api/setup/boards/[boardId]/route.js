import { NextResponse } from "next/server";
import { requireSuperadmin } from "../../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../../lib/server/supabase";

export async function PATCH(request, { params }) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const location = typeof body?.location === "string" ? body.location.trim() : "";
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "Screen name is required and must be 100 characters or fewer." }, { status: 400 });
  }
  if (location.length > 160) {
    return NextResponse.json({ error: "Location must be 160 characters or fewer." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("boards")
    .update({ name, location: location || null, updated_at: new Date().toISOString() })
    .eq("board_id", params.boardId)
    .select("board_id,name,location,status,last_seen,metadata")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Screen not found." }, { status: 404 });
  return NextResponse.json({ board: data });
}

export async function DELETE(request, { params }) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  if (params.boardId === "main-board") {
    return NextResponse.json(
      { error: "The default main-board screen cannot be deleted because it is used as the system fallback." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin.rpc("retire_notice_board", {
    target_board_id: params.boardId,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Screen not found." }, { status: 404 });
  return NextResponse.json({ deleted: true, board: data[0], linkedDevicesUnlinked: true });
}
