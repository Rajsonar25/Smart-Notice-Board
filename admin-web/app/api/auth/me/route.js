import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  let { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id,role,display_name")
    .eq("id", auth.user.id)
    .single();

  if (error) {
    const defaultName = auth.user.email?.split("@")[0] || "Teacher";
    const upsertResult = await supabaseAdmin
      .from("profiles")
      .upsert({ id: auth.user.id, role: "teacher", display_name: defaultName })
      .select("id,role,display_name")
      .single();

    if (upsertResult.error) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    data = upsertResult.data;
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
