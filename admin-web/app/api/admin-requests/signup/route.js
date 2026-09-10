import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/server/supabase";
import { sendEmail } from "../../../../lib/server/email";

async function handleSignup(request) {
  const { email, password, displayName } = await request.json().catch(() => ({}));
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedName = String(displayName || "").trim() || null;

  if (!normalizedEmail || !password || password.length < 8) {
    return NextResponse.json({ error: "Email and a password of at least 8 characters are required" }, { status: 400 });
  }

  let user;
  const { data: usersData, error: usersError } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (usersError) {
    return NextResponse.json({ error: usersError.message }, { status: 500 });
  }

  const existingUser = usersData?.users?.find((candidate) => candidate.email?.toLowerCase() === normalizedEmail);

  if (existingUser) {
    user = existingUser;
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (existingProfile?.role === "admin") {
      return NextResponse.json({ error: "This email is already an approved admin" }, { status: 409 });
    }
  } else {
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
    });

    if (createError) return NextResponse.json({ error: createError.message }, { status: 400 });
    user = created.user;
  }

  const { data: existingRequest, error: existingRequestError } = await supabaseAdmin
    .from("admin_approval_requests")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingRequestError) {
    return NextResponse.json({ error: existingRequestError.message }, { status: 500 });
  }

  if (existingRequest?.status === "approved") {
    return NextResponse.json({ error: "This email is already an approved admin" }, { status: 409 });
  }

  const { data: approvalRequest, error: requestError } = await supabaseAdmin.from("admin_approval_requests").upsert({
    user_id: user.id,
    email: normalizedEmail,
    display_name: normalizedName,
    status: "pending",
    reviewed_by: null,
    reviewed_at: null,
  }, { onConflict: "user_id" }).select("status").single();

  if (requestError) {
    if (!existingUser) {
      await supabaseAdmin.auth.admin.deleteUser(user.id);
    }
    return NextResponse.json({ error: requestError.message }, { status: 500 });
  }

  if (approvalRequest.status !== "pending") {
    return NextResponse.json({ error: "This request has already been reviewed" }, { status: 409 });
  }

  try {
    await sendEmail({
      to: process.env.SUPERADMIN_EMAIL,
      subject: "Smart Notice Board admin approval requested",
      html: `<p>A new admin access request is waiting for your review.</p><p><strong>Name:</strong> ${normalizedName || "Not provided"}<br><strong>Email:</strong> ${normalizedEmail}</p><p>Open the Smart Notice Board admin dashboard and use the Admin Requests tab to approve or reject this request.</p>`,
    });
  } catch (emailError) {
    return NextResponse.json({ error: `Request created, but approval email failed: ${emailError.message}` }, { status: 500 });
  }

  return NextResponse.json({ requested: true });
}

export async function POST(request) {
  try {
    return await handleSignup(request);
  } catch (error) {
    console.error("Admin approval signup failed:", error);
    return NextResponse.json(
      { error: error?.message || "Unexpected server error while creating approval request" },
      { status: 500 }
    );
  }
}
