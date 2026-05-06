"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

const DEFAULT_BOARD_ID = "main-board";
const DEFAULT_YEAR = 2;
const VALID_YEARS = [2, 3, 4];

function parseYear(value) {
  const parsed = Number(value);
  return VALID_YEARS.includes(parsed) ? parsed : null;
}

function formatPublished(value) {
  if (!value) return "";
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return "Today, " + date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatAlertTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatDeadlineCountdown(endAt, now) {
  if (!endAt) return "";
  const diffMs = new Date(endAt).getTime() - now.getTime();
  if (diffMs <= 0) return "Deadline reached";

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m left`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s left`;
  }

  return `${minutes}m ${seconds}s left`;
}

export default function DisplayHomePage() {
  const params = useParams();
  const router = useRouter();
  const [queryBoardId, setQueryBoardId] = useState("");
  const paramBoardId = typeof params?.boardId === "string" ? params.boardId : "";
  const paramYear = parseYear(params?.year);
  const boardId = useMemo(() => {
    return (queryBoardId || paramBoardId || DEFAULT_BOARD_ID).trim() || DEFAULT_BOARD_ID;
  }, [queryBoardId, paramBoardId]);
  const [displayState, setDisplayState] = useState({ mode: "normal", alert: null, notices: [] });
  const [clock, setClock] = useState(() => new Date());
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState("");
  const [selectedYear, setSelectedYear] = useState(() => paramYear ?? DEFAULT_YEAR);
  const [sensorSnapshot, setSensorSnapshot] = useState({
    temperatureC: null,
    humidity: null,
    lastSeenAt: null,
    deviceId: null,
  });
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [isAutoScrollPaused, setIsAutoScrollPaused] = useState(false);
  const scrollContainerRef = useRef(null);
  const manualPauseTimeoutRef = useRef(null);

  function pauseAutoScroll(ms = 6000) {
    setIsAutoScrollPaused(true);
    if (manualPauseTimeoutRef.current) {
      clearTimeout(manualPauseTimeoutRef.current);
    }
    manualPauseTimeoutRef.current = setTimeout(() => {
      setIsAutoScrollPaused(false);
      manualPauseTimeoutRef.current = null;
    }, ms);
  }

  const visibleNotices = useMemo(() => {
    const now = clock.getTime();
    return (displayState.notices || []).filter((notice) => {
      if (notice.is_active === false) return false;
      const startMs = notice.start_at ? new Date(notice.start_at).getTime() : null;
      const endMs = notice.end_at ? new Date(notice.end_at).getTime() : null;
      if (startMs && now < startMs) return false;
      if (endMs && now > endMs) return false;
      return true;
    });
  }, [displayState.notices, clock]);

  const yearFilteredNotices = useMemo(() => {
    return visibleNotices.filter((notice) => {
      const years = notice.target_years || [2, 3, 4];
      return years.includes(selectedYear);
    });
  }, [selectedYear, visibleNotices]);

  const highlightNotices = useMemo(() => {
    return yearFilteredNotices.filter((notice) => notice.priority >= 2 || notice.end_at).slice(0, 5);
  }, [yearFilteredNotices]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const nextBoardId = new URLSearchParams(window.location.search).get("board") || "";
    setQueryBoardId(nextBoardId);
  }, []);

  useEffect(() => {
    if (paramYear !== null && paramYear !== selectedYear) {
      setSelectedYear(paramYear);
    }
  }, [paramYear, selectedYear]);

  function handleYearChange(year) {
    setSelectedYear(year);
    router.push(`/${year}/${boardId}`);
  }
  async function registerBoard() {
    try {
      await fetch("/api/boards/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId,
          name: `Display ${boardId}`,
          status: "online",
          metadata: { page: "display", selectedYear },
        }),
      });
    } catch {
      // ignore registration failures on client; refresh path handles connectivity state
    }
  }

  async function sendHeartbeat() {
    try {
      await fetch("/api/boards/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId,
          status: "online",
          metadata: { page: "display", selectedYear },
        }),
      });
    } catch {
      // ignore heartbeat errors in UI loop
    }
  }

  async function refreshState() {
    try {
      const response = await fetch(`/api/alerts/active?boardId=${encodeURIComponent(boardId)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Fetch failed");
      setDisplayState({ mode: payload.mode || "normal", alert: payload.alert || null, notices: payload.notices || [] });
      setIsConnected(true);
      setError("");
    } catch (err) {
      setIsConnected(false);
      setError(err.message || "Connection error");
    }
  }

  async function refreshSensor() {
    try {
      const response = await fetch("/api/iot/status-proxy", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Fetch failed");

      const devices = Array.isArray(payload.devices) ? payload.devices : [];
      if (!devices.length) {
        setSensorSnapshot({ temperatureC: null, humidity: null, lastSeenAt: null, deviceId: null });
        return;
      }

      const sorted = [...devices].sort((a, b) => {
        const aTime = a.last_seen_at ? new Date(a.last_seen_at).getTime() : 0;
        const bTime = b.last_seen_at ? new Date(b.last_seen_at).getTime() : 0;
        return bTime - aTime;
      });

      const latest = sorted[0] || {};
      const raw = latest.last_payload || {};
      const temp = Number(raw.temperatureC);
      const hum = Number(raw.humidity);

      setSensorSnapshot({
        temperatureC: Number.isFinite(temp) ? temp : null,
        humidity: Number.isFinite(hum) ? hum : null,
        lastSeenAt: latest.last_seen_at || null,
        deviceId: latest.device_id || null,
      });
    } catch {
      setSensorSnapshot({ temperatureC: null, humidity: null, lastSeenAt: null, deviceId: null });
    }
  }

  useEffect(() => {
    registerBoard();
    refreshState();
    refreshSensor();
    const clockTimer = setInterval(() => setClock(new Date()), 1000);
    const refreshTimer = setInterval(refreshState, 1000);
    const heartbeatTimer = setInterval(sendHeartbeat, 5000);
    const sensorTimer = setInterval(refreshSensor, 2000);

    return () => {
      clearInterval(clockTimer);
      clearInterval(refreshTimer);
      clearInterval(heartbeatTimer);
      clearInterval(sensorTimer);
    };
  }, [boardId]);

  useEffect(() => {
    sendHeartbeat();
  }, [selectedYear]);

  useEffect(() => {
    if (!highlightNotices.length) {
      setHighlightIndex(0);
      return;
    }

    const timer = setInterval(() => {
      setHighlightIndex((current) => (current + 1) % highlightNotices.length);
    }, 3500);

    return () => clearInterval(timer);
  }, [highlightNotices]);

  useEffect(() => {
    const element = scrollContainerRef.current;
    if (!element || yearFilteredNotices.length <= 1) {
      return;
    }

    const timer = setInterval(() => {
      if (!element) {
        return;
      }
      if (isAutoScrollPaused) {
        return;
      }

      const maxScroll = element.scrollHeight - element.clientHeight;
      if (maxScroll <= 0) {
        return;
      }

      const nextTop = element.scrollTop + 1;
      element.scrollTop = nextTop >= maxScroll ? 0 : nextTop;
    }, 90);

    return () => clearInterval(timer);
  }, [yearFilteredNotices, isAutoScrollPaused]);

  useEffect(() => {
    return () => {
      if (manualPauseTimeoutRef.current) {
        clearTimeout(manualPauseTimeoutRef.current);
      }
    };
  }, []);

  const timeStr = clock.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const dateStr = clock.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const tempLabel = Number.isFinite(sensorSnapshot.temperatureC)
    ? `${sensorSnapshot.temperatureC.toFixed(1)}°C`
    : "--°C";
  const humidityLabel = Number.isFinite(sensorSnapshot.humidity)
    ? `${sensorSnapshot.humidity.toFixed(1)}%`
    : "--%";

  const fireAlertMessage = String(displayState.alert?.message || "");
  const isSmokeEmergency = displayState.mode === "fire" && fireAlertMessage.toLowerCase().includes("smoke emergency");
  const emergencyHeading = isSmokeEmergency ? "SMOKE ALERT" : "FIRE ALERT";
  const emergencyIcon = isSmokeEmergency ? "💨" : "🔥";

  if (displayState.mode === "fire") {
    return (
      <div className="fire-strobe flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <div className="mb-6 text-8xl md:text-9xl">{emergencyIcon}</div>
        <h1 className="text-5xl font-black tracking-[0.2em] text-red-50 drop-shadow-2xl md:text-8xl">{emergencyHeading}</h1>
        <div className="mt-5 h-2 w-64 rounded-full bg-yellow-300/80" />
        <p className="mt-6 max-w-3xl text-xl font-semibold text-yellow-50 md:text-3xl">
          {displayState.alert?.message || "EVACUATE IMMEDIATELY — Follow emergency exit procedures"}
        </p>
        <p className="mt-6 rounded-full border border-yellow-300/45 bg-red-950/55 px-5 py-2 text-sm text-yellow-100 backdrop-blur-sm">
          Alert triggered at {displayState.alert?.created_at ? formatAlertTime(displayState.alert.created_at) : "—"}
        </p>
        <div className="mt-10 rounded-full border border-orange-200/40 bg-orange-200/10 px-4 py-1.5 font-mono text-base text-orange-100/95 tabular-nums">{timeStr}</div>
      </div>
    );
  }

  if (displayState.mode === "manual") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-orange-950 via-orange-800 to-amber-700 p-6 text-center">
        <div className="mb-6 text-7xl md:text-8xl">⚠️</div>
        <h1 className="text-4xl font-black tracking-[0.16em] text-yellow-50 md:text-7xl">EMERGENCY NOTICE</h1>
        <div className="mt-5 h-2 w-52 rounded-full bg-yellow-300/80" />
        <p className="mt-6 max-w-3xl text-xl font-semibold text-yellow-100 md:text-2xl">
          {displayState.alert?.message || "Please wait for further instructions from authorities."}
        </p>
        <p className="mt-6 rounded-full border border-yellow-200/40 bg-orange-950/35 px-5 py-2 text-sm text-yellow-100 backdrop-blur-sm">
          Issued at {displayState.alert?.created_at ? formatAlertTime(displayState.alert.created_at) : "—"}
        </p>
        <div className="mt-10 rounded-full border border-orange-100/30 bg-yellow-200/10 px-4 py-1.5 font-mono text-base text-yellow-100 tabular-nums">{timeStr}</div>
      </div>
    );
  }

  const scrollNotices = yearFilteredNotices;

  return (
    <div className="flex h-screen overflow-hidden bg-board-bg text-board-text">
      <aside className="hidden w-72 flex-shrink-0 border-r border-board-border bg-board-surface p-4 lg:flex lg:flex-col">
        <div className="mb-5 rounded-xl border border-board-border bg-board-card p-4">
          <p className="text-xs uppercase tracking-widest text-board-muted">Display Control</p>
          <p className="mt-2 text-lg font-bold text-board-text">Student Year</p>
          <p className="mt-1 text-xs text-board-muted">Board: {boardId}</p>
          <div className="mt-3 space-y-2">
            {[2, 3, 4].map((year) => (
              <button
                key={year}
                type="button"
                onClick={() => handleYearChange(year)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm font-semibold transition ${
                  selectedYear === year
                    ? "border-board-accent bg-board-accent/20 text-board-accent"
                    : "border-board-border bg-board-surface text-board-muted hover:text-board-text"
                }`}
              >
                {year} Year Notices
              </button>
            ))}
          </div>
        </div>

          <div className="rounded-xl border border-board-border bg-board-card p-4">
            <p className="text-xs uppercase tracking-widest text-board-muted">Navigation</p>
            <Link
              href="/"
              className="mt-3 block w-full rounded-lg border border-board-border bg-board-surface px-3 py-2 text-center text-sm font-semibold text-board-muted hover:text-board-text"
            >
              Go to Admin Login
            </Link>
          </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex-shrink-0 border-b border-board-border bg-board-surface px-6 py-3 md:px-10">
          <div className="mx-auto flex max-w-screen-xl items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-board-accent text-xl">📢</div>
              <div className="leading-tight">
                <p className="text-base font-extrabold tracking-widest text-board-text md:text-lg">SMART NOTICE BOARD</p>
                <p className="text-xs text-board-muted">Real-time Announcements</p>
              </div>
            </div>
            <span className="flex items-center gap-2">
              <span className={
                "rounded-full border px-3 py-1 text-xs font-bold tracking-wide " +
                (isConnected
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  : "border-slate-600/30 bg-slate-700/30 text-slate-500")
              }>
                {isConnected ? "● LIVE" : "○ OFFLINE"}
              </span>
              {/* Clock in top right, small */}
              <span className="ml-4 font-mono text-base font-semibold text-board-accent tabular-nums md:text-lg">{timeStr}</span>
            </span>
          </div>
        </header>

        <div className="flex-shrink-0 border-b border-board-border bg-board-card px-6 py-3 md:px-10">
          <div className="mx-auto flex max-w-screen-xl items-center gap-3 rounded-xl border border-board-accent/20 bg-board-accent/10 px-4 py-3 flash-banner">
            <span className="rounded-full bg-board-accent px-2 py-1 text-[10px] font-black uppercase tracking-[0.25em] text-slate-950">
              Highlight
            </span>
            <div className="min-w-0 flex-1 overflow-hidden">
              {highlightNotices.length ? (
                <p className="truncate text-sm font-semibold text-board-text md:text-base">
                  {highlightNotices[highlightIndex]?.title}
                  <span className="ml-2 font-normal text-board-muted">
                    {highlightNotices[highlightIndex]?.sender_name ? `by ${highlightNotices[highlightIndex].sender_name}` : ""}
                  </span>
                </p>
              ) : (
                <p className="text-sm font-semibold text-board-text md:text-base">
                  Important notices and near-deadline updates will appear here.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Remove clock from main area, keep date below header */}
        <div className="flex-shrink-0 border-b border-board-border bg-board-surface/70 px-6 py-2">
          <div className="flex items-center justify-end gap-4">
            <p className="mt-1 text-xs capitalize text-board-muted md:text-sm">{dateStr}</p>
            <div className="mt-1 flex items-center gap-2 rounded-full border border-board-border bg-board-surface px-3 py-1 text-xs font-semibold text-board-text">
              <span>🌡 {tempLabel}</span>
              <span className="text-board-muted">|</span>
              <span>💧 {humidityLabel}</span>
            </div>
          </div>
        </div>

        <main className="relative flex-1 overflow-hidden px-6 py-5 md:px-10">
          {error ? (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
          ) : null}

          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex gap-2 lg:hidden">
              {[2, 3, 4].map((year) => (
                <button
                  key={year}
                  type="button"
                  onClick={() => handleYearChange(year)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    selectedYear === year
                      ? "border-board-accent bg-board-accent/20 text-board-accent"
                      : "border-board-border bg-board-surface text-board-muted"
                  }`}
                >
                  {year}Y
                </button>
              ))}
            </div>
            <span className="text-xs font-semibold uppercase tracking-wide text-board-muted">Showing: Year {selectedYear}</span>
          </div>

          {yearFilteredNotices.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-board-muted">
              <p className="mb-4 text-6xl">📋</p>
              <p className="text-xl font-semibold">No notices for Year {selectedYear}</p>
              <p className="mt-2 text-sm">Check back later for announcements</p>
            </div>
          ) : (
            <div
              ref={scrollContainerRef}
              className="relative h-full overflow-y-auto pr-1 custom-scrollbar custom-scrollbar-board"
              onMouseEnter={() => {
                setIsAutoScrollPaused(true);
                if (manualPauseTimeoutRef.current) {
                  clearTimeout(manualPauseTimeoutRef.current);
                  manualPauseTimeoutRef.current = null;
                }
              }}
              onMouseLeave={() => setIsAutoScrollPaused(false)}
              onWheel={() => pauseAutoScroll()}
              onTouchStart={() => pauseAutoScroll(7000)}
              onTouchMove={() => pauseAutoScroll(7000)}
              onPointerDown={() => pauseAutoScroll(7000)}
            >
              {/* Removed gradient overlay for notice section */}
              <div className="space-y-6 pb-12">
                {scrollNotices.map((notice, idx) => {
                  const nowMs = clock.getTime();
                  const deadlineMs = notice.end_at ? new Date(notice.end_at).getTime() : null;
                  const isNearDeadline = deadlineMs ? deadlineMs - nowMs <= 24 * 60 * 60 * 1000 : false;

                  return (
                    <article
                      key={`${notice.id}-${idx}`}
                      className={`rounded-2xl border p-8 shadow-lg md:p-10 ${
                        isNearDeadline ? "border-cyan-300/60 bg-cyan-950/35 text-board-text" : "border-board-border bg-board-card"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="mb-2 flex items-center gap-2.5">
                            <span className="text-xl text-board-accent">📌</span>
                            <h2 className="text-2xl font-bold leading-snug text-board-text md:text-3xl">{notice.title}</h2>
                          </div>
                          {notice.content ? <p className="text-lg leading-relaxed text-board-muted md:text-xl">{notice.content}</p> : null}
                          {notice.notice_type === "image" && notice.image_url ? (
                            <a href={notice.image_url} target="_blank" rel="noreferrer" title="Open image in full view">
                              <img
                                src={notice.image_url}
                                alt={notice.title}
                                className="mt-4 max-h-96 w-full rounded-xl object-contain transition hover:opacity-90"
                              />
                            </a>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-6 border-t border-board-border/50 pt-4 text-xs text-board-muted">
                        <span className="mr-3">From: {notice.sender_name || "Teacher"}</span>
                        {notice.end_at ? (
                          <span>
                            Expires:{" "}
                            {new Date(notice.end_at).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        ) : (
                          <span>Posted: {formatPublished(notice.created_at)}</span>
                        )}
                        {isNearDeadline ? (
                          <span className="ml-3 rounded border border-cyan-300/50 bg-cyan-950/40 px-2 py-0.5 text-cyan-100">
                            {formatDeadlineCountdown(notice.end_at, clock)}
                          </span>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </main>

        <footer className="flex-shrink-0 border-t border-board-border bg-board-surface px-6 py-2.5">
          <div className="mx-auto flex max-w-screen-xl flex-wrap items-center justify-between gap-2 text-xs text-board-muted">
            <span>Priority: 🔥 Fire Alert › ⚠️ Emergency › 📋 Normal Notices</span>
            <span>
              {yearFilteredNotices.length} active notice{yearFilteredNotices.length !== 1 ? "s" : ""} for Year {selectedYear}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
