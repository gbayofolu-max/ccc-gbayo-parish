"use client";

import { useEffect, useState } from "react";

type TimerState = {
  visible: boolean;
  minutes: number;
  elapsed: number;
  started_at: number | null;
};

export default function PublicServiceTimer() {
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const res = await fetch("/api/presentation/timer", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setTimer(data);
          setNow(Date.now());
        }
      } catch {
        // Retain the last known state until the connection returns.
      } finally {
        pending = false;
      }
    };
    void refresh();
    const interval = window.setInterval(refresh, 2000);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("online", refresh);
    };
  }, []);

  useEffect(() => {
    if (!timer?.visible || timer.started_at === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [timer?.visible, timer?.started_at]);

  if (!timer?.visible) return null;

  const elapsed = timer.elapsed +
    (timer.started_at === null ? 0 : Math.max(0, now - timer.started_at));
  const remaining = timer.minutes * 60000 - elapsed;
  const seconds = Math.ceil(Math.abs(remaining) / 1000);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div
      aria-label="Service timer"
      className="pointer-events-none fixed bottom-5 right-6 z-40 rounded-xl bg-black/80 px-5 py-3 font-mono text-3xl font-bold tabular-nums text-white"
    >
      {remaining <= 0 ? "+" : ""}{clock}
    </div>
  );
}
