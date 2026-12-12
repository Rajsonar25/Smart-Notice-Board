import { NextResponse } from "next/server";
import { isAuthorizedIotDevice } from "../../../../lib/server/iot-auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

const FIRE_THRESHOLD = Number(process.env.IOT_FIRE_THRESHOLD || 1);

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { deviceId, sensorValue, timestamp, rawPayload } = body;
  const normalizedDeviceId = typeof deviceId === "string" ? deviceId.trim() : "";

  if (!normalizedDeviceId) {
    return NextResponse.json({ error: "deviceId is required" }, { status: 400 });
  }

  let authorized;
  try {
    authorized = await isAuthorizedIotDevice(request, normalizedDeviceId);
  } catch {
    return NextResponse.json({ error: "Unable to validate device key." }, { status: 500 });
  }
  if (!authorized) {
    return NextResponse.json({ error: "Invalid device key" }, { status: 401 });
  }

  const seenAt = timestamp || new Date().toISOString();

  await supabaseAdmin.from("iot_device_status").upsert(
    {
      device_id: normalizedDeviceId,
      last_sensor_value: sensorValue ?? null,
      last_seen_at: seenAt,
      last_payload: rawPayload || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "device_id" }
  );

  const numericSensorValue = Number(sensorValue);
  const isSafeReading = Number.isFinite(numericSensorValue) && numericSensorValue < FIRE_THRESHOLD;

  if (isSafeReading) {
    await supabaseAdmin
      .from("alerts")
      .update({
        is_active: false,
        resolved_at: seenAt,
      })
      .eq("alert_type", "fire")
      .eq("is_active", true)
      .eq("source_device_id", normalizedDeviceId);
  }

  return NextResponse.json({
    accepted: true,
    deviceId: normalizedDeviceId,
    sensorValue: sensorValue ?? null,
    timestamp: seenAt,
  });
}
