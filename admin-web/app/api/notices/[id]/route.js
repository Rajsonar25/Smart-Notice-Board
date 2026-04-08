import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function PUT(request, { params }) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const body = await request.json().catch(() => ({}));
  const { title, content, noticeType, imageUrl, startAt, endAt, isActive, targetYears, targetBoards, priority } = body;

  const patch = {
    title,
    content,
    notice_type: noticeType,
    image_url: imageUrl,
    start_at: startAt,
    end_at: endAt,
    is_active: isActive,
    target_years: targetYears,
    target_board_ids: targetBoards,
    priority,
    updated_at: new Date().toISOString(),
  };

  Object.keys(patch).forEach((key) => patch[key] === undefined && delete patch[key]);

  const { data, error } = await supabaseAdmin
    .from("notices")
    .update(patch)
    .eq("id", params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ notice: data });
}

export async function DELETE(request, { params }) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { error } = await supabaseAdmin.from("notices").delete().eq("id", params.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: true, id: params.id });
}
