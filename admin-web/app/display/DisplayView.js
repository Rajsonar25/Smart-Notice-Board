"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

const DEFAULT_BOARD_ID = "main-board";
const DEFAULT_YEAR = 2;
const VALID_YEARS = [2, 3, 4];

function getNoticeAttachments(notice) {
  if (Array.isArray(notice.attachments) && notice.attachments.length) return notice.attachments;
  return notice.image_url
    ? [{ name: "Existing image", url: notice.image_url, mimeType: "image/jpeg" }]
    : [];
}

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
  const [queryBoardId, setQueryBoardId] = useState("");
  const paramBoardId = typeof params?.boardId === "string" ? params.boardId : "";
  const rawYearParam = typeof params?.year === "string" ? params.year : "";
  const paramYear = parseYear(rawYearParam);
  const hasYearParam = rawYearParam.length > 0;
  const isInvalidYear = hasYearParam && paramYear === null;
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
  const [availableBoards, setAvailableBoards] = useState([]);
  const [isDisplayMenuOpen, setIsDisplayMenuOpen] = useState(false);
  const displayMenuRef = useRef(null);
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

  async function refreshAvailableBoards() {
    try {
      const response = await fetch("/api/boards/public", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Failed to load displays");
      setAvailableBoards(Array.isArray(payload.boards) ? payload.boards : []);
    } catch {
      setAvailableBoards([]);
    }
  }

  useEffect(() => {
    registerBoard();
    refreshState();
    refreshSensor();
    refreshAvailableBoards();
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
    }, 70);

    return () => clearInterval(timer);
  }, [yearFilteredNotices, isAutoScrollPaused]);

  useEffect(() => {
    return () => {
      if (manualPauseTimeoutRef.current) {
        clearTimeout(manualPauseTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isDisplayMenuOpen) return;

    function handleOutsideClick(event) {
      if (displayMenuRef.current && !displayMenuRef.current.contains(event.target)) {
        setIsDisplayMenuOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") setIsDisplayMenuOpen(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isDisplayMenuOpen]);

  useEffect(() => {
    refreshAvailableBoards();
    const boardListTimer = setInterval(refreshAvailableBoards, 10000);
    return () => clearInterval(boardListTimer);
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

  if (isInvalidYear) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-board-bg text-board-text">
        <div className="rounded-2xl border border-board-border bg-board-card px-6 py-4 text-center">
          <p className="text-lg font-semibold text-board-text">Enter the correct year</p>
          <p className="mt-2 text-sm text-board-muted">Allowed years: 2, 3, 4</p>
        </div>
      </div>
    );
  }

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
    <div className="display-board flex h-screen overflow-hidden text-board-text">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="display-masthead flex-shrink-0 px-5 py-2 md:px-10 md:py-3">
          <div className="display-masthead-grid mx-auto grid w-full max-w-[1600px] grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="display-board-identity min-w-0">
              <p className="display-kicker mb-1">Currently viewing</p>
              <p className="display-board-name truncate">Board {boardId}</p>
            </div>
            <div className="display-brand-lockup flex flex-col items-center justify-center">
              <img src="/college-logo-wide.png" alt="AISSMS Institute of Information Technology" className="display-logo max-h-10 w-48 object-contain md:max-h-11 md:w-60" />
              <div className="mt-3 flex items-center justify-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
              <span className="h-px w-8 bg-gray-300" />
              Smart Notice Board
              <span className="h-px w-8 bg-gray-300" />
            </div>
            </div>
            <div className="display-masthead-actions relative flex items-center justify-end gap-3" ref={displayMenuRef}>
              <span className={
                "display-status " +
                (isConnected
                  ? "display-status-live"
                  : "display-status-offline")
              }>
                {isConnected ? "LIVE" : "OFFLINE"}
              </span>
              <span className="display-clock font-mono text-base tabular-nums md:text-lg">{timeStr}</span>
              <button
                type="button"
                className="display-menu-button"
                aria-label="Open display menu"
                aria-expanded={isDisplayMenuOpen}
                aria-haspopup="menu"
                onClick={() => setIsDisplayMenuOpen((open) => !open)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              {isDisplayMenuOpen && (
                <div className="display-menu-dropdown" role="menu">
                  <div className="display-menu-section">
                    <p className="display-menu-heading">All displays</p>
                    {availableBoards.length ? (
                      availableBoards.map((board) => (
                        <Link
                          key={board.board_id}
                          href={`/y/${selectedYear}/${encodeURIComponent(board.board_id)}`}
                          className={`display-menu-item ${board.board_id === boardId ? "display-menu-item-active" : ""}`}
                          role="menuitem"
                          onClick={() => setIsDisplayMenuOpen(false)}
                        >
                          <span>{board.name || `Board ${board.board_id}`}</span>
                          <span
                            className={`display-menu-live-dot ${board.status === "online" ? "" : "display-menu-live-dot-offline"}`}
                            aria-label={board.status === "online" ? "Online" : "Offline"}
                          />
                        </Link>
                      ))
                    ) : (
                      <p className="display-menu-empty">No displays registered</p>
                    )}
                  </div>
                  <div className="display-menu-divider" />
                  <Link href="/" className="display-menu-admin" role="menuitem">
                    Admin login
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="display-toolbar flex-shrink-0 px-6 py-3 md:px-12">
          <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="display-highlight flex min-w-0 items-center gap-4 md:w-2/3">
              <span className="display-highlight-label">Notice</span>
              <div className="min-w-0 flex-1 overflow-hidden">
                {highlightNotices.length ? (
                  <p className="truncate text-sm font-semibold text-board-text md:text-base">
                    {highlightNotices[highlightIndex]?.title}
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-board-text md:text-base">
                    Important notices and near-deadline updates will appear here.
                  </p>
                )}
              </div>
              {highlightNotices[highlightIndex]?.sender_name ? (
                <span className="display-highlight-source ml-auto flex items-center gap-2 text-xs font-semibold text-board-muted">
                  <span className="h-5 w-px bg-current opacity-30" aria-hidden="true" />
                  <span>by {highlightNotices[highlightIndex].sender_name}</span>
                </span>
              ) : null}
            </div>
            <div className="display-context flex w-full items-center justify-between gap-4 md:w-auto md:justify-end">
              <p className="text-xs capitalize text-board-muted md:text-sm">{dateStr}</p>
              <div className="display-weather flex items-center gap-3 text-xs font-semibold text-board-text">
                <span><b>°C</b> {tempLabel.replace("°C", "")}</span>
                <span className="text-board-muted">/</span>
                <span><b>RH</b> {humidityLabel}</span>
              </div>
            </div>
          </div>
        </div>

        <main className="display-content relative flex-1 overflow-hidden px-6 pb-1 pt-0 md:px-12 md:pb-2 md:pt-0">
          <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col">
            {error ? (
              <div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
            ) : null}

            {yearFilteredNotices.length === 0 ? (
              <div className="display-empty flex h-full flex-col items-center justify-center text-board-muted">
                <p className="mb-4 text-5xl font-light">—</p>
                <p className="text-xl font-semibold">No notices for Year {selectedYear}</p>
                <p className="mt-2 text-sm">Check back later for announcements</p>
              </div>
            ) : (
              <div
                ref={scrollContainerRef}
                className="relative h-full overflow-y-auto custom-scrollbar custom-scrollbar-board"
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
                <div className="display-notice-list space-y-4 pb-1">
                  {scrollNotices.map((notice, idx) => {
                    const nowMs = clock.getTime();
                    const deadlineMs = notice.end_at ? new Date(notice.end_at).getTime() : null;
                    const isNearDeadline = deadlineMs ? deadlineMs - nowMs <= 24 * 60 * 60 * 1000 : false;

                    return (
                      <article
                        key={`${notice.id}-${idx}`}
                        className={`display-notice border p-6 md:p-8 ${
                          isNearDeadline ? "display-notice-urgent" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-6">
                          <div className="min-w-0 flex-1">
                            <div className="mb-3 flex items-start gap-3">
                              <span className="display-notice-index">{String(idx + 1).padStart(2, "0")}</span>
                              <h2 className="display-notice-heading text-2xl font-bold leading-snug text-board-text md:text-3xl">{notice.title}</h2>
                            </div>
                            {notice.content ? (
                              <p className="text-base leading-snug text-board-muted text-justify md:text-lg">
                                {notice.content}
                              </p>
                            ) : null}
                            {getNoticeAttachments(notice).map((attachment, attachmentIndex) => (
                              attachment.mimeType?.startsWith("image/") ? (
                                <a
                                  key={attachment.path || attachment.url || attachmentIndex}
                                  href={attachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Open image in full view"
                                >
                                  <img
                                    src={attachment.url}
                                    alt={attachment.name || notice.title}
                                    className="display-notice-image mt-3 w-full transition hover:opacity-90"
                                  />
                                </a>
                              ) : (
                                <a
                                  key={attachment.path || attachment.url || attachmentIndex}
                                  href={attachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={attachment.name}
                                  className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white/70 px-4 py-3 text-sm font-semibold text-board-text transition hover:bg-white"
                                >
                                  <span className="min-w-0 truncate">{attachment.name || "Open attachment"}</span>
                                  <span className="shrink-0 text-xs text-board-muted">Open / download</span>
                                </a>
                              )
                            ))}
                          </div>
                          <div className="display-notice-meta flex flex-col items-end gap-1 text-xs text-board-muted">
                            <span>{notice.sender_name || "College administration"}</span>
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
                              <span className="display-deadline px-2 py-0.5">
                                {formatDeadlineCountdown(notice.end_at, clock)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </main>

        <footer className="display-footer flex-shrink-0 px-6 py-3 md:px-12">
          <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2 text-xs text-board-muted">
            <nav className="display-year-switcher flex items-center gap-1.5" aria-label="Switch notice board year">
              <span className="display-year-label mr-1">Year</span>
              {VALID_YEARS.map((year) => (
                <Link
                  key={year}
                  href={`/y/${year}/${encodeURIComponent(boardId)}`}
                  className={`display-year-button ${selectedYear === year ? "display-year-button-active" : ""}`}
                >
                  {year}
                </Link>
              ))}
            </nav>
            <span>
              {yearFilteredNotices.length} active notice{yearFilteredNotices.length !== 1 ? "s" : ""} for Year {selectedYear}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
