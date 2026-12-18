"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

interface SermonMedia {
  id: number;
  media_type: "pdf" | "audio" | "video" | "slides";
  title: string | null;
  external_url: string | null;
  storage_provider: string | null;
  storage_url: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  sort_order: number;
}

interface Sermon {
  id: number;
  title: string;
  description: string | null;
  preacher: string | null;
  preached_on: string;
  bible_references: string[] | null;
  category: string | null;
  cover_image_url: string | null;
  slides_url: string | null;
  sermon_media: SermonMedia[] | null;
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function mediaUrl(media: SermonMedia): string | null {
  return safeUrl(media.external_url) || safeUrl(media.storage_url);
}

function videoEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    if (host === "youtu.be") {
      const id = url.pathname.slice(1);
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }

    if (host === "www.youtube.com" || host === "youtube.com" || host === "m.youtube.com") {
      if (url.pathname === "/watch") {
        const id = url.searchParams.get("v");
        return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
      }
      if (url.pathname.startsWith("/embed/")) {
        return `https://www.youtube-nocookie.com${url.pathname}`;
      }
    }

    if (host === "vimeo.com" || host === "www.vimeo.com") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^\d+$/.test(id)
        ? `https://player.vimeo.com/video/${id}`
        : null;
    }
  } catch {
    return null;
  }

  return null;
}

function slidesEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    if (
      (host === "docs.google.com" || host === "slides.google.com") &&
      url.pathname.includes("/presentation/")
    ) {
      const match = url.pathname.match(/\/presentation\/d\/([^/]+)/);
      if (match?.[1]) {
        return `https://docs.google.com/presentation/d/${encodeURIComponent(match[1])}/embed`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

function isDirectFile(url: string, extensions: string[]): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return extensions.some((extension) => path.endsWith(extension));
  } catch {
    return false;
  }
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function MediaItem({ media }: { media: SermonMedia }) {
  const url = mediaUrl(media);
  if (!url) return null;

  const title = media.title || media.original_filename || media.media_type;
  const videoEmbed = media.media_type === "video" ? videoEmbedUrl(url) : null;
  const slidesEmbed = media.media_type === "slides" ? slidesEmbedUrl(url) : null;

  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            {media.media_type}
          </p>
          <h4 className="mt-1 font-medium text-white">{title}</h4>
        </div>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-gold/50 px-3 py-2 text-sm font-semibold text-gold hover:bg-gold/10"
        >
          Open
        </a>
      </div>

      {media.media_type === "audio" && isDirectFile(url, [".mp3", ".m4a", ".wav", ".ogg", ".aac"]) && (
        <audio controls preload="none" className="w-full">
          <source src={url} type={media.mime_type || undefined} />
          Your browser does not support audio playback.
        </audio>
      )}

      {media.media_type === "video" && videoEmbed && (
        <div className="aspect-video overflow-hidden rounded-lg">
          <iframe
            src={videoEmbed}
            title={title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
          />
        </div>
      )}

      {media.media_type === "video" && !videoEmbed && isDirectFile(url, [".mp4", ".webm", ".ogv"]) && (
        <video controls preload="metadata" className="w-full rounded-lg">
          <source src={url} type={media.mime_type || undefined} />
          Your browser does not support video playback.
        </video>
      )}

      {media.media_type === "slides" && slidesEmbed && (
        <div className="aspect-video overflow-hidden rounded-lg">
          <iframe
            src={slidesEmbed}
            title={title}
            className="h-full w-full"
            allowFullScreen
            loading="lazy"
          />
        </div>
      )}

      {media.media_type === "pdf" && isDirectFile(url, [".pdf"]) && (
        <div className="mt-3">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-gold underline underline-offset-4"
          >
            Read PDF in a new tab
          </a>
        </div>
      )}
    </div>
  );
}

export function SermonLibrary() {
  const [sermons, setSermons] = useState<Sermon[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/sermons", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load the sermon library.");
        }
        return data;
      })
      .then((data) => {
        if (!cancelled) setSermons(data.sermons ?? []);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to load the sermon library."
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

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          sermons
            .map((sermon) => sermon.category?.trim())
            .filter((value): value is string => Boolean(value))
        )
      ).sort((a, b) => a.localeCompare(b)),
    [sermons]
  );

  const filteredSermons = useMemo(() => {
    const term = search.trim().toLowerCase();

    return sermons.filter((sermon) => {
      const matchesCategory =
        category === "all" || sermon.category === category;

      const searchable = [
        sermon.title,
        sermon.description,
        sermon.preacher,
        sermon.category,
        ...(sermon.bible_references ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return matchesCategory && (!term || searchable.includes(term));
    });
  }, [sermons, search, category]);

  return (
    <div>
      <div className="mb-8 grid gap-3 md:grid-cols-[1fr_240px]">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search sermons, preachers or Bible references..."
          aria-label="Search sermons"
          className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white outline-none placeholder:text-gray-400 focus:border-gold"
        />

        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Filter sermons by category"
          className="rounded-xl border border-white/20 bg-slate-900 px-4 py-3 text-white outline-none focus:border-gold"
        >
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <p className="py-16 text-center text-gray-300">
          Loading the sermon library...
        </p>
      )}

      {!loading && error && (
        <div role="alert" className="rounded-xl border border-red-400/30 bg-red-950/30 p-6 text-red-200">
          {error}
        </div>
      )}

      {!loading && !error && filteredSermons.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/20 bg-white/5 p-10 text-center">
          <h2 className="font-serif text-2xl text-gold">No sermons available yet</h2>
          <p className="mt-2 text-sm text-gray-300">
            {sermons.length
              ? "Try another search or category."
              : "Published sermons will appear here when they are made available."}
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {filteredSermons.map((sermon) => {
          const media = [...(sermon.sermon_media ?? [])].sort(
            (a, b) => a.sort_order - b.sort_order
          );
          const slidesUrl = safeUrl(sermon.slides_url);

          return (
            <article
              key={sermon.id}
              className="flex h-full flex-col overflow-hidden rounded-2xl border border-gold/20 bg-slate-900/80 shadow-lg"
            >
              {sermon.cover_image_url && safeUrl(sermon.cover_image_url) && (
                <Image
                  src={safeUrl(sermon.cover_image_url)!}
                  alt=""
                  width={1200}
                  height={600}
                  unoptimized
                  className="h-52 w-full object-cover"
                />
              )}

              <div className="flex flex-1 flex-col p-5 md:p-6">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {sermon.category && (
                    <span className="rounded-full border border-gold/40 px-3 py-1 text-xs font-semibold text-gold">
                      {sermon.category}
                    </span>
                  )}
                  <span className="text-xs text-gray-400">
                    {formatDate(sermon.preached_on)}
                  </span>
                </div>

                <h2 className="font-serif text-2xl font-bold text-gold">
                  {sermon.title}
                </h2>

                {sermon.preacher && (
                  <p className="mt-2 text-sm text-gray-300">
                    Preached by {sermon.preacher}
                  </p>
                )}

                {sermon.description && (
                  <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-gray-200">
                    {sermon.description}
                  </p>
                )}

                {!!sermon.bible_references?.length && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Scripture references
                    </p>
                    <p className="mt-1 text-sm text-gray-200">
                      {sermon.bible_references.join(" · ")}
                    </p>
                  </div>
                )}

                {slidesUrl || media.some((item) => mediaUrl(item)) ? (
                  <div className="mt-auto min-h-[104px] space-y-3 border-t border-white/10 pt-5">
                    <h3 className="font-serif text-lg font-semibold text-white">
                      Sermon resources
                    </h3>

                    {slidesUrl && (
                      <a
                        href={slidesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-yellow-300"
                      >
                        Open sermon slides
                      </a>
                    )}

                    {media
                      .filter((item) => mediaUrl(item))
                      .map((item) => (
                        <MediaItem key={item.id} media={item} />
                      ))}
                  </div>
                ) : (
                  <div className="mt-auto min-h-[104px] border-t border-white/10 pt-5">
                    <p className="text-sm text-gray-400">
                      No additional resources attached to this sermon.
                    </p>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
