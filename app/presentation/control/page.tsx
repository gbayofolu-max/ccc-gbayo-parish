"use client";


import ServiceTimer from "@/components/presentation/ServiceTimer";
import ScreenReminder from "@/components/presentation/ScreenReminder";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import LogoutButton from "@/components/admin/LogoutButton";
import { useAutoMode } from "@/lib/voice/useAutoMode";
import AutoPanel from "@/components/presentation/AutoPanel";
import AnnouncementManager from "@/components/presentation/AnnouncementManager";
import QuickSuggestions from "@/components/presentation/QuickSuggestions";
import { BOOK_NAMES, canonicalBook } from "@/lib/voice/parseSpoken";
import ProjectorScreen, { COLUMN_MARK, type ScreenCommand } from "@/components/presentation/ProjectorScreen";

type Tab = "verse" | "hymn" | "custom" | "sermon";
type HymnLanguage = "both" | "yoruba" | "english";
type SlideMode = "all" | "split";

interface VerseRow {
  verse: number;
  text: string;
}

interface LookupResult {
  content_type: string;
  title: string | null;
  body_text: string | null;
  reference: string | null;
  language: string | null;
  verses: VerseRow[] | null;
  parts?: { yoruba: string; english: string } | null;
}

interface Slide {
  title: string | null;
  text: string;
}

interface ApprovedDeck {
  sermon_id: number;
  title: string;
  slides: string[];
  revision: number;
  updated_at: string;
}

function draftSpeakerNotes(slide: Slide): string {
  const lines = slide.text.split(/\n+/)
    .map(line => line.trim().replace(/^(?:[-•]|\d+[.)])\s+/, ""))
    .filter(Boolean);

  const groups: Record<string, string[]> = {
    "Main Scripture": [],
    "Explanations": [],
    "Supporting Scriptures": [],
    "Quotations": [],
    "Preacher's notes": [],
    "Introduction": [],
  };

  let section = "Explanations";

  for (const line of lines) {
    const clean = line.replace(/\*/g, "").trim();
    if (/^SLIDE\s+\d+\s*[:.]/i.test(clean)) continue;

    const match = clean.match(
      /^(main scripture|primary scripture|supporting scriptures?|key quote|quote|preacher['’]s notes?|speaker notes?|first lesson|second lesson)\s*:\s*(.*)$/i
    );

    if (match) {
      const label = match[1].toLowerCase();
      section = label.startsWith("main") || label.startsWith("primary")
        ? "Main Scripture"
        : label.startsWith("supporting") ? "Supporting Scriptures"
        : label.includes("lesson") ? "Introduction"
        : label.includes("quote") ? "Quotations"
        : "Preacher's notes";
      if (match[2]) groups[section].push(
        section === "Introduction" ? clean : match[2]
      );
      continue;
    }

    if (/^["“‘]/.test(clean)) {
      groups["Quotations"].push(clean);
    } else if (/^CHRIST|^C\.C\.C\.|^CHRISTMAS EVE|^SERMON:/i.test(clean)) {
      groups["Introduction"].push(clean);
    } else if (section === "Explanations" && clean.length > 0) {
      groups["Explanations"].push(clean);
    } else {
      groups[section].push(clean);
    }
  }

  return Object.entries(groups)
    .filter(([, values]) => values.length > 0)
    .map(([label, values]) => `${label}\n${values.join("\n")}`)
    .join("\n\n");
}

interface ScreenState {
  content_type: string;
  title: string | null;
  body_text: string | null;
}

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-navy placeholder:text-gray-400 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold";
const labelClass = "mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-light/70";
const STORAGE_KEY = "presentation-control-v2";

function fontFamilyStyle(fontFamily: string): string {
  switch (fontFamily) {
    case "modern":
      return "Arial, Helvetica, sans-serif";
    case "humanist":
      return '"Trebuchet MS", Arial, sans-serif';
    case "readable":
      return "Verdana, Geneva, sans-serif";
    case "classic":
    default:
      return 'Georgia, "Times New Roman", serif';
  }
}

// Text size as a percentage of the screen width, so the preview and every projector look the same.
function fontSizeVw(fontSize: string): number {
  switch (fontSize) {
    case "compact":
      return 3.125;
    case "standard":
      return 3.75;
    case "large":
      return 5;
    case "giant":
      return 6.67;
    case "extra-large":
    default:
      return 5.5;
  }
}

function lineHeightValue(lineSpacing: string): number {
  switch (lineSpacing) {
    case "tight":
      return 1.25;
    case "spacious":
      return 2;
    case "normal":
    default:
      return 1.375;
  }
}

function splitStanzas(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

// "gen 3:1", "john 3 vs 16-18", "1 cor 13", "hymn 5" or just "5" (a hymn number).
function parseQuick(input: string):
  | { kind: "hymn"; number: string }
  | { kind: "verse"; book: string; chapter: string; verseStart: string; verseEnd: string }
  | null {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text) return null;

  const hymn = /^(?:hymns?|h)\s*(?:no\.?|number|#)?\s*(\d{1,4})$/i.exec(text) ?? /^(\d{1,4})$/.exec(text);
  if (hymn) return { kind: "hymn", number: hymn[1] };

  const m =
    /^((?:[1-3]|i{1,3})\.?\s*)?([a-z]+(?:\s+[a-z]+)*?)\s+(?:chapter\s+|ch\.?\s*)?(\d{1,3})(?:\s*(?::|\.|,|vs?\.?|verses?)\s*(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?)?$/i.exec(
      text
    );
  if (!m) return null;

  const romans: Record<string, string> = { i: "1", ii: "2", iii: "3" };
  const prefixRaw = (m[1] ?? "").replace(".", "").trim().toLowerCase();
  const prefix = romans[prefixRaw] ?? prefixRaw;

  return {
    kind: "verse",
    book: `${prefix ? prefix + " " : ""}${m[2]}`.trim(),
    chapter: m[3],
    verseStart: m[4] ?? "",
    verseEnd: m[5] ?? "",
  };
}

// Yoruba and English stanzas side by side, row by row. A line holding only "${COLUMN_MARK}" separates the two columns.
function sideBySideRows(yo: string[], en: string[]): string[] {
  const rows: string[] = [];
  for (let i = 0; i < Math.max(yo.length, en.length); i++) {
    rows.push(`${yo[i] ?? "—"}\n${COLUMN_MARK}\n${en[i] ?? "—"}`);
  }
  return rows;
}

function projectionSlide(slide: Slide, contentType: string | undefined): Slide {
  if (contentType !== "sermon") return slide;

  const clean = (line: string) => line.trim()
    .replace(/^#{1,6}\s*/, "")
    .replace(/^\*{1,2}|\*{1,2}$/g, "")
    .trim();

  const lines = slide.text.split(/\r?\n/).map(clean);
  const headingPattern =
    /^(?:(?:sermon|presentation)\s+)?(?:slide|screen|page)\s+\d+\s*[:.—–-]\s*/i;

  const headingIndex = lines.findIndex(line => headingPattern.test(line));

  // Fail closed: never broadcast the raw sermon as a fallback.
  if (headingIndex < 0) {
    return { title: slide.title, text: "" };
  }

  const title = lines[headingIndex].replace(headingPattern, "").trim();
  const publicLines: string[] = [];
  let inPublicPoints = false;

  const privateHeading =
    /\b(?:preach(?:er|ers|ing)?|speaker|speaking|sermon|presenter|presentation|minister|pastor|delivery|personal|private|internal|facilitator|talking|stage)\b.*\b(?:notes?|cues?|guidance|instructions?|prompts?|commentary|remarks?|directions?|tips?|reminders?|script|points?)\b/i;

  const supportingHeading =
    /^(?:supporting|additional|supplementary|cross[- ]?|related|further)\s+(?:scriptures?|references?|verses?|passages?)\b|^(?:powerful|illustrative|inspirational|key)?\s*(?:quotes?|quotations?|illustrations?|examples?)\b/i;

  const publicScripture =
    /^(?:main|primary|key|anchor|central|foundation(?:al)?)\s+(?:scripture|text|passage|reading|reference)\s*:\s*(.+)$/i;

  const publicSection =
    /^(?:major points|main points|key points|sermon points|key takeaways|takeaways|application|conclusion|final challenge|final declaration|declaration|closing declaration|action points)\s*:?\s*$/i;

  for (const line of lines.slice(headingIndex + 1)) {
    if (!line) continue;

    if (privateHeading.test(line) || supportingHeading.test(line)) break;

    const scripture = line.match(publicScripture);
    if (scripture) {
      publicLines.push(`Main Scripture: ${scripture[1]}`);
      inPublicPoints = false;
      continue;
    }

    if (publicSection.test(line)) {
      publicLines.push(line.replace(/:$/, ""));
      inPublicPoints = true;
      continue;
    }

    // Unknown headings and quotation blocks end public extraction.
    if (/^[^.!?]{1,85}:\s*/.test(line) ||
        /^["“‘>]/.test(line) ||
        /^[-_=]{3,}$/.test(line)) break;

    if (inPublicPoints) {
      publicLines.push(line);
    }
  }

  return {
    title: title || slide.title,
    text: publicLines.join("\n\n"),
  };
}

function buildSlides(
  result: LookupResult | null,
  slideMode: SlideMode,
  versesPerSlide: number,
  hymnLanguage: HymnLanguage
): Slide[] {
  if (!result || !result.body_text) return [];
  const whole: Slide[] = [{ title: result.title, text: result.body_text }];

  // Both languages: the Yoruba and English stanzas sit side by side and scroll together.
  if (result.content_type === "hymn" && hymnLanguage === "both" && result.parts) {
    const yoStanzas = splitStanzas(result.parts.yoruba);
    const enStanzas = splitStanzas(result.parts.english);
    if (yoStanzas.length > 0 && enStanzas.length > 0) {
      const rows = sideBySideRows(yoStanzas, enStanzas);
      if (slideMode === "split") return rows.map((text) => ({ title: result.title, text }));
      return [{ title: result.title, text: rows.join("\n\n") }];
    }
  }

  // Sermons may also use numbered headings such as SLIDE 1:.
  if (result.content_type === "sermon") {
    const sermonText = result.body_text;
    const heading = /^[ \t]*(?:\*{1,2})?(?:(?:SERMON|PRESENTATION)[ \t]+)?(?:SLIDE|SCREEN|PAGE)[ \t]+\d+[ \t]*[:.—–-]/gim;
    const matches = [...sermonText.matchAll(heading)];
    if (matches.length > 1) {
      const parts = matches.map((match, i) => {
        const start = i === 0 ? 0 : match.index!;
        const end = matches[i + 1]?.index ?? sermonText.length;
        return sermonText.slice(start, end).trim();
      });
      return parts.map((text) => ({ title: result.title, text }));
    }
  }

  // Announcements, sermons and approved decks use --- as a slide separator.
  if (
    result.content_type === "announcement" ||
    result.content_type === "sermon" ||
    result.content_type === "approved_sermon"
  ) {
    const parts = result.body_text
      .split(/\n\s*---+\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts.map((text) => ({ title: result.title, text }));
  }

  if (slideMode !== "split") return whole;

  if (result.content_type === "verse" && result.verses && result.verses.length > 0) {
    const chapterRef = (result.reference ?? result.title ?? "").replace(/:.*$/, "");
    const slides: Slide[] = [];
    for (let i = 0; i < result.verses.length; i += versesPerSlide) {
      const group = result.verses.slice(i, i + versesPerSlide);
      const first = group[0].verse;
      const last = group[group.length - 1].verse;
      slides.push({
        title: chapterRef ? `${chapterRef}:${first}${last > first ? "–" + last : ""}` : result.title,
        text: group.map((v) => `${v.verse} ${v.text}`).join("\n"),
      });
    }
    return slides.length > 0 ? slides : whole;
  }

  if (result.content_type === "hymn" && result.parts) {
    const yo = splitStanzas(result.parts.yoruba);
    const en = splitStanzas(result.parts.english);
    if (hymnLanguage === "yoruba" && yo.length > 0) return yo.map((text) => ({ title: result.title, text }));
    if (hymnLanguage === "english" && en.length > 0) return en.map((text) => ({ title: result.title, text }));
    if (hymnLanguage === "both" && yo.length > 0 && yo.length === en.length) {
      return yo.map((text, i) => ({ title: result.title, text: `${text}\n\n${en[i]}` }));
    }
    return whole;
  }

  return whole;
}

function ScreenPreview(props: {
  title: string | null;
  text: string;
  language: string | null;
  fontFamily: string;
  fontSize: string;
  lineSpacing: string;
  autoFit: boolean;
  numbered: boolean;
  sermonFormatting?: boolean;
  pos: number;
  step: number;
  command: ScreenCommand | null;
  onUserScroll: (ratio: number) => void;
  previewHeight: number;
  onResizeHeight: (height: number) => void;
  onResizeHeightCommit: (height: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ y: number; height: number } | null>(null);
  const dragHeightRef = useRef(props.previewHeight);
  const [scale, setScale] = useState(0.3);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => {
      setScale(Math.min(el.clientWidth / 1280, el.clientHeight / 720));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function finishResize() {
    if (!dragRef.current) return;
    dragRef.current = null;
    props.onResizeHeightCommit(dragHeightRef.current);
  }

  return (
    <div>
      <div
        ref={boxRef}
        className="relative w-full overflow-hidden rounded-xl border-2 border-gold bg-navy"
        style={{ height: props.previewHeight }}
      >
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            width: 1280,
            height: 720,
            transform: `translate(-50%, -50%) scale(${scale})`,
            transformOrigin: "center",
          }}
        >
          <ProjectorScreen
            width={1280}
            height={720}
            title={props.title}
            text={props.text}
            numbered={props.numbered}
            sermonFormatting={props.sermonFormatting}
            language={props.language}
            fontFamily={props.fontFamily}
            fontSize={props.fontSize}
            lineSpacing={props.lineSpacing}
            autoFit={props.autoFit}
            pos={props.pos}
            step={props.step}
            command={props.command}
            onUserScroll={props.onUserScroll}
            onOverflow={setOverflow}
          />
        </div>
      </div>
      <div
        role="separator"
        tabIndex={0}
        aria-label="Resize slide preview height"
        aria-orientation="horizontal"
        aria-valuemin={240}
        aria-valuemax={720}
        aria-valuenow={props.previewHeight}
        title="Drag up or down to resize. Use arrow keys for adjustment."
        className="mt-1 flex h-5 w-full touch-none cursor-row-resize select-none items-center justify-center rounded-md hover:bg-gold/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        onPointerDown={event => {
          event.preventDefault();
          dragRef.current = { y: event.clientY, height: props.previewHeight };
          dragHeightRef.current = props.previewHeight;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (!dragRef.current) return;
          const height = Math.max(
            240,
            Math.min(720, dragRef.current.height + event.clientY - dragRef.current.y)
          );
          dragHeightRef.current = height;
          props.onResizeHeight(height);
        }}
        onPointerUp={event => {
          finishResize();
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerCancel={finishResize}
        onKeyDown={event => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const height = Math.max(
              240,
              Math.min(720, props.previewHeight + (event.key === "ArrowDown" ? 20 : -20))
            );
            dragHeightRef.current = height;
            props.onResizeHeightCommit(height);
          } else if (event.key === "Home") {
            event.preventDefault();
            dragHeightRef.current = 240;
            props.onResizeHeightCommit(240);
          } else if (event.key === "End") {
            event.preventDefault();
            dragHeightRef.current = 720;
            props.onResizeHeightCommit(720);
          }
        }}
      >
        <span className="h-1.5 w-16 rounded-full bg-slate-400" />
      </div>
      {overflow && (
        <p className="mt-2 text-xs font-semibold text-red-600">
          Long text: it keeps this size. Scroll this preview with your finger and the projector scrolls with it, or use Auto mode.
        </p>
      )}
    </div>
  );
}

export default function PresentationControlPage() {
  const [tab, setTab] = useState<Tab>("verse");

  const [quick, setQuick] = useState("");
  const [searchNow, setSearchNow] = useState(0);
  const [autoShow, setAutoShow] = useState(true);

  const [book, setBook] = useState("");
  const [chapter, setChapter] = useState("");
  const [verseStart, setVerseStart] = useState("");
  const [verseEnd, setVerseEnd] = useState("");
  const [language, setLanguage] = useState<"english" | "yoruba">("english");

  const [hymnNumber, setHymnNumber] = useState("");
  const [hymnLanguage, setHymnLanguage] = useState<HymnLanguage>("both");

  const [customTitle, setCustomTitle] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [sermonTitle, setSermonTitle] = useState("");
  const [sermonBody, setSermonBody] = useState("");
  const [approvedDecks, setApprovedDecks] = useState<ApprovedDeck[]>([]);
  const [approvedDecksLoading, setApprovedDecksLoading] = useState(false);
  const [approvedDeckError, setApprovedDeckError] = useState("");
  const [selectedApprovedDeck, setSelectedApprovedDeck] = useState("");
  const [sermonNotes, setSermonNotes] = useState<Record<string, string>>({});
  const [notesOpen, setNotesOpen] = useState(true);

  const [notesLoaded, setNotesLoaded] = useState(false);

  useEffect(() => {
    if (tab !== "sermon") return;

    let cancelled = false;
    setApprovedDecksLoading(true);
    setApprovedDeckError("");

    fetch("/api/presentation/approved-sermons", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Could not load approved sermon decks.");
        }
        if (!cancelled) {
          const decks = Array.isArray(data.decks) ? data.decks : [];
          setApprovedDecks(decks);
          setSelectedApprovedDeck((current) =>
            current && decks.some((deck: ApprovedDeck) => String(deck.sermon_id) === current)
              ? current
              : decks.length ? String(decks[0].sermon_id) : ""
          );
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setApprovedDeckError(
            error instanceof Error ? error.message : "Could not load approved sermon decks."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setApprovedDecksLoading(false);
      });

    return () => { cancelled = true; };
  }, [tab]);

  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved = window.localStorage.getItem("sermon-speaker-notes-v1");
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const entries = Object.entries(parsed).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string"
            );
            setSermonNotes(Object.fromEntries(entries));
          }
        }
      } catch {
        // Keep the controller usable if browser storage is unavailable.
      }
      setNotesLoaded(true);
    });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!notesLoaded) return;
    try {
      window.localStorage.setItem(
        "sermon-speaker-notes-v1",
        JSON.stringify(sermonNotes)
      );
    } catch {
      // Notes remain available in memory if storage is unavailable.
    }
  }, [notesLoaded, sermonNotes]);

  const [serviceReadings, setServiceReadings] = useState([
    { label: "Introduction", reference: "", language: "english" as "english" | "yoruba" },
    { label: "First Lesson", reference: "", language: "english" as "english" | "yoruba" },
    { label: "Second Lesson", reference: "", language: "english" as "english" | "yoruba" },
  ]);
  const [readingBusy, setReadingBusy] = useState(false);

  function updateReading(index: number, patch: Partial<(typeof serviceReadings)[number]>) {
    setServiceReadings(prev => prev.map((r, i) => i === index ? { ...r, ...patch } : r));
  }

  const [result, setResult] = useState<LookupResult | null>(null);
  const [slideMode, setSlideMode] = useState<SlideMode>("all");
  const [versesPerSlide, setVersesPerSlide] = useState(2);
  const [slideIndex, setSlideIndex] = useState(0);
  const [liveIndex, setLiveIndex] = useState<number | null>(null);

  const [status, setStatus] = useState("");
  const [onScreen, setOnScreen] = useState<ScreenState | null>(null);
  const [copied, setCopied] = useState(false);

  const [fontFamily, setFontFamily] = useState("classic");
  const [fontSize, setFontSize] = useState("extra-large");
  const [lineSpacing, setLineSpacing] = useState("normal");
  const [autoFit, setAutoFit] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const slides = useMemo(
    () => buildSlides(result, slideMode, versesPerSlide, hymnLanguage),
    [result, slideMode, versesPerSlide, hymnLanguage]
  );
  const slide = slides[Math.min(slideIndex, Math.max(slides.length - 1, 0))] ?? null;
  const [publicEdits, setPublicEdits] = useState<
    Record<number, { title: string; text: string }>
  >({});
  const publicEdit = result?.content_type === "sermon" ? publicEdits[slideIndex] : undefined;
  const projectedSlide = publicEdit ?? (slide
    ? projectionSlide(slide, result?.content_type)
    : null);
  const nextSlide = slides[slideIndex + 1]
    ? projectionSlide(slides[slideIndex + 1], result?.content_type)
    : null;
  const isLive = liveIndex !== null;
  const noteKey = result?.content_type === "sermon"
    ? JSON.stringify([result.title, result.body_text, slideIndex])
    : "";

  useEffect(() => {
    if (!notesLoaded || result?.content_type !== "sermon") return;
    setSermonNotes((previous) => {
      const next = { ...previous };
      let changed = false;
      slides.forEach((item, index) => {
        const key = JSON.stringify([result.title, result.body_text, index]);
        if (!Object.prototype.hasOwnProperty.call(next, key)) {
          next[key] = draftSpeakerNotes(item);
          changed = true;
        }
      });
      return changed ? next : previous;
    });
  }, [notesLoaded, result, slides]);

  // Remember this device's settings so they only have to be chosen once.
  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;

      try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
        if (typeof saved.fontFamily === "string") setFontFamily(saved.fontFamily);
        if (typeof saved.fontSize === "string") setFontSize(saved.fontSize);
        if (typeof saved.lineSpacing === "string") setLineSpacing(saved.lineSpacing);
        if (typeof saved.autoFit === "boolean") setAutoFit(saved.autoFit);
        if (typeof saved.autoShow === "boolean") setAutoShow(saved.autoShow);
        if (saved.language === "english" || saved.language === "yoruba") setLanguage(saved.language);
        if (saved.hymnLanguage === "both" || saved.hymnLanguage === "yoruba" || saved.hymnLanguage === "english") {
          setHymnLanguage(saved.hymnLanguage);
        }
        if (saved.slideMode === "all" || saved.slideMode === "split") setSlideMode(saved.slideMode);
        if (typeof saved.versesPerSlide === "number") setVersesPerSlide(saved.versesPerSlide);
      } catch {
        // Ignore unreadable saved settings.
      }

      setLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ fontFamily, fontSize, lineSpacing, autoFit, autoShow, language, hymnLanguage, slideMode, versesPerSlide })
      );
    } catch {
      // Storage may be unavailable; settings simply will not be remembered.
    }
  }, [loaded, fontFamily, fontSize, lineSpacing, autoFit, autoShow, language, hymnLanguage, slideMode, versesPerSlide]);

  // What the congregation is seeing right now. Updates the moment the screen changes.
  useEffect(() => {
    let active = true;
    const supabase = createClient();

    fetch("/api/presentation", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data) setOnScreen(data as ScreenState);
      })
      .catch(() => {});

    const channel = supabase
      .channel("control-presentation")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "presentation_state", filter: "id=eq.1" },
        (payload) => {
          if (active && payload.new) setOnScreen(payload.new as ScreenState);
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const pushSlide = useCallback(
    async (target: Slide | null, index: number, base: LookupResult | null, approved?: Slide | null) => {
      if (!target || !base) return;
      setStatus("Sending to screen...");
      try {
        const res = await fetch("/api/presentation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content_type: base.content_type,
            title: (approved ?? projectionSlide(target, base.content_type)).title,
            body_text: (approved ?? projectionSlide(target, base.content_type)).text,
            reference: base.reference,
            language: base.language,
            font_family: fontFamily,
            font_size: fontSize,
            line_spacing: lineSpacing,
            auto_fit: autoFit,
          }),
        });
        if (res.ok) {
          setStatus("Now showing on screen.");
          setLiveIndex(index);
        } else if (res.status === 401 || res.status === 403) {
          setStatus("You are signed out or not allowed. Sign in again.");
        } else {
          setStatus("Failed to update screen.");
        }
      } catch {
        setStatus("Network error. Try again.");
      }
    },
    [fontFamily, fontSize, lineSpacing, autoFit]
  );

  function applyResult(data: LookupResult, show: boolean) {
    setPublicEdits({});
    setResult(data);
    setSlideIndex(0);
    setLiveIndex(null);
    setStatus("");
    if (show) {
      const first = buildSlides(data, slideMode, versesPerSlide, hymnLanguage)[0] ?? null;
      pushSlide(first, 0, data);
    }
  }

  async function lookupVerse(
    parts: { book: string; chapter: string; verseStart: string; verseEnd: string },
    show: boolean,
    lang?: "english" | "yoruba"
  ) {
    if (!parts.book.trim() || !parts.chapter.trim()) {
      setStatus("Enter at least a book and chapter.");
      return;
    }
    setStatus("Looking up...");
    try {
      const res = await fetch("/api/presentation/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "verse", ...parts, language: lang ?? language }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Not found");
        setResult(null);
        return;
      }
      applyResult(data, show);
    } catch {
      setStatus("Network error. Try again.");
    }
  }

  async function goToBibleVerse(verse: number): Promise<boolean> {
    if (result?.content_type !== "verse" || !book.trim() || !chapter.trim()) {
      setStatus("Open a Bible passage before using direct verse navigation.");
      return false;
    }

    setStatus(`Looking up ${book} ${chapter}:${verse}...`);
    try {
      const res = await fetch("/api/presentation/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "verse",
          book,
          chapter,
          verseStart: String(verse),
          verseEnd: String(verse),
          language,
        }),
      });

      const data = (await res.json()) as LookupResult;
      if (!res.ok || !data.verses?.some((item) => item.verse === verse)) {
        setStatus(data.body_text || "That verse could not be found.");
        return false;
      }

      setVerseStart(String(verse));
      setVerseEnd(String(verse));
      applyResult(data, isLive);
      return true;
    } catch {
      setStatus("Network error while looking up the verse.");
      return false;
    }
  }

  async function lookupHymn(number: string, lang: HymnLanguage, show: boolean) {
    if (!number.trim()) {
      setStatus("Enter a hymn number.");
      return;
    }
    setStatus("Looking up...");
    try {
      const res = await fetch("/api/presentation/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "hymn", number, language: lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Not found");
        setResult(null);
        return;
      }
      applyResult(data, show);
    } catch {
      setStatus("Network error. Try again.");
    }
  }

  function runQuick() {
    const parsed = parseQuick(quick);
    if (!parsed) {
      setSearchNow((n) => n + 1);
      return;
    }
    if (parsed.kind === "hymn") {
      setTab("hymn");
      setHymnNumber(parsed.number);
      lookupHymn(parsed.number, hymnLanguage, autoShow);
    } else {
      setTab("verse");
      setBook(parsed.book);
      setChapter(parsed.chapter);
      setVerseStart(parsed.verseStart);
      setVerseEnd(parsed.verseEnd);
      lookupVerse(parsed, autoShow);
    }
  }

  function changeHymnLanguage(next: HymnLanguage) {
    setHymnLanguage(next);
    if (result?.content_type === "hymn" && hymnNumber.trim()) {
      lookupHymn(hymnNumber, next, isLive);
    }
  }

  function handleCustomPreview() {
    if (!customBody.trim()) {
      setStatus("Enter a message to show.");
      return;
    }
    applyResult(
      {
        content_type: "announcement",
        title: customTitle || null,
        body_text: customBody,
        reference: null,
        language: null,
        verses: null,
      },
      autoShow
    );
  }

  async function projectServiceReading(index: number) {
    if (readingBusy || scriptureBusy || studioMode !== "live") return;
    const reading = serviceReadings[index];
    const match = reading.reference.trim().match(/^(.+?)\s+(\d+)\s*:\s*(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match || Number(match[4] || match[3]) < Number(match[3])) {
      setStatus("Enter a valid reference such as John 3:16-18.");
      return;
    }
    setReadingBusy(true);
    setStatus(`Looking up ${reading.label}...`);
    try {
      const lookup = await fetch("/api/presentation/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "verse", book: canonicalBook(match[1]) ?? match[1],
          chapter: match[2], verseStart: match[3],
          verseEnd: match[4] || match[3], language: reading.language
        })
      });
      const data = (await lookup.json()) as LookupResult;
      if (!lookup.ok || !data.body_text?.trim()) {
        setStatus("No passage found. Check the reference and language.");
        return;
      }
      const res = await fetch("/api/presentation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content_type: "verse", title: data.title, body_text: data.body_text,
          reference: data.reference, language: data.language,
          font_family: fontFamily, font_size: fontSize,
          line_spacing: lineSpacing, auto_fit: autoFit
        })
      });
      if (!res.ok) {
        setStatus("Could not project the reading.");
        return;
      }
      setScriptureOnScreen(`${reading.label}: ${reading.reference}`);
      setLiveIndex(null);
      setStatus(`Showing ${reading.label}: ${reading.reference}`);
    } catch {
      setStatus("Could not load or project the reading. Try again.");
    } finally {
      setReadingBusy(false);
    }
  }

  function showCurrent() {
    pushSlide(slide, Math.min(slideIndex, Math.max(slides.length - 1, 0)), result,
      result?.content_type === "sermon" ? projectedSlide : undefined);
  }

  // "Next verse" when the slides have run out: load the following verses of the same chapter (or the earlier ones, for Previous).
  // A lookup that fails (the chapter has ended) never clears what is on the screen.
  async function continueVerses(direction: 1 | -1): Promise<boolean> {
    if (result?.content_type !== "verse" || !result.verses || result.verses.length === 0 || !book.trim() || !chapter.trim()) return false;
    const numbers = result.verses.map((v) => v.verse);
    const first = Math.min(...numbers);
    const last = Math.max(...numbers);
    const span = Math.max(1, Math.min(versesPerSlide, 4));
    const chapterNumber = parseInt(chapter, 10) || 1;

    const ask = async (b: string, c: string, s: string, e: string): Promise<LookupResult | null> => {
      const res = await fetch("/api/presentation/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "verse", book: b, chapter: c, verseStart: s, verseEnd: e, language }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as LookupResult;
      return data.verses && data.verses.length > 0 ? data : null;
    };

    // Show what was found and keep the form fields in step with it. A lookup that fails never clears the screen.
    const show = (data: LookupResult, b: string, c: string) => {
      const shown = (data.verses ?? []).map((v) => v.verse);
      setBook(b);
      setChapter(c);
      setVerseStart(String(Math.min(...shown)));
      setVerseEnd(String(Math.max(...shown)));
      applyResult(data, isLive);
    };

    try {
      if (direction > 0) {
        // 1) the following verse(s) of this chapter
        let data = await ask(book, chapter, String(last + 1), String(last + span));
        if (!data && span > 1) data = await ask(book, chapter, String(last + 1), String(last + 1)); // the chapter may end before the full span
        if (data) {
          show(data, book, chapter);
          return true;
        }
        // 2) the chapter has ended: the next chapter of the same book
        const nextChapter = String(chapterNumber + 1);
        data = await ask(book, nextChapter, "", "");
        if (data) {
          show(data, book, nextChapter);
          setStatus(`Now in ${book} ${nextChapter}`);
          return true;
        }
        // 3) the book has ended: the first chapter of the next book
        const at = BOOK_NAMES.indexOf(canonicalBook(book) ?? book);
        const nextBook = at >= 0 ? BOOK_NAMES[at + 1] : undefined;
        if (nextBook) {
          data = await ask(nextBook, "1", "", "");
          if (data) {
            show(data, nextBook, "1");
            setStatus(`Now in ${nextBook} 1`);
            return true;
          }
        }
        setStatus("That was the last verse of the Bible.");
        return true;
      }

      // Previous
      if (first > 1) {
        const data = await ask(book, chapter, String(Math.max(1, first - span)), String(first - 1));
        if (data) {
          show(data, book, chapter);
          return true;
        }
      } else if (chapterNumber > 1) {
        // the first verse of a chapter: go back to the previous chapter
        const previousChapter = String(chapterNumber - 1);
        const data = await ask(book, previousChapter, "", "");
        if (data) {
          show(data, book, previousChapter);
          setStatus(`Back in ${book} ${previousChapter}`);
          return true;
        }
      }
      setStatus("That is the first verse.");
    } catch {
      setStatus("Network error. Try again.");
    }
    return true;
  }

  // "Show the announcement": puts what is typed in the Announcement tab on the screen.
  function showTypedAnnouncement() {
    if (!customBody.trim()) {
      setTab("custom");
      setStatus("Type the announcement in the Announcement tab first.");
      return;
    }
    applyResult({ content_type: "announcement", title: customTitle || null, body_text: customBody, reference: null, language: null, verses: null }, true);
  }

  function goTo(next: number) {
    if (next < 0 || next >= slides.length) return;
    setSlideIndex(next);
    // Sermon navigation is private until explicitly projected.
    if (isLive && result?.content_type !== "sermon") {
      pushSlide(slides[next], next, result);
    }
  }

  async function blankScreen() {
    setStatus("Clearing...");
    try {
      const res = await fetch("/api/presentation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_type: "blank" }),
      });
      if (res.ok) {
        setStatus("Screen cleared.");
        setLiveIndex(null);
      } else {
        setStatus("Failed to clear the screen.");
      }
    } catch {
      setStatus("Network error. Try again.");
    }
  }

  // Keyboard: Ctrl+Enter shows, Esc blanks, arrow keys move between verses or stanzas.
  const keyHandlers = useRef({ showCurrent, blankScreen, goTo, slideIndex });

  useEffect(() => {
    keyHandlers.current = { showCurrent, blankScreen, goTo, slideIndex };
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      const h = keyHandlers.current;

      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        h.showCurrent();
      } else if (event.key === "Escape") {
        h.blankScreen();
      } else if (!typing && event.key === "ArrowRight") {
        event.preventDefault();
        h.goTo(h.slideIndex + 1);
      } else if (!typing && event.key === "ArrowLeft") {
        event.preventDefault();
        h.goTo(h.slideIndex - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function copyDisplayLink() {
    const link = `${window.location.origin}/presentation`;
    navigator.clipboard
      ?.writeText(link)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setStatus(`Display link: ${link}`));
  }

  const voice = useAutoMode({
    showVerse: (cmd) => {
      if (cmd.language) setLanguage(cmd.language);
      setTab("verse");
      setBook(cmd.book);
      setChapter(cmd.chapter);
      setVerseStart(cmd.verseStart);
      setVerseEnd(cmd.verseEnd);
      lookupVerse(
        { book: cmd.book, chapter: cmd.chapter, verseStart: cmd.verseStart, verseEnd: cmd.verseEnd },
        true,
        cmd.language
      );
    },
    showVerseNumber: (verse) => goToBibleVerse(verse),
    showHymn: (cmd) => {
      const lang: HymnLanguage = cmd.language ?? hymnLanguage;
      setHymnLanguage(lang);
      setTab("hymn");
      setHymnNumber(cmd.number);
      lookupHymn(cmd.number, lang, true);
    },
    // Next / Previous: the next slide, or when the slides run out, carry on into the following (or earlier) verses of the chapter.
    next: () => (slideIndex + 1 < slides.length ? goTo(slideIndex + 1) : void continueVerses(1)),
    previous: () => (slideIndex > 0 ? goTo(slideIndex - 1) : void continueVerses(-1)),
    slideCount: () => slides.length,
    goToSlide: (slideNumber) => {
      if (!Number.isInteger(slideNumber) || slideNumber < 1 || slideNumber > slides.length) {
        return false;
      }
      goTo(slideNumber - 1);
      return true;
    },
    getNehemiahContext: () => ({
      module: "presentation",
      isLive,
      currentSlide: liveIndex !== null ? liveIndex + 1 : slideIndex + 1,
      slideCount: slides.length,
      slideTitle: (liveIndex !== null ? slides[liveIndex] : slide)?.title ?? "",
      currentPassage:
        result?.content_type === "verse" && book && chapter
          ? {
              book,
              chapter: Number(chapter),
              verseStart: verseStart ? Number(verseStart) : null,
              verseEnd: verseEnd ? Number(verseEnd) : null,
              language,
            }
          : null,
      currentHymn:
        result?.content_type === "hymn" && hymnNumber
          ? Number(hymnNumber)
          : null,
      previousScreen: "unknown",
    }),
    showAnnouncement: () => showTypedAnnouncement(),
    blank: () => blankScreen(),
    switchLanguage: (lang) => {
      if (result?.content_type === "hymn") {
        changeHymnLanguage(lang);
      } else if (result?.content_type === "verse" && book && chapter) {
        setLanguage(lang);
        lookupVerse({ book, chapter, verseStart, verseEnd }, isLive, lang);
      }
    },
    // A meaning from "let's see the meaning of happiness": shown on the screen, or placed in the preview to be checked first.
    showText: (title, body, show) =>
      applyResult({ content_type: "announcement", title, body_text: body, reference: null, language: null, verses: null }, show),
    // What is on the projector right now, so the read-along follows the right text.
    getPassage: () => {
      const onScreen = liveIndex !== null ? slides[liveIndex] : null;
      return { text: onScreen?.text ?? "", numbered: result?.content_type === "verse", live: !!onScreen };
    },
  });

  const tabClass = (active: boolean) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
      active ? "bg-navy text-gold" : "bg-white text-navy border border-navy/20"
    }`;
  const chip = (active: boolean) =>
    `rounded-lg px-3 py-2 text-sm font-semibold ${active ? "bg-navy text-gold" : "bg-gray-100 text-navy"}`;

  const [studioMode, setStudioMode] = useState<"prepare" | "live">("prepare");

  const [scriptureHeight, setScriptureHeight] = useState(240);
  const [notesHeight, setNotesHeight] = useState(240);
  const [previewHeight, setPreviewHeight] = useState(405);
  const [workspaceSplit, setWorkspaceSplit] = useState(62);
  const [notesPanelVisible, setNotesPanelVisible] = useState(true);
  const [nextPanelVisible, setNextPanelVisible] = useState(true);
  const workspaceGridRef = useRef<HTMLDivElement>(null);
  const workspaceSplitRef = useRef(62);
  const workspaceDividerDragging = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("presenter-panel-sizes");
      if (!saved) return;
      const sizes = JSON.parse(saved);
      if (typeof sizes.scripture === "number")
        setScriptureHeight(Math.max(120, Math.min(600, sizes.scripture)));
      if (typeof sizes.notes === "number")
        setNotesHeight(Math.max(120, Math.min(600, sizes.notes)));
      if (typeof sizes.previewHeight === "number")
        setPreviewHeight(Math.max(240, Math.min(720, sizes.previewHeight)));
      if (typeof sizes.workspaceSplit === "number") {
        const split = Math.max(50, Math.min(75, sizes.workspaceSplit));
        setWorkspaceSplit(split);
        workspaceSplitRef.current = split;
      }
      if (typeof sizes.notesPanelVisible === "boolean")
        setNotesPanelVisible(sizes.notesPanelVisible);
      if (typeof sizes.nextPanelVisible === "boolean")
        setNextPanelVisible(sizes.nextPanelVisible);
      if (typeof sizes.notesOpen === "boolean")
        setNotesOpen(sizes.notesOpen);
    } catch {}
  }, []);

  function persistPresenterPreferences(
    patch: Record<string, number | boolean>
  ) {
    try {
      const saved = localStorage.getItem("presenter-panel-sizes");
      const parsed = saved ? JSON.parse(saved) : {};
      const current =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};

      localStorage.setItem(
        "presenter-panel-sizes",
        JSON.stringify({ ...current, ...patch })
      );
    } catch {}
  }

  function savePanelSizes(scripture: number, notes: number) {
    setScriptureHeight(scripture);
    setNotesHeight(notes);
    persistPresenterPreferences({ scripture, notes });
  }

  function savePreviewHeight(height: number) {
    const bounded = Math.max(240, Math.min(720, height));
    setPreviewHeight(bounded);
    persistPresenterPreferences({ previewHeight: bounded });
  }

  function saveWorkspaceSplit(split: number) {
    const bounded = Math.max(50, Math.min(75, split));
    workspaceSplitRef.current = bounded;
    setWorkspaceSplit(bounded);
    persistPresenterPreferences({ workspaceSplit: bounded });
  }

  function updateWorkspaceSplitFromPointer(clientX: number) {
    const bounds = workspaceGridRef.current?.getBoundingClientRect();
    if (!bounds) return;

    const available = bounds.width - 44;
    if (available <= 0) return;

    const mainWidth = clientX - bounds.left - 22;
    const split = Math.max(
      50,
      Math.min(75, Math.round((mainWidth / available) * 100))
    );

    workspaceSplitRef.current = split;
    setWorkspaceSplit(split);
  }

  function finishWorkspaceDividerDrag() {
    if (!workspaceDividerDragging.current) return;

    workspaceDividerDragging.current = false;
    persistPresenterPreferences({
      workspaceSplit: workspaceSplitRef.current,
    });
  }

  function resetPresenterWorkspace() {
    setScriptureHeight(240);
    setNotesHeight(240);
    setPreviewHeight(405);
    setWorkspaceSplit(62);
    workspaceSplitRef.current = 62;
    setNotesOpen(true);
    setNotesPanelVisible(true);
    setNextPanelVisible(true);

    persistPresenterPreferences({
      scripture: 240,
      notes: 240,
      previewHeight: 405,
      workspaceSplit: 62,
      notesOpen: true,
      notesPanelVisible: true,
      nextPanelVisible: true,
    });
  }

  const [scriptureOnScreen, setScriptureOnScreen] = useState<string | null>(null);
  const [scriptureBusy, setScriptureBusy] = useState(false);

  const sermonScriptures = useMemo(() => {
    if (result?.content_type !== "sermon") return [];
    const source = (slide?.text ?? "") + "\n" + (sermonNotes[noteKey] ?? "");
    const pattern = /\b((?:[1-3]\s*)?[A-Za-z]+(?:\s+of\s+[A-Za-z]+)?)\s+(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/g;
    const found: { label: string; book: string; chapter: string; start: string; end: string }[] = [];
    for (const match of source.matchAll(pattern)) {
      const bookName = canonicalBook(match[1].trim());
      if (!bookName) continue;
      const label = `${bookName} ${match[2]}:${match[3]}${match[4] ? "–" + match[4] : ""}`;
      if (!found.some(item => item.label === label)) {
        found.push({ label, book: bookName, chapter: match[2], start: match[3], end: match[4] ?? "" });
      }
    }
    return found;
  }, [result?.content_type, slide?.text, sermonNotes, noteKey]);

  const [noteBibleLanguage, setNoteBibleLanguage] = useState<"english" | "yoruba">("english");
  const [noteBibleText, setNoteBibleText] = useState("");

  async function projectSermonScripture(
    item: typeof sermonScriptures[number],
    selectedLanguage: "english" | "yoruba" = noteBibleLanguage
  ) {
    if (scriptureBusy) return;
    setScriptureBusy(true);
    setStatus(`Looking up ${item.label}...`);
    try {
      const lookup = await fetch("/api/presentation/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "verse", book: item.book, chapter: item.chapter,
          verseStart: item.start, verseEnd: item.end,
          language: selectedLanguage
        })
      });
      const data = await lookup.json();
      if (!lookup.ok || !data.body_text?.trim()) {
        setStatus(data.error || `No passage found for ${item.label}.`);
        return;
      }
      setNoteBibleText(data.body_text);
      const res = await fetch("/api/presentation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content_type: "verse", title: data.title, body_text: data.body_text,
          reference: data.reference, language: data.language,
          font_family: fontFamily, font_size: fontSize,
          line_spacing: lineSpacing, auto_fit: autoFit
        })
      });
      if (!res.ok) {
        const error = await res.text();
        setStatus(`Projection failed: ${error || res.status}`);
        return;
      }
      setScriptureOnScreen(item.label);
      setLiveIndex(null);
      setStatus(`Showing ${item.label} (${selectedLanguage}).`);
    } catch {
      setStatus("Could not load or project the passage. Try again.");
    } finally {
      setScriptureBusy(false);
    }
  }

  const onScreenLabel =
    !onScreen || onScreen.content_type === "blank"
      ? "Nothing (blank screen)"
      : `${onScreen.title ? onScreen.title + ": " : ""}${(onScreen.body_text ?? "").replace(/\s+/g, " ").slice(0, 70)}`;

  return (
    <main className="min-h-screen bg-slate-50 px-6 pb-32 pt-8">
      <div className={`mx-auto ${studioMode === "live" ? "max-w-[1500px]" : "max-w-5xl"}`}>
        <ServiceTimer />
        <ScreenReminder screen={onScreen} />
        <div className="mb-4 flex justify-end">
        <LogoutButton />
      </div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-bold text-navy">Presentation Control</h1>
            <p className="mt-1 text-sm text-navy-light/70">
              Keep this page on your own device. The congregation only sees the display screen.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={copyDisplayLink} className="rounded-lg border border-navy/20 bg-white px-3 py-2 text-sm font-semibold text-navy">
              {copied ? "Link copied" : "Copy display link"}
            </button>
            <a href="/presentation" target="_blank" rel="noreferrer" className="rounded-lg border border-navy/20 bg-white px-3 py-2 text-sm font-semibold text-navy">
              Open display
            </a>
          </div>
        </div>

        <details className="mb-4 rounded-xl border border-navy/15 bg-white p-3 shadow-sm"
      open={studioMode === "prepare"}>
      <summary className="cursor-pointer font-semibold text-navy">
        Quick Search — Bible, hymns and other content
      </summary>
      <div className="pt-3">


          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className={inputClass}
              placeholder="Hymn number, reference, hymn title or any words"
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  runQuick();
                }
              }}
            />
            <button onClick={runQuick} className="rounded-lg bg-gold px-5 py-2 font-semibold text-navy">
              Go
            </button>
          </div>
          <QuickSuggestions
            query={quick}
            searchNow={searchNow}
            onPickHymn={(n) => {
              setTab("hymn");
              setHymnNumber(n);
              setQuick("");
              lookupHymn(n, hymnLanguage, true);
            }}
            onPickVerse={(v) => {
              const b = canonicalBook(v.book) ?? v.book;
              setTab("verse");
              setBook(b);
              setChapter(v.chapter);
              setVerseStart(v.verseStart);
              setVerseEnd(v.verseEnd);
              setQuick("");
              lookupVerse({ book: b, chapter: v.chapter, verseStart: v.verseStart, verseEnd: v.verseEnd }, true, v.language);
            }}
          />
          <label className="mt-3 flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={autoShow} onChange={(e) => setAutoShow(e.target.checked)} className="h-4 w-4 accent-navy" />
            Show on the screen straight away (otherwise it opens as a preview first)
          </label>

      </div>
    </details>

        <AutoPanel voice={voice} />

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-navy">Studio mode</span>
          <button type="button" className={chip(studioMode === "prepare")}
            onClick={() => setStudioMode("prepare")}>Preparation</button>
          <button type="button" className={chip(studioMode === "live")}
            onClick={() => setStudioMode("live")}>Live presentation</button>
        </div>
        <div className={studioMode === "live" ? "grid gap-4" : "grid gap-8 md:grid-cols-2"}>
          <div className={studioMode === "live" ? "hidden" : ""}>
            <div className="mb-4 flex flex-wrap gap-2">
              <button onClick={() => setTab("verse")} className={tabClass(tab === "verse")}>
                Bible Verse
              </button>
              <button onClick={() => setTab("hymn")} className={tabClass(tab === "hymn")}>
                Hymn
              </button>
              <button type="button" onClick={() => setTab("sermon")} className={tabClass(tab === "sermon")}>
                Sermon Slides
              </button>
              <button onClick={() => setTab("custom")} className={tabClass(tab === "custom")}>
                Announcement
              </button>
            </div>

            {tab === "verse" && (
              <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div>
                  <label className={labelClass}>Book</label>
                  <input className={inputClass} placeholder="e.g. John, 1 Corinthians, Psalm" value={book} onChange={(e) => setBook(e.target.value)} />
                </div>
                <div className="flex gap-3">
                  <div className="w-full">
                    <label className={labelClass}>Chapter</label>
                    <input className={inputClass} placeholder="e.g. 3" value={chapter} onChange={(e) => setChapter(e.target.value)} />
                  </div>
                  <div className="w-full">
                    <label className={labelClass}>Verse</label>
                    <input className={inputClass} placeholder="e.g. 16" value={verseStart} onChange={(e) => setVerseStart(e.target.value)} />
                  </div>
                  <div className="w-full">
                    <label className={labelClass}>To verse</label>
                    <input className={inputClass} placeholder="e.g. 18" value={verseEnd} onChange={(e) => setVerseEnd(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Language</label>
                  <div className="flex gap-2">
                    <button onClick={() => setLanguage("english")} className={chip(language === "english")}>
                      English (KJV)
                    </button>
                    <button onClick={() => setLanguage("yoruba")} className={chip(language === "yoruba")}>
                      Yorùbá
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => lookupVerse({ book, chapter, verseStart, verseEnd }, autoShow)}
                  className="w-full rounded-lg bg-gold px-4 py-2 font-semibold text-navy"
                >
                  Look Up
                </button>
              </div>
            )}

            {tab === "hymn" && (
              <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div>
                  <label className={labelClass}>Hymn Number</label>
                  <input
                    className={inputClass}
                    placeholder="e.g. 5"
                    value={hymnNumber}
                    onChange={(e) => setHymnNumber(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                        e.preventDefault();
                        lookupHymn(hymnNumber, hymnLanguage, autoShow);
                      }
                    }}
                  />
                </div>
                <div>
                  <label className={labelClass}>Show</label>
                  <div className="flex gap-2">
                    {(["both", "yoruba", "english"] as const).map((opt) => (
                      <button key={opt} onClick={() => changeHymnLanguage(opt)} className={chip(hymnLanguage === opt)}>
                        {opt === "both" ? "Both" : opt === "yoruba" ? "Yorùbá" : "English"}
                      </button>
                    ))}
                  </div>
                </div>
                <button onClick={() => lookupHymn(hymnNumber, hymnLanguage, autoShow)} className="w-full rounded-lg bg-gold px-4 py-2 font-semibold text-navy">
                  Look Up
                </button>
              </div>
            )}

            {tab === "sermon" && (
              <div className="space-y-4 rounded-2xl border border-gold/50 bg-white p-6 shadow-sm">
                <h2 className="font-serif text-xl font-bold text-navy">Sermon Slides</h2>
                <p className="text-sm text-navy">
                  Load a preacher-approved deck into preview, or prepare slides manually below.
                  Nothing is sent to the projector until you choose to show it.
                </p>

                <div className="space-y-2 rounded-xl border border-gold/40 bg-cream/40 p-4">
                  <label className={labelClass}>Preacher-approved sermons</label>
                  {approvedDecksLoading ? (
                    <p className="text-sm text-navy-light">Loading approved decks…</p>
                  ) : approvedDeckError ? (
                    <p className="text-sm text-red-600">{approvedDeckError}</p>
                  ) : approvedDecks.length === 0 ? (
                    <p className="text-sm text-navy-light">No approved sermon decks are available yet.</p>
                  ) : (
                    <>
                      <select
                        className={inputClass}
                        value={selectedApprovedDeck}
                        onChange={(e) => setSelectedApprovedDeck(e.target.value)}
                      >
                        {approvedDecks.map((deck) => (
                          <option key={deck.sermon_id} value={String(deck.sermon_id)}>
                            {deck.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="w-full rounded-lg border border-navy px-4 py-2 font-semibold text-navy disabled:opacity-40"
                        disabled={!selectedApprovedDeck}
                        onClick={() => {
                          const deck = approvedDecks.find(
                            (item) => String(item.sermon_id) === selectedApprovedDeck
                          );
                          if (!deck || !Array.isArray(deck.slides) || deck.slides.length === 0) {
                            setStatus("This approved deck has no slides to preview.");
                            return;
                          }
                          applyResult({
                            content_type: "approved_sermon",
                            title: deck.title,
                            body_text: deck.slides.join("\n---\n"),
                            reference: null,
                            language: null,
                            verses: null,
                          }, false);
                          setStatus(`“${deck.title}” loaded into preview. It has not been sent live.`);
                        }}
                      >
                        Load approved deck into preview
                      </button>
                      <p className="text-xs text-navy-light">
                        Only approved public slides are loaded. Preacher notes remain private.
                      </p>
                    </>
                  )}
                </div>

                <div className="space-y-4 border-t border-gray-200 pt-4">
                  <p className="text-sm font-semibold text-navy">Or prepare sermon slides manually</p>
                  <div>
                    <label className={labelClass}>Sermon title</label>
                    <input className={inputClass} value={sermonTitle}
                      onChange={(e) => setSermonTitle(e.target.value)}
                      placeholder="Sermon title" />
                  </div>
                  <div>
                    <label className={labelClass}>Slide text</label>
                    <textarea className={inputClass} rows={12} value={sermonBody}
                      onChange={(e) => setSermonBody(e.target.value)}
                      placeholder={"Introduction\\n---\\nMain point\\n---\\nConclusion"} />
                  </div>
                  <button type="button" disabled={!sermonBody.trim()}
                    className="w-full rounded-lg bg-gold px-4 py-3 font-semibold text-navy disabled:opacity-40"
                    onClick={() => applyResult({
                      content_type: "sermon",
                      title: sermonTitle.trim() || "Sermon",
                      body_text: sermonBody.trim(),
                      reference: null, language: null, verses: null
                    }, false)}>
                    Prepare sermon slides
                  </button>
                </div>
              </div>
            )}

            {tab === "custom" && (
              <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div>
                  <label className={labelClass}>Title</label>
                  <input className={inputClass} placeholder="e.g. Welcome, Offering" value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} />
                </div>
                <div>
                  <label className={labelClass}>Message</label>
                  <textarea className={inputClass} rows={4} placeholder="Message to show. Put --- on its own line to start a new slide." value={customBody} onChange={(e) => setCustomBody(e.target.value)} />
                </div>
                <button onClick={handleCustomPreview} className="w-full rounded-lg bg-gold px-4 py-2 font-semibold text-navy">
                  {autoShow ? "Show" : "Preview"}
                </button>
                <AnnouncementManager
                  title={customTitle}
                  body={customBody}
                  setTitle={setCustomTitle}
                  setBody={setCustomBody}
                  onShow={(t, b) => applyResult({ content_type: "announcement", title: t || null, body_text: b, reference: null, language: null, verses: null }, true)}
                />
              </div>
            )}

            <details className="mt-4 rounded-xl border border-gray-200 bg-white shadow-sm">
              <summary className="cursor-pointer px-4 py-3 font-semibold text-navy">
                Presentation Appearance
                <span className="ml-2 text-xs font-normal text-navy-light/70">Device settings</span>
              </summary>
              <div className="space-y-4 border-t border-gray-100 p-4">

              <div>
                <label className={labelClass}>Font</label>
                <div className="grid grid-cols-2 gap-2">
                  {[["classic", "Classic"], ["modern", "Modern"], ["humanist", "Humanist"], ["readable", "Readable"]].map(([value, label]) => (
                    <button key={value} type="button" onClick={() => setFontFamily(value)} className={chip(fontFamily === value)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelClass}>Text Size</label>
                <div className="grid grid-cols-2 gap-2">
                  {[["compact", "Compact"], ["standard", "Standard"], ["large", "Large"], ["extra-large", "Extra Large"], ["giant", "Giant"]].map(([value, label]) => (
                    <button key={value} type="button" onClick={() => setFontSize(value)} className={chip(fontSize === value)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelClass}>Line Spacing</label>
                <div className="grid grid-cols-3 gap-2">
                  {[["tight", "Tight"], ["normal", "Normal"], ["spacious", "Spacious"]].map(([value, label]) => (
                    <button key={value} type="button" onClick={() => setLineSpacing(value)} className={chip(lineSpacing === value)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg bg-gray-50 px-4 py-3">
                <span>
                  <span className="block text-sm font-semibold text-navy">Auto-fit</span>
                  <span className="block text-xs text-navy-light/60">Trims short text slightly to fit. Long passages keep your chosen size and scroll instead.</span>
                </span>
                <input type="checkbox" checked={autoFit} onChange={(e) => setAutoFit(e.target.checked)} className="h-5 w-5 accent-navy" />
              </label>
              </div>
            </details>
          </div>

          <div className="md:sticky md:top-6 md:self-start">
            {slide ? (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-navy-light/70">Presenter Studio</p>
                    <h2 className="text-lg font-bold text-navy">Current slide</h2>
                  </div>
                  <span className="rounded-full border border-navy/15 bg-white px-3 py-1 text-xs font-semibold text-navy">
                    {liveIndex === null
                      ? "Preview mode"
                      : liveIndex === slideIndex
                        ? "Selected slide is live"
                        : `Slide ${liveIndex + 1} is live`}
                  </span>
                </div>
                {result?.content_type === "sermon" && (
                  <details className="mb-4 rounded-xl border border-navy/15 bg-white p-4">
                    <summary className="cursor-pointer font-semibold text-navy">
                      Workspace layout
                    </summary>
                    <div className="mt-3 space-y-3">
                      <label className="block text-sm text-navy">
                        Desktop balance — {workspaceSplit}% slide / {100 - workspaceSplit}% notes
                        <input
                          aria-label="Desktop slide and notes workspace balance"
                          type="range"
                          min={50}
                          max={75}
                          step={1}
                          className="block w-full"
                          value={workspaceSplit}
                          onChange={e => saveWorkspaceSplit(Number(e.target.value))}
                        />
                      </label>
                      <p className="text-xs text-navy-light/70">
                        On smaller screens, the slide and notes automatically stack vertically.
                      </p>
                      <label className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm text-navy">
                        Show Speaker Notes
                        <input
                          type="checkbox"
                          checked={notesPanelVisible}
                          onChange={e => {
                            setNotesPanelVisible(e.target.checked);
                            persistPresenterPreferences({
                              notesPanelVisible: e.target.checked,
                            });
                          }}
                          className="h-4 w-4 accent-navy"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm text-navy">
                        Show Up Next
                        <input
                          type="checkbox"
                          checked={nextPanelVisible}
                          onChange={e => {
                            setNextPanelVisible(e.target.checked);
                            persistPresenterPreferences({
                              nextPanelVisible: e.target.checked,
                            });
                          }}
                          className="h-4 w-4 accent-navy"
                        />
                      </label>
                      <label className="block text-sm text-navy">
                        Slide preview — {previewHeight}px
                        <input type="range" min={240} max={720} step={15}
                          className="block w-full"
                          value={previewHeight}
                          onChange={e => savePreviewHeight(Number(e.target.value))} />
                      </label>
                      <label className="block text-sm text-navy">
                        Scripture panel — {scriptureHeight}px
                        <input type="range" min={120} max={600} step={20}
                          className="block w-full"
                          value={scriptureHeight}
                          onChange={e => savePanelSizes(Number(e.target.value), notesHeight)} />
                      </label>
                      <label className="block text-sm text-navy">
                        Speaker Notes — {notesHeight}px
                        <input type="range" min={120} max={600} step={20}
                          className="block w-full"
                          value={notesHeight}
                          onChange={e => savePanelSizes(scriptureHeight, Number(e.target.value))} />
                      </label>
                      <button type="button"
                        className="rounded-lg border border-navy/20 px-3 py-2 text-sm text-navy"
                        onClick={resetPresenterWorkspace}>
                        Reset workspace
                      </button>
                    </div>
                  </details>
                )}
                {result?.content_type === "sermon" && (sermonScriptures.length > 0 || scriptureOnScreen) && (
                  <details className="mb-3 rounded-xl border border-navy/15 bg-white shadow-sm">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">
        Sermon scriptures
      </summary>
      <div style={{ height: scriptureHeight, minHeight: 120, boxSizing: "border-box", overflowY: "auto" }} className="p-3">


                    <p className="mb-3 text-xs text-navy-light/70">
                      {studioMode === "live" ? "Tap a reference to project it immediately." : "Switch to Live presentation to project a reference."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {sermonScriptures.map(item => (
                        <button key={item.label} type="button"
                          disabled={studioMode !== "live" || scriptureBusy}
                          className={chip(scriptureOnScreen === item.label)}
                          onClick={() => void projectSermonScripture(item)}>
                          {item.label}
                        </button>
                      ))}
                    </div>
                    {scriptureOnScreen && (
                      <button type="button" className="mt-3 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-gold"
                        onClick={async () => {
                          await pushSlide(slide, slideIndex, result, projectedSlide);
                          setScriptureOnScreen(null);
                        }}>
                        Return to sermon slide
                      </button>
                    )}

      </div>
    </details>
                )}
                {result?.content_type === "sermon" && (
                  <details className="mb-3 rounded-xl border border-navy/15 bg-white shadow-sm">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">
        Service readings
      </summary>
      <div  className="p-3">


                    <p className="mb-3 text-xs text-navy-light/70">
                      Prepare each passage separately. Switch to Live presentation to project.
                    </p>
                    <div className="space-y-3">
                      {serviceReadings.map((reading, index) => (
                        <div key={reading.label} className="rounded-lg border border-navy/15 p-3">
                          <label className="mb-1 block text-sm font-semibold text-navy">
                            {reading.label}
                            <input className={inputClass}
                              placeholder="e.g. John 3:16-18"
                              value={reading.reference}
                              onChange={e => updateReading(index, { reference: e.target.value })}
                            />
                          </label>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {(["english", "yoruba"] as const).map(lang => (
                              <button key={lang} type="button"
                                className={chip(reading.language === lang)}
                                onClick={() => updateReading(index, { language: lang })}>
                                {lang === "english" ? "English" : "Yorùbá"}
                              </button>
                            ))}
                            <button type="button"
                              disabled={studioMode !== "live" || readingBusy || scriptureBusy || !reading.reference.trim()}
                              className="rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-gold disabled:opacity-40"
                              onClick={() => void projectServiceReading(index)}>
                              Project reading
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

      </div>
    </details>
                )}
                {result?.content_type === "sermon" && projectedSlide && (
                  <details className="mb-3 rounded-xl border border-navy/15 bg-white shadow-sm">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">
        Public slide editor
      </summary>
      <div  className="p-3">


                    <p className="mb-3 text-xs text-navy-light/70">
                      Edit the audience preview privately. Changes go live only when you show or update the screen.
                    </p>
                    <label className="mb-3 block text-sm font-semibold text-navy">
                      Public heading
                      <input
                        className="mt-1 w-full rounded-lg border border-navy/20 bg-white p-2 text-navy"
                        value={projectedSlide.title ?? ""}
                        onChange={e => {
                          const title = e.target.value;
                          setPublicEdits(prev => ({
                            ...prev, [slideIndex]: { title, text: projectedSlide.text }
                          }));
                        }}
                      />
                    </label>
                    <label className="block text-sm font-semibold text-navy">
                      Public slide text
                      <textarea
                        rows={5}
                        className="mt-1 w-full rounded-lg border border-navy/20 bg-white p-2 text-navy"
                        value={projectedSlide.text}
                        onChange={e => {
                          const text = e.target.value;
                          setPublicEdits(prev => ({
                            ...prev, [slideIndex]: { title: projectedSlide.title ?? "", text }
                          }));
                        }}
                      />
                    </label>
                    <button type="button"
                      className="mt-2 rounded-lg border border-navy/20 px-3 py-2 text-sm font-semibold text-navy"
                      onClick={() => setPublicEdits(prev => {
                        const next = { ...prev };
                        delete next[slideIndex];
                        return next;
                      })}>
                      Restore original public slide
                    </button>

      </div>
    </details>
                )}

                <div
                  ref={workspaceGridRef}
                  className={studioMode === "live" && result?.content_type === "sermon"
                    ? notesPanelVisible || nextPanelVisible
                      ? "grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,var(--presenter-main))_12px_minmax(18rem,var(--presenter-side))]"
                      : "grid grid-cols-1 gap-4"
                    : "contents"}
                  style={{
                    "--presenter-main": `${workspaceSplit}fr`,
                    "--presenter-side": `${100 - workspaceSplit}fr`,
                  } as CSSProperties}
                >
                  <div className={studioMode === "live" && result?.content_type === "sermon" ? "min-w-0" : "contents"}>
                <ScreenPreview
                  title={projectedSlide?.title ?? slide.title}
                  text={projectedSlide?.text ?? slide.text}
                  language={result?.language ?? null}
                  fontFamily={fontFamily}
                  fontSize={fontSize}
                  lineSpacing={lineSpacing}
                  autoFit={autoFit}
                  numbered={result?.content_type === "verse"}
                  sermonFormatting={result?.content_type === "sermon"}
                  pos={isLive && liveIndex === Math.min(slideIndex, Math.max(slides.length - 1, 0)) ? voice.reading.word : -1}
                  step={voice.stepLines}
                  command={voice.lastScroll}
                  onUserScroll={voice.sendRatio}
                  previewHeight={previewHeight}
                  onResizeHeight={setPreviewHeight}
                  onResizeHeightCommit={savePreviewHeight}
                />
                  </div>
                  {studioMode === "live" && result?.content_type === "sermon" && (notesPanelVisible || nextPanelVisible) && (
                    <div
                      role="separator"
                      tabIndex={0}
                      aria-label="Resize slide and presenter panels"
                      aria-orientation="vertical"
                      aria-valuemin={50}
                      aria-valuemax={75}
                      aria-valuenow={workspaceSplit}
                      aria-valuetext={
                        workspaceSplit + "% slide, " + (100 - workspaceSplit) + "% presenter panels"
                      }
                      title="Drag to resize. Use arrow keys for fine adjustment."
                      className="hidden w-3 touch-none cursor-col-resize select-none items-center justify-center rounded-full bg-transparent hover:bg-gold/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold xl:flex"
                      onPointerDown={event => {
                        event.preventDefault();
                        workspaceDividerDragging.current = true;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        updateWorkspaceSplitFromPointer(event.clientX);
                      }}
                      onPointerMove={event => {
                        if (workspaceDividerDragging.current) {
                          updateWorkspaceSplitFromPointer(event.clientX);
                        }
                      }}
                      onPointerUp={event => {
                        finishWorkspaceDividerDrag();
                        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                          event.currentTarget.releasePointerCapture(event.pointerId);
                        }
                      }}
                      onPointerCancel={finishWorkspaceDividerDrag}
                      onKeyDown={event => {
                        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                          event.preventDefault();
                          saveWorkspaceSplit(
                            workspaceSplit + (event.key === "ArrowRight" ? 2 : -2)
                          );
                        } else if (event.key === "Home") {
                          event.preventDefault();
                          saveWorkspaceSplit(50);
                        } else if (event.key === "End") {
                          event.preventDefault();
                          saveWorkspaceSplit(75);
                        }
                      }}
                    >
                      <span className="h-16 w-1 rounded-full bg-slate-400" />
                    </div>
                  )}
                  <aside className={studioMode === "live" && result?.content_type === "sermon"
                    ? "min-w-0 space-y-4"
                    : "contents"}>
                    {result?.content_type === "sermon" && notesPanelVisible && (
                  <div className="mt-4 rounded-xl border border-gold/50 bg-white p-4">
                    <button
                      type="button"
                      aria-expanded={notesOpen}
                      onClick={() => {
                        const next = !notesOpen;
                        setNotesOpen(next);
                        persistPresenterPreferences({ notesOpen: next });
                      }}
                      className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-gold"
                    >
                      {notesOpen ? "Hide Speaker Notes" : "Speaker Notes"}
                    </button>
                    {notesOpen && (
                      <div className="mt-3 space-y-2">
                        <label htmlFor="speaker-notes" className={labelClass}>
                          Private notes — Slide {slideIndex + 1}
                        </label>
                        <button
                          type="button"
                          className="rounded-lg border border-navy/20 px-3 py-2 text-sm text-navy"
                          onClick={() => {
                            if (slide && window.confirm("Replace the notes for this slide with a fresh draft?")) {
                              setSermonNotes(previous => ({
                                ...previous,
                                [noteKey]: draftSpeakerNotes(slide),
                              }));
                            }
                          }}
                        >
                          Redraft notes for this slide
                        </button>
                        {sermonScriptures.length > 0 && (
                          <div className="space-y-3 rounded-lg border border-navy/15 p-3">
                            <p className="font-semibold text-navy">Scriptures in these notes</p>
                            <div className="flex gap-2">
                              {(["english", "yoruba"] as const).map(lang => (
                                <button key={lang} type="button"
                                  className={chip(noteBibleLanguage === lang)}
                                  onClick={() => setNoteBibleLanguage(lang)}>
                                  {lang === "english" ? "English (KJV)" : "Yorùbá"}
                                </button>
                              ))}
                            </div>
                            {sermonScriptures.map(item => (
                              <button key={item.label} type="button"
                                disabled={scriptureBusy}
                                className="block w-full rounded-lg border border-navy/20 px-3 py-2 text-left font-semibold text-navy"
                                onClick={() => void projectSermonScripture(item)}>
                                {item.label} — Project passage
                              </button>
                            ))}
                            {noteBibleText && <p className="whitespace-pre-wrap text-navy">{noteBibleText}</p>}
                            <p role="status" className="text-sm text-navy">{status}</p>
                          </div>
                        )}
                        <textarea
                          id="speaker-notes"
                          className={inputClass}
                          style={{ height: notesHeight, resize: "vertical" }}
                          rows={6}
                          placeholder="Add reminders, explanations or speaking points for this slide..."
                          value={sermonNotes[noteKey] ?? ""}
                          onChange={(e) => {
                            const value = e.target.value;
                            setSermonNotes((previous) => ({
                              ...previous,
                              [noteKey]: value,
                            }));
                          }}
                        />
                        <p className="text-xs text-navy-light/70">
                          Private to this controller. Drafts and edits are saved in this browser.
                        </p>
                      </div>
                    )}
                  </div>
                )}
                    {nextPanelVisible && (
<div className="mt-3 rounded-xl border border-navy/15 bg-white p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-navy">Up next</h3>
                    {slides[slideIndex + 1] && (
                      <span className="text-xs text-navy-light/70">
                        Slide {slideIndex + 2} of {slides.length}
                      </span>
                    )}
                  </div>
                  {slides[slideIndex + 1] ? (
                    <div className="space-y-1">
                      {nextSlide?.title && (
                        <p className="font-semibold text-navy">{nextSlide.title}</p>
                      )}
                      <p className="max-h-32 overflow-y-auto whitespace-pre-wrap text-sm text-navy-light">
                        {nextSlide?.text}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-navy-light/70">End of loaded slides.</p>
                  )}
                </div>
                    )}
                  </aside>
                </div>




                {slides.length > 1 && !(studioMode === "live" && result?.content_type === "sermon") && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-navy/15 bg-white p-3">
                    <button
                      type="button"
                      disabled={slideIndex <= 0}
                      onClick={() => setSlideIndex(i => Math.max(0, i - 1))}
                      className="rounded-lg border border-navy/20 px-3 py-2 text-sm font-semibold text-navy disabled:opacity-40"
                    >
                      ◀ Preview previous
                    </button>
                    <span className="text-xs text-navy">
                      Private preview: {slideIndex + 1} / {slides.length}
                    </span>
                    <button
                      type="button"
                      disabled={slideIndex >= slides.length - 1}
                      onClick={() => setSlideIndex(i => Math.min(slides.length - 1, i + 1))}
                      className="rounded-lg border border-navy/20 px-3 py-2 text-sm font-semibold text-navy disabled:opacity-40"
                    >
                      Preview next ▶
                    </button>
                    {liveIndex !== null && liveIndex !== slideIndex && (
                      <button
                        type="button"
                        onClick={() => setSlideIndex(liveIndex)}
                        className="rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-white"
                      >
                        Return to live preview
                      </button>
                    )}
                  </div>
                )}



                {(result?.content_type === "verse" || result?.content_type === "hymn" || slides.length > 1) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-navy-light/70">Slides</span>
                    <button onClick={() => { setSlideMode("all"); setSlideIndex(0); setLiveIndex(null); }} className={`${chip(slideMode === "all")} ${result?.content_type === "announcement" ? "hidden" : ""}`}>
                      Whole text
                    </button>
                    <button onClick={() => { setSlideMode("split"); setSlideIndex(0); setLiveIndex(null); }} className={`${chip(slideMode === "split")} ${result?.content_type === "announcement" ? "hidden" : ""}`}>
                      {result?.content_type === "verse" ? "By verse" : result?.content_type === "sermon" ? "By slide" : "By stanza"}
                    </button>
                    {slideMode === "split" && result?.content_type === "verse" && (
                      <select
                        className="rounded-lg border border-gray-300 px-2 py-2 text-sm"
                        value={versesPerSlide}
                        onChange={(e) => { setVersesPerSlide(Number(e.target.value)); setSlideIndex(0); setLiveIndex(null); }}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n} verse{n > 1 ? "s" : ""} per slide
                          </option>
                        ))}
                      </select>
                    )}
                    {slides.length > 1 && (
                      <select aria-label="Select slide"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-navy"
                        value={slideIndex} onChange={(e) => goTo(Number(e.target.value))}>
                        {slides.map((_, i) => <option key={i} value={i}>Slide {i + 1}</option>)}
                      </select>
                    )}
                    {slides.length > 1 && (
                      <span className="ml-auto text-sm font-semibold text-navy">
                        {Math.min(slideIndex, slides.length - 1) + 1} / {slides.length}
                      </span>
                    )}
                  </div>
                )}

              </div>
            ) : (
              <div className="flex min-h-[160px] items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 p-6 text-center text-sm text-navy-light/50">
                Your preview will appear here after you look something up.
              </div>
            )}

            <p className="mt-4 text-xs text-navy-light/60">
              Keys: Ctrl+Enter shows, Esc blanks the screen, Left and Right arrows move between slides.
            </p>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gold/40 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur">
        <div className={`mx-auto flex ${studioMode === "live" ? "max-w-[1500px]" : "max-w-5xl"} flex-wrap items-center gap-3`}>
          <div className="min-w-0 flex-1 text-xs text-navy-light">
            <div className="truncate">
              <span className="font-semibold text-navy">On screen now:</span> {onScreenLabel}
            </div>
            {status && <div className="truncate text-navy-light/70">{status}</div>}
          </div>
          <button
            onClick={() => (slideIndex > 0 ? goTo(slideIndex - 1) : void continueVerses(-1))}
            disabled={result?.content_type === "verse" && result.verses && result.verses.length > 0 ? slideIndex <= 0 && Math.min(...result.verses.map((v) => v.verse)) <= 1 && (parseInt(chapter, 10) || 1) <= 1 : slides.length < 2 || slideIndex <= 0}
            className="rounded-lg border border-navy/20 px-4 py-3 text-sm font-semibold text-navy disabled:opacity-40"
          >
            {result?.content_type === "sermon" ? "◀ Preview previous" : "◀ Previous"}
          </button>
          <button
            onClick={showCurrent}
            disabled={!slide}
            className="rounded-lg bg-gold px-6 py-3 text-sm font-bold text-navy disabled:opacity-40"
          >
            {result?.content_type === "sermon"
              ? isLive ? "Update live slide" : "Send preview live"
              : isLive ? "Update screen" : "Show on screen"}
          </button>
          <button
            onClick={() => (slideIndex + 1 < slides.length ? goTo(slideIndex + 1) : void continueVerses(1))}
            disabled={result?.content_type === "verse" && result.verses && result.verses.length > 0 ? false : slides.length < 2 || slideIndex >= slides.length - 1}
            className="rounded-lg border border-navy/20 px-4 py-3 text-sm font-semibold text-navy disabled:opacity-40"
          >
            {result?.content_type === "sermon" ? "Preview next ▶" : "Next ▶"}
          </button>
          <button onClick={blankScreen} className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            Blank
          </button>
        </div>
      </div>
    </main>
  );
}
