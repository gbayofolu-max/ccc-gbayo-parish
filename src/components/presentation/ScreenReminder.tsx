"use client";

import { useEffect, useState } from "react";

interface ScreenState {
  content_type: string;
  title: string | null;
  body_text: string | null;
}

export default function ScreenReminder({
  screen,
}: {
  screen: ScreenState | null;
}) {
  const [elapsed, setElapsed] = useState(0);

  const active = !!screen && screen.content_type !== "blank";
  const screenKey = active
    ? JSON.stringify([screen.content_type, screen.title, screen.body_text])
    : "";

  useEffect(() => {
    setElapsed(0);
    if (!screenKey) return;

    const interval = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [screenKey]);

  if (!active || elapsed < 180) return null;

  const minutes = Math.floor(elapsed / 60);

  return (
    <div
      role="status"
      className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
    >
      <p className="font-semibold">Presenter reminder</p>
      <p>
        The current screen has been unchanged for {minutes} minutes.
        Check whether it is time to move to the next slide or section.
      </p>
    </div>
  );
}
