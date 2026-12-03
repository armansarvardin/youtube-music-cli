import { describe, expect, test } from "bun:test";

import { toLatinKey } from "../source/utils/keyboard-layout.ts";

describe("toLatinKey", () => {
  test("maps Russian-layout letters to the key they sit on", () => {
    expect(toLatinKey("с")).toBe("c");
    expect(toLatinKey("й")).toBe("q");
    expect(toLatinKey("т")).toBe("n");
    expect(toLatinKey("и")).toBe("b");
    expect(toLatinKey("ы")).toBe("s");
  });

  test("keeps Shift: capitals map to capitals", () => {
    expect(toLatinKey("Ы")).toBe("S");
    expect(toLatinKey("А")).toBe("F");
    expect(toLatinKey("Ж")).toBe(":");
  });

  test("leaves Latin letters, digits, symbols and control input alone", () => {
    for (const input of ["c", "C", "1", "/", "?", " ", "+", "\r", "\u001B[B"]) {
      expect(toLatinKey(input)).toBe(input);
    }
  });

  test("covers the whole letter block of the layout", () => {
    const row = "йцукенгшщзфывапролдячсмить";
    const mapped = [...row].map(toLatinKey).join("");
    expect(mapped).toBe("qwertyuiopasdfghjklzxcvbnm");
  });
});
