"use client";

import { useState } from "react";

export default function CreateDeck({ onCreated }: {
  onCreated: (deck: {
    sermon_id: number;
    title: string;
    slides: string[];
    private_notes: Record<string, string>;
    review_status: "draft" | "approved";
    revision: number;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [values, setValues] = useState({
    title: "", theme: "", first_lesson: "", second_lesson: "", outline: "",
  });

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/preacher/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to create sermon.");
      onCreated(data.deck);
      setValues({ title: "", theme: "", first_lesson: "", second_lesson: "", outline: "" });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create sermon.");
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-lg border border-navy/20 bg-white p-3 text-navy";
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)}
      className="mt-4 rounded-lg bg-navy px-5 py-3 font-semibold text-white">
      + Create new sermon
    </button>
  );

  return (
    <form onSubmit={create} className="mt-4 space-y-4 rounded-xl border border-navy/15 p-4">
      <h3 className="font-serif text-xl font-bold text-navy">New sermon workspace</h3>
      <fieldset disabled={busy} className="space-y-3">
        {([
          ["title", "Sermon title"],
          ["theme", "Theme (optional)"],
          ["first_lesson", "First lesson (optional)"],
          ["second_lesson", "Second lesson (optional)"],
          ["outline", "Sermon outline (optional)"],
        ] as const).map(([key, label]) => (
          <label key={key} className="block space-y-1">
            <span className="font-semibold text-navy">{label}</span>
            {key === "outline" ? (
              <textarea className={field} rows={5} maxLength={10000}
                value={values[key]} onChange={e => setValues({ ...values, [key]: e.target.value })} />
            ) : (
              <input className={field} required={key === "title"}
                maxLength={key === "title" ? 250 : 10000}
                value={values[key]} onChange={e => setValues({ ...values, [key]: e.target.value })} />
            )}
          </label>
        ))}
        <div className="flex gap-3">
          <button className="rounded-lg bg-navy px-4 py-2 text-white" disabled={busy}>
            {busy ? "Creating…" : "Create and open editor"}
          </button>
          <button type="button" className="rounded-lg border px-4 py-2" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </form>
  );
}
