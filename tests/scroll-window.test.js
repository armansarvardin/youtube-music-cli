import { describe, expect, test } from "bun:test";

import { getScrollWindowStart } from "../source/utils/scroll-window.ts";

describe("getScrollWindowStart", () => {
  test("stays at the top while the selection is in the first half-window", () => {
    expect(getScrollWindowStart(0, 34, 10)).toBe(0);
    expect(getScrollWindowStart(5, 34, 10)).toBe(0);
  });

  test("keeps the selection centered once it passes the middle", () => {
    expect(getScrollWindowStart(6, 34, 10)).toBe(1);
    expect(getScrollWindowStart(20, 34, 10)).toBe(15);
  });

  test("stops at the end of the list", () => {
    expect(getScrollWindowStart(33, 34, 10)).toBe(24);
    expect(getScrollWindowStart(30, 34, 10)).toBe(24);
  });

  test("never scrolls when everything fits", () => {
    expect(getScrollWindowStart(0, 5, 10)).toBe(0);
    expect(getScrollWindowStart(4, 5, 10)).toBe(0);
    expect(getScrollWindowStart(4, 5, 5)).toBe(0);
  });

  test("always keeps the selection inside the window", () => {
    for (const maxVisible of [1, 2, 3, 7, 13, 34, 50]) {
      for (let selected = 0; selected < 34; selected++) {
        const start = getScrollWindowStart(selected, 34, maxVisible);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(selected).toBeGreaterThanOrEqual(start);
        expect(selected).toBeLessThan(start + maxVisible);
      }
    }
  });
});
