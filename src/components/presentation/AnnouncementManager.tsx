"use client";

import { useCallback, useEffect, useState } from "react";

// Under the Announcement form on the Presentation Control page: the saved announcements (the same ones the website's Announcements page shows).
// Load one to edit it, show it on the projector, save changes, or delete it. The Title and Message boxes above are what gets saved.

export interface SavedAnnouncement {
  id: string;
  title: string;
  body: string;
  date: string;
  pdf_url: string | null;
  href: string | null;
  published: boolean;
}

interface Props {
  title: string;
  body: string;
  setTitle: (value: string) => void;
  setBody: (value: string) => void;
  onShow: (title: string, body: string) => void;
  initialList?: SavedAnnouncement[]; // for testing only
  allowShow?: boolean;
}

const inputClass = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-navy placeholder:text-gray-400 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold";
const labelClass = "mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-light/70";
const small = "rounded-lg border border-navy/20 bg-white px-3 py-1.5 text-xs font-semibold text-navy disabled:opacity-40";
const today = () => new Date().toISOString().slice(0, 10);

async function call(method: "GET" | "POST" | "PUT" | "DELETE", id?: string, payload?: unknown) {
  const res = await fetch(`/api/announcements${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? "Something went wrong.");
  return body;
}

export default function AnnouncementManager({
  title,
  body,
  setTitle,
  setBody,
  onShow,
  initialList = [],
  allowShow = true,
}: Props) {
  const [list, setList] = useState<SavedAnnouncement[]>(initialList);
  const [canManage, setCanManage] = useState(false);
  const [state, setState] = useState<"idle" | "loading">("idle");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [published, setPublished] = useState(true);
  const [pdfUrl, setPdfUrl] = useState("");
  const [href, setHref] = useState("");

  const refresh = useCallback(async () => {
    setState("loading");
    try {
      const result = await call("GET");
      setList(Array.isArray(result.announcements) ? result.announcements : []);
      setCanManage(result.canManage === true);
      setProblem("");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not load the announcements.");
    } finally {
      setState("idle");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const fields = () => ({ title, body, date, published, pdf_url: pdfUrl, href });

  const save = async (asNew: boolean) => {
    setMessage("");
    setProblem("");
    if (!title.trim()) {
      setProblem("Type a title first (in the Title box above).");
      return;
    }
    try {
      const result = editingId && !asNew ? await call("PUT", editingId, fields()) : await call("POST", undefined, fields());
      setEditingId(result.announcement?.id ?? null);
      setMessage(published ? "Saved. It will appear on the website's Announcements page within a minute." : "Saved. It is hidden from the website.");
      await refresh();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not save.");
    }
  };

  const load = (a: SavedAnnouncement) => {
    setTitle(a.title);
    setBody(a.body);
    setDate(a.date);
    setPublished(a.published);
    setPdfUrl(a.pdf_url ?? "");
    setHref(a.href ?? "");
    setEditingId(a.id);
    setMessage(`Loaded "${a.title}". Change it above, then press Update.`);
    setProblem("");
  };

  const clear = () => {
    setTitle("");
    setBody("");
    setDate(today());
    setPublished(true);
    setPdfUrl("");
    setHref("");
    setEditingId(null);
    setMessage("");
    setProblem("");
  };

  const remove = async (a: SavedAnnouncement) => {
    if (!window.confirm(`Delete "${a.title}"? It will also disappear from the website.`)) return;
    try {
      await call("DELETE", a.id);
      if (editingId === a.id) clear();
      setMessage("Deleted.");
      await refresh();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not delete.");
    }
  };

  return (
    <div className="mt-2 space-y-4 border-t border-gray-200 pt-4">
      <div>
        <h3 className="font-serif text-lg font-bold text-navy">Saved announcements</h3>
        <p className="text-xs text-navy-light/60">{canManage ? "Manage the announcements displayed on the parish website." : "Select a saved announcement to display it on the projector. Editing is restricted to administrators."}</p>
      </div>

      {problem && <p className="text-sm text-red-600">{problem}</p>}
      {message && <p className="text-sm font-semibold text-green-700">{message}</p>}
      {state === "loading" && list.length === 0 && <p className="text-xs text-navy-light/60">Loading...</p>}
      {state === "idle" && !problem && list.length === 0 && <p className="text-xs text-navy-light/60">{canManage ? "Nothing saved yet. Create an announcement below." : "There are no saved announcements to display."}</p>}

      <ul className="space-y-2">
        {list.map((a) => (
          <li key={a.id} className={`rounded-xl border p-3 ${editingId === a.id ? "border-gold bg-gold/10" : "border-gray-200 bg-white"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-navy">{a.title}</span>
              <span className="text-xs text-navy-light/60">{a.date}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${a.published ? "bg-green-100 text-green-800" : "bg-gray-100 text-navy-light"}`}>
                {a.published ? "On website" : "Hidden"}
              </span>
            </div>
            {a.body && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-navy-light/70">{a.body}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {allowShow && (
                <button className={small} onClick={() => onShow(a.title, a.body || a.title)}>
                  Show on screen
                </button>
              )}
              {canManage && (
                <>
                  <button className={small} onClick={() => load(a)}>
                    Load to edit
                  </button>
                  <button className={`${small} border-red-300 text-red-700`} onClick={() => remove(a)}>
                    Delete
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      {canManage && (
      <div className="space-y-3 rounded-xl bg-gray-50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy-light/70">{editingId ? "Editing a saved announcement" : "Save this announcement to the website"}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Date</label>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm text-navy">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="mb-1 h-4 w-4 accent-navy" />
            <span>Show on the website</span>
          </label>
          <div>
            <label className={labelClass}>PDF link (optional)</label>
            <input className={inputClass} placeholder="/announcements/choir.pdf" value={pdfUrl} onChange={(e) => setPdfUrl(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>More information link (optional)</label>
            <input className={inputClass} placeholder="https://..." value={href} onChange={(e) => setHref(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-gold" onClick={() => save(false)}>
            {editingId ? "Update" : "Save to website"}
          </button>
          {editingId && (
            <button className={small} onClick={() => save(true)}>
              Save as a new one
            </button>
          )}
          <button className={small} onClick={clear}>
            Clear the form
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
