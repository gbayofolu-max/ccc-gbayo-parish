// Ranks Bible verses for something typed in the quick search box. The verse search proposes verses that mean something similar;
// the typed words then decide the order, so "the lord is my shepherd" puts Psalm 23:1 first. Pure functions.
import { words } from "@/lib/voice/quoteMatch";

export interface VerseRow {
  reference?: string | null; // "John 3:16"
  content?: string | null;
  similarity?: number | null;
  metadata?: any;
}

export interface VerseHit {
  book: string;
  chapter: string;
  verse: string;
  language: "english" | "yoruba";
  label: string; // "John 3:16"
  snippet: string;
  score: number;
}

const ENGLISH_WORDS = new Set(["the", "and", "of", "to", "in", "that", "he", "his", "for", "is", "unto", "shall", "thou", "thee", "hath", "not", "with", "him", "they", "was", "be", "it", "all"]);

function languageOf(row: VerseRow): "english" | "yoruba" {
  const tag = String(row.metadata?.language ?? row.metadata?.lang ?? "").toLowerCase();
  if (tag.includes("yoruba") || tag === "yo") return "yoruba";
  if (tag.includes("english") || tag === "en") return "english";
  const w = words(row.content ?? "");
  return w.filter((x) => ENGLISH_WORDS.has(x)).length / Math.max(1, w.length) >= 0.15 ? "english" : "yoruba";
}

// One mistyped letter is allowed in longer words.
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i + 1);
  const restB = b.slice(i + 1);
  return restA === restB || a.slice(i) === restB || restA === b.slice(i);
}

export function scoreVerses(query: string, rows: VerseRow[], limit = 6): VerseHit[] {
  const heard = words(query).filter((w) => w.length >= 3);
  if (heard.length === 0) return [];

  const found = new Map<string, VerseHit>();
  for (const row of rows) {
    const m = /^(.+?)\s+(\d{1,3}):(\d{1,3})/.exec(String(row.reference ?? "").trim());
    if (!m || !row.content) continue;
    const verseWords = words(row.content);
    let shared = 0;
    for (const w of heard) if (verseWords.some((v) => near(w, v))) shared++;
    const overlap = shared / heard.length;
    const similarity = Math.max(0, Math.min(1, Number(row.similarity ?? 0)));
    const score = 0.5 * similarity + 0.5 * overlap;
    if (score < 0.5) continue; // a weak match is better left out than shown

    const language = languageOf(row);
    const key = `${m[1]} ${m[2]}:${m[3]} ${language}`;
    const hit: VerseHit = { book: m[1], chapter: m[2], verse: m[3], language, label: `${m[1]} ${m[2]}:${m[3]}`, snippet: row.content.replace(/\s+/g, " ").trim().slice(0, 150), score };
    const current = found.get(key);
    if (!current || hit.score > current.score) found.set(key, hit);
  }
  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}
