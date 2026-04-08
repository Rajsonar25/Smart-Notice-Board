import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id,role,display_name")
    .eq("id", auth.user.id)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Access denied. This account is not authorized for admin login." },
      { status: 403 }
    );
  }

  if (data.role !== "admin") {
    return NextResponse.json(
      { error: "Access denied. Admin access required." },
      { status: 403 }
    );
  }

  return NextResponse.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      role: data.role,
      displayName: data.display_name,
    },
  });
}
