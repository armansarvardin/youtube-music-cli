import { describe, expect, test } from "bun:test";

import {
  bandMagnitudes,
  logBandEdges,
  magnitudeSpectrum,
} from "../source/utils/spectrum.ts";

const SAMPLE_RATE = 22050;
const SIZE = 2048;

function sine(frequency, amplitude = 1) {
  const samples = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    samples[i] =
      amplitude * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE);
  }
  return samples;
}

function loudestIndex(values) {
  let best = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[best]) best = i;
  }
  return best;
}

describe("magnitudeSpectrum", () => {
  test("puts a sine wave in the bin for its frequency", () => {
    const binHz = SAMPLE_RATE / SIZE;
    const magnitudes = magnitudeSpectrum(sine(1000));
    expect(magnitudes.length).toBe(SIZE / 2);
    expect(Math.abs(loudestIndex(magnitudes) - 1000 / binHz)).toBeLessThan(1);
  });

  test("a full-scale sine reads close to 1 and scales with amplitude", () => {
    // 100 bins in: exactly on a bin centre, so no energy leaks sideways.
    const frequency = (100 * SAMPLE_RATE) / SIZE;
    const full = Math.max(...magnitudeSpectrum(sine(frequency)));
    const half = Math.max(...magnitudeSpectrum(sine(frequency, 0.5)));
    expect(full).toBeGreaterThan(0.95);
    expect(full).toBeLessThan(1.05);
    expect(half / full).toBeCloseTo(0.5, 2);
  });

  test("silence is silent", () => {
    const magnitudes = magnitudeSpectrum(new Float32Array(SIZE));
    expect(Math.max(...magnitudes)).toBe(0);
  });

  test("rejects sizes that are not a power of two", () => {
    expect(() => magnitudeSpectrum(new Float32Array(1000))).toThrow();
  });
});

describe("log bands", () => {
  test("edges run from min to max, evenly on a log scale", () => {
    const edges = logBandEdges(4, 100, 1600);
    expect(edges.length).toBe(5);
    expect(edges.map(edge => Math.round(edge))).toEqual([
      100, 200, 400, 800, 1600,
    ]);
  });

  test("a tone lands in the band that contains it", () => {
    const bandCount = 20;
    const edges = logBandEdges(bandCount, 45, 10000);
    for (const frequency of [60, 250, 1000, 4000, 9000]) {
      const bands = bandMagnitudes(
        magnitudeSpectrum(sine(frequency)),
        SAMPLE_RATE,
        bandCount,
        45,
        10000,
      );
      const band = loudestIndex(bands);
      // Allow one band of slack at the low end, where bands are narrower
      // than an FFT bin.
      const expected = edges.findIndex(
        (edge, index) => frequency >= edge && frequency < edges[index + 1],
      );
      expect(Math.abs(band - expected)).toBeLessThanOrEqual(1);
    }
  });

  test("returns one value per band", () => {
    const bands = bandMagnitudes(
      magnitudeSpectrum(sine(440)),
      SAMPLE_RATE,
      38,
      45,
      10000,
    );
    expect(bands.length).toBe(38);
    expect(bands.every(value => Number.isFinite(value))).toBe(true);
  });
});
