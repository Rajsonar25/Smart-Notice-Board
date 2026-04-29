"use client";

import { useEffect, useMemo, useState } from "react";

const POLL_INTERVAL_MS = 1000;

function pretty(value) {
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value, null, 2);
}

function formatTime(value) {
  if (!value) {
    return "n/a";
  }

  return new Date(value).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function IotDebugPage() {
  const endpointUrl = "/api/iot/status-proxy";
  const [statusCode, setStatusCode] = useState(0);
  const [payload, setPayload] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  const payloadText = useMemo(() => pretty(payload), [payload]);

  async function loadStatus() {
    const controller = new AbortController();

    try {
      setIsRefreshing(true);
      setError("");

      const response = await fetch(endpointUrl, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });

      setStatusCode(response.status);

      const text = await response.text();
      let nextPayload;
      try {
        nextPayload = JSON.parse(text);
      } catch {
        nextPayload = text;
      }

      setPayload(nextPayload);
      setLastUpdatedAt(new Date().toISOString());

      if (!response.ok) {
        setError(nextPayload?.error || "Failed to fetch IoT status");
      }
    } catch (fetchError) {
      setError(fetchError?.message || "Failed to fetch IoT status");
      setPayload({ error: fetchError?.message || "Failed to fetch IoT status" });
    } finally {
      setIsRefreshing(false);
    }

    return () => controller.abort();
  }

  useEffect(() => {
    loadStatus();

    const timer = setInterval(() => {
      loadStatus();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, []);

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
                This page polls the server automatically, so the device status updates without a manual reload.
              </p>
            </div>

            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div>
                <span className="block text-slate-500">Endpoint</span>
                <span className="font-mono text-slate-900">{endpointUrl}</span>
              </div>
              <div>
                <span className="block text-slate-500">HTTP status</span>
                <span className="font-semibold text-slate-900">{statusCode || "n/a"}</span>
              </div>
              <div>
                <span className="block text-slate-500">Last updated</span>
                <span className="font-semibold text-slate-900">{formatTime(lastUpdatedAt)}</span>
              </div>
              <div>
                <span className="block text-slate-500">Refresh state</span>
                <span className="font-semibold text-slate-900">
                  {isRefreshing ? "Refreshing..." : "Idle"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={loadStatus}
              className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Refresh now
            </button>
            <span className="rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950">
              Auto-refresh every {POLL_INTERVAL_MS / 1000} seconds
            </span>
          </div>

          {error ? (
            <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          ) : null}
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
              <p className="font-semibold text-slate-950">Automatic updates</p>
              <p className="mt-2 leading-6">
                This page now polls continuously. When sensor data changes in the backend, the browser updates on its own.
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
