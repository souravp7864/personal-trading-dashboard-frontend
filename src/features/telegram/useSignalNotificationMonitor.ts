import { useEffect, useRef } from "react";
import type { ActiveIndicator, PineAlertCondition, PineCustomMarker } from "../../types/chart";
import type { Candle, Interval } from "../../types/market";
import { sendSignalNotification } from "../../services/telegramApi";
import { fetchKlines } from "../../services/marketApi";
import { executePineScript } from "../pine/pineEngine";
import { getTimeframeSeconds } from "../pine/pineRuntime";
import { hydrateIndicatorScript } from "../indicators/indicatorPersistence";

interface SignalMonitorProps {
  symbol: string;
  interval: Interval;
  candles: Candle[];
  activeIndicators: ActiveIndicator[];
  watchlist?: string[];
  browserNotificationsEnabled?: boolean;
}

function showBrowserPushNotification(
  marketSymbol: string,
  signalType: "BUY" | "SELL",
  price: number,
  timeframe: string,
  indicatorName: string
) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(`${signalType} Signal: ${marketSymbol} (${timeframe.toUpperCase()})`, {
      body: `${indicatorName} triggered ${signalType} at ${price}`,
      tag: `${marketSymbol}_${timeframe}_${signalType}`,
    });
  } catch {
    /* ignore notification errors */
  }
}

function dispatchSignalsForMarket(params: {
  marketSymbol: string;
  marketInterval: Interval;
  marketCandles: Candle[];
  indicators: {
    instanceId: string;
    name: string;
    visible: boolean;
    markers?: PineCustomMarker[];
    alerts?: PineAlertCondition[];
  }[];
  dispatchedKeys: Set<string>;
  browserNotificationsEnabled: boolean;
}) {
  const {
    marketSymbol,
    marketInterval,
    marketCandles,
    indicators,
    dispatchedKeys,
    browserNotificationsEnabled,
  } = params;

  if (!marketCandles || marketCandles.length === 0 || indicators.length === 0) {
    return;
  }

  const latestCandle = marketCandles[marketCandles.length - 1];
  const prevCandle =
    marketCandles.length > 1 ? marketCandles[marketCandles.length - 2] : null;
  const intervalSec = getTimeframeSeconds(marketInterval);
  const nowSec = Math.floor(Date.now() / 1000);
  const isLatestClosed = nowSec >= latestCandle.time + intervalSec;
  const confirmedCandle = isLatestClosed ? latestCandle : prevCandle;

  if (!confirmedCandle) {
    return;
  }

  indicators.forEach((ind) => {
    if (!ind.visible) return;

    // 1. Check custom markers (BUY/SELL shapes) on the completed candle only
    if (ind.markers && ind.markers.length > 0) {
      ind.markers.forEach((marker) => {
        if (marker.time !== confirmedCandle.time) return;

        const isBuy =
          marker.text?.toUpperCase().includes("BUY") ||
          marker.shape === "arrowUp" ||
          marker.position === "belowBar";
        const isSell =
          marker.text?.toUpperCase().includes("SELL") ||
          marker.shape === "arrowDown" ||
          marker.position === "aboveBar";

        if (!isBuy && !isSell) return;

        const signalType: "BUY" | "SELL" = isBuy ? "BUY" : "SELL";

        const clientKey = `${marketSymbol}:${marketInterval}:${ind.instanceId}:${signalType}:${confirmedCandle.time}`;
        if (dispatchedKeys.has(clientKey)) return;
        dispatchedKeys.add(clientKey);

        if (browserNotificationsEnabled) {
          showBrowserPushNotification(
            marketSymbol,
            signalType,
            confirmedCandle.close,
            marketInterval,
            ind.name
          );
        }

        sendSignalNotification({
          symbol: marketSymbol,
          signalType,
          signalPrice: confirmedCandle.close,
          timeframe: marketInterval.toUpperCase(),
          candleTime: confirmedCandle.time,
          indicatorName: ind.name,
          exchange: "BINANCE",
        }).catch((err) => {
          console.error("[SignalMonitor] Notification error:", err);
        });
      });
    }

    // 2. Check custom alerts (alertcondition) on the completed candle only
    if (ind.alerts && ind.alerts.length > 0) {
      ind.alerts.forEach((alert) => {
        const triggeredOnConfirmed =
          (Array.isArray(alert.triggerTimes) &&
            alert.triggerTimes.includes(confirmedCandle.time)) ||
          (isLatestClosed && alert.triggeredOnLatest);
        if (!alert.enabled || !triggeredOnConfirmed) return;

        const isBuy = alert.title.toUpperCase().includes("BUY");
        const isSell = alert.title.toUpperCase().includes("SELL");
        if (!isBuy && !isSell) return;

        const signalType: "BUY" | "SELL" = isBuy ? "BUY" : "SELL";
        const clientKey = `${marketSymbol}:${marketInterval}:${ind.instanceId}:${signalType}:${confirmedCandle.time}`;
        if (dispatchedKeys.has(clientKey)) return;
        dispatchedKeys.add(clientKey);

        if (browserNotificationsEnabled) {
          showBrowserPushNotification(
            marketSymbol,
            signalType,
            confirmedCandle.close,
            marketInterval,
            ind.name
          );
        }

        sendSignalNotification({
          symbol: marketSymbol,
          signalType,
          signalPrice: confirmedCandle.close,
          timeframe: marketInterval.toUpperCase(),
          candleTime: confirmedCandle.time,
          indicatorName: ind.name,
          exchange: "BINANCE",
        }).catch((err) => {
          console.error("[SignalMonitor] Alert notification error:", err);
        });
      });
    }
  });
}

/**
 * Monitors active indicators on confirmed candles for real-time BUY & SELL signals
 * across both the active chart AND all markets in the user's Watchlist.
 * Dispatches detected signals to backend Telegram delivery and browser push notifications.
 */
export function useSignalNotificationMonitor({
  symbol,
  interval,
  candles,
  activeIndicators,
  watchlist = [],
  browserNotificationsEnabled = true,
}: SignalMonitorProps) {
  const dispatchedKeysRef = useRef<Set<string>>(new Set());

  // Request desktop notification permission once if supported and still default
  useEffect(() => {
    if (
      browserNotificationsEnabled &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission().catch(() => {
        /* ignore permission prompt dismissal */
      });
    }
  }, [browserNotificationsEnabled]);

  // 1. Immediate check for the active chart's loaded/live candles
  useEffect(() => {
    dispatchSignalsForMarket({
      marketSymbol: symbol,
      marketInterval: interval,
      marketCandles: candles,
      indicators: activeIndicators.map((ind) => ({
        instanceId: ind.instanceId,
        name: ind.name,
        visible: ind.visible,
        markers: ind.customMarkers,
        alerts: ind.customAlerts,
      })),
      dispatchedKeys: dispatchedKeysRef.current,
      browserNotificationsEnabled,
    });
  }, [symbol, interval, candles, activeIndicators, browserNotificationsEnabled]);

  // 2. Background scanner for ALL markets in the Watchlist
  useEffect(() => {
    const pineIndicators = activeIndicators
      .map(hydrateIndicatorScript)
      .filter((ind) => ind.visible && Boolean(ind.pineScript));

    if (watchlist.length === 0 || pineIndicators.length === 0) return;

    let cancelled = false;

    async function scanWatchlist() {
      const markets = Array.from(new Set(watchlist));
      await Promise.allSettled(
        markets.map(async (marketSymbol) => {
          try {
            const marketCandles = await fetchKlines(marketSymbol, interval, 300);
            if (cancelled || marketCandles.length === 0) return;

            const evaluated = pineIndicators.map((ind) => {
              try {
                const res = executePineScript(ind.pineScript!, marketCandles, {
                  timeframe: interval,
                  inputOverrides: ind.inputOverrides,
                });
                const mergedAlerts = res.alerts.map((a) => {
                  const prev = ind.customAlerts?.find(
                    (p) => p.id === a.id || p.title === a.title
                  );
                  return prev ? { ...a, enabled: prev.enabled } : a;
                });
                return {
                  instanceId: ind.instanceId,
                  name: res.title || ind.name,
                  visible: ind.visible,
                  markers: res.success ? res.markers : [],
                  alerts: res.success ? mergedAlerts : [],
                };
              } catch {
                return {
                  instanceId: ind.instanceId,
                  name: ind.name,
                  visible: ind.visible,
                  markers: [],
                  alerts: [],
                };
              }
            });

            dispatchSignalsForMarket({
              marketSymbol,
              marketInterval: interval,
              marketCandles,
              indicators: evaluated,
              dispatchedKeys: dispatchedKeysRef.current,
              browserNotificationsEnabled,
            });
          } catch {
            /* skip failed market fetch */
          }
        })
      );
    }

    scanWatchlist();
    const timerId = window.setInterval(scanWatchlist, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(timerId);
    };
  }, [watchlist, interval, activeIndicators, browserNotificationsEnabled]);
}
