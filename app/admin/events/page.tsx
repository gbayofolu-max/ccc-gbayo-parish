"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Service {
  id: string;
  day_id: string;
  service_name: string;
  service_time: string;
  sort_order: number;
  is_active: boolean;
}

interface ScheduleDay {
  id: string;
  day_key: string;
  day_name: string;
  day_order: number;
  note: string | null;
  is_active: boolean;
  services: Service[];
}

interface ParishEvent {
  id: string;
  title: string;
  event_date: string;
  icon: string;
  description: string;
  is_published: boolean;
}

interface EventForm {
  title: string;
  event_date: string;
  icon: string;
  description: string;
  is_published: boolean;
}

const EMPTY_EVENT: EventForm = {
  title: "",
  event_date: "",
  icon: "📅",
  description: "",
  is_published: false,
};

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-navy focus:border-gold focus:outline-none";

const labelClass =
  "mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-light/70";

const cardClass =
  "rounded-2xl border border-gray-200 bg-white p-6 shadow-sm";

export default function AdminEventsPage() {
  const [schedule, setSchedule] = useState<ScheduleDay[]>([]);
  const [events, setEvents] = useState<ParishEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [eventError, setEventError] = useState("");
  const [eventMessage, setEventMessage] = useState("");
  const [newEvent, setNewEvent] = useState<EventForm>(EMPTY_EVENT);

  const load = useCallback(async () => {
    setError("");
    setLoading(true);

    try {
      const [scheduleResponse, eventsResponse] = await Promise.all([
        fetch("/api/admin/schedule", { cache: "no-store" }),
        fetch("/api/admin/events", { cache: "no-store" }),
      ]);

      const [scheduleData, eventsData] = await Promise.all([
        scheduleResponse.json(),
        eventsResponse.json(),
      ]);

      if (!scheduleResponse.ok) {
        throw new Error(scheduleData.error || "Could not load the weekly schedule.");
      }

      if (!eventsResponse.ok) {
        throw new Error(eventsData.error || "Could not load parish events.");
      }

      setSchedule(scheduleData.schedule ?? []);
      setEvents(eventsData.events ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this page.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function updateDay(
    dayId: string,
    changes: Partial<ScheduleDay>
  ) {
    setSchedule((current) =>
      current.map((day) =>
        day.id === dayId ? { ...day, ...changes } : day
      )
    );
  }

  function updateService(
    dayId: string,
    serviceIndex: number,
    changes: Partial<Service>
  ) {
    setSchedule((current) =>
      current.map((day) => {
        if (day.id !== dayId) return day;

        return {
          ...day,
          services: day.services.map((service, index) =>
            index === serviceIndex ? { ...service, ...changes } : service
          ),
        };
      })
    );
  }

  function addService(day: ScheduleDay) {
    updateDay(day.id, {
      services: [
        ...day.services,
        {
          id: "",
          day_id: day.id,
          service_name: "",
          service_time: "",
          sort_order: day.services.length + 1,
          is_active: true,
        },
      ],
    });
  }

  function removeService(day: ScheduleDay, index: number) {
    if (!window.confirm("Remove this service from the schedule?")) return;

    updateDay(day.id, {
      services: day.services.filter((_, i) => i !== index)
        .map((service, i) => ({ ...service, sort_order: i + 1 })),
    });
  }

  async function saveSchedule() {
    setMessage("");
    setError("");
    setSavingSchedule(true);

    try {
      const response = await fetch("/api/admin/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: schedule }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not save the weekly schedule.");
      }

      setMessage("Weekly schedule saved successfully.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the schedule.");
    } finally {
      setSavingSchedule(false);
    }
  }

  function updateEvent(id: string, changes: Partial<ParishEvent>) {
    setEvents((current) =>
      current.map((event) =>
        event.id === id ? { ...event, ...changes } : event
      )
    );
  }

  async function createEvent() {
    setEventError("");
    setEventMessage("");
    setSavingEvent(true);

    try {
      const response = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newEvent),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not create the event.");
      }

      setNewEvent(EMPTY_EVENT);
      setEventMessage("Event created successfully.");
      await load();
    } catch (err) {
      setEventError(err instanceof Error ? err.message : "Could not create the event.");
    } finally {
      setSavingEvent(false);
    }
  }

  async function saveEvent(event: ParishEvent) {
    setEventError("");
    setEventMessage("");
    setSavingEvent(true);

    try {
      const response = await fetch(
        `/api/admin/events?id=${encodeURIComponent(event.id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: event.title,
            event_date: event.event_date,
            icon: event.icon,
            description: event.description,
            is_published: event.is_published,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update the event.");
      }

      setEventMessage(`"${event.title}" saved successfully.`);
      await load();
    } catch (err) {
      setEventError(err instanceof Error ? err.message : "Could not update the event.");
    } finally {
      setSavingEvent(false);
    }
  }

  async function deleteEvent(event: ParishEvent) {
    if (!window.confirm(`Permanently delete "${event.title}"?`)) return;

    setEventError("");
    setEventMessage("");

    try {
      const response = await fetch(
        `/api/admin/events?id=${encodeURIComponent(event.id)}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not delete the event.");
      }

      setEvents((current) =>
        current.filter((item) => item.id !== event.id)
      );

      setEventMessage("Event deleted.");
    } catch (err) {
      setEventError(err instanceof Error ? err.message : "Could not delete the event.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <Link
            href="/admin"
            className="text-sm font-medium text-navy-light hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>

          <h1 className="mt-3 font-serif text-3xl font-bold text-navy">
            Events &amp; Schedule
          </h1>

          <p className="mt-1 text-sm text-navy-light/70">
            Manage recurring weekly services and dated parish events. Administrators only.
          </p>
        </div>

        {loading ? (
          <section className={cardClass}>
            <p className="text-sm text-navy-light/70">Loading schedule and events...</p>
          </section>
        ) : error && schedule.length === 0 && events.length === 0 ? (
          <section className={cardClass}>
            <p className="text-sm text-red-600">{error}</p>
            <button
              onClick={load}
              className="mt-4 rounded-lg bg-navy px-5 py-2 text-sm font-semibold text-gold"
            >
              Try again
            </button>
          </section>
        ) : (
          <>
            {error && <p className="text-sm text-red-600">{error}</p>}

            {/* WEEKLY SCHEDULE */}
            <section className="space-y-5">
              <div>
                <h2 className="font-serif text-2xl font-bold text-navy">
                  Weekly Service Schedule
                </h2>
                <p className="mt-1 text-sm text-navy-light/70">
                  Changes here will eventually appear on both the Events and Live pages.
                </p>
              </div>

              {schedule.map((day) => (
                <section key={day.id} className={cardClass}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-serif text-xl font-bold text-navy">
                      {day.day_name}
                    </h3>

                    <label className="flex items-center gap-2 text-sm text-navy-light">
                      <input
                        type="checkbox"
                        checked={day.is_active}
                        onChange={(e) =>
                          updateDay(day.id, { is_active: e.target.checked })
                        }
                        className="h-4 w-4 accent-amber-600"
                      />
                      Show this day
                    </label>
                  </div>

                  <div className="mt-4">
                    <label className={labelClass}>
                      Special note (optional)
                    </label>
                    <textarea
                      className={inputClass}
                      rows={2}
                      maxLength={500}
                      value={day.note ?? ""}
                      placeholder="e.g. Every first Thursday is the New Moon Service."
                      onChange={(e) =>
                        updateDay(day.id, { note: e.target.value })
                      }
                    />
                  </div>

                  <div className="mt-5 space-y-4">
                    {day.services.map((service, index) => (
                      <div
                        key={service.id || `${day.id}-new-${index}`}
                        className="rounded-xl border border-gray-100 bg-slate-50 p-4"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className={labelClass}>Service name</label>
                            <input
                              className={inputClass}
                              maxLength={150}
                              value={service.service_name}
                              onChange={(e) =>
                                updateService(day.id, index, {
                                  service_name: e.target.value,
                                })
                              }
                            />
                          </div>

                          <div>
                            <label className={labelClass}>Service time</label>
                            <input
                              className={inputClass}
                              maxLength={80}
                              placeholder="e.g. 10:00 AM"
                              value={service.service_time}
                              onChange={(e) =>
                                updateService(day.id, index, {
                                  service_time: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <label className="flex items-center gap-2 text-sm text-navy-light">
                            <input
                              type="checkbox"
                              checked={service.is_active}
                              onChange={(e) =>
                                updateService(day.id, index, {
                                  is_active: e.target.checked,
                                })
                              }
                              className="h-4 w-4 accent-amber-600"
                            />
                            Active
                          </label>

                          <button
                            type="button"
                            onClick={() => removeService(day, index)}
                            className="text-sm font-medium text-red-600 hover:underline"
                          >
                            Remove service
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addService(day)}
                    className="mt-4 rounded-lg border border-navy/20 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50"
                  >
                    + Add service
                  </button>
                </section>
              ))}

              {message && <p className="text-sm text-green-700">{message}</p>}

              <button
                onClick={saveSchedule}
                disabled={savingSchedule || loading}
                className="rounded-lg bg-navy px-6 py-3 text-sm font-semibold text-gold disabled:opacity-60"
              >
                {savingSchedule ? "Saving schedule..." : "Save weekly schedule"}
              </button>
            </section>

            <div className="border-t border-gray-200" />

            {/* CREATE EVENT */}
            <section className={cardClass}>
              <h2 className="font-serif text-2xl font-bold text-navy">
                Add a Parish Event
              </h2>

              <p className="mt-1 text-sm text-navy-light/70">
                Create a dated event and choose whether it should appear publicly.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Event title</label>
                  <input
                    className={inputClass}
                    maxLength={150}
                    value={newEvent.title}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, title: e.target.value })
                    }
                    placeholder="e.g. Adult Harvest Thanksgiving"
                  />
                </div>

                <div>
                  <label className={labelClass}>Event date</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={newEvent.event_date}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, event_date: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className={labelClass}>Icon or emoji</label>
                  <input
                    className={inputClass}
                    maxLength={20}
                    value={newEvent.icon}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, icon: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className={labelClass}>Publication status</label>
                  <select
                    className={inputClass}
                    value={String(newEvent.is_published)}
                    onChange={(e) =>
                      setNewEvent({
                        ...newEvent,
                        is_published: e.target.value === "true",
                      })
                    }
                  >
                    <option value="false">Draft — not public</option>
                    <option value="true">Published — visible publicly</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Description</label>
                  <textarea
                    className={inputClass}
                    rows={3}
                    maxLength={2000}
                    value={newEvent.description}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, description: e.target.value })
                    }
                  />
                </div>
              </div>

              {eventMessage && (
                <p className="mt-4 text-sm text-green-700">{eventMessage}</p>
              )}
              {eventError && (
                <p className="mt-4 text-sm text-red-600">{eventError}</p>
              )}

              <button
                onClick={createEvent}
                disabled={savingEvent || !newEvent.title.trim() || !newEvent.event_date}
                className="mt-5 rounded-lg bg-navy px-6 py-3 text-sm font-semibold text-gold disabled:opacity-60"
              >
                {savingEvent ? "Creating..." : "Create event"}
              </button>
            </section>

            {/* EXISTING EVENTS */}
            <section className="space-y-5">
              <div>
                <h2 className="font-serif text-2xl font-bold text-navy">
                  Manage Parish Events
                </h2>
                <p className="mt-1 text-sm text-navy-light/70">
                  Edit details, change publication status, or delete an event.
                </p>
              </div>

              {events.length === 0 ? (
                <section className={cardClass}>
                  <p className="text-sm text-navy-light/70">
                    No parish events have been created yet.
                  </p>
                </section>
              ) : (
                events.map((event) => (
                  <section key={event.id} className={cardClass}>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-semibold text-navy">
                        {event.icon} {event.title}
                      </h3>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          event.is_published
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {event.is_published ? "Published" : "Draft"}
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={labelClass}>Event title</label>
                        <input
                          className={inputClass}
                          maxLength={150}
                          value={event.title}
                          onChange={(e) =>
                            updateEvent(event.id, { title: e.target.value })
                          }
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Event date</label>
                        <input
                          type="date"
                          className={inputClass}
                          value={event.event_date}
                          onChange={(e) =>
                            updateEvent(event.id, { event_date: e.target.value })
                          }
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Icon or emoji</label>
                        <input
                          className={inputClass}
                          maxLength={20}
                          value={event.icon}
                          onChange={(e) =>
                            updateEvent(event.id, { icon: e.target.value })
                          }
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Publication status</label>
                        <select
                          className={inputClass}
                          value={String(event.is_published)}
                          onChange={(e) =>
                            updateEvent(event.id, {
                              is_published: e.target.value === "true",
                            })
                          }
                        >
                          <option value="false">Draft — not public</option>
                          <option value="true">Published — visible publicly</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className={labelClass}>Description</label>
                        <textarea
                          className={inputClass}
                          rows={3}
                          maxLength={2000}
                          value={event.description}
                          onChange={(e) =>
                            updateEvent(event.id, { description: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        onClick={() => saveEvent(event)}
                        disabled={savingEvent || !event.title.trim() || !event.event_date}
                        className="rounded-lg bg-navy px-5 py-2 text-sm font-semibold text-gold disabled:opacity-60"
                      >
                        Save event
                      </button>

                      <button
                        onClick={() => deleteEvent(event)}
                        className="rounded-lg border border-red-200 px-5 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                      >
                        Delete event
                      </button>
                    </div>
                  </section>
                ))
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
