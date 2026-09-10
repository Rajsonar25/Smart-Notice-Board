import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../../lib/server/auth";
import { supabaseAdmin } from "../../../../lib/server/supabase";

function isSuperadmin(user) {
  return Boolean(user?.email && process.env.SUPERADMIN_EMAIL && user.email.toLowerCase() === process.env.SUPERADMIN_EMAIL.toLowerCase());
}

export async function POST(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) return auth.error;
  if (!isSuperadmin(auth.user)) return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });

  const { requestId, decision } = await request.json().catch(() => ({}));
  if (!requestId || !["approve", "reject"].includes(decision)) {
    return NextResponse.json({ error: "requestId and a valid decision are required" }, { status: 400 });
  }

  const { data: approvalRequest, error: requestError } = await supabaseAdmin
    .from("admin_approval_requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (requestError || !approvalRequest) return NextResponse.json({ error: "Approval request not found" }, { status: 404 });
  if (approvalRequest.status !== "pending") return NextResponse.json({ error: "This request has already been reviewed" }, { status: 409 });

  const status = decision === "approve" ? "approved" : "rejected";
  const reviewedAt = new Date().toISOString();
  const { error: updateError } = await supabaseAdmin
    .from("admin_approval_requests")
    .update({ status, reviewed_by: auth.user.id, reviewed_at: reviewedAt })
    .eq("id", requestId);

  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

  if (decision === "approve") {
    const { error: profileError } = await supabaseAdmin.from("profiles").upsert({
      id: approvalRequest.user_id,
      role: "admin",
      display_name: approvalRequest.display_name || approvalRequest.email,
    });
    if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });
  }

  return NextResponse.json({ status });
}
