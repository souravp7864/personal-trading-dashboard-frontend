export type MarketMode = "crypto" | "indian";
export type IndianExchangeFilter = "ALL" | "NSE" | "BSE" | "FUTURES";

/** A single OHLCV candle. */
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Binance symbol metadata. */
export interface SymbolInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
}

/** 24-hour rolling ticker / quote for one symbol. */
export interface Ticker24h {
  symbol: string;
  lastPrice: number;
  priceChange: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  volume: number;
  quoteVolume: number;
  currency?: string;
  exchangeName?: string;
  marketState?: string;
  dataStatus?: "REGULAR" | "DELAYED" | "CLOSED";
  lastUpdated?: number;
  isDelayed?: boolean;
}

/** All timeframes supported by Binance. */
export const INTERVALS = [
  "1m", "3m", "5m", "15m", "30m",
  "1h", "2h", "4h", "6h", "12h",
  "1d", "3d", "1w", "1M",
] as const;

export type Interval = (typeof INTERVALS)[number];

const KNOWN_QUOTES = [
  "USDT", "FDUSD", "USDC", "TUSD", "BUSD", "AEUR", "EURI", "USD1",
  "EUR", "TRY", "BRL", "GBP", "AUD", "JPY", "INR", "CAD", "CHF", "NZD",
  "CNH", "SGD", "HKD", "IDR", "UAH", "PLN", "RON", "ARS", "ZAR", "NGN",
  "BTC", "ETH", "BNB", "XRP", "SOL", "DOGE", "DAI", "TRX", "USD",
];

/** Splits a trading pair or Indian stock symbol into base and quote/exchange labels. */
export function splitTradingPair(symbol: string): { base: string; quote: string } {
  const upper = symbol.toUpperCase();
  if (upper === "NASDAQ" || upper === "US100") return { base: "NASDAQ", quote: "US100" };
  if (upper === "DJI" || upper === "US30") return { base: "DOW JONES", quote: "US30" };
  if (upper === "DXY") return { base: "DXY", quote: "TVC" };
  if (upper === "^NSEI") return { base: "NIFTY 50", quote: "INDEX" };
  if (upper === "^NSEBANK") return { base: "BANK NIFTY", quote: "INDEX" };
  if (upper === "^BSESN") return { base: "SENSEX", quote: "INDEX" };
  if (upper === "^CNXIT") return { base: "NIFTY IT", quote: "INDEX" };
  if (upper === "NIFTY_FIN_SERVICE.NS") return { base: "FINNIFTY", quote: "INDEX" };
  if (upper === "NIFTY_MIDCAP_100.NS") return { base: "MIDCPNIFTY", quote: "INDEX" };
  if (upper === "CRUDEOIL1!") return { base: "CRUDEOIL1!", quote: "MCX" };
  if (upper === "NATURALGAS1!") return { base: "NATURALGAS1!", quote: "MCX" };
  if (upper.endsWith("1!") || upper.endsWith("2!")) return { base: upper, quote: "FUT" };
  if (upper.endsWith(".NS")) return { base: upper.slice(0, -3), quote: "NSE" };
  if (upper.endsWith(".BO")) return { base: upper.slice(0, -3), quote: "BSE" };

  for (const q of KNOWN_QUOTES) {
    if (upper.endsWith(q) && upper.length > q.length) {
      return { base: upper.slice(0, upper.length - q.length), quote: q };
    }
  }
  return { base: upper, quote: "" };
}
