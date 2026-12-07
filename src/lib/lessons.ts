import fs from "node:fs";
import path from "node:path";

// The Bible Lessons page lists every PDF found in the project's public/lessons folder: drop a PDF there, push, and it appears.
// The files are served by the website itself, so nothing is stored in Supabase.

export interface LessonPdf {
  file: string;
  title: string;
  url: string;
}

// "01-the_new-birth.pdf" -> "01 the new birth"
export function titleFromFile(file: string): string {
  const name = file.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : file;
}

export function listLessonPdfs(dir: string = path.join(process.cwd(), "public", "lessons")): LessonPdf[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.pdf$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
      .map((file) => ({ file, title: titleFromFile(file), url: `/lessons/${encodeURIComponent(file)}` }));
  } catch {
    return []; // no folder yet: the page shows its "being uploaded" message
  }
}
