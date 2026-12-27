"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "service-timer-v1";
const PRESETS = [15, 20, 30, 45, 60, 90];

export default function ServiceTimer() {
  const [minutes, setMinutes] = useState(30);
  const [elapsed, setElapsed] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const [ready, setReady] = useState(false);
  const [publicVisible, setPublicVisible] = useState(false);
  const [syncError, setSyncError] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Number.isInteger(saved.minutes) &&
            saved.minutes >= 1 && saved.minutes <= 240 &&
            Number.isFinite(saved.elapsed) && saved.elapsed >= 0 &&
            (saved.startedAt === null ||
              (Number.isFinite(saved.startedAt) && saved.startedAt > 0))) {
          setPublicVisible(saved.publicVisible === true);
          setMinutes(saved.minutes);
          setElapsed(saved.elapsed);
          setStartedAt(saved.startedAt);
          setNow(Date.now());
        }
      }
    } catch {
      // Keep defaults if browser storage is unavailable or invalid.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ minutes, elapsed, startedAt, publicVisible })
      );
    } catch {
      // Timer remains usable without persistence.
    }
  }, [ready, minutes, elapsed, startedAt, publicVisible]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    fetch("/api/presentation/timer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visible: publicVisible,
        minutes,
        elapsed,
        started_at: startedAt,
      }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Timer sync failed");
        setSyncError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSyncError(true);
      });
    return () => controller.abort();
  }, [ready, publicVisible, minutes, elapsed, startedAt]);

  useEffect(() => {
    if (startedAt === null) return;

    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 250);

    return () => window.clearInterval(interval);
  }, [startedAt]);

  const current = elapsed +
    (startedAt === null ? 0 : Math.max(0, now - startedAt));
  const remaining = minutes * 60_000 - current;
  const seconds = Math.ceil(Math.abs(remaining) / 1000);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const running = startedAt !== null;

  function toggle() {
    const timestamp = Date.now();
    if (startedAt !== null) {
      setElapsed(elapsed + Math.max(0, timestamp - startedAt));
      setStartedAt(null);
    } else {
      setNow(timestamp);
      setStartedAt(timestamp);
    }
  }

  function reset() {
    setElapsed(0);
    setStartedAt(null);
    setNow(0);
  }

  return (
    <details className="mb-4 rounded-xl border border-navy/15 bg-white p-4">
      <summary className="cursor-pointer font-semibold text-navy">
        Private service timer
      </summary>
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold text-navy-light">
          Quick duration
        </p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((value) => (
            <button
              key={value}
              type="button"
              disabled={running || elapsed > 0}
              aria-pressed={minutes === value}
              onClick={() => setMinutes(value)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-semibold
                disabled:cursor-not-allowed ${
                minutes === value
                  ? "border-navy bg-navy text-white"
                  : "border-navy/20 text-navy"
              }`}
            >
              {value} min
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="min-w-32">
          <p className="text-xs text-navy-light">
            {remaining <= 0 ? "Overtime" : "Time remaining"}
          </p>
          <p className={`text-3xl font-bold tabular-nums ${
            remaining <= 0 ? "text-red-700" :
            remaining <= 180_000 ? "text-red-600" :
            remaining <= 300_000 ? "text-amber-700" : "text-navy"
          }`}>
            {remaining <= 0 ? "+" : ""}{clock}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-navy">
          Target (min)
          <input
            type="number"
            min={1}
            max={240}
            value={minutes}
            disabled={running || elapsed > 0}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isFinite(value)) {
                setMinutes(Math.max(1, Math.min(240, value)));
              }
            }}
            className="w-20 rounded-lg border border-navy/20 px-2 py-2"
          />
        </label>
        <button type="button" onClick={toggle}
          className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white">
          {running ? "Pause" : elapsed > 0 ? "Resume" : "Start"}
        </button>
        <button type="button" onClick={reset}
          className="rounded-lg border border-navy/20 px-4 py-2 text-sm font-semibold text-navy">
          Reset
        </button>
      </div>
      {remaining <= 300_000 && (running || elapsed > 0) && (
        <p role="status" className={`mt-3 text-sm font-semibold ${
          remaining <= 180_000 ? "text-red-700" : "text-amber-700"
        }`}>
          {remaining <= 0
            ? "Target duration exceeded."
            : remaining <= 180_000
              ? "Three minutes or less remaining — prepare to conclude."
              : "Five minutes or less remaining."}
        </p>
      )}
      <div className="mt-4 border-t border-navy/10 pt-3">
        <button
          type="button"
          disabled={!ready}
          aria-pressed={publicVisible}
          onClick={() => setPublicVisible((v) => !v)}
          className="rounded-lg border border-navy/20 px-4 py-2 text-sm font-semibold text-navy"
        >
          {publicVisible ? "Hide timer on projector" : "Show timer on projector"}
        </button>
        <p className="mt-2 text-xs text-navy-light">
          {publicVisible ? "Public timer enabled." : "Private timer only."}
        </p>
        {syncError && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            Timer sync failed. Check the connection before relying on the projector.
          </p>
        )}
      </div>
    </details>
  );
}
