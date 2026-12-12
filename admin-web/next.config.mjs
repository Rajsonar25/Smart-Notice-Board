import path from "node:path";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    outputFileTracingRoot: path.join(process.cwd(), ".."),
    outputFileTracingIncludes: {
      "/api/setup/firmware-template": ["../arduino-esp32/SmartNoticeBoardESP32.ino"],
    },
  },
};

export default nextConfig;
