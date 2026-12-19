"use client";

import { useCallback, useEffect, useState } from "react";

type ActivityEvent = {
  id: string;
  event_type: string;
  created_at: string;
  actor_name: string;
  prayer_request: { category: string; status: string } | null;
};

const eventLabels: Record<string, string> = {
  request_received: "Prayer request received",
  assignment_created: "Prayer request assigned",
  assignment_reassigned: "Prayer request reassigned",
  activity_recorded: "Ministry activity recorded",
  outcome_reported: "Prayer outcome reported",
  outcome_confirmed: "Prayer outcome confirmed",
};

export default function PrayerMinistryActivity() {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/prayer-ministry/activity", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load ministry activity.");
      setEvents(data.events ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load ministry activity.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-bold text-navy">Ministry activity history</h2>
          <p className="mt-1 text-sm text-slate-500">Administrator-only audit history. Requester contact details and prayer text are not displayed here.</p>
        </div>
        <button onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy hover:bg-slate-50">
          Refresh
        </button>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="py-5 text-sm text-slate-500">Loading activity...</p>
      ) : events.length === 0 ? (
        <p className="py-5 text-sm text-slate-500">No ministry activity has been recorded yet.</p>
      ) : (
        <div className="mt-4 divide-y divide-slate-100">
          {events.map((event) => (
            <article key={event.id} className="py-3">
              <p className="font-semibold text-navy">{eventLabels[event.event_type] || "Ministry activity"}</p>
              <p className="mt-1 text-sm text-slate-600">
                {event.actor_name}
                {event.prayer_request ? ` · ${event.prayer_request.category} · ${event.prayer_request.status}` : ""}
              </p>
              <p className="mt-1 text-xs text-slate-400">{new Date(event.created_at).toLocaleString()}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
