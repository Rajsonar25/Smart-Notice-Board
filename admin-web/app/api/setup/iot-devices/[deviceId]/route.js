import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireSuperadmin } from "../../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../../lib/server/supabase";

export async function PATCH(request, { params }) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  if (typeof body?.isActive !== "boolean") {
    return NextResponse.json({ error: "isActive must be true or false." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("managed_iot_devices")
    .update({ is_active: body.isActive, updated_at: new Date().toISOString() })
    .eq("device_id", params.deviceId)
    .select("device_id,name,board_id,is_active,updated_at")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Device not found." }, { status: 404 });
  return NextResponse.json({ device: data });
}

export async function POST(request, { params }) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const deviceKey = randomBytes(32).toString("base64url");
  const deviceKeyHash = createHash("sha256").update(deviceKey).digest("hex");
  const { data, error } = await supabaseAdmin
    .from("managed_iot_devices")
    .update({
      device_key_hash: deviceKeyHash,
      is_active: true,
      updated_at: new Date().toISOString(),
    })
    .eq("device_id", params.deviceId)
    .select("device_id,name,board_id,is_active,updated_at")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Device not found." }, { status: 404 });
  return NextResponse.json({ device: data, deviceKey });
}

export async function DELETE(request, { params }) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  const { data, error } = await supabaseAdmin
    .from("managed_iot_devices")
    .delete()
    .eq("device_id", params.deviceId)
    .select("device_id,name")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Device not found." }, { status: 404 });

  return NextResponse.json({
    deleted: true,
    device: data,
    historicalAlertsRetained: true,
  });
}
