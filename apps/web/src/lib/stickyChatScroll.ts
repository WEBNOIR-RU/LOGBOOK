export const NEAR_BOTTOM_PX = 48;

/** Distance from the bottom of a scroll container. */
export function distanceFromBottom(
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
): number {
  return scrollHeight - scrollTop - clientHeight;
}

export function isNearBottom(
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
  thresholdPx: number = NEAR_BOTTOM_PX,
): boolean {
  return distanceFromBottom(scrollHeight, scrollTop, clientHeight) <= thresholdPx;
}

/**
 * Soft unstick: only leave stick-to-bottom when the user has scrolled
 * meaningfully away from the bottom (not on every touch jitter).
 */
export function shouldUnstickOnUserIntent(
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
  thresholdPx: number = NEAR_BOTTOM_PX,
): boolean {
  return !isNearBottom(scrollHeight, scrollTop, clientHeight, thresholdPx);
}
