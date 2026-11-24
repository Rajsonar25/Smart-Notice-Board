import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase";

export const NOTICE_ATTACHMENTS_BUCKET = "notice-attachments";
export const MAX_NOTICE_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_NOTICE_ATTACHMENTS = 10;

const MIME_TYPES_BY_EXTENSION = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
  csv: "text/csv",
  rtf: "application/rtf",
  md: "text/markdown",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
};

export class NoticeAttachmentError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "NoticeAttachmentError";
    this.statusCode = statusCode;
  }
}

function isUploadedFile(value) {
  return value && typeof value.arrayBuffer === "function" && typeof value.name === "string" && typeof value.size === "number";
}

export async function readNoticeInput(request) {
  let body;
  let files = [];

  if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
    let formData;
    try {
      formData = await request.formData();
    } catch {
      throw new NoticeAttachmentError("Unable to read the uploaded form data.");
    }

    const rawNotice = formData.get("notice");
    try {
      body = JSON.parse(typeof rawNotice === "string" ? rawNotice : "");
    } catch {
      throw new NoticeAttachmentError("Invalid notice form data.");
    }
    files = formData.getAll("attachments").filter(isUploadedFile);
  } else {
    try {
      body = await request.json();
    } catch {
      throw new NoticeAttachmentError("Invalid notice request data.");
    }
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new NoticeAttachmentError("Notice data must be an object.");
  }
  if (files.length > MAX_NOTICE_ATTACHMENTS) {
    throw new NoticeAttachmentError(`A notice can have up to ${MAX_NOTICE_ATTACHMENTS} attachments.`);
  }

  return { body, files };
}

export function getNoticeAttachments(notice) {
  if (Array.isArray(notice?.attachments) && notice.attachments.length) {
    return notice.attachments;
  }
  if (notice?.image_url) {
    return [{
      name: "Existing image",
      url: notice.image_url,
      path: null,
      mimeType: "image/jpeg",
      size: 0,
      legacy: true,
    }];
  }
  return [];
}

export function createLegacyImageAttachment(imageUrl) {
  return {
    name: "Notice image",
    url: imageUrl,
    path: null,
    mimeType: "image/jpeg",
    size: 0,
    legacy: true,
  };
}

export function retainExistingAttachments(existingAttachments, requestedAttachments) {
  if (!Array.isArray(requestedAttachments)) {
    throw new NoticeAttachmentError("Attachments must be a list.");
  }
  const requestedKeys = new Set(
    requestedAttachments
      .filter((attachment) => attachment && typeof attachment === "object")
      .map((attachment) => attachment.path || attachment.url)
      .filter((key) => typeof key === "string")
  );
  return existingAttachments.filter((attachment) => requestedKeys.has(attachment.path || attachment.url));
}

export async function uploadNoticeAttachments(userId, files) {
  const validatedFiles = files.map((file) => {
    const name = file.name.replace(/[\u0000-\u001f\u007f]/g, "").split(/[\\/]/).pop().trim().slice(0, 180);
    const extension = name.split(".").pop().toLowerCase();
    const mimeType = MIME_TYPES_BY_EXTENSION[extension];
    if (!name || !mimeType) {
      throw new NoticeAttachmentError(`Unsupported attachment type: ${file.name || "unnamed file"}.`);
    }
    if (file.size <= 0) {
      throw new NoticeAttachmentError(`${name} is empty.`);
    }
    if (file.size > MAX_NOTICE_ATTACHMENT_BYTES) {
      throw new NoticeAttachmentError(`${name} exceeds the 10 MB per-file limit.`);
    }
    return { file, name, extension, mimeType };
  });

  const uploaded = [];
  for (const { file, name, extension, mimeType } of validatedFiles) {
    const path = `${userId}/${randomUUID()}.${extension}`;
    try {
      const { error } = await supabaseAdmin.storage
        .from(NOTICE_ATTACHMENTS_BUCKET)
        .upload(path, Buffer.from(await file.arrayBuffer()), {
          contentType: mimeType,
          cacheControl: "3600",
          upsert: false,
        });
      if (error) throw new Error(error.message);

      const { data } = supabaseAdmin.storage.from(NOTICE_ATTACHMENTS_BUCKET).getPublicUrl(path);
      uploaded.push({ name, url: data.publicUrl, path, mimeType, size: file.size });
    } catch (uploadError) {
      try {
        await removeNoticeAttachments(uploaded);
      } catch (cleanupError) {
        throw new NoticeAttachmentError(
          `Unable to upload ${name}: ${uploadError.message}. Uploaded files could not be cleaned up: ${cleanupError.message}`,
          502
        );
      }
      throw new NoticeAttachmentError(`Unable to upload ${name}: ${uploadError.message}`, 502);
    }
  }
  return uploaded;
}

export async function removeNoticeAttachments(attachments) {
  const paths = [...new Set(
    (attachments || [])
      .map((attachment) => attachment?.path)
      .filter((path) => typeof path === "string" && path && !path.includes("..") && !path.startsWith("/"))
  )];
  if (!paths.length) return;

  const { error } = await supabaseAdmin.storage.from(NOTICE_ATTACHMENTS_BUCKET).remove(paths);
  if (error) {
    throw new NoticeAttachmentError(`Unable to remove stored attachments: ${error.message}`, 502);
  }
}

export function getLegacyImageUrl(attachments) {
  return attachments.find((attachment) => attachment.mimeType?.startsWith("image/"))?.url || null;
}
