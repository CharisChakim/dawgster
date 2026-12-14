/**
 * A scroll container that follows its own bottom, the way a chat is expected to.
 *
 * Four behaviours, and they are separate on purpose:
 *
 * 1. **Resume reading.** A fresh chat opens at the end. A reader who scrolled up and switched chats comes
 *    back to the same line, even when there is more below it.
 * 2. **Follow while it grows.** Steps arrive, an answer is revealed a few characters at a time, an
 *    image finishes loading and pushes everything down. A `useEffect` on some length cannot see most
 *    of that; a `ResizeObserver` on the content sees all of it. The box is watched too: a strip that
 *    appears over the composer takes its height from the box, and the newest message with it.
 * 3. **Stop following the moment somebody scrolls up.** That is the difference between a live view and
 *    an unusable one: if the reader has moved away from the end, nothing here is allowed to drag them
 *    back. Scrolling to the bottom again re-arms it.
 * 4. **Go to the end when asked.** What the reader sends is theirs to see, wherever they were reading
 *    (`toEnd`), and `away` says they are not at the end, for a way back to it.
 *
 * Only the reader stops it. Every scroll said whether the view was at the end, and that was read as the reader's
 * word: the view's own move to the end is a scroll too, said a frame later, and where the content had grown by more
 * than a few lines in that frame (an answer handed over whole, a long conversation still laying itself out) the view
 * was found away from the end it had just gone to, and stopped following. A reader leaves the end by moving up;
 * nothing the page does moves the view up but content getting shorter, which leaves it at the end.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMe } from "@/commons/lib/session";

/** How close to the end still counts as "watching". Roughly a line and a half of text. */
const NEAR_BOTTOM_PX = 140;

/** The visible turn can shift when an unread line disappears or a chat opens at a different width.
 * Earlier messages without a turn id still have a pixel position. Keep neither messages nor DOM nodes. */
interface ReadingPlace {
  top: number;
  anchor?: { turn: string; offset: number };
}

// Scoped to the signed-in tab. A new session gets its own principal object, even on a shared device.
const places = new WeakMap<object, Map<string, ReadingPlace>>();
const KEEP = 100;

function remember(box: HTMLElement, top: number): ReadingPlace {
  const edge = box.getBoundingClientRect().top;
  for (const row of box.querySelectorAll<HTMLElement>("[data-reading-turn]")) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom <= edge) continue;
    if (row.dataset.readingTurn && rect.top <= edge) return { top, anchor: { turn: row.dataset.readingTurn, offset: edge - rect.top } };
    break;
  }
  return { top };
}

function position(box: HTMLElement, place: ReadingPlace): number {
  const { anchor } = place;
  if (!anchor) return place.top;
  for (const row of box.querySelectorAll<HTMLElement>("[data-reading-turn]")) {
    if (row.dataset.readingTurn === anchor.turn) {
      return box.scrollTop + row.getBoundingClientRect().top - box.getBoundingClientRect().top + anchor.offset;
    }
  }
  return place.top;
}

export interface StickyScroll {
  container: React.RefObject<HTMLDivElement | null>;
  content: React.RefObject<HTMLDivElement | null>;
  /** The reader has left the end, and what is newer is below what they see. */
  away: boolean;
  /** To the end now, and following again: `smooth` for a press the reader watches, at once for what they sent. */
  toEnd: (how?: "smooth") => void;
}

/** A new conversation has no id. Wait until the transcript replaces its loading shape before restoring a place. */
export function useStickyScroll(scope: "chat" | "panel" | "room" | "group", id: string | undefined, loading: boolean): StickyScroll {
  const resetKey = id && `${scope}:${id}`;
  const container = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const viewer = useMe().data;
  /** Whether the reader is at the end. Starts true: a new view opens at the bottom. */
  const following = useRef(true);
  const [away, setAway] = useState(false);
  /** What watches the content grow, and the content it watches now. */
  const growth = useRef<ResizeObserver | null>(null);
  const watched = useRef<HTMLElement | null>(null);
  /** Where the view last was, by a scroll or by this hook's own hand: a reader leaves the end by moving up from there. */
  const last = useRef(0);

  useLayoutEffect(() => {
    const box = container.current;
    if (!box || loading) {
      following.current = true;
      setAway(false);
      return;
    }

    const history = viewer && places.get(viewer);
    let restore = resetKey ? history?.get(resetKey) : undefined;
    following.current = !restore;
    const atBottom = () => box.scrollHeight - box.scrollTop - box.clientHeight <= NEAR_BOTTOM_PX;
    const land = () => {
      if (following.current) box.scrollTop = box.scrollHeight;
      else if (restore) {
        box.scrollTop = position(box, restore);
        if (box.clientHeight && atBottom()) following.current = true;
      } else return;
      last.current = box.scrollTop;
      setAway(!following.current);
    };

    const onScroll = () => {
      if (box.scrollTop === last.current) return;
      restore = undefined;
      const up = box.scrollTop < last.current - 1;
      last.current = box.scrollTop;
      if (atBottom()) following.current = true;
      else if (up) following.current = false;
      setAway(!following.current);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    land();
    const settle = requestAnimationFrame(land);
    if (typeof ResizeObserver !== "undefined") {
      growth.current = new ResizeObserver(land);
      growth.current.observe(box);
    }

    return () => {
      cancelAnimationFrame(settle);
      box.removeEventListener("scroll", onScroll);
      growth.current?.disconnect();
      growth.current = null;
      watched.current = null;
      if (!viewer || !resetKey) return;
      const saved = places.get(viewer) ?? new Map<string, ReadingPlace>();
      saved.delete(resetKey);
      if (!following.current) {
        saved.set(resetKey, restore ?? remember(box, last.current));
        if (saved.size > KEEP) saved.delete(saved.keys().next().value!);
        places.set(viewer, saved);
      }
    };
  }, [container, resetKey, loading, viewer]);

  /**
   * The content is watched from the draw it first appears in, looked for after every draw.
   *
   * It is not there at the first one: a conversation still being read draws its loading shape, and an empty one its
   * greeting. Looked for once, when the hook was set up, it was never found where the conversation was read after the
   * page drew — the chat that floats over a page, opened for the first time — and nothing followed the answer as it
   * was written: it went on under the fold. Watching it from when it appears also lands a conversation just read at
   * its end, since an observer says the size of what it is given at once.
   */
  useEffect(() => {
    const now = content.current;
    if (!growth.current || now === watched.current) return;
    if (watched.current) growth.current?.unobserve(watched.current);
    watched.current = now;
    if (now) growth.current?.observe(now);
  });

  const toEnd = useCallback(
    (how?: "smooth") => {
      const box = container.current;
      if (!box) return;
      following.current = true;
      setAway(false);
      // Moving there is for a reader who asked to be taken: not for one who asked for less motion, and never for
      // what was just sent, which is at the end before the eye looks for it.
      const smooth = how === "smooth" && typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Moved there over a few frames, each scroll of it is further down than the last: none reads as leaving.
      if (smooth && typeof box.scrollTo === "function") return box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
      box.scrollTop = box.scrollHeight;
      last.current = box.scrollTop;
    },
    [container],
  );

  return { away, toEnd, container, content };
}
