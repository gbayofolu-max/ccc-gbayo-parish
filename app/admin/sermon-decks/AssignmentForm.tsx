"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  sermons: { id: number; title: string | null }[];
  preachers: { id: string; email: string | null }[];
  decks: {
    sermon_id: number;
    title?: string | null;
    assigned_to: string;
    review_status: string;
    revision: number;
  }[];
};

export default function AssignmentForm({ sermons, preachers, decks }: Props) {
  const router = useRouter();
  const [sermon, setSermon] = useState("");
  const [preacher, setPreacher] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function assign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/sermon-decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sermon_id: Number(sermon), assigned_to: preacher }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Assignment failed.");
      setMessage("Sermon assigned successfully.");
      setSermon("");
      setPreacher("");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Assignment failed.");
    } finally {
      setBusy(false);
    }
  }

  const assigned = new Set(decks.map(d => d.sermon_id));
  const field = "w-full rounded-lg border border-navy/20 bg-white px-3 py-2 text-navy";

  return (
    <>
      <form onSubmit={assign} className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
        <label className="block space-y-2">
          <span className="font-semibold text-navy">Existing library sermon (optional assignment)</span>
          <select required className={field} value={sermon} onChange={e => setSermon(e.target.value)}>
            <option value="">Select a sermon</option>
            {sermons.filter(s => !assigned.has(s.id)).map(s => (
              <option key={s.id} value={s.id}>{s.title || `Sermon ${s.id}`}</option>
            ))}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="font-semibold text-navy">Preacher</span>
          <select required className={field} value={preacher} onChange={e => setPreacher(e.target.value)}>
            <option value="">Select a preacher</option>
            {preachers.map(p => <option key={p.id} value={p.id}>{p.email}</option>)}
          </select>
        </label>
        {preachers.length === 0 && <p className="text-sm">Add a preacher account in Church Settings first.</p>}
        <button disabled={busy || !sermon || !preacher}
          className="rounded-lg bg-navy px-5 py-2 text-white disabled:opacity-50">
          {busy ? "Assigning…" : "Assign sermon"}
        </button>
        {message && <p role="status" className="text-sm text-navy">{message}</p>}
      </form>
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="font-serif text-xl font-bold text-navy">Current assignments</h2>
        {decks.length === 0 && <p className="mt-3 text-sm">No assignments yet.</p>}
        <ul className="mt-3 divide-y divide-navy/10">
          {decks.map(d => (
            <li key={d.sermon_id} className="py-3">
              <p className="font-semibold text-navy">
                {d.title || sermons.find(s => s.id === d.sermon_id)?.title || `Sermon ${d.sermon_id}`}
              </p>
              <p className="text-sm text-navy-light">
                {preachers.find(p => p.id === d.assigned_to)?.email || "Preacher account"} · {d.review_status}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
