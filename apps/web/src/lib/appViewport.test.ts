import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyAppViewportMetrics,
  clearAppViewportMetrics,
  computeAppViewportMetrics,
  KEYBOARD_INSET_PX,
  KEYBOARD_SHRINK_PX,
} from "./appViewport.ts";

describe("computeAppViewportMetrics", () => {
  it("sets app height and offset from visualViewport", () => {
    const metrics = computeAppViewportMetrics({
      innerHeight: 800,
      restingHeight: 800,
      visualViewport: { height: 520, offsetTop: 40 },
    });

    assert.equal(metrics.appHeightPx, 520);
    assert.equal(metrics.appOffsetTopPx, 40);
    assert.equal(metrics.keyboardInsetPx, 800 - 520 - 40);
    assert.equal(metrics.keyboardOpen, true);
  });

  it("detects keyboard via layout shrink when inset is small (resizes-content)", () => {
    const metrics = computeAppViewportMetrics({
      innerHeight: 800 - KEYBOARD_SHRINK_PX,
      restingHeight: 800,
      visualViewport: {
        height: 800 - KEYBOARD_SHRINK_PX,
        offsetTop: 0,
      },
    });

    assert.equal(metrics.keyboardInsetPx, 0);
    assert.equal(metrics.keyboardOpen, true);
    assert.equal(metrics.appOffsetTopPx, 0);
  });

  it("does not mark keyboard open for small URL-bar shrink", () => {
    const metrics = computeAppViewportMetrics({
      innerHeight: 780,
      restingHeight: 800,
      visualViewport: { height: 780, offsetTop: 0 },
    });

    assert.equal(metrics.keyboardOpen, false);
    assert.ok(metrics.keyboardInsetPx < KEYBOARD_INSET_PX);
  });

  it("clears height when visualViewport is missing", () => {
    const metrics = computeAppViewportMetrics({
      innerHeight: 800,
      restingHeight: 800,
      visualViewport: null,
    });

    assert.equal(metrics.appHeightPx, null);
    assert.equal(metrics.appOffsetTopPx, 0);
    assert.equal(metrics.keyboardInsetPx, 0);
    assert.equal(metrics.keyboardOpen, false);
  });
});

describe("applyAppViewportMetrics / clearAppViewportMetrics", () => {
  it("writes and clears CSS vars on a style-capable root", () => {
    const props: Record<string, string> = {};
    const attrs: Record<string, string> = {};
    const root = {
      style: {
        setProperty(name: string, value: string) {
          props[name] = value;
        },
        removeProperty(name: string) {
          delete props[name];
          return "";
        },
        getPropertyValue(name: string) {
          return props[name] ?? "";
        },
      },
      setAttribute(name: string, value: string) {
        attrs[name] = value;
      },
      removeAttribute(name: string) {
        delete attrs[name];
      },
      getAttribute(name: string) {
        return attrs[name] ?? null;
      },
      hasAttribute(name: string) {
        return Object.hasOwn(attrs, name);
      },
    } as unknown as HTMLElement;

    applyAppViewportMetrics(root, {
      appHeightPx: 640,
      appOffsetTopPx: 24,
      keyboardInsetPx: 120,
      keyboardOpen: true,
      nextRestingHeight: 800,
    });

    assert.equal(root.style.getPropertyValue("--app-height"), "640px");
    assert.equal(root.style.getPropertyValue("--app-offset-top"), "24px");
    assert.equal(root.style.getPropertyValue("--keyboard-inset"), "120px");
    assert.equal(root.getAttribute("data-keyboard-open"), "true");

    clearAppViewportMetrics(root);

    assert.equal(root.style.getPropertyValue("--app-height"), "");
    assert.equal(root.style.getPropertyValue("--app-offset-top"), "");
    assert.equal(root.style.getPropertyValue("--keyboard-inset"), "");
    assert.equal(root.hasAttribute("data-keyboard-open"), false);
  });
});
