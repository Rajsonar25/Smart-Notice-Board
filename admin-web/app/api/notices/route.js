import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../lib/server/auth";
import {
  createLegacyImageAttachment,
  getLegacyImageUrl,
  NoticeAttachmentError,
  readNoticeInput,
  removeNoticeAttachments,
  uploadNoticeAttachments,
  MAX_NOTICE_ATTACHMENTS,
} from "../../../lib/server/notice-attachments";
import { purgeExpiredNotices } from "../../../lib/server/notices";
import { sortNoticesForDisplay } from "../../../lib/server/priority";
import { supabaseAdmin } from "../../../lib/server/supabase";

export async function DELETE(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { data: notices, error: listError } = await supabaseAdmin
    .from("notices")
    .select("attachments, image_url")
    .eq("created_by", auth.user.id);
  if (listError) {
    return NextResponse.json({ error: listError.message }, { status: 500 });
  }

  const { error } = await supabaseAdmin.from("notices").delete().eq("created_by", auth.user.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  try {
    await removeNoticeAttachments((notices || []).flatMap((notice) => (
      notice.attachments?.length ? notice.attachments : notice.image_url ? [createLegacyImageAttachment(notice.image_url)] : []
    )));
  } catch (cleanupError) {
    return NextResponse.json({ error: cleanupError.message }, { status: cleanupError.statusCode || 500 });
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

  let input;
  try {
    input = await readNoticeInput(request);
  } catch (inputError) {
    return NextResponse.json({ error: inputError.message }, { status: inputError.statusCode || 400 });
  }
  const { body, files } = input;
  const {
    title,
    content,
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

  let attachments = [];
  try {
    attachments = await uploadNoticeAttachments(auth.user.id, files);
    if (!attachments.length && imageUrl) {
      attachments = [createLegacyImageAttachment(imageUrl)];
    }
    if (attachments.length > MAX_NOTICE_ATTACHMENTS) {
      throw new NoticeAttachmentError(`A notice can have up to ${MAX_NOTICE_ATTACHMENTS} attachments.`);
    }
  } catch (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: uploadError.statusCode || 500 });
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
      notice_type: getLegacyImageUrl(attachments) ? "image" : "text",
      image_url: getLegacyImageUrl(attachments),
      attachments: attachments.filter((attachment) => !attachment.legacy),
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
    try {
      await removeNoticeAttachments(attachments);
    } catch (cleanupError) {
      return NextResponse.json(
        { error: `${error.message}. Uploaded files could not be cleaned up: ${cleanupError.message}` },
        { status: cleanupError.statusCode || 500 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ notice: data }, { status: 201 });
}
