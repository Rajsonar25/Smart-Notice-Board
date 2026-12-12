import { NextResponse } from "next/server";
import { getActiveDisplayState } from "../../../../lib/server/priority";
import { isAuthorizedIotDevice } from "../../../../lib/server/iot-auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { deviceId, sensorValue, rawPayload } = body;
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

  const emergencyLabel =
    typeof rawPayload?.emergencyLabel === "string" && rawPayload.emergencyLabel.trim()
      ? rawPayload.emergencyLabel.trim()
      : "FIRE EMERGENCY";
  const alertMessage = `${emergencyLabel} on device ${normalizedDeviceId}`;

  const { data: fireLog, error: fireLogError } = await supabaseAdmin
    .from("fire_logs")
    .insert({
      device_id: normalizedDeviceId,
      sensor_value: sensorValue ?? null,
      status: "detected",
      raw_payload: rawPayload || null,
    })
    .select("*")
    .single();

  if (fireLogError) {
    return NextResponse.json({ error: fireLogError.message }, { status: 400 });
  }

  const { data: existingAlert } = await supabaseAdmin
    .from("alerts")
    .select("*")
    .eq("alert_type", "fire")
    .eq("is_active", true)
    .eq("source_device_id", normalizedDeviceId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let fireAlert = existingAlert;

  if (!fireAlert) {
    const { data: insertedAlert, error: alertError } = await supabaseAdmin
      .from("alerts")
      .insert({
        alert_type: "fire",
        message: alertMessage,
        is_active: true,
        source_device_id: normalizedDeviceId,
      })
      .select("*")
      .single();

    if (alertError) {
      return NextResponse.json({ error: alertError.message }, { status: 400 });
    }

    fireAlert = insertedAlert;
  } else if (fireAlert.message !== alertMessage) {
    const { data: updatedAlert, error: updateAlertError } = await supabaseAdmin
      .from("alerts")
      .update({
        message: alertMessage,
      })
      .eq("id", fireAlert.id)
      .select("*")
      .single();

    if (updateAlertError) {
      return NextResponse.json({ error: updateAlertError.message }, { status: 400 });
    }

    if (updatedAlert) {
      fireAlert = updatedAlert;
    }
  }

  await supabaseAdmin.from("iot_device_status").upsert(
    {
      device_id: normalizedDeviceId,
      last_sensor_value: sensorValue ?? null,
      last_seen_at: new Date().toISOString(),
      last_fire_at: new Date().toISOString(),
      last_payload: rawPayload || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "device_id" }
  );

  const state = await getActiveDisplayState();
  return NextResponse.json({ fireLog, fireAlert, state }, { status: 201 });
}
