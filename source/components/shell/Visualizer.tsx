// Spectrum bars for whatever is currently playing.
//
// The bars change ~15 times a second. Sending every frame through React and
// Ink's layout costs several milliseconds each, so this component only
// reserves the space; the bars are painted straight onto that region of the
// terminal with cursor-addressed writes. That relies on two things the app
// shell guarantees: the frame fills the terminal from its first row (so
// layout coordinates are screen coordinates), and Ink renders incrementally
// (so it never rewrites these otherwise-unchanged rows over the bars).
import { Box, type DOMElement, measureElement, useStdout } from "ink";
import { useEffect, useRef } from "react";

import { useTheme } from "../../hooks/useTheme.ts";
import { getSpectrumService } from "../../services/visualizer/spectrum.service.ts";
import type { ColorName } from "../../types/theme.types.ts";

const FRAME_MS = 66;
/** Repaint at least this often even when nothing changed, to heal redraws. */
const REFRESH_MS = 1000;
/** How far a bar may drop per frame, as a fraction of the full height. */
const FALL_PER_FRAME = 0.07;
const BAR_WIDTH = 2;
const BAR_GAP = 1;
/** Eighths of a cell, from empty to full. */
const BLOCKS = [" ", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];
const STEPS_PER_CELL = BLOCKS.length - 1;

const ANSI_COLORS: Record<ColorName, number> = {
  black: 30,
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  purple: 35,
  cyan: 36,
  white: 37,
  gray: 90,
  blackBright: 90,
  redBright: 91,
  greenBright: 92,
  yellowBright: 93,
  blueBright: 94,
  magentaBright: 95,
  cyanBright: 96,
  whiteBright: 97,
};

type Props = {
  /** Available width in columns. */
  width: number;
  /** Height in rows. */
  height: number;
  /**
   * Whether this app is playing. The audio output is only recorded while it
   * is, so other programs' sound doesn't move the bars when the player is
   * idle.
   */
  active: boolean;
};

export function getBarCount(width: number): number {
  return Math.max(1, Math.floor((width + BAR_GAP) / (BAR_WIDTH + BAR_GAP)));
}

/**
 * Text rows (top first) for the given bar levels (0..1). Bars always keep a
 * one-eighth floor so the visualizer reads as a baseline when silent.
 */
export function renderBars(
  levels: readonly number[],
  height: number,
): string[] {
  const rows: string[] = [];
  const totalSteps = height * STEPS_PER_CELL;

  for (let row = height - 1; row >= 0; row--) {
    let line = "";
    for (const level of levels) {
      const steps = Math.max(1, Math.round(level * totalSteps));
      const filled = Math.max(
        0,
        Math.min(STEPS_PER_CELL, steps - row * STEPS_PER_CELL),
      );
      line += BLOCKS[filled]!.repeat(BAR_WIDTH) + " ".repeat(BAR_GAP);
    }
    rows.push(line.trimEnd());
  }

  return rows;
}

/** Classic meter colouring: hot at the top, calm at the bottom. */
export function getRowColors(
  height: number,
  colors: { peak: ColorName; high: ColorName; base: ColorName },
): ColorName[] {
  return Array.from({ length: height }, (_, row) => {
    if (height > 2 && row === 0) {
      return colors.peak;
    }
    return row / Math.max(1, height - 1) < 0.4 ? colors.high : colors.base;
  });
}

/** Escape sequence that draws `rows` at a screen position, cursor untouched. */
export function buildPaintSequence(
  rows: readonly string[],
  rowColors: readonly ColorName[],
  left: number,
  top: number,
  width: number,
): string {
  let sequence = "\u001B7";
  rows.forEach((line, index) => {
    const color = ANSI_COLORS[rowColors[index] ?? "white"];
    sequence += `\u001B[${top + index + 1};${left + 1}H\u001B[${color}m${line.padEnd(width)}`;
  });
  return `${sequence}\u001B[0m\u001B8`;
}

export default function Visualizer({ width, height, active }: Props) {
  const { theme } = useTheme();
  const { stdout } = useStdout();
  const service = getSpectrumService();
  const regionRef = useRef<DOMElement>(null);
  const barCount = getBarCount(width);
  const isTerminal = Boolean((stdout as NodeJS.WriteStream).isTTY);
  const canPaint = isTerminal && service.isAvailable();

  useEffect(() => {
    if (!active) {
      return;
    }
    service.acquire();
    return () => {
      service.release();
    };
  }, [service, active]);

  useEffect(() => {
    if (!canPaint) {
      return;
    }

    const rowColors = getRowColors(height, {
      peak: theme.colors.error,
      high: theme.colors.warning,
      base: theme.colors.primary,
    });
    let levels: number[] = [];
    let lastPaint = "";
    let lastPaintAt = 0;

    const tick = () => {
      const region = regionRef.current;
      if (!region || !service.isAvailable()) {
        return;
      }

      levels = service.getLevels(barCount).map((target, band) => {
        // Jump up with the music, fall back gradually.
        const falling = (levels[band] ?? 0) - FALL_PER_FRAME;
        return Math.max(target, falling, 0);
      });

      const { x, y } = measureElement(region);
      const paint = buildPaintSequence(
        renderBars(levels, height),
        rowColors,
        x,
        y,
        width,
      );
      const now = Date.now();
      if (paint !== lastPaint || now - lastPaintAt >= REFRESH_MS) {
        stdout.write(paint);
        lastPaint = paint;
        lastPaintAt = now;
      }
    };

    tick();
    const timer = setInterval(tick, FRAME_MS);
    return () => {
      clearInterval(timer);
    };
  }, [canPaint, service, stdout, barCount, width, height, theme]);

  if (!canPaint) {
    return null;
  }

  // An empty box: it holds the rows the bars are painted into.
  return (
    <Box
      ref={regionRef}
      width={width}
      height={height}
      flexShrink={0}
    />
  );
}
