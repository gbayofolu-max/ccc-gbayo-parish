"use client";

import { useEffect, useState } from "react";
import CreateDeck from "./CreateDeck";

type Deck = {
  sermon_id: number;
  title: string;
  theme?: string | null;
  first_lesson?: string | null;
  second_lesson?: string | null;
  outline?: string | null;
  slides: string[];
  private_notes: Record<string, string>;
  review_status: "draft" | "approved";
  revision: number;
};

const field = "w-full rounded-lg border border-navy/20 bg-white p-3 text-navy";
const btn = "rounded-lg border border-navy/20 px-3 py-2 text-sm font-semibold text-navy disabled:opacity-40";

export default function DeckEditor() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/preacher/decks", { cache: "no-store" })
      .then(async r => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load sermons.");
        if (active) setDecks(data.decks);
      })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const deck = decks.find(d => d.sermon_id === selected);
  if (deck) return (
    <Editor key={deck.sermon_id} deck={deck}
      onSaved={updated => setDecks(old => old.map(d =>
        d.sermon_id === updated.sermon_id ? { ...d, ...updated } : d))}
      onBack={() => setSelected(null)} />
  );

  return (
    <section className="rounded-2xl border border-gold/30 bg-white p-6 shadow-sm">
      <h2 className="font-serif text-2xl font-bold text-navy">My sermons</h2>
      <CreateDeck onCreated={created => {
        setDecks(old => [created, ...old.filter(
          d => d.sermon_id !== created.sermon_id
        )]);
        setSelected(created.sermon_id);
      }} />
      {loading && <p className="mt-3">Loading assignments…</p>}
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
      {!loading && !error && decks.length === 0 &&
        <p className="mt-3 text-sm text-navy-light">No sermons yet. Create a new sermon or wait for an assignment.</p>}
      <div className="mt-4 space-y-3">
        {decks.map(d => (
          <button key={d.sermon_id} onClick={() => setSelected(d.sermon_id)}
            className="block w-full rounded-xl border border-navy/15 p-4 text-left hover:bg-slate-50">
            <span className="block font-semibold text-navy">{d.title}</span>
            <span className="text-sm text-navy-light">
              {d.review_status === "approved" ? "Approved" : "Draft"} · {d.slides.length} slides · Open editor →
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Editor({ deck, onSaved, onBack }: {
  deck: Deck;
  onSaved: (d: Deck) => void;
  onBack: () => void;
}) {
  const [details, setDetails] = useState({
    title: deck.title,
    theme: deck.theme ?? "",
    first_lesson: deck.first_lesson ?? "",
    second_lesson: deck.second_lesson ?? "",
    outline: deck.outline ?? "",
  });
  const [slides, setSlides] = useState(deck.slides);
  const [notes, setNotes] = useState(deck.private_notes);
  const [index, setIndex] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notesHeight, setNotesHeight] = useState(240);

  function changeSlides(next: string[], nextNotes: Record<string, string>) {
    setSlides(next); setNotes(nextNotes); setDirty(true); setMessage("");
  }

  function rearrange(order: number[], newIndex: number) {
    const nextNotes: Record<string, string> = {};
    order.forEach((old, i) => { nextNotes[String(i)] = notes[String(old)] || ""; });
    changeSlides(order.map(i => slides[i]), nextNotes);
    setIndex(newIndex);
  }

  function move(delta: number) {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    const order = slides.map((_, i) => i);
    [order[index], order[target]] = [order[target], order[index]];
    rearrange(order, target);
  }

  async function save(status: "draft" | "approved") {
    if (status === "approved" &&
        !window.confirm("Approve these public slides for service use?")) return;
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/preacher/decks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sermon_id: deck.sermon_id, revision: deck.revision,
          ...(deck.sermon_id < 0 ? details : {}),
          slides, private_notes: notes, status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to save.");
      onSaved({ ...deck, ...data.deck });
      setDirty(false);
      setMessage(status === "approved" ? "Deck approved." : "Draft saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save.");
    } finally { setBusy(false); }
  }

  return (
    <section className="space-y-5 rounded-2xl bg-white p-4 shadow-sm md:p-6">
      <button disabled={busy} className={btn} onClick={() => {
        if (!dirty || window.confirm("Discard unsaved changes?")) onBack();
      }}>← My sermons</button>
      <h2 className="font-serif text-2xl font-bold text-navy">{deck.title}</h2>
      <p className="text-sm text-navy-light">
        {dirty ? "Unsaved changes" : deck.review_status === "approved" ? "Approved" : "Draft"} · Revision {deck.revision}
      </p>
      <fieldset disabled={busy} className="space-y-4">
        {deck.sermon_id < 0 && (
          <details className="rounded-xl border border-navy/15 p-4">
            <summary className="cursor-pointer font-semibold text-navy">
              Sermon preparation details
            </summary>
            <div className="mt-4 space-y-3">
              {([
                ["title", "Sermon title"],
                ["theme", "Theme (optional)"],
                ["first_lesson", "First lesson (optional)"],
                ["second_lesson", "Second lesson (optional)"],
                ["outline", "Outline (optional)"],
              ] as const).map(([key, label]) => (
                <label key={key} className="block space-y-1">
                  <span className="font-semibold text-navy">{label}</span>
                  {key === "outline" ? (
                    <textarea className={field} rows={6} maxLength={10000}
                      value={details[key]} onChange={e => {
                        setDetails({ ...details, [key]: e.target.value });
                        setDirty(true); setMessage("");
                      }} />
                  ) : (
                    <input className={field} maxLength={key === "title" ? 250 : 10000}
                      value={details[key]} onChange={e => {
                        setDetails({ ...details, [key]: e.target.value });
                        setDirty(true); setMessage("");
                      }} />
                  )}
                </label>
              ))}
              <p className="text-sm text-navy-light">
                Preparation details are private. Use Save draft or Approve deck to save changes.
              </p>
            </div>
          </details>
        )}
        <div className="flex flex-wrap gap-2">
          {slides.map((_, i) => (
            <button key={i} className={i === index ? "rounded-lg bg-navy px-3 py-2 text-white" : btn}
              onClick={() => setIndex(i)}>{i + 1}</button>
          ))}
          <button className={btn} disabled={slides.length >= 200} onClick={() => {
            changeSlides([...slides, ""], notes); setIndex(slides.length);
          }}>+ Add slide</button>
        </div>
        {slides.length > 0 && <>
          <label className="block space-y-2">
            <span className="font-semibold text-navy">Public slide {index + 1}</span>
            <textarea className={field} rows={5} maxLength={3000} value={slides[index] ?? ""}
              onChange={e => changeSlides(slides.map((s, i) => i === index ? e.target.value : s), notes)} />
          </label>
          <div className="rounded-xl bg-navy p-6 text-center text-white">
            <p className="mb-3 text-xs uppercase tracking-widest text-gold">Congregation preview</p>
            <p className="whitespace-pre-wrap break-words font-serif text-xl">
              {slides[index] || "Slide text appears here"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={index === 0} onClick={() => move(-1)}>Move left</button>
            <button className={btn} disabled={index === slides.length - 1} onClick={() => move(1)}>Move right</button>
            <button className={btn} onClick={() => {
              if (window.confirm("Remove this slide and its notes?")) {
                const order = slides.map((_, i) => i).filter(i => i !== index);
                rearrange(order, Math.max(0, Math.min(index, order.length - 1)));
              }
            }}>Remove slide</button>
          </div>
          <label className="block space-y-2">
            <span className="font-semibold text-navy">Private speaker notes</span>
            <span className="block text-xs text-navy-light">Not included in the congregation preview.</span>
            <textarea className={field} style={{ height: notesHeight, resize: "vertical" }}
              maxLength={10000} value={notes[String(index)] ?? ""}
              onChange={e => changeSlides(slides, { ...notes, [String(index)]: e.target.value })} />
          </label>
          <label className="flex items-center gap-3 text-sm text-navy">
            Notes height
            <input type="range" min={120} max={600} step={20} value={notesHeight}
              onChange={e => setNotesHeight(Number(e.target.value))} />
          </label>
        </>}
        <div className="flex flex-wrap gap-3">
          <button className={btn} disabled={busy} onClick={() => save("draft")}>Save draft</button>
          <button className="rounded-lg bg-navy px-4 py-2 text-white disabled:opacity-40"
            disabled={busy || !slides.length || slides.some(s => !s.trim())}
            onClick={() => save("approved")}>Approve deck</button>
        </div>
      </fieldset>
      {message && <p role="status" className="text-sm text-navy">{message}</p>}
    </section>
  );
}
