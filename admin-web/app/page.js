"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabaseClient";

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "";
const NON_ADMIN_MESSAGE = "this email is not registered for admin. contact the supervisor";
const MAX_NOTICE_ATTACHMENTS = 10;
const MAX_NOTICE_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_EXTENSION = /\.(jpe?g|png|gif|webp|pdf|docx?|pptx?|xlsx?|txt|csv|rtf|md|odt|ods|odp)$/i;
const NOTICE_ATTACHMENT_ACCEPT = ".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.rtf,.md,.odt,.ods,.odp";

function getNoticeAttachments(notice) {
  if (Array.isArray(notice.attachments) && notice.attachments.length) return notice.attachments;
  return notice.image_url
    ? [{ name: "Existing image", url: notice.image_url, path: null, mimeType: "image/jpeg", size: 0 }]
    : [];
}

function cppString(value) {
  return `"${String(value)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t")}"`;
}

function populateFirmwareTemplate(template, settings) {
  let sketch = template;
  for (const [name, value] of Object.entries(settings)) {
    const placeholder = `"__${name}__"`;
    if (!sketch.includes(placeholder)) {
      throw new Error(`The firmware template is missing the ${name} placeholder.`);
    }
    sketch = sketch.replace(placeholder, cppString(value));
  }
  return sketch;
}

function getWifiValidationError(ssid, password) {
  const ssidBytes = new TextEncoder().encode(ssid).length;
  const passwordBytes = new TextEncoder().encode(password).length;
  if (!ssid || ssidBytes > 32) return "Wi-Fi name is required and must be 32 bytes or fewer.";
  if (passwordBytes > 63 || (password && passwordBytes < 8)) {
    return "Wi-Fi password must be empty for an open network or between 8 and 63 bytes.";
  }
  if (/[\u0000-\u001f\u007f]/.test(ssid) || /[\u0000-\u001f\u007f]/.test(password)) {
    return "Wi-Fi name and password cannot contain control characters.";
  }
  return "";
}

// ── helpers ─────────────────────────────────────────────────────
function toIsoOrNull(value) {
  return value ? new Date(value).toISOString() : null;
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getRelativeTime(timestamp) {
  if (!timestamp) return "";
  const now = new Date();
  const past = new Date(timestamp);
  const diffMs = now - past;
  const diffMins = Math.floor(diffMs / 60000);
  
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
  return formatDate(timestamp);
}

function getNoticeStatus(notice) {
  const now = Date.now();
  if (!notice.is_active) return "inactive";
  const startMs = notice.start_at ? new Date(notice.start_at).getTime() : null;
  const endMs = notice.end_at ? new Date(notice.end_at).getTime() : null;
  if (endMs && now > endMs) return "expired";
  if (startMs && now < startMs) return "scheduled";
  return "active";
}

const STATUS_STYLES = {
  active: "bg-white text-black border border-gray-300",
  scheduled: "bg-white text-black border border-gray-300",
  expired: "bg-white text-black border border-gray-300",
  inactive: "bg-white text-black border border-gray-300",
};

const PRIORITY_STYLES = {
  3: { label: "High", bg: "bg-white text-black border border-gray-300" },
  2: { label: "Medium", bg: "bg-white text-black border border-gray-300" },
  1: { label: "Low", bg: "bg-white text-black border border-gray-300" },
};

// ── inline SVG icons ─────────────────────────────────────────────
function BellIcon({ className }) {
  return (
    <svg className={className || "h-5 w-5"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  );
}

function FileIcon({ className }) {
  return (
    <svg className={className || "h-5 w-5"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
}

function FireIcon({ className }) {
  return (
    <svg className={className || "h-5 w-5"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.586 7.273 19.837 9.525 20 13.5 17.657 18.657zM9.879 16.121A3 3 0 1012.015 11L11 14H9l-.879 2.121z" />
    </svg>
  );
}

function MonitorIcon({ className }) {
  return (
    <svg className={className || "h-5 w-5"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 17H7a2 2 0 01-2-2V5a2 2 0 012-2h10a2 2 0 012 2v10a2 2 0 01-2 2h-2m-6 0v2m6-2v2m-6 0h6" />
    </svg>
  );
}

function CheckIcon({ className }) {
  return (
    <svg className={className || "h-4 w-4"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function RefreshIcon({ className }) {
  return (
    <svg className={className || "h-4 w-4"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  );
}

function XIcon({ className }) {
  return (
    <svg className={className || "h-4 w-4"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

// ── main component ───────────────────────────────────────────────
export default function HomePage() {
  const [successMsg, setSuccessMsg] = useState("");
  const [errorToast, setErrorToast] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestEmail, setRequestEmail] = useState("");
  const [requestPassword, setRequestPassword] = useState("");
  const [requestLoading, setRequestLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [accessToken, setAccessToken] = useState("");
  const [notices, setNotices] = useState([]);
  const [boards, setBoards] = useState([]);
  const [managedDevices, setManagedDevices] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activeAlert, setActiveAlert] = useState(null);
  const [alertMode, setAlertMode] = useState("normal");
  const [iotDevices, setIotDevices] = useState([]);
  const [alertMessage, setAlertMessage] = useState("");
  const [alertLoading, setAlertLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("notices");
  const [adminRequests, setAdminRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [setupSaving, setSetupSaving] = useState(false);
  const [deletingDeviceId, setDeletingDeviceId] = useState("");
  const [setupDeviceKey, setSetupDeviceKey] = useState(null);
  const [firmwareTemplate, setFirmwareTemplate] = useState("");
  const [wifiEditorDeviceId, setWifiEditorDeviceId] = useState("");
  const [wifiEditorForm, setWifiEditorForm] = useState({ ssid: "", password: "" });
  const [editingBoardId, setEditingBoardId] = useState("");
  const [boardEditForm, setBoardEditForm] = useState({ name: "", location: "" });
  const [screenSetupForm, setScreenSetupForm] = useState({ boardId: "", name: "", location: "" });
  const [deviceSetupForm, setDeviceSetupForm] = useState({ deviceId: "", name: "", boardId: "", wifiSsid: "", wifiPassword: "" });
  const [editingId, setEditingId] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [form, setForm] = useState({
    title: "",
    content: "",
    attachments: [],
    targetYears: [2, 3, 4],
    targetBoards: [],
    priority: 2,
    startAt: "",
    endAt: "",
  });
  const [refreshing, setRefreshing] = useState({
    notices: false,
    boards: false,
    iot: false,
    notifications: false
  });
  const [emergencyFilters, setEmergencyFilters] = useState({
    iotStates: ["online", "offline"],
    boardStates: ["online", "offline"],
    notificationTypes: [],
  });

  async function handleClearAllNotices() {
    if (!window.confirm("Are you sure you want to delete ALL notices? This action cannot be undone.")) {
      return;
    }
    setError("");
    try {
      await callApi("/api/notices", "DELETE");
      await loadNotices(accessToken);
      showSuccess("All notices deleted.");
    } catch (deleteError) {
      showError(deleteError.message || "Unable to delete all notices");
    }
  }
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    const total = notices.length;
    const active = notices.filter((n) => getNoticeStatus(n) === "active").length;
    const scheduled = notices.filter((n) => getNoticeStatus(n) === "scheduled").length;
    const expired = notices.filter((n) => getNoticeStatus(n) === "expired").length;
    return { total, active, scheduled, expired };
  }, [notices]);

  const notificationTypes = useMemo(() => {
    return Array.from(
      new Set(
        notifications
          .map((item) => item.type || item.event_type || "event")
          .filter(Boolean)
      )
    );
  }, [notifications]);

  const filteredIotDevices = useMemo(() => {
    return iotDevices.filter((device) => {
      const lastSeenMs = device.last_seen_at ? new Date(device.last_seen_at).getTime() : 0;
      const isOffline = !lastSeenMs || Date.now() - lastSeenMs > 60 * 1000;
      const status = isOffline ? "offline" : "online";
      return emergencyFilters.iotStates.includes(status);
    });
  }, [iotDevices, emergencyFilters.iotStates]);

  const filteredBoards = useMemo(() => {
    return boards.filter((board) => {
      const lastSeenMs = board.last_seen ? new Date(board.last_seen).getTime() : 0;
      const isOffline = !lastSeenMs || Date.now() - lastSeenMs > 60 * 1000;
      const status = isOffline ? "offline" : "online";
      return emergencyFilters.boardStates.includes(status);
    });
  }, [boards, emergencyFilters.boardStates]);

  const filteredNotifications = useMemo(() => {
    const activeTypes = emergencyFilters.notificationTypes;
    return notifications.filter((item) => {
      if (!activeTypes.length) {
        return true;
      }
      const itemType = item.type || item.event_type || "event";
      return activeTypes.includes(itemType);
    });
  }, [notifications, emergencyFilters.notificationTypes]);

  useEffect(() => {
    setEmergencyFilters((prev) => ({
      ...prev,
      notificationTypes: prev.notificationTypes.filter((type) => notificationTypes.includes(type)),
    }));
  }, [notificationTypes]);

  function showSuccess(msg) {
    setErrorToast("");
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 3500);
  }

  function showError(msg) {
    const message = msg || "Something went wrong";
    setError(message);
    setErrorToast(message);
    setSuccessMsg("");
    setTimeout(() => setErrorToast(""), 6000);
  }

  function renderToast() {
    if (!successMsg && !errorToast) {
      return null;
    }

    const isError = Boolean(errorToast);
    const message = errorToast || successMsg;
    return (
      <div className={`fixed bottom-6 right-6 z-[60] flex max-w-md items-start gap-3 rounded-xl px-5 py-3 text-sm font-medium text-white shadow-xl ${isError ? "bg-rose-600" : "bg-emerald-600"}`}>
        <span className="flex-1 break-words">{message}</span>
        <button type="button" onClick={() => (isError ? setErrorToast("") : setSuccessMsg(""))} className="flex-shrink-0 text-white/80 hover:text-white" aria-label="Dismiss notification">
          <XIcon className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const callApi = useCallback(
    async (path, method, body, token) => {
      const tok = token || accessToken;
      const m = method || "GET";
      const isFormData = body && typeof body.append === "function";
      const res = await fetch(`${backendUrl}${path}`, {
        method: m,
        headers: {
          ...(!isFormData ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${tok}`,
        },
        body: body ? isFormData ? body : JSON.stringify(body) : undefined,
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || "Request failed");
      return payload;
    },
    [accessToken]
  );

  const loadNotices = useCallback(
    async (token) => {
      setRefreshing(prev => ({ ...prev, notices: true }));
      try {
        const payload = await callApi("/api/notices", "GET", undefined, token);
        setNotices(payload.notices || []);
      } finally {
        setRefreshing(prev => ({ ...prev, notices: false }));
      }
    },
    [callApi]
  );

  const loadActiveAlert = useCallback(
    async (token) => {
      try {
        const payload = await callApi("/api/alerts/active", "GET", undefined, token);
        setAlertMode(payload.mode || "normal");
        setActiveAlert(payload.alert || null);
      } catch {
        // non-critical
      }
    },
    [callApi]
  );

  const loadIotStatus = useCallback(
    async (token) => {
      setRefreshing(prev => ({ ...prev, iot: true }));
      try {
        const payload = await callApi("/api/iot/status", "GET", undefined, token);
        setIotDevices(payload.devices || []);
      } catch {
        setIotDevices([]);
      } finally {
        setRefreshing(prev => ({ ...prev, iot: false }));
      }
    },
    [callApi]
  );

  const loadBoards = useCallback(
    async (token) => {
      setRefreshing(prev => ({ ...prev, boards: true }));
      try {
        const payload = await callApi("/api/boards", "GET", undefined, token);
        setBoards(payload.boards || []);
      } catch {
        setBoards([]);
      } finally {
        setRefreshing(prev => ({ ...prev, boards: false }));
      }
    },
    [callApi]
  );

  const loadManagedDevices = useCallback(async (token) => {
    const payload = await callApi("/api/setup/iot-devices", "GET", undefined, token);
    setManagedDevices(payload.devices || []);
  }, [callApi]);

  const loadNotifications = useCallback(
    async (token) => {
      setRefreshing(prev => ({ ...prev, notifications: true }));
      try {
        const payload = await callApi("/api/notifications?limit=25", "GET", undefined, token);
        setNotifications(payload.notifications || []);
      } catch {
        setNotifications([]);
      } finally {
        setRefreshing(prev => ({ ...prev, notifications: false }));
      }
    },
    [callApi]
  );

  const loadAdminRequests = useCallback(
    async (token) => {
      setRequestsLoading(true);
      try {
        const payload = await callApi("/api/admin-requests", "GET", undefined, token);
        setAdminRequests(payload.requests || []);
      } finally {
        setRequestsLoading(false);
      }
    },
    [callApi]
  );

  function resetForm() {
    setForm({
      title: "",
      content: "",
      attachments: [],
      targetYears: [2, 3, 4],
      targetBoards: [],
      priority: 2,
      startAt: "",
      endAt: "",
    });
    setEditingId("");
    setSelectedFiles([]);
  }

  async function hydrateFromSession(session) {
    const token = session?.access_token;
    if (!token) {
      return;
    }
    setAccessToken(token);
    try {
      const body = await callApi("/api/auth/me", "GET", undefined, token);
      setProfile(body.user);
      await loadNotices(token);
      await loadActiveAlert(token);
      await loadIotStatus(token);
      await loadBoards(token);
      await loadNotifications(token);
      if (body.user.isSuperadmin) {
        await loadAdminRequests(token);
      }
    } catch (authError) {
      const message = authError?.message || "Login failed";
      if (message.toLowerCase() === NON_ADMIN_MESSAGE) {
        try {
          const approval = await callApi("/api/admin-requests/google", "POST", undefined, token);
          showSuccess(
            approval.alreadyRequested
              ? "Your admin approval request is already waiting for the superadmin."
              : "Your admin approval request was sent to the superadmin."
          );
        } catch (requestError) {
          showError(requestError?.message || NON_ADMIN_MESSAGE);
        }
        await supabase.auth.signOut();
        setProfile(null);
        setAccessToken("");
        return;
      }
      throw authError;
    }
  }

  useEffect(() => {
    let mounted = true;
    if (!isSupabaseConfigured) {
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted && data?.session) {
          hydrateFromSession(data.session).catch(() => {
            if (mounted) {
              showError("Unable to restore session. Please login again.");
            }
          });
        }
      })
      .catch(() => {});

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        hydrateFromSession(session).catch(() => {
          showError("Unable to verify admin access. Please login again.");
        });
      }
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!profile || !accessToken) {
      return;
    }

    loadBoards(accessToken).catch(() => {});
    const interval = setInterval(() => {
      loadBoards(accessToken).catch(() => {});
    }, 15000);

    return () => clearInterval(interval);
  }, [profile, accessToken, loadBoards]);

  useEffect(() => {
    if (!profile || !accessToken) {
      return;
    }

    loadActiveAlert(accessToken).catch(() => {});
    const interval = setInterval(() => {
      loadActiveAlert(accessToken).catch(() => {});
    }, 1000);

    return () => clearInterval(interval);
  }, [profile, accessToken, loadActiveAlert]);

  useEffect(() => {
    if (!profile || !accessToken || activeTab !== "emergency") {
      return;
    }

    loadIotStatus(accessToken).catch(() => {});
    loadNotifications(accessToken).catch(() => {});
    const interval = setInterval(() => {
      loadIotStatus(accessToken).catch(() => {});
      loadNotifications(accessToken).catch(() => {});
    }, 1000);

    return () => clearInterval(interval);
  }, [profile, accessToken, activeTab, loadIotStatus, loadNotifications]);

  useEffect(() => {
    if (!profile || !accessToken || activeTab !== "devices") {
      return;
    }

    loadIotStatus(accessToken).catch(() => {});
    loadBoards(accessToken).catch(() => {});
    const interval = setInterval(() => {
      loadIotStatus(accessToken).catch(() => {});
      loadBoards(accessToken).catch(() => {});
    }, 1000);

    return () => clearInterval(interval);
  }, [profile, accessToken, activeTab, loadIotStatus, loadBoards]);

  useEffect(() => {
    if (!profile || !accessToken || activeTab !== "notices") {
      return;
    }

    loadNotices(accessToken).catch(() => {});
    const interval = setInterval(() => {
      loadNotices(accessToken).catch(() => {});
    }, 5000);

    return () => clearInterval(interval);
  }, [profile, accessToken, activeTab, loadNotices]);

  useEffect(() => {
    if (!profile?.isSuperadmin || !accessToken || activeTab !== "setup") {
      return;
    }

    loadBoards(accessToken).catch((loadError) => showError(loadError.message));
    loadManagedDevices(accessToken).catch((loadError) => showError(loadError.message));
    callApi("/api/setup/firmware-template", "GET", undefined, accessToken)
      .then((result) => setFirmwareTemplate(result.template))
      .catch((loadError) => showError(loadError.message));
    const interval = setInterval(() => {
      loadManagedDevices(accessToken).catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, [profile, accessToken, activeTab, callApi, loadBoards, loadManagedDevices]);

  async function createDisplayBoard(event) {
    event.preventDefault();
    setSetupSaving(true);
    try {
      await callApi("/api/setup/boards", "POST", screenSetupForm);
      setScreenSetupForm({ boardId: "", name: "", location: "" });
      await loadBoards(accessToken);
      showSuccess("Screen added. Open its display link on the screen to bring it online.");
    } catch (setupError) {
      showError(setupError.message || "Unable to add screen.");
    } finally {
      setSetupSaving(false);
    }
  }

  async function saveDisplayBoard(event) {
    event.preventDefault();
    setSetupSaving(true);
    try {
      await callApi(`/api/setup/boards/${encodeURIComponent(editingBoardId)}`, "PATCH", boardEditForm);
      setEditingBoardId("");
      await loadBoards(accessToken);
      showSuccess("Screen details updated.");
    } catch (setupError) {
      showError(setupError.message || "Unable to update screen.");
    } finally {
      setSetupSaving(false);
    }
  }

  async function deleteDisplayBoard(board) {
    if (board.board_id === "main-board") {
      showError("The default main-board screen cannot be deleted.");
      return;
    }
    if (!window.confirm(`Delete "${board.name || board.board_id}"? Linked ESP32 devices will stay registered but become unlinked.`)) {
      return;
    }

    setSetupSaving(true);
    try {
      await callApi(`/api/setup/boards/${encodeURIComponent(board.board_id)}`, "DELETE");
      setEditingBoardId("");
      await Promise.all([loadBoards(accessToken), loadManagedDevices(accessToken)]);
      showSuccess("Screen deleted. Linked ESP32 devices remain registered and are now unlinked.");
    } catch (setupError) {
      showError(setupError.message || "Unable to delete screen.");
    } finally {
      setSetupSaving(false);
    }
  }

  async function registerManagedDevice(event) {
    event.preventDefault();
    const wifiError = getWifiValidationError(deviceSetupForm.wifiSsid, deviceSetupForm.wifiPassword);
    if (wifiError) {
      showError(wifiError);
      return;
    }

    setSetupSaving(true);
    try {
      const { deviceId, name, boardId } = deviceSetupForm;
      const result = await callApi("/api/setup/iot-devices", "POST", { deviceId, name, boardId });
      setSetupDeviceKey({
        device: result.device,
        deviceKey: result.deviceKey,
        backendUrl: window.location.origin,
        wifiSsid: deviceSetupForm.wifiSsid,
        wifiPassword: deviceSetupForm.wifiPassword,
        requiresWifiCredentials: false,
      });
      setDeviceSetupForm({ deviceId: "", name: "", boardId: "", wifiSsid: "", wifiPassword: "" });
      await loadManagedDevices(accessToken);
      showSuccess("ESP32 registered. Copy its key now; it cannot be viewed again.");
    } catch (setupError) {
      showError(setupError.message || "Unable to register ESP32.");
    } finally {
      setSetupSaving(false);
    }
  }

  async function rotateManagedDeviceKey(deviceId) {
    if (!window.confirm(`Rotate the key for ${deviceId}? The ESP32 will stop authenticating until you update and reflash its firmware.`)) {
      return;
    }
    try {
      const result = await callApi(`/api/setup/iot-devices/${encodeURIComponent(deviceId)}`, "POST", {});
      setSetupDeviceKey({
        device: result.device,
        deviceKey: result.deviceKey,
        backendUrl: window.location.origin,
        wifiSsid: "",
        wifiPassword: "",
        requiresWifiCredentials: true,
      });
      await loadManagedDevices(accessToken);
      showSuccess("Device key rotated. Update and reflash this ESP32.");
    } catch (setupError) {
      showError(setupError.message || "Unable to rotate device key.");
    }
  }

  async function setManagedDeviceActive(device, isActive) {
    const message = isActive
      ? `Reactivate ${device.device_id}?`
      : `Disable ${device.device_id}? Its unique key will stop working immediately.`;
    if (!window.confirm(message)) return;

    try {
      await callApi(`/api/setup/iot-devices/${encodeURIComponent(device.device_id)}`, "PATCH", { isActive });
      await loadManagedDevices(accessToken);
      showSuccess(isActive ? "ESP32 reactivated." : "ESP32 disabled.");
    } catch (setupError) {
      showError(setupError.message || "Unable to update ESP32.");
    }
  }

  async function deleteManagedDevice(device) {
    const confirmed = window.confirm(
      `Delete ${device.name} (${device.device_id})? Its managed key will stop working immediately. Any active emergency alert and historical logs will remain until resolved or cleared.`
    );
    if (!confirmed) return;

    setDeletingDeviceId(device.device_id);
    try {
      await callApi(`/api/setup/iot-devices/${encodeURIComponent(device.device_id)}`, "DELETE");
      if (setupDeviceKey?.device?.device_id === device.device_id) {
        setSetupDeviceKey(null);
      }
      if (wifiEditorDeviceId === device.device_id) {
        setWifiEditorDeviceId("");
        setWifiEditorForm({ ssid: "", password: "" });
      }
      await loadManagedDevices(accessToken);
      showSuccess(`${device.name} was deleted. Its managed key is no longer valid.`);
    } catch (deleteError) {
      showError(deleteError.message || "Unable to delete ESP32.");
    } finally {
      setDeletingDeviceId("");
    }
  }

  async function copyWifiSettings(event) {
    event.preventDefault();
    const wifiError = getWifiValidationError(wifiEditorForm.ssid, wifiEditorForm.password);
    if (wifiError) {
      showError(wifiError);
      return;
    }

    const firmwareConfig = [
      `const char* WIFI_SSID = ${cppString(wifiEditorForm.ssid)};`,
      `const char* WIFI_PASSWORD = ${cppString(wifiEditorForm.password)};`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(firmwareConfig);
      setWifiEditorDeviceId("");
      setWifiEditorForm({ ssid: "", password: "" });
      showSuccess("Wi-Fi firmware settings copied. Reflash the ESP32 to apply them.");
    } catch {
      showError("Clipboard access is unavailable. Allow clipboard access and try again.");
    }
  }

  async function copySetupValue(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      showSuccess(`${label} copied.`);
    } catch {
      showError("Clipboard access is unavailable. Select and copy the value manually.");
    }
  }

  async function copyCompleteFirmwareSketch() {
    if (!setupDeviceKey || !firmwareTemplate) {
      showError("The firmware template is still loading. Try again shortly.");
      return;
    }

    const wifiError = getWifiValidationError(setupDeviceKey.wifiSsid || "", setupDeviceKey.wifiPassword || "");
    if (wifiError) {
      showError(wifiError);
      return;
    }

    let sketch;
    try {
      sketch = populateFirmwareTemplate(firmwareTemplate, {
        DEVICE_ID: setupDeviceKey.device.device_id,
        BACKEND_URL: setupDeviceKey.backendUrl,
        IOT_DEVICE_KEY: setupDeviceKey.deviceKey,
        WIFI_SSID: setupDeviceKey.wifiSsid,
        WIFI_PASSWORD: setupDeviceKey.wifiPassword,
      });
    } catch (copyError) {
      showError(copyError.message || "Unable to prepare the firmware sketch.");
      return;
    }

    try {
      await navigator.clipboard.writeText(sketch);
      showSuccess("Complete firmware sketch copied. Paste it into Arduino IDE and upload it to the ESP32.");
    } catch {
      showError("Clipboard access is unavailable. Allow clipboard access and try again.");
    }
  }

  function handleAttachmentSelection(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    const unsupported = files.find((file) => !ALLOWED_ATTACHMENT_EXTENSION.test(file.name));
    if (unsupported) {
      showError(`Unsupported attachment type: ${unsupported.name}.`);
      return;
    }
    const tooLarge = files.find((file) => file.size > MAX_NOTICE_ATTACHMENT_BYTES);
    if (tooLarge) {
      showError(`${tooLarge.name} exceeds the 10 MB per-file limit.`);
      return;
    }
    if (form.attachments.length + selectedFiles.length + files.length > MAX_NOTICE_ATTACHMENTS) {
      showError(`A notice can have up to ${MAX_NOTICE_ATTACHMENTS} attachments.`);
      return;
    }

    setError("");
    setSelectedFiles((current) => [...current, ...files]);
  }

  async function handleGoogleLogin() {
    setError("");
    try {
      if (!isSupabaseConfigured) {
        throw new Error("Supabase env is missing. Create admin-web/.env.local from .env.example and restart.");
      }

      const redirectTo = `${window.location.origin}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });

      if (oauthError) {
        throw oauthError;
      }
    } catch (authError) {
      showError(authError?.message || "Google sign-in failed");
    }
  }

  async function handleEmailLogin(event) {
    event.preventDefault();
    setError("");
    setEmailLoading(true);

    try {
      if (!isSupabaseConfigured) {
        throw new Error("Supabase env is missing. Create admin-web/.env.local from .env.example and restart.");
      }

      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        throw authError;
      }

      await hydrateFromSession(data.session);
    } catch (authError) {
      showError(authError?.message || "Email sign-in failed");
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleAdminRequest(event) {
    event.preventDefault();
    setError("");
    setRequestLoading(true);

    try {
      const response = await fetch("/api/admin-requests/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: requestName,
          email: requestEmail,
          password: requestPassword,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to submit admin request");
      setRequestName("");
      setRequestEmail("");
      setRequestPassword("");
      showSuccess("Request sent. The superadmin will review it.");
    } catch (requestError) {
      showError(requestError.message || "Unable to submit admin request");
    } finally {
      setRequestLoading(false);
    }
  }

  async function handleAdminRequestDecision(requestId, decision) {
    setError("");
    try {
      await callApi("/api/admin-requests/approve", "POST", { requestId, decision }, accessToken);
      await loadAdminRequests(accessToken);
      showSuccess(decision === "approve" ? "Admin approved." : "Request rejected.");
    } catch (decisionError) {
      showError(decisionError.message || "Unable to update request");
    }
  }

  async function handleSubmitNotice(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      if (!form.title.trim()) throw new Error("Title is required");
      const payload = {
        title: form.title.trim(),
        content: form.content.trim() || null,
        attachments: form.attachments,
        targetYears: form.targetYears,
        targetBoards: form.targetBoards,
        priority: Number(form.priority) || 2,
        startAt: toIsoOrNull(form.startAt),
        endAt: toIsoOrNull(form.endAt),
      };
      const body = new FormData();
      body.append("notice", JSON.stringify(payload));
      selectedFiles.forEach((file) => body.append("attachments", file));
      if (editingId) {
        await callApi("/api/notices/" + editingId, "PUT", body);
        showSuccess("Notice updated successfully.");
      } else {
        await callApi("/api/notices", "POST", body);
        showSuccess("Notice created and published.");
      }
      await loadNotices(accessToken);
      resetForm();
    } catch (submitError) {
      showError(submitError.message || "Unable to save notice");
    } finally {
      setSaving(false);
    }
  }

  function handleEditNotice(notice) {
    setEditingId(notice.id);
    setForm({
      title: notice.title || "",
      content: notice.content || "",
      attachments: getNoticeAttachments(notice),
      targetYears: notice.target_years?.length ? notice.target_years : [2, 3, 4],
      targetBoards: notice.target_board_ids?.length ? notice.target_board_ids : [],
      priority: notice.priority || 2,
      startAt: notice.start_at ? new Date(notice.start_at).toISOString().slice(0, 16) : "",
      endAt: notice.end_at ? new Date(notice.end_at).toISOString().slice(0, 16) : "",
    });
    setSelectedFiles([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDeleteNotice(id) {
    setError("");
    try {
      await callApi("/api/notices/" + id, "DELETE");
      setDeleteConfirmId("");
      await loadNotices(accessToken);
      showSuccess("Notice deleted.");
    } catch (deleteError) {
      showError(deleteError.message || "Unable to delete notice");
    }
  }

  async function handleTriggerAlert(event) {
    event.preventDefault();
    setAlertLoading(true);
    setError("");
    try {
      await callApi("/api/alerts/manual", "POST", {
        message: alertMessage.trim() || "Manual emergency. Please stand by for further instructions.",
      });
      setAlertMessage("");
      await loadActiveAlert(accessToken);
      showSuccess("Emergency alert triggered on all displays.");
    } catch (err) {
      showError(err.message || "Failed to trigger emergency alert");
    } finally {
      setAlertLoading(false);
    }
  }

  async function handleResolveAlert(id) {
    setAlertLoading(true);
    setError("");
    try {
      await callApi("/api/alerts/" + id + "/resolve", "POST");
      await loadActiveAlert(accessToken);
      showSuccess("Alert resolved. Displays returned to normal.");
    } catch (err) {
      showError(err.message || "Failed to resolve alert");
    } finally {
      setAlertLoading(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setProfile(null);
    setAccessToken("");
    setNotices([]);
    resetForm();
    setActiveAlert(null);
    setAlertMode("normal");
    setSetupDeviceKey(null);
    setWifiEditorDeviceId("");
    setWifiEditorForm({ ssid: "", password: "" });
    setDeviceSetupForm({ deviceId: "", name: "", boardId: "", wifiSsid: "", wifiPassword: "" });
    setEditingBoardId("");
  }

  // ── Login screen ─────────────────────────────────────────────
  if (!profile) {
    return (
      <div className="admin-login-page min-h-screen overflow-hidden px-4 py-4 sm:px-6 lg:px-10 lg:py-6">
        {renderToast()}
        <main className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-[80vw] flex-col justify-center">
          <header className="admin-login-header mb-3 text-center sm:mb-5">
            <img src="/college-logo-wide.png" alt="AISSMS Institute of Information Technology" className="mx-auto h-auto w-full max-w-lg object-contain" />
            <div className="mt-3 flex items-center justify-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
              <span className="h-px w-8 bg-gray-300" />
              Smart Notice Board
              <span className="h-px w-8 bg-gray-300" />
            </div>
          </header>

          <section className="admin-login-panel">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Staff access</p>
                <h1 className="mt-1 font-serif text-3xl font-bold text-gray-950">Welcome back</h1>
                <p className="mt-1 text-sm leading-relaxed text-gray-500">Sign in to publish notices and monitor campus boards.</p>
              </div>
              <img src="/college-logo-small.png" alt="AISSMS" className="h-24 w-24 object-contain" />
            </div>

            <div>
                  {error ? (
                    <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                      {error}
                    </div>
                  ) : null}

              <div className="grid gap-6 md:grid-cols-2">
                <form onSubmit={handleEmailLogin} className="space-y-3">
                  <div>
                    <p className="mb-3 text-sm font-semibold text-gray-800">Sign in with email</p>
                    <div>
                      <label htmlFor="admin-email" className="mb-1 block text-sm font-medium text-gray-700">
                        Email address
                      </label>
                      <input
                        id="admin-email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="email"
                        required
                        className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-black outline-none transition focus:border-teal-700 focus:bg-white focus:ring-2 focus:ring-teal-100"
                        placeholder="admin@example.com"
                      />
                    </div>
                  </div>
                  <div>
                      <label htmlFor="admin-password" className="mb-1 block text-sm font-medium text-gray-700">
                        Password
                      </label>
                      <input
                        id="admin-password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                        required
                        className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-black outline-none transition focus:border-teal-700 focus:bg-white focus:ring-2 focus:ring-teal-100"
                        placeholder="Enter your password"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={emailLoading}
                      className="w-full rounded-lg bg-teal-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {emailLoading ? "Signing in..." : "Sign in with email"}
                    </button>
                </form>

                <div className="border-l-0 border-gray-200 md:border-l md:pl-6">
                  <p className="mb-1 text-sm font-semibold text-gray-800">Need admin access?</p>
                  <p className="mb-3 text-xs leading-relaxed text-gray-500">Submit your details for superadmin approval.</p>
                  <form onSubmit={handleAdminRequest} className="space-y-3">
                      <input
                        type="text"
                        value={requestName}
                        onChange={(event) => setRequestName(event.target.value)}
                        required
                        className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-black outline-none focus:border-teal-700 focus:bg-white focus:ring-2 focus:ring-teal-100"
                        placeholder="Your full name"
                      />
                      <input
                        type="email"
                        value={requestEmail}
                        onChange={(event) => setRequestEmail(event.target.value)}
                        required
                        className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-black outline-none focus:border-teal-700 focus:bg-white focus:ring-2 focus:ring-teal-100"
                        placeholder="College email address"
                      />
                      <input
                        type="password"
                        value={requestPassword}
                        onChange={(event) => setRequestPassword(event.target.value)}
                        minLength={8}
                        required
                        className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-black outline-none focus:border-teal-700 focus:bg-white focus:ring-2 focus:ring-teal-100"
                        placeholder="Create password (8+ characters)"
                      />
                      <button
                        type="submit"
                        disabled={requestLoading}
                        className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:border-teal-700 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {requestLoading ? "Sending request..." : "Send approval request"}
                      </button>
                  </form>
                </div>
              </div>

              <div className="mx-auto mt-5 max-w-xl">
                <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-gray-400">
                    <span className="h-px flex-1 bg-gray-200" />
                    or
                    <span className="h-px flex-1 bg-gray-200" />
                </div>

                <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full mb-3 rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm font-semibold text-gray-800 transition hover:border-teal-700 hover:text-teal-800"
                  >
                    Continue with Google
                </button>
                <Link
                    href="/display"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full text-center text-sm font-semibold text-gray-500 underline decoration-gray-300 underline-offset-4 transition hover:text-teal-800"
                  >
                    Open Public Display Board
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // ── Dashboard ────────────────────────────────────────────────
  const initials = (profile.displayName || profile.email || "?").charAt(0).toUpperCase();

  return (
    <div className="admin-dashboard-page min-h-screen text-black">
      {/* Top Navbar */}
      <nav className="admin-dashboard-nav sticky top-0 z-50 border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-16 items-center justify-center">
              <img src="/college-logo-small.png" alt="AISSMS" className="max-h-10 w-full object-contain" />
            </div>
            <div className="leading-tight">
              <p className="text-lg font-bold text-black">Smart Notice Board</p>
              <p className="text-xs text-gray-500">Admin Panel</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/display"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-gray-300 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200"
            >
              Open Display
            </Link>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-black">{profile.displayName || profile.email}</p>
              <p className="text-xs capitalize text-gray-500">{profile.role}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-200 text-lg font-bold text-gray-700 shadow-sm">
              {initials}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-gray-300 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      {renderToast()}

      <main className="admin-dashboard-main mx-auto max-w-7xl px-4 py-8">
        {/* Tab switcher */}
        <div className="admin-dashboard-tabs mb-8 flex w-fit gap-2 rounded-xl bg-white p-1 shadow-lg">
          <button
            type="button"
            onClick={() => setActiveTab("notices")}
            className={`flex items-center gap-2 rounded-lg px-6 py-3 text-base font-semibold transition-all ${
              activeTab === "notices" 
                ? "bg-gray-200 text-black shadow-md" 
                : "text-gray-500 hover:bg-gray-100 hover:text-black"
            }`}
          >
            <FileIcon className="h-5 w-5" />
            Notices
          </button>
          <button
            type="button"
            onClick={() => { 
              setActiveTab("emergency"); 
              loadActiveAlert(accessToken); 
              loadIotStatus(accessToken); 
              loadBoards(accessToken); 
              loadNotifications(accessToken); 
            }}
            className={`flex items-center gap-2 rounded-lg px-6 py-3 text-base font-semibold transition-all ${
              activeTab === "emergency" 
                ? "bg-gray-200 text-black shadow-md" 
                : "text-gray-500 hover:bg-gray-100 hover:text-black"
            }`}
          >
            <FireIcon className="h-5 w-5" />
            Emergency
            {alertMode !== "normal" && (
              <span className="ml-0.5 flex h-2 w-2">
                <span className="absolute inline-flex h-2 w-2 animate-ping rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500"></span>
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("devices");
              loadIotStatus(accessToken);
              loadBoards(accessToken);
            }}
            className={`flex items-center gap-2 rounded-lg px-6 py-3 text-base font-semibold transition-all ${
              activeTab === "devices"
                ? "bg-gray-200 text-black shadow-md"
                : "text-gray-500 hover:bg-gray-100 hover:text-black"
            }`}
          >
            <MonitorIcon className="h-5 w-5" />
            Devices
          </button>
          {profile.isSuperadmin ? (
            <button
              type="button"
              onClick={() => setActiveTab("setup")}
              className={`rounded-lg px-6 py-3 text-base font-semibold transition-all ${
                activeTab === "setup" ? "bg-gray-200 text-black shadow-md" : "text-gray-500 hover:bg-gray-100 hover:text-black"
              }`}
            >
              Setup
            </button>
          ) : null}
          {profile.isSuperadmin ? (
            <button
              type="button"
              onClick={() => {
                setActiveTab("admin-requests");
                loadAdminRequests(accessToken);
              }}
              className={`rounded-lg px-6 py-3 text-base font-semibold transition-all ${
                activeTab === "admin-requests" ? "bg-gray-200 text-black shadow-md" : "text-gray-500 hover:bg-gray-100 hover:text-black"
              }`}
            >
              Admin Requests
              {adminRequests.filter((item) => item.status === "pending").length ? (
                <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-700">
                  {adminRequests.filter((item) => item.status === "pending").length}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        {/* Global error banner */}
        {error ? (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="flex-shrink-0 font-semibold hover:underline">
              Dismiss
            </button>
          </div>
        ) : null}

        {activeTab === "admin-requests" && profile.isSuperadmin ? (
          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Admin approval requests</h2>
                <p className="mt-1 text-sm text-gray-500">Approve teachers to add them automatically to the admin list.</p>
              </div>
              <button type="button" onClick={() => loadAdminRequests(accessToken)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                {requestsLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
            {!adminRequests.length ? <p className="py-8 text-center text-sm text-gray-500">No requests yet.</p> : (
              <div className="space-y-3">
                {adminRequests.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold text-gray-900">{item.display_name || "Unnamed applicant"}</p>
                      <p className="text-sm text-gray-600">{item.email}</p>
                      <p className="text-xs capitalize text-gray-400">{item.status} · {formatDate(item.created_at)}</p>
                    </div>
                    {item.status === "pending" ? (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleAdminRequestDecision(item.id, "approve")} className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800">Approve</button>
                        <button type="button" onClick={() => handleAdminRequestDecision(item.id, "reject")} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Reject</button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {activeTab === "setup" && profile.isSuperadmin ? (
          <div className="space-y-6 admin-setup">
            <section className="admin-setup-panel rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-xl font-bold text-slate-900">Add a notice-board screen</h2>
                <p className="mt-1 text-sm text-slate-600">Give the screen a name and location. The display link is created automatically.</p>
              </div>
              <form onSubmit={createDisplayBoard} className="grid gap-4 md:grid-cols-4">
                <label className="text-sm font-medium text-slate-700">
                  Screen ID
                  <input
                    required
                    pattern="[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}"
                    title="Use letters, numbers, hyphens, or underscores."
                    value={screenSetupForm.boardId}
                    onChange={(event) => setScreenSetupForm((formValue) => ({ ...formValue, boardId: event.target.value }))}
                    placeholder="library-board"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Screen name
                  <input
                    required
                    maxLength={100}
                    value={screenSetupForm.name}
                    onChange={(event) => setScreenSetupForm((formValue) => ({ ...formValue, name: event.target.value }))}
                    placeholder="Library Notice Board"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Location
                  <input
                    maxLength={160}
                    value={screenSetupForm.location}
                    onChange={(event) => setScreenSetupForm((formValue) => ({ ...formValue, location: event.target.value }))}
                    placeholder="Library, ground floor"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <div className="flex items-end">
                  <button type="submit" disabled={setupSaving} className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
                    {setupSaving ? "Adding..." : "Add screen"}
                  </button>
                </div>
              </form>

              <div className="mt-6 border-t border-slate-100 pt-5">
                <h3 className="mb-3 text-sm font-semibold text-slate-800">Registered screens</h3>
                {!boards.length ? <p className="text-sm text-slate-500">No screens registered yet.</p> : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {boards.map((board) => {
                      const displayPath = `/display/${encodeURIComponent(board.board_id)}`;
                      const lastSeenMs = board.last_seen ? new Date(board.last_seen).getTime() : 0;
                      const online = Boolean(lastSeenMs && Date.now() - lastSeenMs <= 60 * 1000);
                      return (
                        <div key={board.board_id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">{board.name || board.board_id}</p>
                              <p className="text-sm text-slate-500">{board.location || "Location not set"} · {board.board_id}</p>
                              <p className="mt-1 text-xs text-slate-500">{online ? "Online" : board.last_seen ? `Last seen ${getRelativeTime(board.last_seen)}` : "Awaiting first connection"}</p>
                            </div>
                            <div className="flex shrink-0 gap-2">
                              <button type="button" onClick={() => copySetupValue(`${window.location.origin}${displayPath}`, "Display link")} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Copy link</button>
                              <a href={displayPath} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700">Open</a>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBoardId(board.board_id);
                                  setBoardEditForm({ name: board.name || "", location: board.location || "" });
                                }}
                                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={board.board_id === "main-board" || setupSaving}
                                title={board.board_id === "main-board" ? "The default fallback screen cannot be deleted." : "Delete this screen"}
                                onClick={() => deleteDisplayBoard(board)}
                                className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                          {editingBoardId === board.board_id ? (
                            <form onSubmit={saveDisplayBoard} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_1fr_auto_auto]">
                              <input required maxLength={100} aria-label="Screen name" value={boardEditForm.name} onChange={(event) => setBoardEditForm((value) => ({ ...value, name: event.target.value }))} placeholder="Screen name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                              <input maxLength={160} aria-label="Screen location" value={boardEditForm.location} onChange={(event) => setBoardEditForm((value) => ({ ...value, location: event.target.value }))} placeholder="Location" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                              <button type="submit" disabled={setupSaving} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Save</button>
                              <button type="button" onClick={() => setEditingBoardId("")} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Cancel</button>
                            </form>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            <section className="admin-setup-panel rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-xl font-bold text-slate-900">Add an ESP32 sensor device</h2>
                <p className="mt-1 text-sm text-slate-600">Register the device here, then copy its unique key into the firmware before uploading it.</p>
              </div>
              <form onSubmit={registerManagedDevice} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <label className="text-sm font-medium text-slate-700">
                  Device ID
                  <input
                    required
                    pattern="[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}"
                    title="Use letters, numbers, hyphens, or underscores."
                    value={deviceSetupForm.deviceId}
                    onChange={(event) => setDeviceSetupForm((formValue) => ({ ...formValue, deviceId: event.target.value }))}
                    placeholder="esp32-library-01"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Device name
                  <input
                    required
                    maxLength={100}
                    value={deviceSetupForm.name}
                    onChange={(event) => setDeviceSetupForm((formValue) => ({ ...formValue, name: event.target.value }))}
                    placeholder="Library fire sensor"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Linked screen (optional)
                  <select
                    value={deviceSetupForm.boardId}
                    onChange={(event) => setDeviceSetupForm((formValue) => ({ ...formValue, boardId: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">No linked screen</option>
                    {boards.map((board) => <option key={board.board_id} value={board.board_id}>{board.name || board.board_id}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Wi-Fi name
                  <input
                    required
                    maxLength={32}
                    value={deviceSetupForm.wifiSsid}
                    onChange={(event) => setDeviceSetupForm((formValue) => ({ ...formValue, wifiSsid: event.target.value }))}
                    placeholder="Campus Wi-Fi"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Wi-Fi password
                  <input
                    type="password"
                    maxLength={63}
                    autoComplete="new-password"
                    value={deviceSetupForm.wifiPassword}
                    onChange={(event) => setDeviceSetupForm((formValue) => ({ ...formValue, wifiPassword: event.target.value }))}
                    placeholder="Leave blank for an open network"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <div className="flex items-end">
                  <button type="submit" disabled={setupSaving} className="admin-setup-primary w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                    {setupSaving ? "Registering..." : "Register ESP32"}
                  </button>
                </div>
              </form>
              <p className="mt-3 text-xs text-slate-500">Wi-Fi details stay in this browser session; they are not sent to or stored by the server. Reflash the ESP32 to apply network changes.</p>

              {setupDeviceKey ? (
                <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-semibold text-amber-950">Save this device key now</p>
                      <p className="mt-1 text-sm text-amber-900">It is shown only once. If it is lost, rotate it here and update the firmware.</p>
                      <p className="mt-1 text-xs text-amber-900">Copy the complete sketch, paste it into a new Arduino IDE sketch, then select your board and port to upload.</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={copyCompleteFirmwareSketch}
                        disabled={!firmwareTemplate}
                        className="admin-setup-primary rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-50"
                      >
                        Copy entire firmware sketch
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(getWifiValidationError(setupDeviceKey.wifiSsid || "", setupDeviceKey.wifiPassword || ""))}
                        onClick={() => {
                          const firmwareConfig = [
                            `const char* DEVICE_ID = ${cppString(setupDeviceKey.device.device_id)};`,
                            `const char* BACKEND_URL = ${cppString(setupDeviceKey.backendUrl)};`,
                            `const char* IOT_DEVICE_KEY = ${cppString(setupDeviceKey.deviceKey)};`,
                            ...(typeof setupDeviceKey.wifiSsid === "string" ? [
                              `const char* WIFI_SSID = ${cppString(setupDeviceKey.wifiSsid)};`,
                              `const char* WIFI_PASSWORD = ${cppString(setupDeviceKey.wifiPassword)};`,
                            ] : []),
                          ].join("\n");
                          copySetupValue(firmwareConfig, "Firmware settings");
                        }}
                        className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Copy firmware settings
                      </button>
                      <button type="button" onClick={() => {
                        setSetupDeviceKey(null);
                        setWifiEditorForm({ ssid: "", password: "" });
                      }} className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100">
                        Dismiss
                      </button>
                    </div>
                  </div>
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-emerald-200">{`DEVICE_ID: ${setupDeviceKey.device.device_id}\nBACKEND_URL: ${setupDeviceKey.backendUrl}\nIOT_DEVICE_KEY: ${setupDeviceKey.deviceKey}`}</pre>
                  {setupDeviceKey.requiresWifiCredentials ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="text-sm font-medium text-amber-950">
                        Wi-Fi name (SSID)
                        <input
                          required
                          maxLength={32}
                          value={setupDeviceKey.wifiSsid}
                          onChange={(event) => setSetupDeviceKey((current) => ({ ...current, wifiSsid: event.target.value }))}
                          className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900"
                        />
                      </label>
                      <label className="text-sm font-medium text-amber-950">
                        Wi-Fi password
                        <input
                          type="password"
                          maxLength={63}
                          autoComplete="new-password"
                          value={setupDeviceKey.wifiPassword}
                          onChange={(event) => setSetupDeviceKey((current) => ({ ...current, wifiPassword: event.target.value }))}
                          placeholder="Leave blank for an open network"
                          className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900"
                        />
                      </label>
                    </div>
                  ) : null}
                  {typeof setupDeviceKey.wifiSsid === "string" ? (
                    <details className="mt-3 text-sm text-amber-950">
                      <summary className="cursor-pointer font-semibold">View copied firmware config (includes Wi-Fi password)</summary>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-emerald-200">{[
                        `const char* DEVICE_ID = ${cppString(setupDeviceKey.device.device_id)};`,
                        `const char* BACKEND_URL = ${cppString(setupDeviceKey.backendUrl)};`,
                        `const char* IOT_DEVICE_KEY = ${cppString(setupDeviceKey.deviceKey)};`,
                        `const char* WIFI_SSID = ${cppString(setupDeviceKey.wifiSsid)};`,
                        `const char* WIFI_PASSWORD = ${cppString(setupDeviceKey.wifiPassword)};`,
                      ].join("\n")}</pre>
                    </details>
                  ) : null}
                  <p className="mt-2 text-xs text-amber-900">Wi-Fi details are held only in this browser until dismissed or you log out. The firmware must be reflashed to apply them.</p>
                  <p className="mt-1 text-xs text-amber-900">The complete sketch includes the device key and Wi-Fi password. Paste it only into a trusted computer and do not share or commit it.</p>
                </div>
              ) : null}

              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-800">Managed ESP32 devices</h3>
                  <button type="button" onClick={() => loadManagedDevices(accessToken).catch((loadError) => showError(loadError.message))} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Refresh</button>
                </div>
                {!managedDevices.length ? <p className="text-sm text-slate-500">No ESP32 devices registered yet.</p> : (
                  <div className="space-y-3">
                    {managedDevices.map((device) => {
                      const lastSeenMs = device.last_seen_at ? new Date(device.last_seen_at).getTime() : 0;
                      const online = Boolean(lastSeenMs && Date.now() - lastSeenMs <= 60 * 1000);
                      return (
                        <div key={device.device_id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                              <p className="font-semibold text-slate-900">{device.name} <span className="font-normal text-slate-500">({device.device_id})</span></p>
                              <p className="text-sm text-slate-500">{device.board_id ? `Linked to ${boards.find((board) => board.board_id === device.board_id)?.name || device.board_id}` : "No screen linked"} · {online ? "Online" : device.last_seen_at ? `Last seen ${getRelativeTime(device.last_seen_at)}` : "Awaiting first heartbeat"}</p>
                              {!device.is_active ? <p className="mt-1 text-xs font-semibold text-rose-700">Disabled — device key rejected</p> : null}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button type="button" onClick={() => {
                                setWifiEditorDeviceId(wifiEditorDeviceId === device.device_id ? "" : device.device_id);
                                setWifiEditorForm({ ssid: "", password: "" });
                              }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                Configure Wi-Fi
                              </button>
                              <button type="button" onClick={() => rotateManagedDeviceKey(device.device_id)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Rotate key</button>
                              <button type="button" onClick={() => setManagedDeviceActive(device, !device.is_active)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${device.is_active ? "border border-rose-200 text-rose-700 hover:bg-rose-50" : "bg-emerald-700 text-white hover:bg-emerald-800"}`}>
                                {device.is_active ? "Disable" : "Reactivate"}
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(deletingDeviceId)}
                                onClick={() => deleteManagedDevice(device)}
                                className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50"
                              >
                                {deletingDeviceId === device.device_id ? "Deleting..." : "Delete"}
                              </button>
                            </div>
                          </div>
                          {wifiEditorDeviceId === device.device_id ? (
                            <form onSubmit={copyWifiSettings} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_1fr_auto_auto]">
                              <input required maxLength={32} aria-label="Wi-Fi name" value={wifiEditorForm.ssid} onChange={(event) => setWifiEditorForm((value) => ({ ...value, ssid: event.target.value }))} placeholder="Wi-Fi name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                              <input type="password" maxLength={63} autoComplete="new-password" aria-label="Wi-Fi password" value={wifiEditorForm.password} onChange={(event) => setWifiEditorForm((value) => ({ ...value, password: event.target.value }))} placeholder="Wi-Fi password (blank for open network)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                              <button type="submit" className="admin-setup-primary rounded-lg px-3 py-2 text-xs font-semibold text-white">Copy settings</button>
                              <button type="button" onClick={() => {
                                setWifiEditorDeviceId("");
                                setWifiEditorForm({ ssid: "", password: "" });
                              }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Cancel</button>
                              <p className="text-xs text-slate-500 sm:col-span-4">Settings are not saved to the server. Paste them into the sketch and reflash this ESP32; remote Wi-Fi changes are not supported.</p>
                            </form>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
                <p className="font-semibold">New device checklist</p>
                <ol className="mt-2 list-inside list-decimal space-y-1">
                  <li>Register the ESP32 above and copy its unique firmware settings.</li>
                  <li>Paste the copied settings into the sketch and upload it; Wi-Fi changes require reflashing.</li>
                  <li>Power it on; this page will show it online after its first heartbeat.</li>
                  <li>For a screen, open its display link on the TV or display computer.</li>
                </ol>
              </div>
            </section>
          </div>
        ) : null}

        {/* NOTICES TAB */}
        {activeTab === "notices" ? (
          <div className="space-y-6">
            {/* Stats row */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: "Total Notices", value: stats.total, icon: "📋", color: "text-slate-700", bg: "bg-white" },
                { label: "Active Now", value: stats.active, icon: "✅", color: "text-emerald-700", bg: "bg-emerald-50" },
                { label: "Scheduled", value: stats.scheduled, icon: "⏰", color: "text-blue-700", bg: "bg-blue-50" },
                { label: "Expired", value: stats.expired, icon: "⌛", color: "text-slate-500", bg: "bg-slate-50" },
              ].map((stat) => (
                <div key={stat.label} className={`${stat.bg} rounded-2xl border border-slate-200 p-5 shadow-sm transition-all hover:shadow-md`}>
                  <div className="flex items-start justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{stat.label}</p>
                    <span className="text-lg opacity-60">{stat.icon}</span>
                  </div>
                  <p className={`mt-1.5 text-3xl font-bold tabular-nums ${stat.color}`}>{stat.value}</p>
                </div>
              ))}
            </div>

            {/* Create / Edit form */}
            <div className="rounded-3xl bg-white p-8 shadow-xl border border-indigo-100">
              <h2 className="mb-2 text-2xl font-bold text-slate-900 tracking-tight">
                {editingId ? "✏️ Edit Notice" : "📝 Create New Notice"}
              </h2>
              <p className="mb-6 text-base text-indigo-600">
                {editingId ? "Update the details below and save." : "Fill in the details to publish a notice on the display board."}
              </p>
              <form className="space-y-6" onSubmit={handleSubmitNotice}>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Enter a clear, descriptive title…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 placeholder-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200 transition"
                  />
                </div>
                
                <div>
                  <fieldset>
                    <legend className="block text-sm font-semibold text-slate-700 mb-1.5">Priority</legend>
                    <p className="mb-2 text-xs text-slate-500">Choose one priority level. High is highlighted first on display screens.</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[
                        { value: 3, label: "High", helper: "Urgent announcements" },
                        { value: 2, label: "Medium", helper: "Important updates" },
                        { value: 1, label: "Low", helper: "General information" }
                      ].map((p) => (
                        <label
                          key={p.value}
                          className={`cursor-pointer rounded-xl border px-3 py-2 transition-all ${
                            form.priority === p.value 
                              ? "border-slate-700 bg-slate-100 shadow-sm" 
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name="priority"
                            className="h-4 w-4 accent-slate-700"
                            checked={form.priority === p.value}
                            onChange={() => setForm((prev) => ({ ...prev, priority: p.value }))}
                          />
                          <div className="mt-1.5">
                            <p className="text-sm font-semibold text-slate-800">{p.label}</p>
                            <p className="text-xs text-slate-500">{p.helper}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Content</label>
                  <textarea
                    value={form.content}
                    onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                    placeholder="Notice details (optional)…"
                    rows={4}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 placeholder-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200 transition resize-none"
                  />
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Attachments</label>
                    <p className="mb-2 text-xs text-slate-500">Add up to 10 images or documents (PDF, Word, Excel, PowerPoint, text); each file can be up to 10 MB.</p>
                    <input
                      type="file"
                      accept={NOTICE_ATTACHMENT_ACCEPT}
                      multiple
                      onChange={handleAttachmentSelection}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                    />
                  </div>
                  {form.attachments.map((attachment, index) => (
                    <div key={attachment.path || attachment.url || `existing-${index}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <a href={attachment.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium text-indigo-700 hover:underline">
                        {attachment.name || "Existing attachment"}
                      </a>
                      <button type="button" onClick={() => setForm((current) => ({
                        ...current,
                        attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index),
                      }))} className="text-xs font-semibold text-rose-600 hover:text-rose-800">
                        Remove
                      </button>
                    </div>
                  ))}
                  {selectedFiles.map((file, index) => (
                    <div key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{file.name}</span>
                      <button type="button" onClick={() => setSelectedFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="text-xs font-semibold text-rose-600 hover:text-rose-800">
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <fieldset>
                      <legend className="block text-sm font-semibold text-slate-700 mb-1.5">Target Year(s)</legend>
                      <p className="mb-2 text-xs text-slate-500">Tick one or more years. If nothing stays selected, all years are auto-selected.</p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[2, 3, 4].map((yr) => {
                        const checked = form.targetYears.includes(yr);
                        const label = yr === 2 ? "2nd" : yr === 3 ? "3rd" : "4th";
                        return (
                          <label
                            key={yr}
                            className={`cursor-pointer rounded-xl border px-3 py-2 transition-all ${
                              checked 
                                ? "border-slate-700 bg-slate-100 shadow-sm" 
                                : "border-slate-200 bg-white hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm font-semibold text-slate-800">{label} Year</span>
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-slate-700"
                                checked={checked}
                                onChange={() => {
                                  setForm((prev) => {
                                    const current = new Set(prev.targetYears);
                                    if (checked) {
                                      current.delete(yr);
                                    } else {
                                      current.add(yr);
                                    }
                                    const arr = Array.from(current).sort((a, b) => a - b);
                                    return { ...prev, targetYears: arr.length ? arr : [2, 3, 4] };
                                  });
                                }}
                              />
                            </div>
                          </label>
                        );
                      })}
                      </div>
                    </fieldset>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm font-semibold text-slate-700">Target Board(s)</label>
                      <button
                        type="button"
                        onClick={() => loadBoards(accessToken)}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
                      >
                        <RefreshIcon className="h-3 w-3" />
                        Refresh
                      </button>
                    </div>
                    <p className="mb-2 text-xs text-slate-500">Tick board checkboxes to target specific screens. Leave unticked to show on all boards.</p>
                    {boards.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                        No registered boards yet. This notice will be shown on all boards.
                      </p>
                    ) : (
                      <div className="max-h-44 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                        {boards.map((board) => {
                          const checked = form.targetBoards.includes(board.board_id);
                          return (
                            <label
                              key={board.board_id}
                              className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium transition-all ${
                                checked 
                                  ? "border-slate-700 bg-slate-100 text-slate-900" 
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <div className="min-w-0 pr-3">
                                <p className="truncate font-semibold">{board.name || board.board_id}</p>
                                <p className="truncate text-xs text-slate-500">{board.board_id}</p>
                              </div>
                              <input
                                type="checkbox"
                                className="h-4 w-4 flex-shrink-0 accent-slate-700"
                                checked={checked}
                                onChange={() => {
                                  setForm((prev) => {
                                    const current = new Set(prev.targetBoards);
                                    if (checked) {
                                      current.delete(board.board_id);
                                    } else {
                                      current.add(board.board_id);
                                    }
                                    return { ...prev, targetBoards: Array.from(current) };
                                  });
                                }}
                              />
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <p className="mt-1.5 text-xs text-slate-500">
                      No board selected = visible on all boards
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Schedule Start <span className="font-normal text-slate-400">(blank = now)</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={form.startAt}
                      onChange={(e) => setForm((p) => ({ ...p, startAt: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Schedule End <span className="font-normal text-slate-400">(blank = no expiry)</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={form.endAt}
                      onChange={(e) => setForm((p) => ({ ...p, endAt: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200 transition"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-gray-200 px-8 py-3 text-lg font-semibold text-black shadow-lg transition hover:bg-gray-300 hover:text-black disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? (
                      <span className="flex items-center gap-2">
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Saving…
                      </span>
                    ) : editingId ? "Update Notice" : "Publish Notice"}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="rounded-xl border border-slate-300 px-8 py-3 text-lg font-semibold text-slate-600 transition hover:bg-slate-100"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Notices table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold text-slate-800">
                    All Notices
                  </h2>
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    {notices.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadNotices(accessToken)}
                    disabled={refreshing.notices}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition disabled:opacity-50"
                  >
                    <RefreshIcon className={`h-3.5 w-3.5 ${refreshing.notices ? 'animate-spin' : ''}`} />
                    {refreshing.notices ? 'Refreshing...' : 'Refresh'}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-500"
                    onClick={handleClearAllNotices}
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {notices.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                  <FileIcon className="h-12 w-12 opacity-40" />
                  <p className="mt-3 text-base font-medium">No notices yet</p>
                  <p className="mt-1 text-sm">Create your first notice using the form above.</p>
                </div>
              ) : (
                <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                  <table className="min-w-full">
                    <thead className="sticky top-0 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Title & Content</th>
                        <th className="px-4 py-3">Sender</th>
                        <th className="px-4 py-3">Attachments</th>
                        <th className="px-4 py-3">Priority</th>
                        <th className="px-4 py-3">Year</th>
                        <th className="px-4 py-3">Board</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Schedule</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {notices.map((notice) => {
                        const status = getNoticeStatus(notice);
                        const priorityStyle = PRIORITY_STYLES[notice.priority] || PRIORITY_STYLES[2];
                        return (
                          <tr key={notice.id} className="transition-colors hover:bg-slate-50">
                            <td className="max-w-xs px-6 py-4">
                              <p className="font-semibold text-slate-900">{notice.title}</p>
                              {notice.content && (
                                <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{notice.content}</p>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <span className="text-sm text-slate-700">{notice.sender_name || "Unknown"}</span>
                            </td>
                            <td className="px-4 py-4">
                              <div className="space-y-1">
                                {getNoticeAttachments(notice).length ? getNoticeAttachments(notice).map((attachment, index) => (
                                  <a
                                    key={attachment.path || attachment.url || index}
                                    href={attachment.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block max-w-[220px] truncate text-xs font-medium text-indigo-700 hover:underline"
                                  >
                                    {attachment.name || "Open attachment"}
                                  </a>
                                )) : <span className="text-xs text-slate-400">None</span>}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${priorityStyle.bg}`}>
                                {priorityStyle.label}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-xs text-slate-600">
                              {(notice.target_years || [2, 3, 4]).join(", ")}
                            </td>
                            <td className="px-4 py-4 text-xs text-slate-600">
                              {notice.target_board_ids?.length ? notice.target_board_ids.join(", ") : "All"}
                            </td>
                            <td className="px-4 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS_STYLES[status]}`}>
                                {status}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-xs text-slate-500">
                              {notice.start_at || notice.end_at ? (
                                <div className="space-y-0.5">
                                  {notice.start_at && <p>From: {formatDate(notice.start_at)}</p>}
                                  {notice.end_at && <p>Until: {formatDate(notice.end_at)}</p>}
                                </div>
                              ) : (
                                <span className="text-slate-400">Always visible</span>
                              )}
                            </td>
                            <td className="px-4 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleEditNotice(notice)}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-indigo-300"
                                >
                                  Edit
                                </button>

                                {deleteConfirmId === notice.id ? (
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteNotice(notice.id)}
                                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmId("")}
                                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(notice.id)}
                                    className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* EMERGENCY TAB */}
        {activeTab === "emergency" ? (
          <div className="space-y-6">
            {/* Current status card */}
            <div
              className={`rounded-2xl border p-6 shadow-lg transition-all ${
                alertMode === "fire" 
                  ? "bg-gradient-to-r from-rose-50 to-red-50 border-rose-200" 
                  : alertMode === "manual" 
                  ? "bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200" 
                  : "bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current System Status</p>
                  <p className={`mt-1.5 text-3xl font-bold flex items-center gap-2 ${
                    alertMode === "fire" ? "text-rose-700" : alertMode === "manual" ? "text-amber-700" : "text-emerald-700"
                  }`}>
                    {alertMode === "fire" && "🔥 FIRE ALERT ACTIVE"}
                    {alertMode === "manual" && "⚠️ MANUAL EMERGENCY ACTIVE"}
                    {alertMode === "normal" && "✅ All Clear — Normal Operations"}
                    {alertMode !== "normal" && (
                      <span className="flex h-3 w-3">
                        <span className="absolute inline-flex h-3 w-3 animate-ping rounded-full bg-rose-400 opacity-75"></span>
                        <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500"></span>
                      </span>
                    )}
                  </p>
                  {activeAlert?.message && (
                    <p className="mt-2 text-base text-slate-600">{activeAlert.message}</p>
                  )}
                  {activeAlert?.created_at && (
                    <p className="mt-1 text-sm text-slate-500">
                      Alert started: {formatDate(activeAlert.created_at)} ({getRelativeTime(activeAlert.created_at)})
                    </p>
                  )}
                </div>

                {activeAlert && (
                  <button
                    type="button"
                    disabled={alertLoading}
                    onClick={() => handleResolveAlert(activeAlert.id)}
                    className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-sm border border-slate-200 transition hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50"
                  >
                    {alertLoading ? "Processing…" : "✓ Resolve & Clear Alert"}
                  </button>
                )}
              </div>
            </div>

            {/* Trigger manual emergency */}
            {alertMode === "normal" && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                  <span className="text-2xl">⚠️</span>
                  Trigger Manual Emergency
                </h2>
                <p className="mt-1 mb-5 text-sm text-slate-500">
                  Instantly broadcasts an emergency message to all connected display screens, overriding normal notices.
                </p>
                <form className="space-y-4" onSubmit={handleTriggerAlert}>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Emergency Message</label>
                    <textarea
                      value={alertMessage}
                      onChange={(e) => setAlertMessage(e.target.value)}
                      placeholder="e.g. Please evacuate the building immediately via the nearest emergency exits…"
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 placeholder-slate-400 focus:border-amber-400 focus:ring-2 focus:ring-amber-200 transition resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={alertLoading}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition hover:from-amber-500 hover:to-orange-500 disabled:opacity-50"
                  >
                    <FireIcon className="h-4 w-4" />
                    {alertLoading ? "Triggering…" : "Trigger Emergency Alert"}
                  </button>
                </form>
              </div>
            )}

            {/* Recent Notifications */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">Recent Notifications</h2>
                <button
                  type="button"
                  onClick={() => loadNotifications(accessToken)}
                  disabled={refreshing.notifications}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition disabled:opacity-50"
                >
                  <RefreshIcon className={`h-3.5 w-3.5 ${refreshing.notifications ? 'animate-spin' : ''}`} />
                  {refreshing.notifications ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
              {notificationTypes.length ? (
                <fieldset className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <legend className="px-1 text-sm font-semibold text-slate-700">Filter Notification Type</legend>
                  <p className="mb-2 text-xs text-slate-500">Tick one or more types. If none are selected, all types are shown.</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {notificationTypes.map((type) => {
                      const checked = emergencyFilters.notificationTypes.includes(type);
                      return (
                        <label
                          key={type}
                          className={`cursor-pointer rounded-xl border px-3 py-2 transition-all ${
                            checked
                              ? "border-slate-700 bg-slate-100 shadow-sm"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="truncate text-sm font-semibold capitalize text-slate-800">{type}</span>
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-slate-700"
                              checked={checked}
                              onChange={() => {
                                setEmergencyFilters((prev) => {
                                  const current = new Set(prev.notificationTypes);
                                  if (checked) {
                                    current.delete(type);
                                  } else {
                                    current.add(type);
                                  }
                                  return { ...prev, notificationTypes: Array.from(current) };
                                });
                              }}
                            />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ) : null}
              {!notifications.length ? (
                <p className="text-sm text-slate-500 py-8 text-center">No notifications yet.</p>
              ) : (
                <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar">
                  {filteredNotifications.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 hover:shadow-sm transition">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-800">{item.message}</p>
                          <div className="mt-2 flex items-center gap-2">
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                              {item.type || item.event_type || "event"}
                            </span>
                            <span className="text-xs text-slate-400" title={formatDate(item.created_at)}>
                              {getRelativeTime(item.created_at)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {!filteredNotifications.length ? (
                    <p className="py-3 text-center text-xs text-slate-500">No notifications match the selected checkbox filters.</p>
                  ) : null}
                </div>
              )}
            </div>

            {/* Info grid */}
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  icon: "🔥",
                  title: "Fire Alert",
                  bg: "bg-gradient-to-br from-rose-50 to-red-50 border-rose-200",
                  desc: "Triggered automatically by IoT sensors. Highest priority — overrides everything.",
                },
                {
                  icon: "⚠️",
                  title: "Manual Emergency",
                  bg: "bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200",
                  desc: "Triggered by admin from this panel. Broadcasts custom message instantly.",
                },
                {
                  icon: "📋",
                  title: "Normal Mode",
                  bg: "bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-200",
                  desc: "Displays scheduled notices in order. Expired notices are hidden automatically.",
                },
              ].map((item) => (
                <div key={item.title} className={`rounded-2xl border p-5 shadow-sm ${item.bg}`}>
                  <p className="text-3xl mb-2">{item.icon}</p>
                  <p className="font-semibold text-slate-800">{item.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* DEVICES TAB */}
        {activeTab === "devices" ? (
          <div className="space-y-6">
            {/* IoT Device Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">IoT Device Status</h2>
                <button
                  type="button"
                  onClick={() => loadIotStatus(accessToken)}
                  disabled={refreshing.iot}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition disabled:opacity-50"
                >
                  <RefreshIcon className={`h-3.5 w-3.5 ${refreshing.iot ? 'animate-spin' : ''}`} />
                  {refreshing.iot ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
              <fieldset className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <legend className="px-1 text-sm font-semibold text-slate-700">Filter Device State</legend>
                <p className="mb-2 text-xs text-slate-500">Use checkboxes to include online or offline devices.</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { value: "online", label: "Online" },
                    { value: "offline", label: "Offline" },
                  ].map((option) => {
                    const checked = emergencyFilters.iotStates.includes(option.value);
                    return (
                      <label
                        key={option.value}
                        className={`cursor-pointer rounded-xl border px-3 py-2 transition-all ${
                          checked
                            ? "border-slate-700 bg-slate-100 shadow-sm"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-800">{option.label}</span>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-slate-700"
                            checked={checked}
                            onChange={() => {
                              setEmergencyFilters((prev) => {
                                const current = new Set(prev.iotStates);
                                if (checked) {
                                  current.delete(option.value);
                                } else {
                                  current.add(option.value);
                                }
                                const next = Array.from(current);
                                return {
                                  ...prev,
                                  iotStates: next.length ? next : ["online", "offline"],
                                };
                              });
                            }}
                          />
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {!iotDevices.length ? (
                <p className="text-sm text-slate-500 py-8 text-center">No heartbeat received yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-3 px-4">Device</th>
                        <th className="py-3 px-4">Last Seen</th>
                        <th className="py-3 px-4">Sensor</th>
                        <th className="py-3 px-4">Last Fire</th>
                        <th className="py-3 px-4">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredIotDevices.map((device) => {
                        const lastSeenMs = device.last_seen_at ? new Date(device.last_seen_at).getTime() : 0;
                        const stale = !lastSeenMs || Date.now() - lastSeenMs > 60 * 1000;
                        return (
                          <tr key={device.device_id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-medium text-slate-800">{device.device_id}</td>
                            <td className="py-3 px-4 text-slate-600">
                              {device.last_seen_at ? (
                                <span title={formatDate(device.last_seen_at)}>
                                  {getRelativeTime(device.last_seen_at)}
                                </span>
                              ) : "-"}
                            </td>
                            <td className="py-3 px-4 text-slate-600">{device.last_sensor_value ?? "-"}</td>
                            <td className="py-3 px-4 text-slate-600">
                              {device.last_fire_at ? (
                                <span title={formatDate(device.last_fire_at)}>
                                  {getRelativeTime(device.last_fire_at)}
                                </span>
                              ) : "-"}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                stale 
                                  ? "bg-rose-100 text-rose-700" 
                                  : "bg-emerald-100 text-emerald-700"
                              }`}>
                                {stale ? "Offline" : "Online"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!filteredIotDevices.length ? (
                    <p className="py-5 text-center text-xs text-slate-500">No devices match the selected checkbox filters.</p>
                  ) : null}
                </div>
              )}
            </div>

            {/* Display Board Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">Display Board Status</h2>
                <button
                  type="button"
                  onClick={() => loadBoards(accessToken)}
                  disabled={refreshing.boards}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition disabled:opacity-50"
                >
                  <RefreshIcon className={`h-3.5 w-3.5 ${refreshing.boards ? 'animate-spin' : ''}`} />
                  {refreshing.boards ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
              <fieldset className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <legend className="px-1 text-sm font-semibold text-slate-700">Filter Board State</legend>
                <p className="mb-2 text-xs text-slate-500">Use checkboxes to include online or offline boards.</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { value: "online", label: "Online" },
                    { value: "offline", label: "Offline" },
                  ].map((option) => {
                    const checked = emergencyFilters.boardStates.includes(option.value);
                    return (
                      <label
                        key={option.value}
                        className={`cursor-pointer rounded-xl border px-3 py-2 transition-all ${
                          checked
                            ? "border-slate-700 bg-slate-100 shadow-sm"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-800">{option.label}</span>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-slate-700"
                            checked={checked}
                            onChange={() => {
                              setEmergencyFilters((prev) => {
                                const current = new Set(prev.boardStates);
                                if (checked) {
                                  current.delete(option.value);
                                } else {
                                  current.add(option.value);
                                }
                                const next = Array.from(current);
                                return {
                                  ...prev,
                                  boardStates: next.length ? next : ["online", "offline"],
                                };
                              });
                            }}
                          />
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {!boards.length ? (
                <p className="text-sm text-slate-500 py-8 text-center">No board has registered yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-3 px-4">Board</th>
                        <th className="py-3 px-4">Location</th>
                        <th className="py-3 px-4">Last Seen</th>
                        <th className="py-3 px-4">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBoards.map((board) => {
                        const lastSeenMs = board.last_seen ? new Date(board.last_seen).getTime() : 0;
                        const stale = !lastSeenMs || Date.now() - lastSeenMs > 60 * 1000;
                        return (
                          <tr key={board.board_id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-medium text-slate-800">{board.name || board.board_id}</td>
                            <td className="py-3 px-4 text-slate-600">{board.location || "-"}</td>
                            <td className="py-3 px-4 text-slate-600">
                              {board.last_seen ? (
                                <span title={formatDate(board.last_seen)}>
                                  {getRelativeTime(board.last_seen)}
                                </span>
                              ) : "-"}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                stale 
                                  ? "bg-rose-100 text-rose-700" 
                                  : "bg-emerald-100 text-emerald-700"
                              }`}>
                                {stale ? "Offline" : "Online"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!filteredBoards.length ? (
                    <p className="py-5 text-center text-xs text-slate-500">No boards match the selected checkbox filters.</p>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </main>

      {/* Add custom scrollbar styles */}
      <style jsx global>{`
        @keyframes slide-up {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        
        .animate-slide-up {
          animation: slide-up 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}