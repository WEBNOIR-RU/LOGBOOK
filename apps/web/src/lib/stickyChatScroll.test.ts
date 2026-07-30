import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  distanceFromBottom,
  isNearBottom,
  NEAR_BOTTOM_PX,
  shouldUnstickOnUserIntent,
} from "./stickyChatScroll.ts";

describe("stickyChatScroll helpers", () => {
  it("reports near-bottom within threshold", () => {
    assert.equal(isNearBottom(1000, 952, 40, NEAR_BOTTOM_PX), true);
    assert.equal(distanceFromBottom(1000, 952, 40), 8);
  });

  it("reports not near-bottom when scrolled up", () => {
    assert.equal(isNearBottom(1000, 400, 40, NEAR_BOTTOM_PX), false);
    assert.equal(shouldUnstickOnUserIntent(1000, 400, 40), true);
  });

  it("does not unstick while still near the bottom (touch jitter)", () => {
    assert.equal(shouldUnstickOnUserIntent(1000, 960, 40), false);
  });

  it("keeps stick when list viewport shrinks but content stays pinned", () => {
    assert.equal(isNearBottom(2000, 1600, 400), true);
    assert.equal(isNearBottom(2000, 1800, 200), true);
    assert.equal(shouldUnstickOnUserIntent(2000, 1800, 200), false);
  });
});
