import { API_BASE } from "./apiConfig";
import { authFetch } from "./authApi";

export interface SavedPineScript {
  id: string;
  userId: string;
  creatorUsername: string;
  name: string;
  code: string;
  createdAt: string;
  updatedAt: string;
}

export async function fetchPineScripts(): Promise<SavedPineScript[]> {
  const res = await authFetch(`${API_BASE}/api/pine-scripts`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load saved scripts.");
  return data.scripts || [];
}

export async function savePineScript(payload: {
  id?: string;
  name: string;
  code: string;
}): Promise<SavedPineScript> {
  const res = await authFetch(`${API_BASE}/api/pine-scripts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to save script.");
  return data.script;
}

export async function deletePineScript(id: string): Promise<void> {
  const res = await authFetch(`${API_BASE}/api/pine-scripts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to delete script.");
}
