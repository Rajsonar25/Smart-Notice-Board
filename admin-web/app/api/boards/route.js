import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../lib/server/auth";
import { supabaseAdmin } from "../../../lib/server/supabase";

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { data, error } = await supabaseAdmin
    .from("boards")
    .select("*")
    .eq("is_deleted", false)
    .order("last_seen", { ascending: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ boards: data || [] });
}
