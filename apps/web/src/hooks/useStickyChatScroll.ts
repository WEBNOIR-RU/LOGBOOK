import { useCallback, useEffect, useRef } from "react";

const NEAR_BOTTOM_PX = 48;

/**
 * Автоскролл чата: прилипает к низу через ResizeObserver по контенту,
 * а не на каждый символ печати. Wheel/touch сразу отключают прилипание.
 *
 * Хуки стабильны: 4×useRef + 4×useCallback + 1×useEffect.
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

  const scrollToBottom = useCallback(
    (force = false) => {
      if (force) stickToBottomRef.current = true;
      if (!force && !stickToBottomRef.current) return;

      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        scrollToBottomNow();
      });
    },
    [scrollToBottomNow],
  );

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distance <= NEAR_BOTTOM_PX;
  }, []);

  const handleUserScrollIntent = useCallback(() => {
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
    const node = contentRef.current;
    if (!node) return;

    const observer = new ResizeObserver(() => {
      if (!stickToBottomRef.current) return;
      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        scrollToBottomNow();
      });
    });

    observer.observe(node);
    return () => {
      observer.disconnect();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [scrollToBottomNow]);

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
