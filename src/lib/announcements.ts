import { announcements as fixedAnnouncements } from "@/data/announcements";

// What the public Announcements page shows: the announcements saved from the Presentation Control page (marked "show on the website"),
// together with the ones that were already in the code. If the database cannot be read, the page still shows the ones in the code.
// Supabase limits: the page is refreshed at most once a minute, a tiny read each time.

export interface PublicAnnouncement {
  id: string;
  title: string;
  date: string;
  body: string;
  pdfUrl?: string;
  href?: string;
}

export async function getAnnouncements(): Promise<PublicAnnouncement[]> {
  const fixed: PublicAnnouncement[] = (fixedAnnouncements as any[]).map((a) => ({
    id: String(a.id),
    title: String(a.title ?? ""),
    date: String(a.date ?? ""),
    body: "",
    pdfUrl: a.pdfUrl || undefined,
    href: a.href || undefined,
  }));

  let saved: PublicAnnouncement[] = [];
  try {
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    if (url && key) {
      const res = await fetch(`${url}/rest/v1/announcements?select=id,title,body,date,pdf_url,href&published=eq.true&order=date.desc,created_at.desc&limit=100`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        next: { revalidate: 60 },
      } as RequestInit);
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows)) {
          saved = rows.map((r: any) => ({ id: String(r.id), title: String(r.title ?? ""), date: String(r.date ?? ""), body: String(r.body ?? ""), pdfUrl: r.pdf_url || undefined, href: r.href || undefined }));
        }
      }
    }
  } catch {
    saved = []; // the fixed list is shown instead
  }

  // Newest first (an unreadable date goes last).
  const time = (d: string) => (Number.isNaN(Date.parse(d)) ? 0 : Date.parse(d));
  return [...saved, ...fixed].sort((a, b) => time(b.date) - time(a.date));
}
