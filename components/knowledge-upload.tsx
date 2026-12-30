"use client";

// Admin uploads a new Master RAG release. It is checked and staged. Activating it is a separate step on the same tab.
import { useState } from "react";
import { aiApi } from "@/lib/api-ai";
import type { KnowledgeRelease } from "@/lib/types";

export function KnowledgeUpload({ onSaved }: { onSaved: (releases: KnowledgeRelease[]) => void }) {
  const [files, setFiles] = useState<{ master?: File; manifest?: File }>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  async function send() {
    if (!files.master || !files.manifest) return;
    setBusy(true); setNote(null);
    try { onSaved(await aiApi.uploadRelease(await files.master.text(), await files.manifest.text())); setNote({ bad: false, text: "The file was checked and loaded. Look at the result in the list, then activate it." }) }
    catch (e) { setNote({ bad: true, text: e instanceof Error ? e.message : "The upload did not work" }) } finally { setBusy(false) }
  }
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-xs">
      <h2 className="text-base font-semibold text-slate-900">Upload a new knowledge version</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <label>Master.json<input type="file" accept=".json" className="mt-1 block w-full" onChange={(e) => setFiles((f) => ({ ...f, master: e.target.files?.[0] }))} /></label>
        <label>Manifest.json<input type="file" accept=".json" className="mt-1 block w-full" onChange={(e) => setFiles((f) => ({ ...f, manifest: e.target.files?.[0] }))} /></label>
      </div>
      <button type="button" disabled={busy || !files.master || !files.manifest} onClick={() => void send()} className="mt-4 rounded-lg bg-[#0B4FCD] px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? "Checking…" : "Check and load"}</button>
      {note && <p role={note.bad ? "alert" : "status"} className={`mt-3 ${note.bad ? "text-red-700" : "text-emerald-700"}`}>{note.text}</p>}
    </section>
  );
}
