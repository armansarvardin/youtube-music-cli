import { describe, expect, test } from "bun:test";

import { getVisualizerRows } from "../source/components/shell/AppShell.tsx";
import {
  buildPaintSequence,
  getBarCount,
  getRowColors,
  renderBars,
} from "../source/components/shell/Visualizer.tsx";

describe("visualizer bars", () => {
  test("fits as many two-column bars as the width allows", () => {
    expect(getBarCount(2)).toBe(1);
    expect(getBarCount(5)).toBe(2);
    expect(getBarCount(114)).toBe(38);
    expect(getBarCount(0)).toBe(1);
  });

  test("silent bars sit on a one-eighth baseline", () => {
    expect(renderBars([0, 0], 3)).toEqual(["", "", "▁▁ ▁▁"]);
  });

  test("full bars fill every row", () => {
    expect(renderBars([1, 1], 2)).toEqual(["██ ██", "██ ██"]);
  });

  test("partial bars use eighth blocks on their top row", () => {
    // Half of two rows = one full row.
    expect(renderBars([0.5], 2)).toEqual(["", "██"]);
    // Three quarters of two rows = one full row plus half a row.
    expect(renderBars([0.75], 2)).toEqual(["▄▄", "██"]);
  });

  test("the top row is the peak colour, the bottom the base colour", () => {
    const colors = { peak: "red", high: "yellow", base: "green" };
    expect(getRowColors(5, colors)).toEqual([
      "red",
      "yellow",
      "green",
      "green",
      "green",
    ]);
    // Too short for a dedicated peak row.
    expect(getRowColors(2, colors)).toEqual(["yellow", "green"]);
  });

  test("painting addresses each row and leaves the cursor where it was", () => {
    const sequence = buildPaintSequence(
      ["ab", "cd"],
      ["red", "green"],
      3,
      4,
      4,
    );
    expect(sequence.startsWith("\u001B7")).toBe(true);
    expect(sequence.endsWith("\u001B[0m\u001B8")).toBe(true);
    // Layout position (3, 4) is screen column 4, rows 5 and 6.
    expect(sequence).toContain("\u001B[5;4H\u001B[31mab  ");
    expect(sequence).toContain("\u001B[6;4H\u001B[32mcd  ");
  });
});

describe("visualizer height", () => {
  test("shrinks with the terminal and disappears on short ones", () => {
    expect(getVisualizerRows(50)).toBe(7);
    expect(getVisualizerRows(40)).toBe(5);
    expect(getVisualizerRows(30)).toBe(3);
    expect(getVisualizerRows(24)).toBe(0);
  });
});
