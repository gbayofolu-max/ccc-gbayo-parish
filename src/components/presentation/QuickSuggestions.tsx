"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseSpoken } from "@/lib/voice/parseSpoken";
import { buildHymnSearch, searchHymns, type HymnSearchIndex } from "@/lib/search/hymnSearch";
import type { VerseHit } from "@/lib/search/verseSearch";

// The list under the quick search box. Type a hymn number, a reference, a hymn title or any words from a hymn or a verse (spelling and spacing
// do not have to be right) and tap the one you want: it goes straight to the screen.
//  - Hymns are searched on this device from a hymn list kept for hours, so typing is instant and costs nothing.
//  - Bible verses are searched on the server (one search per request, only when you have typed three or more words or pressed Go).

export interface VersePick {
  book: string;
  chapter: string;
  verseStart: string;
  verseEnd: string;
  language?: "english" | "yoruba";
}

interface Props {
  query: string;
  searchNow: number; // goes up each time Go / Enter is pressed and the text is not a plain reference
  onPickHymn: (number: string) => void;
  onPickVerse: (pick: VersePick) => void;
  initialIndex?: HymnSearchIndex | null; // for testing only
}

const STORE_KEY = "hymn-search-index-v1";
const KEEP_HOURS = 6;
let memoryIndex: HymnSearchIndex | null = null;
const verseCache = new Map<string, VerseHit[]>();
const verseCalls: number[] = [];

const toEntry = (h: [string, string, string]) => ({ n: h[0], yoruba: h[1], english: h[2] });

async function accessToken(): Promise<string | null> {
  const { data } = await createClient().auth.getSession();
  return data?.session?.access_token ?? null;
}

async function loadHymnIndex(): Promise<HymnSearchIndex> {
  if (memoryIndex) return memoryIndex;
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "null");
    if (saved && Array.isArray(saved.hymns) && Date.now() - saved.at < KEEP_HOURS * 3600 * 1000) {
      memoryIndex = buildHymnSearch(saved.hymns.map(toEntry));
      return memoryIndex;
    }
  } catch {
    // An unreadable saved list is simply fetched again.
  }
  const token = await accessToken();
  if (!token) throw new Error("not signed in");
  const res = await fetch("/api/hymns/index", { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("hymn list unavailable");
  const body = await res.json();
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ at: Date.now(), hymns: body.hymns }));
  } catch {
    // Not enough room to keep it: it is used for this visit only.
  }
  memoryIndex = buildHymnSearch((body.hymns as [string, string, string][]).map(toEntry));
  return memoryIndex;
}

const chip = "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide";

export default function QuickSuggestions({ query, searchNow, onPickHymn, onPickVerse, initialIndex = null }: Props) {
  const q = query.trim();
  const [index, setIndex] = useState<HymnSearchIndex | null>(initialIndex ?? memoryIndex);
  const [indexState, setIndexState] = useState<"idle" | "loading" | "error">("idle");
  const [debounced, setDebounced] = useState(q);
  const [verseHits, setVerseHits] = useState<VerseHit[]>([]);
  const [verseState, setVerseState] = useState<"idle" | "loading" | "done" | "error" | "limit">("idle");
  const latest = useRef(q);
  latest.current = q;
  const lastSearchNow = useRef(searchNow);

  // Wait a moment after typing before searching the hymns.
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 200);
    return () => clearTimeout(timer);
  }, [q]);

  // Load the hymn list the first time something is typed.
  const wantsIndex = q.length >= 2;
  useEffect(() => {
    if (!wantsIndex || index || indexState !== "idle") return;
    setIndexState("loading");
    loadHymnIndex()
      .then((i) => {
        setIndex(i);
        setIndexState("idle");
      })
      .catch(() => setIndexState("error"));
  }, [wantsIndex, index, indexState]);

  // A plain hymn number or Bible reference is a direct answer.
  const reference = useMemo(() => {
    if (/^\d{1,4}$/.test(q)) return { kind: "hymn" as const, number: q };
    const c = parseSpoken(q, { navigation: false });
    if (c?.type === "hymn") return { kind: "hymn" as const, number: c.number };
    if (c?.type === "verse") return { kind: "verse" as const, pick: { book: c.book, chapter: c.chapter, verseStart: c.verseStart, verseEnd: c.verseEnd, language: c.language }, label: c.label };
    return null;
  }, [q]);

  const hymnHits = useMemo(() => (index && debounced.length >= 3 ? searchHymns(index, debounced, 6) : []), [index, debounced]);

  // Bible verses: only for three or more words (or when Go is pressed), after a pause, and not more than 10 a minute.
  useEffect(() => {
    const forced = searchNow !== lastSearchNow.current;
    lastSearchNow.current = searchNow;
    const wordCount = q.split(/\s+/).filter(Boolean).length;

    if (reference || q.length < 4 || !/[a-z]/i.test(q) || (!forced && wordCount < 3)) {
      if (!forced) {
        setVerseHits([]);
        setVerseState("idle");
      }
      return;
    }
    const cached = verseCache.get(q.toLowerCase());
    if (cached) {
      setVerseHits(cached);
      setVerseState("done");
      return;
    }

    const run = async () => {
      const now = Date.now();
      while (verseCalls.length && now - verseCalls[0] > 60000) verseCalls.shift();
      if (verseCalls.length >= 10) {
        setVerseState("limit");
        return;
      }
      verseCalls.push(now);
      setVerseState("loading");
      try {
        const token = await accessToken();
        if (!token) throw new Error("not signed in");
        const res = await fetch("/api/search/verses", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ query: q }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? "search failed");
        const hits = (Array.isArray(body.hits) ? body.hits : []) as VerseHit[];
        verseCache.set(q.toLowerCase(), hits);
        if (latest.current === q) {
          setVerseHits(hits);
          setVerseState("done");
        }
      } catch {
        if (latest.current === q) setVerseState("error");
      }
    };
    const timer = setTimeout(run, forced ? 0 : 900);
    return () => clearTimeout(timer);
  }, [q, searchNow, reference]);

  if (q.length < 2) return null;

  const row = "flex w-full items-start gap-3 border-t border-gray-100 px-3 py-2 text-left hover:bg-gold/10 first:border-t-0";
  const heading = (n: string) => index?.headings.get(n);
  const referenceHymn = reference?.kind === "hymn" ? heading(reference.number) : null;
  const nothing = !reference && hymnHits.length === 0 && verseHits.length === 0 && verseState !== "loading";

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      {reference && (
        <button
          className={row}
          onClick={() => (reference.kind === "hymn" ? onPickHymn(reference.number) : onPickVerse(reference.pick))}
        >
          <span className={`${chip} bg-navy text-gold`}>Go</span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-navy">{reference.kind === "hymn" ? `Hymn ${reference.number}` : reference.label}</span>
            {referenceHymn && <span className="block truncate text-xs text-navy-light/70">{referenceHymn.yoruba || referenceHymn.english}</span>}
          </span>
        </button>
      )}

      {hymnHits.map((h) => (
        <button key={`h${h.n}`} className={row} onClick={() => onPickHymn(h.n)}>
          <span className={`${chip} bg-gold/30 text-navy`}>Hymn {h.n}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-navy">{h.heading || `Hymn ${h.n}`}</span>
            {h.snippet.replace(/[,;:\s]+$/, "") !== h.heading && <span className="block truncate text-xs text-navy-light/70">{h.snippet}</span>}
          </span>
          <span className={`${chip} ml-auto shrink-0 bg-gray-100 text-navy-light`}>{h.lang === "yoruba" ? "Yoruba" : "English"}</span>
        </button>
      ))}

      {verseHits.map((v) => (
        <button
          key={`v${v.label}${v.language}`}
          className={row}
          onClick={() => onPickVerse({ book: v.book, chapter: v.chapter, verseStart: v.verse, verseEnd: "", language: v.language })}
        >
          <span className={`${chip} bg-blue-100 text-blue-900`}>{v.label}</span>
          <span className="min-w-0 truncate text-sm text-navy">{v.snippet}</span>
          <span className={`${chip} ml-auto shrink-0 bg-gray-100 text-navy-light`}>{v.language === "yoruba" ? "Yoruba" : "English"}</span>
        </button>
      ))}

      {indexState === "loading" && <p className="px-3 py-2 text-xs text-navy-light/70">Loading the hymn list...</p>}
      {indexState === "error" && <p className="px-3 py-2 text-xs text-red-600">The hymn list could not be loaded. Hymn numbers and Bible references still work.</p>}
      {verseState === "loading" && <p className="px-3 py-2 text-xs text-navy-light/70">Searching the Bible...</p>}
      {verseState === "error" && <p className="px-3 py-2 text-xs text-red-600">The Bible search is unavailable right now. References like &ldquo;john 3:16&rdquo; still work.</p>}
      {verseState === "limit" && <p className="px-3 py-2 text-xs text-navy-light/70">That is a lot of Bible searches. Please wait a minute.</p>}
      {nothing && indexState !== "loading" && (
        <p className="px-3 py-2 text-xs text-navy-light/70">
          {q.split(/\s+/).filter(Boolean).length < 3 ? "No hymn matches yet. For a Bible verse, type three or more words or press Go." : "Nothing found. Try other words."}
        </p>
      )}
    </div>
  );
}
