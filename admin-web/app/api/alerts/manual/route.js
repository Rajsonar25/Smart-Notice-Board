import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import { getActiveDisplayState } from "../../../../lib/server/priority";
import { broadcastEmergencyPush } from "../../../../lib/server/pushNotifications";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function POST(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const body = await request.json().catch(() => ({}));
  const { message } = body;

  const { data, error } = await supabaseAdmin
    .from("alerts")
    .insert({
      alert_type: "manual",
      message: message || "Manual emergency alert",
      is_active: true,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const push = await broadcastEmergencyPush({
    alertType: "manual",
    message: data.message,
    alertId: data.id,
  });
  const state = await getActiveDisplayState();
  return NextResponse.json({ alert: data, state, push }, { status: 201 });
}
