import type { Candle } from "../types/market";
import { getAuthToken } from "./authApi";

/**
 * Open a live kline WebSocket through the backend proxy.
 * Returns a handle with a `.close()` method.
 */
export function createMarketSocket(
  symbol: string,
  interval: string,
  onCandle: (candle: Candle) => void,
): { close: () => void } {
  const token = encodeURIComponent(getAuthToken());
  const ws = new WebSocket(
    `ws://localhost:3000/?symbol=${symbol}&interval=${interval}&token=${token}`,
  );

  ws.onmessage = (event) => {
    try {
      const candle = JSON.parse(event.data as string) as Candle;
      onCandle(candle);
    } catch {
      console.error("Failed to parse WebSocket message");
    }
  };

  ws.onerror = () => {
    console.error("WebSocket connection error");
  };

  return {
    close() {
      if (
        ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING
      ) {
        ws.close();
      }
    },
  };
}
