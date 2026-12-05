// Finds hymns from a title or any part of the words, even with spelling mistakes or wrong spacing. Pure functions: no network, no browser.
// It runs entirely on the device from the hymn list, so searching costs nothing and needs no database calls.

export interface HymnEntry {
  n: string; // hymn number
  yoruba: string;
  english: string;
}

interface Line {
  lang: "yoruba" | "english";
  text: string; // as written
  words: string[]; // normalised words
  compact: string; // lower case, no accents, no spaces: so "idariji ese" and "idarijiese" look the same
  grams: Set<string>; // every three letters in a row
}

interface HymnLines {
  n: string;
  lines: Line[];
}

export interface HymnSearchIndex {
  hymns: HymnLines[];
  headings: Map<string, { yoruba: string; english: string }>;
  postings: Map<string, number[]>; // three letters -> the hymns (by position) that contain them: used to shortlist before scoring
}

export function normalise(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const stripStanzaNumber = (line: string) => line.replace(/^\s*\d{1,3}\s*[:.)]\s*/, "").trim();

function trigrams(compact: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + 2 < compact.length; i++) out.add(compact.slice(i, i + 3));
  return out;
}

function makeLine(lang: "yoruba" | "english", text: string): Line {
  const words = normalise(text).split(" ").filter(Boolean);
  const compact = words.join("");
  return { lang, text, words, compact, grams: trigrams(compact) };
}

export function buildHymnSearch(hymns: HymnEntry[]): HymnSearchIndex {
  const out: HymnLines[] = [];
  const headings = new Map<string, { yoruba: string; english: string }>();
  const postings = new Map<string, number[]>();

  for (const hymn of hymns) {
    const heading = { yoruba: "", english: "" };
    const lines: Line[] = [];
    for (const lang of ["yoruba", "english"] as const) {
      const raw = (hymn[lang] ?? "")
        .split("\n")
        .map(stripStanzaNumber)
        .filter((l) => l && normalise(l).length >= 2);
      if (raw.length === 0) continue;
      heading[lang] = raw[0].replace(/[,;:]+$/, "");
      for (const text of raw) lines.push(makeLine(lang, text));
    }
    const at = out.push({ n: hymn.n, lines }) - 1;
    headings.set(hymn.n, heading);

    const seen = new Set<string>();
    for (const line of lines) line.grams.forEach((g) => seen.add(g));
    seen.forEach((g) => {
      const list = postings.get(g);
      if (list) list.push(at);
      else postings.set(g, [at]);
    });
  }
  return { hymns: out, headings, postings };
}

// True when the two words differ by at most `k` letters changed, added or missing.
function within(a: string, b: string, k: number): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > k) return false;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
      rowMin = Math.min(rowMin, prev[j]);
    }
    if (rowMin > k) return false;
  }
  return prev[b.length] <= k;
}

export interface HymnHit {
  n: string;
  lang: "yoruba" | "english";
  score: number; // 0 to 1
  heading: string; // the hymn's first line in that language
  snippet: string; // the part that matched
}

// How well the typed letters fit one stretch of a hymn (a line, or two lines together).
function scorePiece(qWords: string[], qCompact: string, qGrams: Set<string>, words: string[], compact: string, grams: Set<string>): number {
  let score = 0;

  // The typed letters appear inside this stretch (spaces ignored): very strong.
  if (qCompact.length >= 4 && compact.includes(qCompact)) {
    score = 0.82 + 0.18 * Math.min(1, qCompact.length / compact.length);
  } else if (compact.length >= 6 && qCompact.includes(compact)) {
    score = 0.7 + 0.2 * Math.min(1, compact.length / qCompact.length);
  }

  // Similar letters (copes with mistakes and wrong spacing) and similar words.
  if (score < 0.9) {
    let shared = 0;
    qGrams.forEach((g) => {
      if (grams.has(g)) shared++;
    });
    if (shared === 0 && score === 0) return 0;
    const dice = qGrams.size + grams.size > 0 ? (2 * shared) / (qGrams.size + grams.size) : 0;
    let matched = 0;
    for (const w of qWords) {
      const tolerance = w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0;
      if (words.some((pw) => within(w, pw, tolerance))) matched++;
    }
    const coverage = qWords.length ? matched / qWords.length : 0;
    // How much of the typed query is explained matters more than how much of the line is.
    const qCover = qGrams.size ? shared / qGrams.size : 0;
    score = Math.max(score, 0.35 * dice + 0.3 * coverage + 0.35 * qCover);
  }
  return score;
}

export function searchHymns(index: HymnSearchIndex, query: string, limit = 6): HymnHit[] {
  const q = normalise(query);
  const qWords = q.split(" ").filter((w) => w.length >= 2);
  const qCompact = qWords.join("");
  if (qCompact.length < 3) return [];
  const qGrams = trigrams(qCompact);

  // 1) Shortlist: the hymns that share the most of the typed letters.
  const hits = new Map<number, number>();
  qGrams.forEach((g) => {
    for (const h of index.postings.get(g) ?? []) hits.set(h, (hits.get(h) ?? 0) + 1);
  });
  const enough = qGrams.size >= 8 ? Math.ceil(qGrams.size * 0.4) : 1;
  let shortlist = [...hits.entries()].filter(([, c]) => c >= enough).sort((a, b) => b[1] - a[1]);
  shortlist = shortlist.slice(0, qGrams.size <= 3 ? 120 : 50);

  // 2) Score those hymns carefully, line by line and two lines together.
  const best: HymnHit[] = [];
  for (const [hymnAt] of shortlist) {
    const hymn = index.hymns[hymnAt];
    let top: HymnHit | null = null;
    let firstOfLang: Record<string, boolean> = {};
    for (let i = 0; i < hymn.lines.length; i++) {
      const line = hymn.lines[i];
      const isFirst = !firstOfLang[line.lang];
      firstOfLang[line.lang] = true;

      let score = scorePiece(qWords, qCompact, qGrams, line.words, line.compact, line.grams);
      let snippet = line.text;

      const next = hymn.lines[i + 1];
      if (next && next.lang === line.lang) {
        const compact = line.compact + next.compact;
        const pairScore = scorePiece(qWords, qCompact, qGrams, [...line.words, ...next.words], compact, trigrams(compact));
        if (pairScore > score) {
          score = pairScore;
          snippet = `${line.text} / ${next.text}`;
        }
      }
      if (isFirst) score = Math.min(1, score + 0.06); // a title or first line is what people usually type
      if (score >= 0.5 && (!top || score > top.score)) {
        top = { n: hymn.n, lang: line.lang, score, heading: index.headings.get(hymn.n)?.[line.lang] ?? "", snippet };
      }
    }
    if (top) best.push(top);
  }
  return best.sort((a, b) => b.score - a.score || Number(a.n) - Number(b.n)).slice(0, limit);
}
