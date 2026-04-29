import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

function validateDeviceKey(request) {
  const configured = process.env.IOT_DEVICE_KEY;
  if (!configured) return true; // Allow if not configured
  const providedKey = request.headers.get("x-device-key");
  if (!providedKey) return false; // Device key not provided
  return providedKey === configured;
}

export async function GET(request) {
  // First, try device key authentication (for IoT devices)
  if (request.headers.get("x-device-key")) {
    if (!validateDeviceKey(request)) {
      return NextResponse.json({ error: "Invalid device key" }, { status: 401 });
    }
  } else {
    // If no device key, check for user authentication
    const auth = await getAuthenticatedUser(request);
    if (auth.error) {
      // Neither device key nor user auth provided - return 401
      return NextResponse.json({ error: "Missing bearer token or device key" }, { status: 401 });
    }

    const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
    if (roleCheck.error) return roleCheck.error;
  }

  // Fetch and return device status
  const { data, error } = await supabaseAdmin
    .from("iot_device_status")
    .select("*")
    .order("last_seen_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ devices: data || [] });
}
