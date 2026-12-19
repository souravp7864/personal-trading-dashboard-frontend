/**
 * Frontend Telegram API Client
 * Interacts with secure backend Telegram service endpoints.
 * Never handles or stores unmasked bot tokens on the client side.
 */

import { API_BASE } from "./apiConfig";
import { authFetch } from "./authApi";

export interface SanitizedTelegramConfig {
  botName?: string;
  hasToken: boolean;
  tokenPreview: string;
  chatId: string;
  enabled: boolean;
  buyEnabled: boolean;
  sellEnabled: boolean;
}

export interface NotificationHistoryItem {
  id: string;
  crypto: string;
  tradingPair: string;
  signalType: "BUY" | "SELL";
  signalPrice: number;
  timeframe: string;
  signalTime: string;
  candleTimestamp: number;
  indicator: string;
  deliveryStatus: "success" | "failed" | "duplicate" | "disabled";
  errorMessage?: string;
  telegramMessageId?: number;
  dedupKey: string;
  createdAt: string;
  retriedAt?: string;
}

export interface ProcessSignalPayload {
  symbol: string;
  signalType: "BUY" | "SELL";
  signalPrice: number;
  timeframe: string;
  candleTime: number;
  cryptoName?: string;
  indicatorName?: string;
  exchange?: string;
  marketType?: "crypto" | "indian";
}

export interface ProcessSignalResponse {
  success: boolean;
  status: "delivered" | "duplicate" | "disabled" | "failed";
  message: string;
  historyId?: string;
  dedupKey?: string;
  telegramMessageId?: number;
}

export interface DetectedChat {
  id: string | number;
  title?: string;
  username?: string;
  type: string;
  firstName?: string;
}

/**
 * Fetch current Telegram configuration from backend.
 */
export async function fetchTelegramConfig(): Promise<SanitizedTelegramConfig> {
  const res = await authFetch(`${API_BASE}/api/telegram/config`);
  if (!res.ok) throw new Error("Failed to load Telegram configuration");
  return res.json();
}

/**
 * Update Telegram configuration on backend.
 */
export async function updateTelegramConfig(updates: {
  botName?: string;
  botToken?: string;
  chatId?: string;
  enabled?: boolean;
  buyEnabled?: boolean;
  sellEnabled?: boolean;
}): Promise<{ success: boolean; config: SanitizedTelegramConfig }> {
  const res = await authFetch(`${API_BASE}/api/telegram/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error("Failed to save Telegram configuration");
  return res.json();
}

/**
 * Test Telegram bot connection via backend.
 */
export async function testTelegramConnection(botToken?: string): Promise<{
  ok: boolean;
  bot?: { id: number; firstName: string; username: string };
  message?: string;
  error?: string;
}> {
  const res = await authFetch(`${API_BASE}/api/telegram/test-connection`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ botToken }),
  });
  return res.json();
}

/**
 * Send test message to Telegram chat via backend.
 */
export async function sendTestTelegramMessage(params?: {
  botToken?: string;
  chatId?: string;
}): Promise<{
  success: boolean;
  messageId?: number;
  message?: string;
  error?: string;
}> {
  const res = await authFetch(`${API_BASE}/api/telegram/test-message`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params || {}),
  });
  return res.json();
}

/**
 * Auto-detect user or channel chat IDs from recent bot messages.
 */
export async function detectTelegramChats(botToken?: string): Promise<DetectedChat[]> {
  const url = botToken
    ? `${API_BASE}/api/telegram/detect-chat-id?token=${encodeURIComponent(botToken)}`
    : `${API_BASE}/api/telegram/detect-chat-id`;
  const res = await authFetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return data.chats || [];
}

/**
 * Send real-time BUY / SELL signal notification via backend.
 */
export async function sendSignalNotification(
  payload: ProcessSignalPayload
): Promise<ProcessSignalResponse> {
  const res = await authFetch(`${API_BASE}/api/telegram/signal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

/**
 * Fetch notification delivery history.
 */
export async function fetchNotificationHistory(): Promise<NotificationHistoryItem[]> {
  const res = await authFetch(`${API_BASE}/api/telegram/history`);
  if (!res.ok) throw new Error("Failed to load notification history");
  return res.json();
}

/**
 * Retry a failed notification.
 */
export async function retryNotification(id: string): Promise<ProcessSignalResponse> {
  const res = await authFetch(`${API_BASE}/api/telegram/retry/${encodeURIComponent(id)}`, {
    method: "POST",
  });
  return res.json();
}

/**
 * Clear notification history.
 */
export async function clearNotificationHistory(): Promise<{ success: boolean }> {
  const res = await authFetch(`${API_BASE}/api/telegram/history/clear`, {
    method: "POST",
  });
  return res.json();
}
