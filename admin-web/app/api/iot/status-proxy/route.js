import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/server/supabase";

export async function GET() {
  // Server-side proxy: returns iot_device_status rows using server's service role
  try {
    const { data, error } = await supabaseAdmin
      .from("iot_device_status")
      .select("*")
      .order("last_seen_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ devices: data || [] });
  } catch (err) {
    return NextResponse.json({ error: err?.message || "Unknown error" }, { status: 500 });
  }
}
