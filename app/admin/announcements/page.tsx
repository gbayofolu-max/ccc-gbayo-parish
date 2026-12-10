"use client";

import { useState } from "react";
import Link from "next/link";
import AnnouncementManager from "@/components/presentation/AnnouncementManager";

export default function AdminAnnouncementsPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8">
          <Link
            href="/admin"
            className="text-sm font-semibold text-navy underline underline-offset-4"
          >
            ← Back to Admin Dashboard
          </Link>

          <h1 className="mt-5 font-serif text-3xl font-bold text-navy">
            Announcements Management
          </h1>

          <p className="mt-2 text-sm text-navy-light/70">
            Create, update, publish and remove announcements displayed on the
            parish website.
          </p>
        </div>

        <section className="space-y-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div>
            <label
              htmlFor="announcement-title"
              className="mb-2 block text-sm font-semibold text-navy"
            >
              Announcement Title
            </label>
            <input
              id="announcement-title"
              type="text"
              maxLength={120}
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Sunday Service, Youth Programme"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
            />
          </div>

          <div>
            <label
              htmlFor="announcement-body"
              className="mb-2 block text-sm font-semibold text-navy"
            >
              Announcement Message
            </label>
            <textarea
              id="announcement-body"
              rows={5}
              maxLength={4000}
              required
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Enter the announcement message..."
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
            />
            <p className="mt-1 text-right text-xs text-gray-500">
              {body.length}/4000 characters
            </p>
          </div>

          <AnnouncementManager
            title={title}
            body={body}
            setTitle={setTitle}
            setBody={setBody}
            onShow={() => {}}
            allowShow={false}
          />
        </section>
      </div>
    </main>
  );
}
