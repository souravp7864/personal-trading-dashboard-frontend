import { API_BASE } from "./apiConfig";

const AUTH_TOKEN_KEY = "cryptoChart_authToken";

export type UserRole = "SUPER_ADMIN" | "ADMIN";

export interface AuthUser {
  id: string;
  username: string;
  displayName?: string;
  role: UserRole;
  createdAt?: string;
}

export function getAuthToken(): string {
  return localStorage.getItem(AUTH_TOKEN_KEY) || "";
}

export function setAuthToken(token: string) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

export function authHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const token = getAuthToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

export async function authFetch(input: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, {
    ...init,
    headers: authHeaders(init?.headers),
  });
  if (res.status === 401) {
    clearAuthToken();
    window.dispatchEvent(new Event("cryptoChart_unauthorized"));
  }
  return res;
}

export async function login(
  username: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Login failed.");
  }
  setAuthToken(data.token);
  return data;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const token = getAuthToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    clearAuthToken();
    return null;
  }
  const data = await res.json();
  return data.user || null;
}

export async function fetchUsers(): Promise<AuthUser[]> {
  const res = await authFetch(`${API_BASE}/api/users`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load users.");
  return data.users || [];
}

export async function createUser(payload: {
  username: string;
  password: string;
  role: UserRole;
}): Promise<AuthUser> {
  const res = await authFetch(`${API_BASE}/api/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to create user.");
  return data.user;
}

export async function updateProfile(payload: {
  displayName?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<AuthUser> {
  const res = await authFetch(`${API_BASE}/api/auth/profile`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to update profile.");
  return data.user;
}

export async function updateUserPassword(userId: string, password: string): Promise<void> {
  const res = await authFetch(`${API_BASE}/api/users/${encodeURIComponent(userId)}/password`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to update user password.");
}

export async function deleteUser(userId: string): Promise<void> {
  const res = await authFetch(`${API_BASE}/api/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to delete user.");
}
