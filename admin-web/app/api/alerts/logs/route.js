import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { data, error } = await supabaseAdmin
    .from("fire_logs")
    .select("*")
    .order("detected_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ logs: data || [] });
}
