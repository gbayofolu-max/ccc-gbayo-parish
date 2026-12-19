"use client";

import { useCallback, useEffect, useState } from "react";

type Notification = {
  id: string;
  notification_type: string;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

export default function PrayerNotifications({ endpoint }: { endpoint: string }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load notifications.");
      setItems(data.notifications ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Unable to mark notification as read.");
      return;
    }
    setItems((current) => current.map((item) =>
      item.id === id ? { ...item, read_at: new Date().toISOString() } : item
    ));
  }

  const unread = items.filter((item) => !item.read_at).length;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-bold text-navy">Notifications</h2>
          <p className="mt-1 text-sm text-slate-500">
            {unread} unread notification{unread === 1 ? "" : "s"}
          </p>
        </div>
        <button onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy hover:bg-slate-50">
          Refresh
        </button>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="py-5 text-sm text-slate-500">Loading notifications...</p>
      ) : items.length === 0 ? (
        <p className="py-5 text-sm text-slate-500">No notifications yet.</p>
      ) : (
        <div className="mt-4 divide-y divide-slate-100">
          {items.map((item) => (
            <article key={item.id} className={`py-3 ${item.read_at ? "" : "bg-amber-50/50"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-navy">{item.title}</p>
                  <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                </div>
                {!item.read_at && (
                  <button onClick={() => void markRead(item.id)} className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-white">
                    Mark read
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
