import { APP_CONFIG } from "./config";

function baseUrl() {
  return APP_CONFIG.backendUrl.replace(/\/$/, "");
}

async function parseJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

async function adminRequest(path, token, method = "GET", body) {
  const isFormData = body && typeof body.append === "function";
  const response = await fetch(`${baseUrl()}${path}`, {
    method,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });
  return parseJson(response);
}

export async function fetchAdminProfile(token) {
  return adminRequest("/api/auth/me", token);
}

export async function fetchBoards(token) {
  return adminRequest("/api/boards", token);
}

export async function requestAdminSignup({ displayName, email, password }) {
  return adminRequest("/api/admin-requests/signup", null, "POST", { displayName, email, password });
}

export async function requestGoogleAdminApproval(token) {
  return adminRequest("/api/admin-requests/google", token, "POST");
}

export async function fetchAdminNotices(token) {
  return adminRequest("/api/notices", token);
}

export async function createNotice(token, notice) {
  return adminRequest("/api/notices", token, "POST", notice);
}

export async function updateNotice(token, noticeId, notice) {
  return adminRequest(`/api/notices/${encodeURIComponent(noticeId)}`, token, "PUT", notice);
}

export async function deleteNotice(token, noticeId) {
  return adminRequest(`/api/notices/${encodeURIComponent(noticeId)}`, token, "DELETE");
}

export async function deleteAllNotices(token) {
  return adminRequest("/api/notices", token, "DELETE");
}

export async function fetchActiveAlert(token) {
  return adminRequest("/api/alerts/active", token);
}

export async function triggerManualAlert(token, message) {
  return adminRequest("/api/alerts/manual", token, "POST", { message });
}

export async function resolveAlert(token, alertId) {
  return adminRequest(`/api/alerts/${encodeURIComponent(alertId)}/resolve`, token, "POST");
}

export async function fetchNotifications(token, limit = 25) {
  return adminRequest(`/api/notifications?limit=${limit}`, token);
}

export async function fetchIotStatus(token) {
  return adminRequest("/api/iot/status", token);
}

export async function fetchManagedIotDevices(token) {
  return adminRequest("/api/setup/iot-devices", token);
}

export async function deleteManagedIotDevice(token, deviceId) {
  return adminRequest(`/api/setup/iot-devices/${encodeURIComponent(deviceId)}`, token, "DELETE");
}

export async function fetchAdminRequests(token) {
  return adminRequest("/api/admin-requests", token);
}

export async function decideAdminRequest(token, requestId, decision) {
  return adminRequest("/api/admin-requests/approve", token, "POST", { requestId, decision });
}

export async function fetchDisplayState(boardId) {
  const url = boardId ? `${baseUrl()}/api/alerts/active?boardId=${encodeURIComponent(boardId)}` : `${baseUrl()}/api/alerts/active`;
  const response = await fetch(url);
  return parseJson(response);
}

export async function registerBoard(boardId, selectedYear) {
  const response = await fetch(`${baseUrl()}/api/boards/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      boardId,
      name: `Mobile display ${boardId}`,
      status: "online",
      metadata: { platform: "mobile", selectedYear },
    }),
  });
  return parseJson(response);
}

export async function sendBoardHeartbeat(boardId, selectedYear) {
  const response = await fetch(`${baseUrl()}/api/boards/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      boardId,
      status: "online",
      metadata: { platform: "mobile", selectedYear },
    }),
  });
  return parseJson(response);
}

export async function fetchSensorSnapshot() {
  const response = await fetch(`${baseUrl()}/api/iot/status-proxy`);
  return parseJson(response);
}

export async function fetchNotices(boardId) {
  const url = boardId ? `${baseUrl()}/api/notices/public?boardId=${encodeURIComponent(boardId)}` : `${baseUrl()}/api/notices/public`;
  const response = await fetch(url);
  return parseJson(response);
}
