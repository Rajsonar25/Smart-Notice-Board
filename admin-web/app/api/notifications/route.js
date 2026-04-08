import { NextResponse } from "next/server";
import { getAuthenticatedUser, requireRole } from "../../../lib/server/auth";
import { supabaseAdmin } from "../../../lib/server/supabase";

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const roleCheck = await requireRole(auth.user.id, ["admin", "teacher"]);
  if (roleCheck.error) return roleCheck.error;

  const { searchParams } = new URL(request.url);
  const limitValue = Number(searchParams.get("limit") || 20);
  const limit = Number.isFinite(limitValue) ? Math.min(Math.max(limitValue, 1), 100) : 20;

  const { data, error } = await supabaseAdmin
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ notifications: data || [] });
}
