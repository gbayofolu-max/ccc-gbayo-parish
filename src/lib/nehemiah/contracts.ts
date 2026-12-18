export type NehemiahModule =
  | "presentation"
  | "bible"
  | "hymns"
  | "sermon_library"
  | "live"
  | "unknown";

export interface NehemiahServiceContext {
  module?: NehemiahModule;
  isLive?: boolean;
  currentSlide?: number | null;
  slideCount?: number | null;
  slideTitle?: string;
  currentPassage?: {
    book: string;
    chapter: number;
    verseStart?: number | null;
    verseEnd?: number | null;
    language?: "english" | "yoruba";
  } | null;
  currentHymn?: number | null;
  previousScreen?: "bible" | "slide" | "hymn" | "announcement" | "unknown";
}

export type NehemiahAction =
  | { type: "presentation.next" }
  | { type: "presentation.previous" }
  | { type: "presentation.goto_slide"; slide: number }
  | { type: "presentation.restore_previous" }
  | {
      type: "bible.show_passage";
      book: string;
      chapter: number;
      verseStart?: number;
      verseEnd?: number;
      language: "english" | "yoruba";
    }
  | { type: "hymn.show"; number: number; language: "english" | "yoruba" }
  | { type: "projector.blank" }
  | { type: "projector.restore" }
  | { type: "announcement.show" };

export type NehemiahPlan =
  | {
      status: "action";
      action: NehemiahAction;
      confidence: number;
      explanation: string;
    }
  | {
      status: "clarify";
      question: string;
    }
  | {
      status: "none";
      explanation: string;
    };
