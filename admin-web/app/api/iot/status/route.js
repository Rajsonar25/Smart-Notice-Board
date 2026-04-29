import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

function validateDeviceKey(request) {
  const configured = process.env.IOT_DEVICE_KEY;
  if (!configured) return true;
  return request.headers.get("x-device-key") === configured;
}

export async function GET(request) {
  // Allow IoT devices to check status with device key
  if (validateDeviceKey(request)) {
    const { data, error } = await supabaseAdmin
      .from("iot_device_status")
      .select("*")
      .order("last_seen_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ devices: data || [] });
  }

  // Otherwise require user authentication
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { data, error } = await supabaseAdmin
    .from("iot_device_status")
    .select("*")
    .order("last_seen_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ devices: data || [] });
}
