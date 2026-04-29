import { headers } from "next/headers";

export const dynamic = "force-dynamic";

function getBaseUrl() {
  const requestHeaders = headers();
  const host = requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") || "https";
  return host ? `${protocol}://${host}` : "http://localhost:3000";
}

function pretty(value) {
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value, null, 2);
}

export default async function IotDebugPage() {
  const baseUrl = getBaseUrl();
  const deviceKey = process.env.IOT_DEVICE_KEY || "";
  const endpointUrl = `${baseUrl}/api/iot/status`;

  let statusCode = 0;
  let payload = null;
  let rawText = "";

  try {
    const response = await fetch(endpointUrl, {
      method: "GET",
      headers: deviceKey ? { "x-device-key": deviceKey } : {},
      cache: "no-store",
    });

    statusCode = response.status;
    rawText = await response.text();

    try {
      payload = JSON.parse(rawText);
    } catch {
      payload = rawText;
    }
  } catch (error) {
    payload = {
      error: error?.message || "Failed to fetch IoT status",
    };
  }

  const payloadText = pretty(payload);

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-cyan-50 to-slate-100 px-6 py-10 text-slate-900">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <section className="rounded-3xl border border-slate-200 bg-white/90 p-6 shadow-[0_24px_80px_-32px_rgba(15,23,42,0.35)] backdrop-blur">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-700">
                IoT Browser Check
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 md:text-4xl">
                Live status response from production
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
                This page fetches <span className="font-mono text-slate-800">/api/iot/status</span> on the server with the
                configured device key, then renders the response here so you can verify the deployed app in a browser.
              </p>
            </div>
            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div>
                <span className="block text-slate-500">Endpoint</span>
                <span className="font-mono text-slate-900">{endpointUrl}</span>
              </div>
              <div>
                <span className="block text-slate-500">Device key</span>
                <span className="font-mono text-slate-900">
                  {deviceKey ? "configured" : "missing"}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">HTTP status</span>
                <span className="font-semibold text-slate-900">{statusCode || "n/a"}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-[0_24px_80px_-40px_rgba(15,23,42,0.55)]">
            <div className="border-b border-slate-800 px-5 py-4">
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-cyan-300">
                Response body
              </p>
            </div>
            <pre className="max-h-[70vh] overflow-auto p-5 font-mono text-sm leading-6 text-cyan-100 custom-scrollbar-board">
{payloadText}
            </pre>
          </div>

          <aside className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-slate-950">What this page proves</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                If the status JSON appears here, then your Vercel app, the API route, and Supabase are all wired correctly.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-950">Browser note</p>
              <p className="mt-2 leading-6">
                Opening <span className="font-mono">/api/iot/status</span> directly in the browser does not send the device key.
                This page does, server-side.
              </p>
            </div>

            <div className="rounded-2xl bg-cyan-50 p-4 text-sm text-cyan-950">
              <p className="font-semibold">If this still fails</p>
              <p className="mt-2 leading-6">
                The most likely causes are a missing Supabase migration, missing Vercel env vars, or an incorrect device key.
              </p>
            </div>

            <a
              href="/"
              className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Back to dashboard
            </a>
          </aside>
        </section>
      </div>
    </main>
  );
}
