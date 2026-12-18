import { NextRequest, NextResponse } from "next/server";
import { createRequire } from "module";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";
import { embedSermonText } from "@/ai/sermons/embedSermon";
import { generateDailyPosts } from "@/ai/sermons/generatePosts";
import { classifySermon } from "@/ai/sermons/classifySermon";

export const runtime = "nodejs";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse-fork");

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

function parseReferences(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string") return [];

  return [...new Set(
    value
      .split(/[,;\n]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  )].slice(0, 30);
}

// Public sermon library. Only ready and approved sermons are visible.
export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("sermons")
      .select(`
        id,
        title,
        description,
        preacher,
        preached_on,
        bible_references,
        category,
        cover_image_url,
        publication_status,
        published_at,
        slides_url,
        sermon_media (
          id,
          media_type,
          title,
          external_url,
          storage_provider,
          storage_url,
          original_filename,
          mime_type,
          file_size_bytes,
          sort_order
        )
      `)
      .eq("status", "ready")
      .eq("publication_status", "published")
      .eq("sermon_media.is_public", true)
      .order("preached_on", { ascending: false });

    if (error) {
      console.error("Public sermon library query failed:", error.message);
      return NextResponse.json(
        { error: "Unable to load the sermon library." },
        { status: 500 }
      );
    }

    return NextResponse.json({ sermons: data || [] });
  } catch (error) {
    console.error("Public sermon library error:", error);
    return NextResponse.json(
      { error: "Unable to load the sermon library." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const access = await requireRole(["admin", "operator"]);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status }
    );
  }

  try {
    const formData = await req.formData();

    const title = ((formData.get("title") as string) || "").trim();
    const preachedOn =
      ((formData.get("preached_on") as string) || "").trim() ||
      new Date().toISOString().slice(0, 10);

    const slidesUrl =
      ((formData.get("slides_url") as string) || "").trim() || null;

    const pastedText =
      ((formData.get("full_text") as string) || "").trim();

    const description =
      ((formData.get("description") as string) || "").trim() || null;

    const preacher =
      ((formData.get("preacher") as string) || "").trim() || null;

    const bibleReferences = parseReferences(formData.get("bible_references"));
    const pdfEntry = formData.get("pdf");
    const pdfFile = pdfEntry instanceof File ? pdfEntry : null;

    if (!title) {
      return NextResponse.json(
        { error: "Title is required." },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(preachedOn)) {
      return NextResponse.json(
        { error: "Please provide a valid preaching date." },
        { status: 400 }
      );
    }

    if (slidesUrl && !slidesUrl.startsWith("https://")) {
      return NextResponse.json(
        { error: "Presentation links must use HTTPS." },
        { status: 400 }
      );
    }

    if (pdfFile && pdfFile.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Only PDF documents are accepted here." },
        { status: 400 }
      );
    }

    let fullText = pastedText;

    if (!fullText && pdfFile) {
      const buffer = Buffer.from(await pdfFile.arrayBuffer());
      const parsed = await pdfParse(buffer);
      fullText = (parsed.text || "").trim();
    }

    if (!fullText) {
      return NextResponse.json(
        { error: "Provide sermon text or a readable PDF." },
        { status: 400 }
      );
    }

    // Classify using the extracted or pasted full sermon text.
    // Classification failure is handled inside the classifier and never blocks upload.
    const classification = await classifySermon(title, fullText);

    const { data: sermon, error: insertError } = await supabaseAdmin
      .from("sermons")
      .insert({
        title,
        preached_on: preachedOn,
        slides_url: slidesUrl,
        description,
        preacher,
        bible_references: bibleReferences,
        category: classification.category,
        category_source: classification.source,
        category_confidence: classification.confidence,
        category_provisional: classification.provisional,
        category_classified_at: classification.classifiedAt,
        status: "processing",
        publication_status: "draft",
        created_by: access.user.id,
      })
      .select("id")
      .single();

    if (insertError || !sermon) {
      console.error("Sermon creation failed:", insertError?.message);
      return NextResponse.json(
        { error: "Unable to save the sermon." },
        { status: 500 }
      );
    }

    try {
      // Preserve the existing Nehemiah processing workflow.
      await embedSermonText(sermon.id, title, fullText);

      const generatedPosts = await generateDailyPosts(title, fullText);

      const rows = generatedPosts.map((post, index) => ({
        sermon_id: sermon.id,
        day_index: index + 1,
        title: post.title,
        body: post.body,
        slug: `${slugify(post.title)}-${sermon.id}-${index + 1}`,
        status: "draft",
      }));

      if (rows.length) {
        const { error: postsError } = await supabaseAdmin
          .from("sermon_posts")
          .insert(rows);

        if (postsError) throw new Error(postsError.message);
      }

      const { error: updateError } = await supabaseAdmin
        .from("sermons")
        .update({
          status: "ready",
          updated_at: new Date().toISOString(),
        })
        .eq("id", sermon.id);

      if (updateError) throw new Error(updateError.message);

      return NextResponse.json({
        sermonId: sermon.id,
        postsGenerated: rows.length,
        status: "ready",
        publicationStatus: "draft",
      });
    } catch (processingError) {
      const message =
        processingError instanceof Error
          ? processingError.message
          : "Unknown processing error";

      await supabaseAdmin
        .from("sermons")
        .update({
          status: "error",
          error_message: message.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", sermon.id);

      return NextResponse.json(
        {
          error: "Sermon saved, but processing failed: " + message,
          sermonId: sermon.id,
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Sermon submission failed:", error);

    return NextResponse.json(
      { error: "Unable to process the sermon submission." },
      { status: 500 }
    );
  }
}
