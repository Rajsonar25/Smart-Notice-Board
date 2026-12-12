import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseAuth } from "./supabase";

function getBearerToken(header = "") {
  if (!header.startsWith("Bearer ")) {
    return null;
  }
  return header.slice(7);
}

export async function getAuthenticatedUser(request) {
  const token = getBearerToken(request.headers.get("authorization") || "");
  if (!token) {
    return { error: NextResponse.json({ error: "Missing bearer token" }, { status: 401 }) };
  }

  const { data, error } = await supabaseAuth.auth.getUser(token);
  if (error || !data?.user) {
    return { error: NextResponse.json({ error: "Invalid or expired token" }, { status: 401 }) };
  }

  return { user: data.user, token };
}

export async function requireRole(userId, allowedRoles = []) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  if (error || !data) {
    return { error: NextResponse.json({ error: "User profile not found" }, { status: 403 }) };
  }

  if (!allowedRoles.includes(data.role)) {
    return { error: NextResponse.json({ error: "Insufficient role permissions" }, { status: 403 }) };
  }

  return { role: data.role };
}

export async function requireSuperadmin(request) {
  const auth = await getAuthenticatedUser(request);
  if (auth.error) {
    return auth;
  }

  const configuredEmail = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
  if (!configuredEmail || auth.user.email?.toLowerCase() !== configuredEmail) {
    return { error: NextResponse.json({ error: "Superadmin access required" }, { status: 403 }) };
  }

  const roleCheck = await requireRole(auth.user.id, ["admin"]);
  if (roleCheck.error) {
    return roleCheck;
  }

  return auth;
}
