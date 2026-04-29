import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/server/supabase";

const FIRE_THRESHOLD = Number(process.env.IOT_FIRE_THRESHOLD || 1);

function validateDeviceKey(request) {
  const configured = process.env.IOT_DEVICE_KEY;
  if (!configured) return true; // Allow if not configured
  
  // Check multiple header case variations
  const deviceKey = request.headers.get("x-device-key") || 
                   request.headers.get("X-Device-Key") || 
                   request.headers.get("X-DEVICE-KEY") || "";
  
  return deviceKey === configured;
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { deviceId, sensorValue, timestamp, rawPayload } = body;

  if (!validateDeviceKey(request)) {
    return NextResponse.json({ error: "Invalid device key" }, { status: 401 });
  }

  const seenAt = timestamp || new Date().toISOString();
  const normalizedDeviceId = deviceId || "unknown-device";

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
