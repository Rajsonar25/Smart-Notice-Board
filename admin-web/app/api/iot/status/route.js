import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET(request) {
  // Get the device key from headers (case-insensitive)
  const deviceKeyHeader = request.headers.get("x-device-key") || 
                         request.headers.get("X-Device-Key") || 
                         request.headers.get("X-DEVICE-KEY") || "";

  const configuredDeviceKey = process.env.IOT_DEVICE_KEY || "";

  // If device key is configured and matches, allow IoT device access
  if (configuredDeviceKey && deviceKeyHeader === configuredDeviceKey) {
    const { data, error } = await supabaseAdmin
      .from("iot_device_status")
      .select("*")
      .order("last_seen_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({     curl.exe -i -H "x-device-key: smartnoticeboardkey" "https://smart-notice-board-kohl.vercel.app/api/iot/status"devices: data || [] });
  }

  // If device key doesn't match but was provided, reject
  if (deviceKeyHeader) {
    return NextResponse.json({ error: "Invalid device key" }, { status: 401 });
  }

  // Otherwise, require user authentication
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  // User authenticated, fetch device status
  const { data, error } = await supabaseAdmin
    .from("iot_device_status")
    .select("*")
    .order("last_seen_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ devices: data || [] });
}
