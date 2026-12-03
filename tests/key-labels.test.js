import { describe, expect, test } from "bun:test";

import { formatKey, formatKeys } from "../source/utils/key-labels.ts";

describe("formatKey", () => {
  test("names special keys", () => {
    expect(formatKey(" ")).toBe("Space");
    expect(formatKey("escape")).toBe("Esc");
    expect(formatKey("enter")).toBe("Enter");
    expect(formatKey("left")).toBe("←");
    expect(formatKey("pagedown")).toBe("PgDn");
  });

  test("keeps plain keys as typed", () => {
    expect(formatKey("p")).toBe("p");
    expect(formatKey(",")).toBe(",");
    expect(formatKey("+")).toBe("+");
    expect(formatKey("?")).toBe("?");
  });

  test("spells out modifiers", () => {
    expect(formatKey("shift+p")).toBe("Shift+P");
    expect(formatKey("ctrl+shift+m")).toBe("Ctrl+Shift+M");
    expect(formatKey("shift+right")).toBe("Shift+→");
    expect(formatKey("ctrl+=")).toBe("Ctrl+=");
  });

  test("a lone capital letter means Shift", () => {
    expect(formatKey("D")).toBe("Shift+D");
  });
});

describe("formatKeys", () => {
  test("joins alternatives and drops duplicates", () => {
    expect(formatKeys(["up", "k"])).toBe("↑ / k");
    expect(formatKeys(["enter", "return"])).toBe("Enter");
  });
});
