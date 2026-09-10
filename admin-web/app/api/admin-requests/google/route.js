import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";
import { sendEmail } from "../../../../lib/server/email";

const NON_ADMIN_MESSAGE = "this email is not registered for admin. contact the supervisor";

function getDisplayName(user) {
  return String(
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email ||
    "Google user"
  ).trim();
}

export async function POST(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;

  const user = auth.user;
  const email = String(user.email || "").trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "Google account email is missing" }, { status: 400 });

  const { data: existingRequest, error: lookupError } = await supabaseAdmin
    .from("admin_approval_requests")
    .select("id,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 });
  if (existingRequest?.status === "approved") return NextResponse.json({ approved: true });
  if (existingRequest?.status === "pending") {
    return NextResponse.json({ requested: true, alreadyRequested: true });
  }

  const displayName = getDisplayName(user);
  const { error: requestError } = await supabaseAdmin
    .from("admin_approval_requests")
    .upsert({
      user_id: user.id,
      email,
      display_name: displayName,
      status: "pending",
      reviewed_by: null,
      reviewed_at: null,
    }, { onConflict: "user_id" });

  if (requestError) return NextResponse.json({ error: requestError.message }, { status: 500 });

  try {
    await sendEmail({
      to: process.env.SUPERADMIN_EMAIL,
      subject: "Smart Notice Board Google admin approval requested",
      html: `<p>A Google user requested admin access.</p><p><strong>Name:</strong> ${displayName}<br><strong>Email:</strong> ${email}</p><p>Open the Smart Notice Board admin dashboard and use the Admin Requests tab to approve or reject this request.</p>`,
    });
  } catch (emailError) {
    return NextResponse.json({ error: `Request created, but approval email failed: ${emailError.message}` }, { status: 500 });
  }

  return NextResponse.json({ requested: true });
}
