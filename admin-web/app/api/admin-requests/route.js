import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../lib/server/auth";
import { supabaseAdmin } from "../../../lib/server/supabase";

function isSuperadmin(user) {
  return Boolean(user?.email && process.env.SUPERADMIN_EMAIL && user.email.toLowerCase() === process.env.SUPERADMIN_EMAIL.toLowerCase());
}

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;
  if (!isSuperadmin(auth.user)) return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });

  const { data, error } = await supabaseAdmin
    .from("admin_approval_requests")
    .select("id,user_id,email,display_name,status,created_at,reviewed_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ requests: data || [] });
}
