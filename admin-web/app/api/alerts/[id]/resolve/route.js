import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../../../lib/server/auth";
import { getActiveDisplayState } from "../../../../../lib/server/priority";
import { supabaseAdmin } from "../../../../../lib/server/supabase";

export async function POST(request, { params }) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { data, error } = await supabaseAdmin
    .from("alerts")
    .update({
      is_active: false,
      resolved_at: new Date().toISOString(),
      resolved_by: auth.user.id,
    })
    .eq("id", params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const state = await getActiveDisplayState();
  return NextResponse.json({ alert: data, state });
}
