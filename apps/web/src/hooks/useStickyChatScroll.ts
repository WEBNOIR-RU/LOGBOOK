import { useCallback, useEffect, useRef } from "react";

import {
  isNearBottom,
  NEAR_BOTTOM_PX,
  shouldUnstickOnUserIntent,
} from "../lib/stickyChatScroll";

/**
 * Автоскролл чата: прилипает к низу через ResizeObserver по контенту
 * и по высоте списка (сжатие клавиатуры), а не на каждый символ печати.
 *
 * Touch/wheel отключают прилипание только если пользователь ушёл
 * дальше NEAR_BOTTOM_PX от низа.
 */
export function useStickyChatScroll() {
  const listRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const rafRef = useRef(0);

  const scrollToBottomNow = useCallback(() => {
    const el = listRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const scheduleScrollToBottom = useCallback(() => {
    if (!stickToBottomRef.current) return;
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      scrollToBottomNow();
    });
  }, [scrollToBottomNow]);

  const scrollToBottom = useCallback(
    (force = false) => {
      if (force) stickToBottomRef.current = true;
      if (!force && !stickToBottomRef.current) return;
      scheduleScrollToBottom();
    },
    [scheduleScrollToBottom],
  );

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    stickToBottomRef.current = isNearBottom(
      el.scrollHeight,
      el.scrollTop,
      el.clientHeight,
      NEAR_BOTTOM_PX,
    );
  }, []);

  const handleUserScrollIntent = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    if (
      !shouldUnstickOnUserIntent(
        el.scrollHeight,
        el.scrollTop,
        el.clientHeight,
        NEAR_BOTTOM_PX,
      )
    ) {
      return;
    }
    stickToBottomRef.current = false;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const unlockStick = useCallback(() => {
    stickToBottomRef.current = true;
  }, []);

  useEffect(() => {
    const content = contentRef.current;
    const list = listRef.current;
    if (!content && !list) return;

    const observer = new ResizeObserver(() => {
      scheduleScrollToBottom();
    });

    if (content) observer.observe(content);
    if (list) observer.observe(list);

    return () => {
      observer.disconnect();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [scheduleScrollToBottom]);

  return {
    listRef,
    contentRef,
    bottomRef,
    handleScroll,
    handleUserScrollIntent,
    scrollToBottom,
    unlockStick,
  };
}
