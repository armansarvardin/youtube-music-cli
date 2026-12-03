import { describe, expect, test } from "bun:test";

import { getPromptRows } from "../source/components/ai/PromptInput.tsx";
import { wrapText } from "../source/components/ai/wrap-text.ts";

describe("wrapText", () => {
  test("keeps short text on one line", () => {
    expect(wrapText("play something calm", 40)).toEqual([
      "play something calm",
    ]);
  });

  test("wraps at word boundaries without exceeding the width", () => {
    const lines = wrapText("one two three four five six seven", 10);
    expect(lines).toEqual(["one two", "three four", "five six", "seven"]);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(10);
    }
  });

  test("keeps line breaks and blank lines", () => {
    expect(wrapText("first\n\nsecond", 20)).toEqual(["first", "", "second"]);
  });

  test("breaks a word longer than the width", () => {
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapText("go abcdefghij now", 4)).toEqual([
      "go",
      "abcd",
      "efgh",
      "ij",
      "now",
    ]);
  });

  test("measures wide characters as two cells", () => {
    const lines = wrapText("日本語のテキスト", 6);
    expect(lines).toEqual(["日本語", "のテキ", "スト"]);
  });

  test("never returns an empty list", () => {
    expect(wrapText("", 10)).toEqual([""]);
  });
});

describe("getPromptRows", () => {
  test("is one row for an empty or short prompt", () => {
    expect(getPromptRows("Ask", "", 80)).toBe(1);
    expect(getPromptRows("Ask", "play jazz", 80)).toBe(1);
  });

  test("grows with the text and stops at the limit", () => {
    const long = "word ".repeat(40).trim();
    expect(getPromptRows("Ask", long, 40)).toBeGreaterThan(1);
    expect(getPromptRows("Ask", long.repeat(10), 40, 4)).toBe(4);
  });
});
