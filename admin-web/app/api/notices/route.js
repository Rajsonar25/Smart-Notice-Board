import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../lib/server/auth";
import { purgeExpiredNotices } from "../../../lib/server/notices";
import { sortNoticesForDisplay } from "../../../lib/server/priority";
import { supabaseAdmin } from "../../../lib/server/supabase";

export async function DELETE(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  // Delete all notices for this admin
  const { error } = await supabaseAdmin.from("notices").delete().eq("created_by", auth.user.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const purgeResult = await purgeExpiredNotices(30);
  if (purgeResult.error) {
    return NextResponse.json({ error: purgeResult.error.message }, { status: 500 });
  }

  const { data, error } = await supabaseAdmin.from("notices").select("*").order("created_at", { ascending: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ notices: sortNoticesForDisplay(data || []) });
}

export async function POST(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const body = await request.json().catch(() => ({}));
  const {
    title,
    content,
    noticeType = "text",
    imageUrl = null,
    startAt = null,
    endAt = null,
    targetYears = [2, 3, 4],
    targetBoards = [],
    priority = 2,
  } = body;

  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const { data: profileRow } = await supabaseAdmin
    .from("profiles")
    .select("display_name")
    .eq("id", auth.user.id)
    .maybeSingle();

  const senderName = profileRow?.display_name || auth.user.email || "Teacher";

  const { data, error } = await supabaseAdmin
    .from("notices")
    .insert({
      title,
      content: content || null,
      notice_type: noticeType,
      image_url: imageUrl,
      start_at: startAt,
      end_at: endAt,
      target_years: Array.isArray(targetYears) && targetYears.length ? targetYears : [2, 3, 4],
      target_board_ids: Array.isArray(targetBoards) ? targetBoards : [],
      priority: Number(priority) || 2,
      sender_name: senderName,
      is_active: true,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ notice: data }, { status: 201 });
}
