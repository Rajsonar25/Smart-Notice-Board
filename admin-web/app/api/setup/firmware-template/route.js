import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import { requireSuperadmin } from "../../../../lib/server/auth";

export async function GET(request) {
  const auth = await requireSuperadmin(request);
  if (auth.error) return auth.error;

  try {
    const templatePath = resolve(process.cwd(), "..", "arduino-esp32", "SmartNoticeBoardESP32.ino");
    const template = await readFile(templatePath, "utf8");
    return NextResponse.json({ template });
  } catch (error) {
    console.error("Unable to load the ESP32 firmware template:", error);
    return NextResponse.json({ error: "Unable to load the ESP32 firmware template." }, { status: 500 });
  }
}
