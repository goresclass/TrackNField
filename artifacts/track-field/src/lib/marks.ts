import { Event } from "../types";

// ─── Track (time) ────────────────────────────────────────────────────────────

export function parseTrackMark(mark: string): number | null {
  if (!mark || mark.trim() === "") return null;
  const trimmed = mark.trim();
  const parts = trimmed.split(":");
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const s = parseFloat(parts[1]);
    if (isNaN(m) || isNaN(s)) return null;
    return m * 60 + s;
  }
  const s = parseFloat(trimmed);
  if (isNaN(s)) return null;
  return s;
}

export function formatTrackMark(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(2).padStart(5, "0");
  if (m > 0) return `${m}:${s}`;
  return seconds.toFixed(2);
}

// ─── Field (feet-inches) ─────────────────────────────────────────────────────
//
// Accepted input formats (all equivalent):
//   15-04      15-04.5    (dash separator)
//   15'04"     15'4.5"    (apostrophe / quote)
//   15 04      15 4.5     (space separator)
//   15'4       15' 4.5    (apostrophe, optional quote, optional space)
//
// Stored/displayed format:  15'04"   or   15'04.5"
// — Using apostrophe+quote prevents Excel from treating the value as a date.
//
// Precision: nearest ½ inch (0.5)

export function parseFieldFeetInches(mark: string): number | null {
  if (!mark || mark.trim() === "") return null;
  const trimmed = mark.trim();

  // Match: <feet> <sep> <inches[.fraction]> [optional "]
  // sep = dash, apostrophe, or one-or-more spaces
  const match = trimmed.match(/^(\d+)\s*[-'\s]\s*(\d+(?:[.,]\d+)?)"?$/);
  if (match) {
    const feet = parseInt(match[1], 10);
    const inches = parseFloat(match[2].replace(",", "."));
    if (isNaN(feet) || isNaN(inches)) return null;
    return feet + inches / 12;
  }

  // Plain decimal feet fallback (e.g. "14.5")
  const feetOnly = parseFloat(trimmed);
  if (!isNaN(feetOnly)) return feetOnly;

  return null;
}

/**
 * Round to nearest half-inch and format as  15'04"  or  15'04.5"
 * This format is safe in CSV — Excel won't auto-convert it to a date.
 */
export function formatFieldFeetInches(feetDecimal: number): string {
  const totalInches = feetDecimal * 12;
  // Round to nearest 0.5 inch
  const roundedInches = Math.round(totalInches * 2) / 2;

  const feet = Math.floor(roundedInches / 12);
  const inches = roundedInches % 12;

  // Show ".5" only when needed
  const inchesStr = inches % 1 === 0
    ? inches.toFixed(0).padStart(2, "0")
    : inches.toFixed(1).padStart(4, "0");

  return `${feet}'${inchesStr}"`;
}

// ─── Generic ─────────────────────────────────────────────────────────────────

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
  const parsed = marks
    .map((m) => parseMark(m, event))
    .filter((m): m is number => m !== null);
  if (parsed.length === 0) return undefined;
  const best =
    event.scoringDirection === "lower"
      ? Math.min(...parsed)
      : Math.max(...parsed);
  return formatMark(best, event);
}
