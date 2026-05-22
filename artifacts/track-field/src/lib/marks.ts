import { Event } from "../types";

export function parseTrackMark(mark: string): number | null {
  if (!mark || mark.trim() === "") return null;
  const parts = mark.split(":");
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const s = parseFloat(parts[1]);
    if (isNaN(m) || isNaN(s)) return null;
    return m * 60 + s;
  }
  const s = parseFloat(mark);
  if (isNaN(s)) return null;
  return s;
}

export function formatTrackMark(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(2).padStart(5, "0");
  if (m > 0) return `${m}:${s}`;
  return seconds.toFixed(2);
}

export function parseFieldFeetInches(mark: string): number | null {
  if (!mark || mark.trim() === "") return null;
  // e.g., "15-04" or "15'4"
  const match = mark.match(/(\d+)(?:-|')(\d+(?:\.\d+)?)(")?/);
  if (match) {
    const feet = parseInt(match[1], 10);
    const inches = parseFloat(match[2]);
    if (isNaN(feet) || isNaN(inches)) return null;
    return feet + inches / 12;
  }
  const feetOnly = parseFloat(mark);
  if (isNaN(feetOnly)) return null;
  return feetOnly;
}

export function formatFieldFeetInches(feetDecimal: number): string {
  const feet = Math.floor(feetDecimal);
  const inches = Math.round((feetDecimal - feet) * 12);
  return `${feet}-${inches.toString().padStart(2, "0")}`;
}

export function parseMark(mark: string, event: Event): number | null {
  if (event.unit === "time") return parseTrackMark(mark);
  if (event.unit === "feet-inches") return parseFieldFeetInches(mark);
  const num = parseFloat(mark);
  return isNaN(num) ? null : num;
}

export function formatMark(markVal: number | null, event: Event): string {
  if (markVal === null) return "";
  if (event.unit === "time") return formatTrackMark(markVal);
  if (event.unit === "feet-inches") return formatFieldFeetInches(markVal);
  return markVal.toFixed(2);
}

export function computeBestMark(marks: string[], event: Event): string | undefined {
  const parsed = marks.map((m) => parseMark(m, event)).filter((m): m is number => m !== null);
  if (parsed.length === 0) return undefined;
  
  const best = event.scoringDirection === "lower" ? Math.min(...parsed) : Math.max(...parsed);
  return formatMark(best, event);
}
