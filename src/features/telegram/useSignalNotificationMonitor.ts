import { useEffect, useRef } from "react";
import type { ActiveIndicator, PineAlertCondition, PineCustomMarker } from "../../types/chart";
import type { Candle, Interval } from "../../types/market";
import { sendSignalNotification } from "../../services/telegramApi";
import { fetchKlines } from "../../services/marketApi";
import { executePineScript } from "../pine/pineEngine";
import { getTimeframeSeconds } from "../pine/pineRuntime";
import { hydrateIndicatorScript } from "../indicators/indicatorPersistence";

interface MarketMonitorConfig {
  watchlist: string[];
  indicators: ActiveIndicator[];
  interval: Interval;
}

interface SignalMonitorProps {
  symbol: string;
  interval: Interval;
  candles: Candle[];
  activeIndicators: ActiveIndicator[];
  watchlist?: string[];
  cryptoConfig?: MarketMonitorConfig;
  indianConfig?: MarketMonitorConfig;
  browserNotificationsEnabled?: boolean;
}

function isIndianSymbol(symbol: string): boolean {
  const clean = symbol.toUpperCase().trim();
  return (
    clean.endsWith(".NS") ||
    clean.endsWith(".BO") ||
    clean.startsWith("^NSE") ||
    clean.startsWith("^BSE") ||
    clean.startsWith("^CNX") ||
    clean.endsWith("1!") ||
    clean.endsWith("2!")
  );
}

function resolveExchange(symbol: string, marketType: "crypto" | "indian"): string {
  if (marketType === "indian") {
    const clean = symbol.toUpperCase().trim();
    return clean.endsWith(".BO") || clean.startsWith("^BSE") ? "BSE" : "NSE";
  }
  return "BINANCE";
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
  marketType: "crypto" | "indian";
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
    marketType,
    marketInterval,
    marketCandles,
    indicators,
    dispatchedKeys,
    browserNotificationsEnabled,
  } = params;
  const exchange = resolveExchange(marketSymbol, marketType);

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

        const clientKey = `${marketType}:${marketSymbol}:${marketInterval}:${ind.instanceId}:${signalType}:${confirmedCandle.time}`;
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
          exchange,
          marketType,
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
        const clientKey = `${marketType}:${marketSymbol}:${marketInterval}:${ind.instanceId}:${signalType}:${confirmedCandle.time}`;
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
          exchange,
          marketType,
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
  cryptoConfig,
  indianConfig,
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
    const activeMarketType: "crypto" | "indian" = isIndianSymbol(symbol) ? "indian" : "crypto";
    dispatchSignalsForMarket({
      marketSymbol: symbol,
      marketType: activeMarketType,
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

  const scanHelper = useRef(
    async (
      marketType: "crypto" | "indian",
      targetWatchlist: string[],
      targetIndicators: ActiveIndicator[],
      targetInterval: Interval,
      pushEnabled: boolean,
      isCancelled: () => boolean
    ) => {
      const pineIndicators = targetIndicators
        .map(hydrateIndicatorScript)
        .filter((ind) => ind.visible && Boolean(ind.pineScript));
      if (targetWatchlist.length === 0 || pineIndicators.length === 0) return;

      const markets = Array.from(new Set(targetWatchlist)).filter((sym) =>
        marketType === "indian" ? isIndianSymbol(sym) : !isIndianSymbol(sym)
      );
      if (markets.length === 0) return;
      await Promise.allSettled(
        markets.map(async (marketSymbol) => {
          try {
            const marketCandles = await fetchKlines(marketSymbol, targetInterval, 300);
            if (isCancelled() || marketCandles.length === 0) return;

            const evaluated = pineIndicators.map((ind) => {
              try {
                const res = executePineScript(ind.pineScript!, marketCandles, {
                  timeframe: targetInterval,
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
              marketType,
              marketInterval: targetInterval,
              marketCandles,
              indicators: evaluated,
              dispatchedKeys: dispatchedKeysRef.current,
              browserNotificationsEnabled: pushEnabled,
            });
          } catch {
            /* skip failed market fetch */
          }
        })
      );
    }
  );

  // 2. Separate background scanner for Crypto Watchlist + Crypto Indicators
  const cWatchlist = cryptoConfig?.watchlist ?? watchlist;
  const cIndicators = cryptoConfig?.indicators ?? activeIndicators;
  const cInterval = cryptoConfig?.interval ?? interval;

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      scanHelper.current(
        "crypto",
        cWatchlist,
        cIndicators,
        cInterval,
        browserNotificationsEnabled,
        () => cancelled
      );
    };
    run();
    const timerId = window.setInterval(run, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timerId);
    };
  }, [cWatchlist, cIndicators, cInterval, browserNotificationsEnabled]);

  // 3. Separate background scanner for Indian Market Watchlist + Indian Market Indicators
  const iWatchlist = indianConfig?.watchlist;
  const iIndicators = indianConfig?.indicators;
  const iInterval = indianConfig?.interval;

  useEffect(() => {
    if (!iWatchlist || !iIndicators || !iInterval || iWatchlist.length === 0) return;
    let cancelled = false;
    const run = () => {
      scanHelper.current(
        "indian",
        iWatchlist,
        iIndicators,
        iInterval,
        browserNotificationsEnabled,
        () => cancelled
      );
    };
    run();
    const timerId = window.setInterval(run, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timerId);
    };
  }, [iWatchlist, iIndicators, iInterval, browserNotificationsEnabled]);
}
