import { createHash, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "./supabase";

function getDeviceKey(request) {
  return request.headers.get("x-device-key") || "";
}

function matchesKey(expected, provided) {
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

function matchesLegacyKey(providedKey) {
  const sharedKey = process.env.IOT_DEVICE_KEY;
  return Boolean(sharedKey && matchesKey(sharedKey, providedKey));
}

export async function isAuthorizedIotDevice(request, deviceId) {
  const providedKey = getDeviceKey(request);
  if (!providedKey || !deviceId) {
    return false;
  }

  const { data, error } = await supabaseAdmin
    .from("managed_iot_devices")
    .select("device_key_hash,is_active")
    .eq("device_id", deviceId)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return matchesLegacyKey(providedKey);
    }
    throw new Error(`Unable to validate IoT device credentials: ${error.message}`);
  }

  if (data) {
    if (!data.is_active || !data.device_key_hash) {
      return false;
    }

    const providedHash = createHash("sha256").update(providedKey).digest("hex");
    return matchesKey(data.device_key_hash, providedHash);
  }

  return matchesLegacyKey(providedKey);
}
