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

/** 24-hour rolling ticker for one symbol. */
export interface Ticker24h {
  symbol: string;
  lastPrice: number;
  priceChange: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  volume: number;
  quoteVolume: number;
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

/** Splits a trading pair symbol (e.g. "ETHBTC", "BTCUSDT") into base and quote assets. */
export function splitTradingPair(symbol: string): { base: string; quote: string } {
  const upper = symbol.toUpperCase();
  for (const q of KNOWN_QUOTES) {
    if (upper.endsWith(q) && upper.length > q.length) {
      return { base: upper.slice(0, upper.length - q.length), quote: q };
    }
  }
  return { base: upper, quote: "" };
}
