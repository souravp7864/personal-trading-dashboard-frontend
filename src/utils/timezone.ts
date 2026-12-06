import { TickMarkType, type Time } from "lightweight-charts";

const validTzCache = new Map<string, string>();
const dateKeyFormatterCache = new Map<string, Intl.DateTimeFormat>();

function resolveValidTimeZone(timeZone?: string): string {
  const candidate = timeZone || "Asia/Kolkata";
  const cached = validTzCache.get(candidate);
  if (cached) return cached;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    validTzCache.set(candidate, candidate);
    return candidate;
  } catch {
    validTzCache.set(candidate, "UTC");
    return "UTC";
  }
}

function getDateKeyFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = dateKeyFormatterCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dateKeyFormatterCache.set(tz, fmt);
  }
  return fmt;
}

function toDateFromChartTime(time: Time | number): Date {
  if (typeof time === "number") {
    return new Date(time * 1000);
  }
  if (typeof time === "string") {
    return new Date(time);
  }
  return new Date(Date.UTC(time.year, time.month - 1, time.day));
}

/**
 * Create a lightweight-charts localization timeFormatter for crosshair tooltips
 * in the configured IANA timezone.
 */
export function createChartTimeFormatter(
  timeZone?: string
): (time: Time) => string {
  const tz = resolveValidTimeZone(timeZone);
  const dateFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  return (time: Time) => {
    const date = toDateFromChartTime(time);
    const parts = dateFmt.formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("day")} ${get("month")} '${get("year")} ${get("hour")}:${get("minute")}`;
  };
}

/**
 * Create a lightweight-charts timeScale tickMarkFormatter in the configured IANA timezone.
 */
export function createChartTickMarkFormatter(
  timeZone?: string
): (time: Time, tickMarkType: TickMarkType) => string {
  const tz = resolveValidTimeZone(timeZone);

  const yearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric" });
  const monthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, month: "short" });
  const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric" });
  const timeFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const timeSecFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  return (time: Time, tickMarkType: TickMarkType) => {
    const date = toDateFromChartTime(time);
    switch (tickMarkType) {
      case TickMarkType.Year:
        return yearFmt.format(date);
      case TickMarkType.Month:
        return monthFmt.format(date);
      case TickMarkType.DayOfMonth:
        return dayFmt.format(date);
      case TickMarkType.TimeWithSeconds:
        return timeSecFmt.format(date);
      case TickMarkType.Time:
      default:
        return timeFmt.format(date);
    }
  };
}

/**
 * Return a YYYY-MM-DD date key for a Unix timestamp (seconds) in the given IANA timezone.
 */
export function getDateKeyInTimezone(
  timestampSec: number,
  timeZone?: string
): string {
  const tz = resolveValidTimeZone(timeZone);
  return getDateKeyFormatter(tz).format(new Date(timestampSec * 1000));
}
