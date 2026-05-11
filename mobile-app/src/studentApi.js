import { supabase } from "./supabaseClient";

export async function fetchBoardsPublic() {
  const { data, error } = await supabase.from("boards").select("board_id,name").order("name", { ascending: true });
  if (error) {
    throw error;
  }
  return data || [];
}

export async function fetchStudentProfileByEmail(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const { data, error } = await supabase
    .from("student_profiles")
    .select("email,year,branch,mobile_number,push_token,last_login_at")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data || null;
}

export async function createStudentProfile({ email, year, branch, mobileNumber, pushToken }) {
  const normalizedEmail = email.trim().toLowerCase();
  const lastLoginAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("student_profiles")
    .insert({
      email: normalizedEmail,
      year,
      branch,
      mobile_number: mobileNumber,
      push_token: pushToken || null,
      last_login_at: lastLoginAt,
    })
    .select("email,year,branch,mobile_number,push_token,last_login_at")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function updateStudentLastLogin(email, pushToken = null) {
  const normalizedEmail = email.trim().toLowerCase();
  const lastLoginAt = new Date().toISOString();
  const updates = { last_login_at: lastLoginAt };
  if (pushToken) {
    updates.push_token = pushToken;
  }

  const { data, error } = await supabase
    .from("student_profiles")
    .update(updates)
    .eq("email", normalizedEmail)
    .select("email,year,branch,mobile_number,push_token,last_login_at")
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data || null;
}
