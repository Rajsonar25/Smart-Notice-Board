import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

const NON_ADMIN_MESSAGE = "this email is not registered for admin. contact the supervisor";

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  let { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id,role,display_name")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Profile lookup failed" }, { status: 500 });
  }

  if (!data || data.role !== "admin") {
    return NextResponse.json({ error: NON_ADMIN_MESSAGE }, { status: 403 });
  }

  return NextResponse.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      role: data.role,
      displayName: data.display_name,
      isSuperadmin: Boolean(process.env.SUPERADMIN_EMAIL && auth.user.email?.toLowerCase() === process.env.SUPERADMIN_EMAIL.toLowerCase()),
    },
  });
}
