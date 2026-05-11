import { supabaseAdmin } from "./supabase";

function isExpoPushToken(value) {
  return /^ExponentPushToken\[[^\]]+\]$/.test(String(value || "")) || /^ExpoPushToken\[[^\]]+\]$/.test(String(value || ""));
}

async function sendExpoPushBatch(messages) {
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(messages),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.errors?.[0]?.message || "Expo push request failed");
  }
  return data;
}

export async function broadcastEmergencyPush({ alertType, message, alertId }) {
  const { data, error } = await supabaseAdmin
    .from("student_profiles")
    .select("push_token")
    .not("push_token", "is", null);

  if (error) {
    return { attempted: 0, sent: 0, failed: 0, skipped: true, reason: error.message };
  }

  const tokens = Array.from(new Set((data || []).map((profile) => profile.push_token).filter(isExpoPushToken)));
  if (!tokens.length) {
    return { attempted: 0, sent: 0, failed: 0, skipped: true, reason: "No student push tokens registered." };
  }

  const title = alertType === "fire" ? "FIRE ALERT" : "EMERGENCY NOTICE";
  const messages = tokens.map((token) => ({
    to: token,
    sound: "default",
    priority: "high",
    title,
    body: message,
    data: { alertId, alertType },
  }));

  const results = [];
  for (let index = 0; index < messages.length; index += 100) {
    const chunk = messages.slice(index, index + 100);
    results.push(await sendExpoPushBatch(chunk));
  }

  await supabaseAdmin.from("notifications").insert({
    type: "emergency_push",
    message: `${title}: ${message}`,
    severity: "critical",
    payload: {
      alert_id: alertId,
      alert_type: alertType,
      attempted: tokens.length,
      expo_results: results,
    },
    delivered_channels: ["push"],
  });

  return {
    attempted: tokens.length,
    sent: tokens.length,
    failed: 0,
    skipped: false,
  };
}
