"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SERMON_CATEGORIES } from "@/ai/sermons/categories";

type MediaType = "pdf" | "audio" | "video" | "slides";

interface Sermon {
  id: number;
  title: string;
  description: string | null;
  preacher: string | null;
  preached_on: string;
  bible_references: string[] | null;
  category: string | null;
  category_source?: "ai" | "admin" | "legacy" | null;
  category_confidence?: number | null;
  category_provisional?: boolean | null;
  category_classified_at?: string | null;
  cover_image_url: string | null;
  slides_url: string | null;
  status: string;
  publication_status: string;
}

interface MediaItem {
  id: number;
  media_type: MediaType;
  title: string | null;
  external_url: string | null;
  sort_order: number;
  is_public: boolean;
}

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600";

const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

export default function EditSermonPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";

  const [sermon, setSermon] = useState<Sermon | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addingMedia, setAddingMedia] = useState(false);
  const [busyMedia, setBusyMedia] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [preacher, setPreacher] = useState("");
  const [preachedOn, setPreachedOn] = useState("");
  const [category, setCategory] = useState("General");
  const [references, setReferences] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [slidesUrl, setSlidesUrl] = useState("");

  const [newMediaType, setNewMediaType] = useState<MediaType>("pdf");
  const [newMediaTitle, setNewMediaTitle] = useState("");
  const [newMediaUrl, setNewMediaUrl] = useState("");
  const [newMediaPublic, setNewMediaPublic] = useState(false);

  async function loadMedia() {
    const response = await fetch(`/api/admin/sermons/${id}/media`, {
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load media.");
    setMedia(data.media ?? []);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [sermonResponse, mediaResponse] = await Promise.all([
          fetch(`/api/admin/sermons/${id}`, { cache: "no-store" }),
          fetch(`/api/admin/sermons/${id}/media`, { cache: "no-store" }),
        ]);

        const [sermonData, mediaData] = await Promise.all([
          sermonResponse.json(),
          mediaResponse.json(),
        ]);

        if (!sermonResponse.ok) {
          throw new Error(sermonData.error || "Unable to load sermon.");
        }
        if (!mediaResponse.ok) {
          throw new Error(mediaData.error || "Unable to load sermon media.");
        }

        if (cancelled) return;

        const record: Sermon = sermonData.sermon;
        setSermon(record);
        setMedia(mediaData.media ?? []);
        setTitle(record.title ?? "");
        setDescription(record.description ?? "");
        setPreacher(record.preacher ?? "");
        setPreachedOn(record.preached_on ?? "");
        setCategory(record.category ?? "General");
        setReferences((record.bible_references ?? []).join("\n"));
        setCoverImageUrl(record.cover_image_url ?? "");
        setSlidesUrl(record.slides_url ?? "");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load sermon.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (id) void load();

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function saveSermon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/sermons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description || null,
          preacher: preacher || null,
          preached_on: preachedOn,
          category,
          bible_references: references
            .split(/\n|,/)
            .map((item) => item.trim())
            .filter(Boolean),
          cover_image_url: coverImageUrl.trim() || null,
          slides_url: slidesUrl.trim() || null,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save sermon.");

      setSermon(data.sermon);
      setMessage("Sermon details saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save sermon.");
    } finally {
      setSaving(false);
    }
  }

  async function addMedia(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddingMedia(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/sermons/${id}/media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          media_type: newMediaType,
          title: newMediaTitle.trim() || null,
          external_url: newMediaUrl.trim(),
          is_public: newMediaPublic,
          sort_order: media.length,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to add media.");

      setNewMediaTitle("");
      setNewMediaUrl("");
      setNewMediaPublic(false);
      await loadMedia();
      setMessage("Media item added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add media.");
    } finally {
      setAddingMedia(false);
    }
  }

  async function updateMedia(
    item: MediaItem,
    changes: Partial<Pick<MediaItem, "title" | "external_url" | "is_public" | "sort_order">>
  ) {
    setBusyMedia(item.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/sermons/${id}/media`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_id: item.id, ...changes }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update media.");

      setMedia((current) =>
        current.map((entry) => (entry.id === item.id ? data.media : entry))
      );
      setMessage("Media item updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update media.");
    } finally {
      setBusyMedia(null);
    }
  }

  async function removeMedia(item: MediaItem) {
    if (!window.confirm(`Remove "${item.title || item.media_type}" from this sermon?`)) {
      return;
    }

    setBusyMedia(item.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/sermons/${id}/media?media_id=${item.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to remove media.");

      setMedia((current) => current.filter((entry) => entry.id !== item.id));
      setMessage("Media item removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove media.");
    } finally {
      setBusyMedia(null);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 p-8 text-center text-slate-600">
        Loading sermon editor...
      </main>
    );
  }

  if (error && !sermon) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-3xl rounded-xl border border-red-200 bg-white p-6">
          <p role="alert" className="text-red-700">{error}</p>
          <Link href="/admin/sermons" className="mt-4 inline-block text-sm font-semibold text-amber-800">
            Back to Sermon Library
          </Link>
        </div>
      </main>
    );
  }

  if (!sermon) return null;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/admin/sermons"
          className="mb-5 inline-flex text-sm font-semibold text-amber-800 hover:underline"
        >
          ← Back to Sermon Library
        </Link>

        <header className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
            Parish administration · Sermon {sermon.id}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-navy">
            Edit Sermon
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Processing status: {sermon.status} · Publication: {sermon.publication_status}
          </p>
        </header>

        {message && (
          <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <form onSubmit={saveSermon} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
          <div>
            <h2 className="font-serif text-xl font-bold text-navy">Sermon details</h2>
            <p className="mt-1 text-sm text-slate-500">
              These details appear in the public library when the sermon is published.
            </p>
          </div>

          <div>
            <label className={labelClass} htmlFor="sermon-title">Sermon title</label>
            <input id="sermon-title" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={250} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="sermon-preacher">Preacher</label>
              <input id="sermon-preacher" className={inputClass} value={preacher} onChange={(e) => setPreacher(e.target.value)} maxLength={160} />
            </div>
            <div>
              <label className={labelClass} htmlFor="sermon-date">Date preached</label>
              <input id="sermon-date" type="date" className={inputClass} value={preachedOn} onChange={(e) => setPreachedOn(e.target.value)} required />
            </div>
            <div>
              <label className={labelClass} htmlFor="sermon-category">Category</label>
              <select
                id="sermon-category"
                className={inputClass}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
              >
                {SERMON_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                <p>
                  <strong>Classification source:</strong>{" "}
                  {sermon.category_source === "ai"
                    ? "AI classification"
                    : sermon.category_source === "admin"
                      ? "Administrator"
                      : "Legacy / fallback"}
                </p>
                <p className="mt-1">
                  <strong>AI confidence:</strong>{" "}
                  {typeof sermon.category_confidence === "number"
                    ? Math.round(sermon.category_confidence * 100) + "%"
                    : "Not available"}
                </p>
                <p className="mt-1">
                  <strong>Provisional classification:</strong>{" "}
                  {sermon.category_provisional ? "Yes" : "No"}
                </p>
                <p className="mt-2">
                  You can override the suggested category by selecting another
                  category and saving the sermon.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="sermon-description">Description / summary</label>
            <textarea id="sermon-description" className={inputClass} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={10000} />
          </div>

          <div>
            <label className={labelClass} htmlFor="sermon-references">Bible references</label>
            <textarea id="sermon-references" className={inputClass} rows={3} value={references} onChange={(e) => setReferences(e.target.value)} placeholder={"Joel 2:23–32\nActs 2:1–21"} />
            <p className="mt-1 text-xs text-slate-500">Enter one reference per line, or separate references with commas.</p>
          </div>

          <div>
            <label className={labelClass} htmlFor="cover-image">Cover image HTTPS link</label>
            <input id="cover-image" type="url" className={inputClass} value={coverImageUrl} onChange={(e) => setCoverImageUrl(e.target.value)} placeholder="https://..." />
          </div>

          <div>
            <label className={labelClass} htmlFor="slides-link">Main presentation / slides HTTPS link</label>
            <input id="slides-link" type="url" className={inputClass} value={slidesUrl} onChange={(e) => setSlidesUrl(e.target.value)} placeholder="https://..." />
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
            <button type="submit" disabled={saving} className="rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">
              {saving ? "Saving..." : "Save sermon details"}
            </button>
            <span className="text-xs text-slate-500">Saving details does not publish the sermon.</span>
          </div>
        </form>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-5">
            <h2 className="font-serif text-xl font-bold text-navy">Sermon media</h2>
            <p className="mt-1 text-sm text-slate-500">
              Add links to PDFs, recordings and presentations. New items are private until you make them public.
            </p>
          </div>

          {media.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No media has been added to this sermon yet.
            </p>
          ) : (
            <div className="space-y-4">
              {media.map((item) => (
                <article key={item.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-700">
                      {item.media_type}
                    </span>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={item.is_public}
                        disabled={busyMedia === item.id}
                        onChange={(e) => void updateMedia(item, { is_public: e.target.checked })}
                      />
                      Visible to visitors
                    </label>
                  </div>

                  <label className={labelClass}>Media title</label>
                  <input
                    className={inputClass}
                    defaultValue={item.title ?? ""}
                    key={`${item.id}-title-${item.title ?? ""}`}
                    maxLength={180}
                    onBlur={(e) => {
                      const value = e.target.value.trim() || null;
                      if (value !== item.title) void updateMedia(item, { title: value });
                    }}
                  />

                  <label className={`${labelClass} mt-3`}>HTTPS media link</label>
                  <input
                    className={inputClass}
                    defaultValue={item.external_url ?? ""}
                    key={`${item.id}-url-${item.external_url ?? ""}`}
                    type="url"
                    onBlur={(e) => {
                      const value = e.target.value.trim();
                      if (value && value !== item.external_url) {
                        void updateMedia(item, { external_url: value });
                      }
                    }}
                  />

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      Display order
                      <input
                        type="number"
                        min="0"
                        max="10000"
                        className="w-20 rounded border border-slate-300 px-2 py-1"
                        value={item.sort_order}
                        disabled={busyMedia === item.id}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          setMedia((current) => current.map((entry) =>
                            entry.id === item.id ? { ...entry, sort_order: value } : entry
                          ));
                        }}
                        onBlur={(e) => {
                          const value = Number(e.target.value);
                          if (Number.isInteger(value) && value >= 0 && value <= 10000 && value !== item.sort_order) {
                            void updateMedia(item, { sort_order: value });
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void removeMedia(item)}
                      disabled={busyMedia === item.id}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                    >
                      Remove media
                    </button>
                    {busyMedia === item.id && <span className="text-xs text-slate-500">Saving...</span>}
                  </div>
                </article>
              ))}
            </div>
          )}

          <form onSubmit={addMedia} className="mt-7 rounded-xl bg-slate-50 p-4 md:p-5">
            <h3 className="mb-4 font-semibold text-navy">Add media link</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="media-type">Media type</label>
                <select id="media-type" className={inputClass} value={newMediaType} onChange={(e) => setNewMediaType(e.target.value as MediaType)}>
                  <option value="pdf">PDF document</option>
                  <option value="audio">Audio recording</option>
                  <option value="video">Video recording</option>
                  <option value="slides">Presentation slides</option>
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="media-title">Title (optional)</label>
                <input id="media-title" className={inputClass} value={newMediaTitle} onChange={(e) => setNewMediaTitle(e.target.value)} maxLength={180} placeholder="e.g. Sunday sermon recording" />
              </div>
            </div>

            <div className="mt-4">
              <label className={labelClass} htmlFor="media-url">HTTPS media link</label>
              <input id="media-url" type="url" required className={inputClass} value={newMediaUrl} onChange={(e) => setNewMediaUrl(e.target.value)} placeholder="https://..." />
            </div>

            <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={newMediaPublic} onChange={(e) => setNewMediaPublic(e.target.checked)} />
              Make this media visible to visitors immediately
            </label>

            <button type="submit" disabled={addingMedia} className="mt-4 rounded-lg bg-navy px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
              {addingMedia ? "Adding..." : "Add media"}
            </button>
          </form>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            This version manages HTTPS links only. It does not upload files to MEGA or create public MEGA links. We will connect secure MEGA storage separately.
          </p>
        </section>
      </div>
    </main>
  );
}
