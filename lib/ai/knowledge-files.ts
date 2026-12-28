// Reads a knowledge folder (one CSV per record type + manifest.json). If the client's files use other file or column names, only mapping.json changes.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { KnowledgeFile, KnowledgeRecord } from "./knowledge";

/** CSV with quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]; let cell = "", quoted = false; const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false; else cell += c }
    else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1)!.push(cell); cell = "" }
    else if (c === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]) }
    else if (c !== "\r") cell += c;
  }
  if (quoted) throw new Error("A quote in the CSV is never closed");
  rows.at(-1)!.push(cell);
  const [head, ...body] = rows.filter(r => r.some(c => c.trim())); if (!head) return [];
  const names = head.map(h => h.trim());
  return body.map((r, n) => { if (r.length !== names.length) throw new Error(`Row ${n + 2} has ${r.length} columns, the first line has ${names.length}`); return Object.fromEntries(names.map((h, i) => [h, r[i].trim()])) });
}
export interface Mapping { files: Record<string, string>; columns: Record<string, Record<string, string>> }
const signals = (s: string) => s.split(";").map(x => x.trim()).filter(Boolean).map(x => { const [competency_id, side] = x.split("."); return { competency_id, direction: side === "shows" ? "supporting" : side === "against" ? "contrary" : side } });

export function readKnowledgeFolder(folder: string, mapping: Mapping): KnowledgeFile {
  const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as { release_id: string; counts: Record<string, number> }, records: KnowledgeRecord[] = [], counts = { ...manifest.counts };
  for (const [kind, name] of Object.entries(mapping.files)) {
    const path = join(folder, name); if (!existsSync(path)) continue; // the count check reports a missing file
    let rows: Record<string, string>[]; try { rows = parseCsv(readFileSync(path, "utf8")) } catch (e) { throw new Error(`${name}: ${(e as Error).message}`) }
    const rename = mapping.columns[kind] ?? {}; // { "their column": "our column" }
    rows = rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [rename[k] ?? k, v])));
    if (kind === "config") { records.push({ kind, id: "engine", data: Object.fromEntries(rows.map(r => [r.setting, Number(r.value)])) }); if (counts.config === rows.length) counts.config = 1; continue }
    for (const { id, ...data } of rows) records.push({ kind: kind as KnowledgeRecord["kind"], id, data: kind === "pattern" ? { ...data, signals: signals(data.signals ?? ""), counter_signals: signals(data.counter_signals ?? "") } : data });
  }
  return { release_id: manifest.release_id, counts, records };
}
export const loadKnowledge = (folder: string): KnowledgeFile => { const own = join(folder, "mapping.json"); return readKnowledgeFolder(folder, JSON.parse(readFileSync(existsSync(own) ? own : join(folder, "..", "mapping.json"), "utf8")) as Mapping) };
