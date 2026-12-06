const rawApiBase = (import.meta.env.VITE_API_URL || "http://localhost:3000").trim();

export const API_BASE = rawApiBase.replace(/\/+$/, "");

const rawWsBase = (
  import.meta.env.VITE_WS_URL || API_BASE.replace(/^http/, "ws")
).trim();

export const WS_BASE = rawWsBase.replace(/\/+$/, "");
