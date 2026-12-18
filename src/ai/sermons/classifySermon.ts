import { askGroq } from "@/ai/llm/groq";
import { askGemini } from "@/ai/llm/gemini";
import { askCerebras } from "@/ai/llm/cerebras";
import {
  isSermonCategory,
  type SermonCategory,
} from "@/ai/sermons/categories";

export interface SermonClassification {
  category: SermonCategory;
  source: "ai" | "legacy";
  confidence: number | null;
  provisional: boolean;
  classifiedAt: string | null;
}

function parseClassification(raw: string): {
  category: SermonCategory;
  confidence: number;
} | null {
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || !isSermonCategory(parsed.category)) return null;

    const confidence = Number(parsed.confidence);
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      return null;
    }

    return { category: parsed.category, confidence };
  } catch {
    return null;
  }
}

export async function classifySermon(
  title: string,
  fullText: string
): Promise<SermonClassification> {
  const wordCount = fullText.trim().split(/\s+/).filter(Boolean).length;

  const systemPrompt = `You are a careful sermon classification assistant for CCC Gbayo Parish.

Your task is to classify a sermon into EXACTLY ONE primary category from this fixed list:

- Faith and Spiritual Growth
- Prayer and Worship
- Christian Living and Conduct
- Salvation, Repentance and Restoration
- Holy Spirit and Spiritual Gifts
- Bible Teaching and Doctrine
- Family and Relationships
- Deliverance and Spiritual Warfare
- Church, Ministry and Service
- Prophecy and End Times
- Thanksgiving and Testimonies
- General

CLASSIFICATION RULES:
1. Read and consider the full sermon text, not just its title.
2. Identify the sermon's central message, repeated ideas, intended spiritual lesson, and the role of its Bible passages.
3. Select the single category that best represents the sermon's main teaching.
4. Do not create, rename, combine, or return any category outside the supplied list.
5. Do not assume a category merely because a Bible passage is commonly associated with it.
6. Use General only when no other category is a reasonable fit.
7. Confidence must be a number between 0 and 1.
8. Return ONLY valid JSON in this exact format:
{"category":"one exact category from the list","confidence":0.85}`;

  const messages = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Sermon title: ${title}\n\nFull sermon text:\n${fullText}`,
    },
  ];

  const providers = [askGroq, askGemini, askCerebras];

  for (const provider of providers) {
    try {
      const raw = await provider(messages);
      if (!raw) continue;

      const result = parseClassification(raw);
      if (!result) {
        console.warn("Sermon classifier returned an invalid category response.");
        continue;
      }

      return {
        category: result.category,
        source: "ai",
        confidence: result.confidence,
        provisional: wordCount < 120,
        classifiedAt: new Date().toISOString(),
      };
    } catch (error) {
      console.warn("Sermon classification provider failed; trying the next provider.", error);
    }
  }

  console.warn("All sermon classification providers failed. Using provisional General category.");

  return {
    category: "General",
    source: "legacy",
    confidence: null,
    provisional: true,
    classifiedAt: null,
  };
}
