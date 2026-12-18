import { commandFromIntent, type SpokenCommand } from "@/lib/voice/parseSpoken";
import type {
  NehemiahAction,
  NehemiahServiceContext,
} from "@/lib/nehemiah/contracts";

export interface NehemiahExecutionHandlers {
  dispatch: (command: SpokenCommand, source: string) => void;
  goToSlide: (slide: number) => boolean;
}

export interface NehemiahExecutionResult {
  ok: boolean;
  message: string;
}

/**
 * Executes only approved Nehemiah actions through existing application controls.
 * Slide numbers received from the preacher are 1-based; the page converts them
 * to its internal 0-based index.
 */
export function executeNehemiahAction(
  action: NehemiahAction,
  context: NehemiahServiceContext,
  handlers: NehemiahExecutionHandlers,
  source: string
): NehemiahExecutionResult {
  const dispatchIntent = (intent: Record<string, unknown>) => {
    const command = commandFromIntent(intent);
    if (!command) {
      return { ok: false, message: "The requested action could not be validated." };
    }
    handlers.dispatch(command, source);
    return { ok: true, message: `Executed: ${command.label}` };
  };

  switch (action.type) {
    case "presentation.next":
      return dispatchIntent({ intent: "next" });

    case "presentation.previous":
      return dispatchIntent({ intent: "previous" });

    case "presentation.goto_slide": {
      const count = context.slideCount ?? 0;
      if (!Number.isInteger(action.slide) || action.slide < 1 || action.slide > count) {
        return {
          ok: false,
          message: count > 0
            ? `Slide ${action.slide} is unavailable. This presentation has ${count} slides.`
            : "There are no presentation slides available.",
        };
      }

      if (!handlers.goToSlide(action.slide)) {
        return { ok: false, message: `Could not navigate to slide ${action.slide}.` };
      }

      return { ok: true, message: `Navigated to slide ${action.slide}.` };
    }

    case "bible.show_passage":
      return dispatchIntent({
        intent: "verse",
        book: action.book,
        chapter: action.chapter,
        verseStart: action.verseStart,
        verseEnd: action.verseEnd,
        language: action.language,
      });

    case "hymn.show":
      return dispatchIntent({
        intent: "hymn",
        number: action.number,
        language: action.language,
      });

    case "projector.blank":
      return dispatchIntent({ intent: "blank" });

    case "announcement.show":
      return dispatchIntent({ intent: "announcement" });

    case "presentation.restore_previous":
    case "projector.restore":
      return {
        ok: false,
        message: "Screen restoration is not connected yet. No screen was changed.",
      };

    default:
      return {
        ok: false,
        message: "Nehemiah returned an unsupported action. Nothing was executed.",
      };
  }
}
