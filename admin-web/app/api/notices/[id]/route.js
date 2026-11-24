import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import {
  createLegacyImageAttachment,
  getLegacyImageUrl,
  getNoticeAttachments,
  NoticeAttachmentError,
  readNoticeInput,
  removeNoticeAttachments,
  retainExistingAttachments,
  uploadNoticeAttachments,
  MAX_NOTICE_ATTACHMENTS,
} from "../../../../lib/server/notice-attachments";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function PUT(request, { params }) {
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
  const { title, content, imageUrl, noticeType, startAt, endAt, isActive, targetYears, targetBoards, priority } = body;

  const { data: current, error: currentError } = await supabaseAdmin
    .from("notices")
    .select("attachments, image_url")
    .eq("id", params.id)
    .maybeSingle();
  if (currentError) {
    return NextResponse.json({ error: currentError.message }, { status: 500 });
  }
  if (!current) {
    return NextResponse.json({ error: "Notice not found." }, { status: 404 });
  }

  const existingAttachments = getNoticeAttachments(current);
  let retainedAttachments = existingAttachments;
  if (body.attachments !== undefined) {
    try {
      retainedAttachments = retainExistingAttachments(existingAttachments, body.attachments);
    } catch (inputError) {
      return NextResponse.json({ error: inputError.message }, { status: inputError.statusCode || 400 });
    }
  } else if (noticeType === "image" && imageUrl) {
    retainedAttachments = [
      ...existingAttachments.filter((attachment) => !attachment.mimeType?.startsWith("image/")),
      createLegacyImageAttachment(imageUrl),
    ];
  } else if (noticeType === "text") {
    retainedAttachments = existingAttachments.filter((attachment) => !attachment.mimeType?.startsWith("image/"));
  }
  if (retainedAttachments.length + files.length > MAX_NOTICE_ATTACHMENTS) {
    return NextResponse.json(
      { error: `A notice can have up to ${MAX_NOTICE_ATTACHMENTS} attachments.` },
      { status: 400 }
    );
  }

  let uploadedAttachments = [];
  try {
    uploadedAttachments = await uploadNoticeAttachments(auth.user.id, files);
  } catch (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: uploadError.statusCode || 500 });
  }
  const attachments = [...retainedAttachments, ...uploadedAttachments];
  const removedAttachments = existingAttachments.filter((attachment) => (
    !retainedAttachments.some((retained) => retained.path === attachment.path && retained.url === attachment.url)
  ));

  const patch = {
    title,
    content,
    notice_type: getLegacyImageUrl(attachments) ? "image" : "text",
    image_url: getLegacyImageUrl(attachments),
    attachments: attachments.filter((attachment) => !attachment.legacy),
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
    try {
      await removeNoticeAttachments(uploadedAttachments);
    } catch (cleanupError) {
      return NextResponse.json(
        { error: `${error.message}. Uploaded files could not be cleaned up: ${cleanupError.message}` },
        { status: cleanupError.statusCode || 500 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  try {
    await removeNoticeAttachments(removedAttachments);
  } catch (cleanupError) {
    return NextResponse.json(
      { error: `Notice was updated, but removed files could not be cleaned up: ${cleanupError.message}` },
      { status: cleanupError.statusCode || 500 }
    );
  }

  return NextResponse.json({ notice: data });
}

export async function DELETE(request, { params }) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { data: notice, error: lookupError } = await supabaseAdmin
    .from("notices")
    .select("attachments, image_url")
    .eq("id", params.id)
    .maybeSingle();
  if (lookupError) {
    return NextResponse.json({ error: lookupError.message }, { status: 500 });
  }
  if (!notice) {
    return NextResponse.json({ error: "Notice not found." }, { status: 404 });
  }

  const { error } = await supabaseAdmin.from("notices").delete().eq("id", params.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  try {
    await removeNoticeAttachments(getNoticeAttachments(notice));
  } catch (cleanupError) {
    return NextResponse.json(
      { error: `Notice was deleted, but attached files could not be cleaned up: ${cleanupError.message}` },
      { status: cleanupError.statusCode || 500 }
    );
  }

  return NextResponse.json({ deleted: true, id: params.id });
}
