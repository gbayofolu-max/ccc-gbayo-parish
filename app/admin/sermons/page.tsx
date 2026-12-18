"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

interface SermonRecord {
  id: number;
  title: string;
  description: string | null;
  preacher: string | null;
  preached_on: string;
  status: string;
  category: string;
  publication_status: string;
  published_at: string | null;
  sermon_media: Array<{
    id: number;
    media_type: string;
    title: string | null;
    is_public: boolean;
  }> | null;
}

const statusStyles: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  review: "bg-amber-100 text-amber-800",
  published: "bg-green-100 text-green-800",
  archived: "bg-gray-200 text-gray-700",
};

export default function AdminSermonsPage() {
  const [sermons, setSermons] = useState<SermonRecord[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const loadSermons = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/sermons", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load sermons.");
      setSermons(data.sermons ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load sermons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/admin/sermons", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load sermons.");
        }
        return data;
      })
      .then((data) => {
        if (!cancelled) setSermons(data.sermons ?? []);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMessage(
            error instanceof Error ? error.message : "Unable to load sermons."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleSermons = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sermons.filter((sermon) => {
      const matchesStatus = filter === "all" || sermon.publication_status === filter;
      const matchesSearch =
        !term ||
        [sermon.title, sermon.preacher, sermon.category, sermon.description]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(term));
      return matchesStatus && matchesSearch;
    });
  }, [sermons, filter, search]);

  async function changeStatus(id: number, publication_status: string) {
    setBusyId(id);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/sermons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publication_status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Status update failed.");
      await loadSermons();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Status update failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
              Parish administration
            </p>
            <h1 className="font-serif text-3xl font-bold text-navy md:text-4xl">
              Sermon Library
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Manage sermon records and control what visitors can see.
            </p>
          </div>
          <Link
            href="/admin/sermons/new"
            className="rounded-lg bg-gold px-5 py-3 text-sm font-semibold text-navy shadow-sm"
          >
            + Add sermon
          </Link>
        </div>

        <div className="mb-5 grid gap-3 md:grid-cols-[1fr_220px]">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title, preacher or category..."
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-navy outline-none focus:border-amber-600"
          />
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-navy"
          >
            <option value="all">All publication statuses</option>
            <option value="draft">Draft</option>
            <option value="review">Review</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        {message && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {message}
          </p>
        )}

        {loading ? (
          <p className="py-12 text-center text-slate-600">Loading sermon library...</p>
        ) : visibleSermons.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h2 className="font-serif text-xl font-bold text-navy">No sermons found</h2>
            <p className="mt-2 text-sm text-slate-600">
              Add a sermon or change your search and status filter.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleSermons.map((sermon) => (
              <article
                key={sermon.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-serif text-xl font-bold text-navy">{sermon.title}</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {sermon.preached_on}
                      {sermon.preacher ? ` · ${sermon.preacher}` : ""}
                      {sermon.category ? ` · ${sermon.category}` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[sermon.publication_status] || statusStyles.draft}`}>
                    {sermon.publication_status}
                  </span>
                </div>

                {sermon.description && (
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">
                    {sermon.description}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Processing: {sermon.status}</span>
                  <span>·</span>
                  <span>{sermon.sermon_media?.length ?? 0} media item(s)</span>
                  <span>·</span>
                  <span>{sermon.sermon_media?.filter((item) => item.is_public).length ?? 0} public media item(s)</span>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  <Link
                    href={`/admin/sermons/${sermon.id}/edit`}
                    className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
                  >
                    Edit sermon
                  </Link>

                  <Link
                    href={`/admin/sermons/${sermon.id}/review`}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy"
                  >
                    Review daily posts
                  </Link>

                  {sermon.publication_status !== "published" && sermon.status === "ready" && (
                    <button
                      onClick={() => changeStatus(sermon.id, "published")}
                      disabled={busyId === sermon.id}
                      className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Publish sermon
                    </button>
                  )}

                  {sermon.publication_status === "published" && (
                    <button
                      onClick={() => changeStatus(sermon.id, "review")}
                      disabled={busyId === sermon.id}
                      className="rounded-lg border border-amber-400 px-4 py-2 text-sm font-semibold text-amber-800 disabled:opacity-50"
                    >
                      Unpublish to review
                    </button>
                  )}

                  {sermon.publication_status !== "archived" && (
                    <button
                      onClick={() => changeStatus(sermon.id, "archived")}
                      disabled={busyId === sermon.id}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                    >
                      Archive
                    </button>
                  )}

                  {sermon.publication_status === "archived" && (
                    <button
                      onClick={() => changeStatus(sermon.id, "draft")}
                      disabled={busyId === sermon.id}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                    >
                      Restore to draft
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
