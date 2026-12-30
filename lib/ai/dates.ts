// Finds dates written in a note. Code does this, not the AI, so the year and format are always right.
export interface FoundDate { date: string; start: number; end: number }
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const M = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const iso = (y: number, m: number, d: number) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null };

/** A date without a year means the latest such date that is not after the note. */
export function findDates(text: string, noteDate: string): FoundDate[] {
  const out: FoundDate[] = [];
  const add = (m: RegExpMatchArray, d: string, mon: number, y?: string) => {
    const start = m.index!, end = start + m[0].length; if (out.some(x => start < x.end && end > x.start)) return;
    let date: string | null;
    if (y) date = iso(Number(y.length === 2 ? "20" + y : y), mon, Number(d));
    else { const year = Number(noteDate.slice(0, 4)); date = iso(year, mon, Number(d)); if (date && date > noteDate) date = iso(year - 1, mon, Number(d)) }
    if (date) out.push({ date, start, end });
  };
  const mon = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) add(m, m[3], Number(m[2]), m[1]);
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) add(m, m[1], Number(m[2]), m[3]); // day first, as in India
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)?[ -]${M}\\b(?:,? (\\d{4})\\b)?`, "gi"))) add(m, m[1], mon(m[2]), m[3]);
  for (const m of text.matchAll(new RegExp(`\\b${M} (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4})\\b)?`, "gi"))) add(m, m[2], mon(m[1]), m[3]);
  return out.sort((a, b) => a.start - b.start);
}

/** One part for every different date in these words. A period ("from 3 to 10 May") stays one part. Used when the AI puts two events into one item. */
export function datedParts(text: string, found: FoundDate[], start: number, end: number): { date: string; start: number; end: number }[] {
  const inside = found.filter(d => d.start >= start && d.end <= end), first = inside.filter((d, i) => inside.findIndex(x => x.date === d.date) === i && !(i > 0 && /^\s*(?:to|till|until|se|-|–)\s*$/i.test(text.slice(inside[i - 1].end, d.start))));
  const sentence = (at: number) => { const before = [...text.slice(start, at).matchAll(/[.!?।\n]+\s+/g)].at(-1); return before ? start + before.index! + before[0].length : start };
  return first.map((d, i) => { const from = sentence(d.start), next = first.slice(i + 1).map(n => sentence(n.start)).find(s => s > from) ?? end; return { date: d.date, start: from, end: from + text.slice(from, next).trimEnd().length } });
}

/** The date of an event: written in the sentence itself, else the last date before it, else the only date in the note. */
export function dateOf(found: FoundDate[], start: number, end: number, words: { start: number; end: number } | null): { date: string; sure: boolean } | null {
  const named = words && found.find(d => d.start < words.end && d.end > words.start); if (named) return { date: named.date, sure: named.start < end && named.end > start };
  const inside = found.filter(d => d.start >= start && d.end <= end); if (inside.length === 1) return { date: inside[0].date, sure: true };
  if (inside.length > 1) return null;
  const before = found.filter(d => d.end <= start).at(-1) ?? (new Set(found.map(d => d.date)).size === 1 ? found[0] : undefined);
  return before ? { date: before.date, sure: false } : null;
}
