import { APP_CONFIG } from "./config";

function baseUrl() {
  return APP_CONFIG.backendUrl.replace(/\/$/, "");
}

async function parseJson(response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

export async function fetchAdminProfile(token) {
  const response = await fetch(`${baseUrl()}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJson(response);
}

export async function fetchBoards(token) {
  const response = await fetch(`${baseUrl()}/api/boards`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJson(response);
}

export async function fetchDisplayState(boardId) {
  const url = boardId ? `${baseUrl()}/api/alerts/active?boardId=${encodeURIComponent(boardId)}` : `${baseUrl()}/api/alerts/active`;
  const response = await fetch(url);
  return parseJson(response);
}

export async function fetchNotices(boardId) {
  const url = boardId ? `${baseUrl()}/api/notices/public?boardId=${encodeURIComponent(boardId)}` : `${baseUrl()}/api/notices/public`;
  const response = await fetch(url);
  return parseJson(response);
}
