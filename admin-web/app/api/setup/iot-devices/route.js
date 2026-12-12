import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireSuperadmin } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/;

export async function GET(request) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const { data: devices, error } = await supabaseAdmin
    .from("managed_iot_devices")
    .select("device_id,name,board_id,is_active,created_at,updated_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const deviceIds = (devices || []).map((device) => device.device_id);
  const { data: statuses, error: statusError } = deviceIds.length
    ? await supabaseAdmin
      .from("iot_device_status")
      .select("device_id,last_seen_at,last_fire_at,last_payload")
      .in("device_id", deviceIds)
    : { data: [], error: null };

  if (statusError) {
    return NextResponse.json({ error: statusError.message }, { status: 500 });
  }

  const statusById = new Map((statuses || []).map((status) => [status.device_id, status]));
  return NextResponse.json({
    devices: (devices || []).map((device) => ({
      ...device,
      ...(statusById.get(device.device_id) || {}),
    })),
  });
}

export async function POST(request) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const boardId = typeof body?.boardId === "string" ? body.boardId.trim().toLowerCase() : "";

  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    return NextResponse.json(
      { error: "Device ID must start with a letter or number and contain only letters, numbers, hyphens, or underscores." },
      { status: 400 }
    );
  }
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "Device name is required and must be 100 characters or fewer." }, { status: 400 });
  }

  if (boardId) {
    const { data: board, error: boardError } = await supabaseAdmin
      .from("boards")
      .select("board_id")
      .eq("board_id", boardId)
      .maybeSingle();
    if (boardError) {
      return NextResponse.json({ error: boardError.message }, { status: 500 });
    }
    if (!board) {
      return NextResponse.json({ error: "Select an existing screen or create one first." }, { status: 400 });
    }
  }

  const deviceKey = randomBytes(32).toString("base64url");
  const deviceKeyHash = createHash("sha256").update(deviceKey).digest("hex");
  const { data, error } = await supabaseAdmin
    .from("managed_iot_devices")
    .insert({
      device_id: deviceId,
      name,
      board_id: boardId || null,
      device_key_hash: deviceKeyHash,
    })
    .select("device_id,name,board_id,is_active,created_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "That device ID is already registered." }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ device: data, deviceKey }, { status: 201 });
}
