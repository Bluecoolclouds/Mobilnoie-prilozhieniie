export function parseAllTimeQueryFlag(value: unknown): boolean | null {
  if (value === undefined) return false;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

export function getDailyChartStart(from: Date, to: Date, maxDays = 365): Date {
  const maxRangeStart = new Date(to);
  maxRangeStart.setUTCDate(maxRangeStart.getUTCDate() - (maxDays - 1));
  return from > maxRangeStart ? from : maxRangeStart;
}