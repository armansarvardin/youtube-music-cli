// Spectrum analysis helpers for the visualizer: a small radix-2 FFT and the
// mapping from FFT bins to log-spaced display bands.

type FftTables = {
  cos: Float32Array;
  sin: Float32Array;
  window: Float32Array;
  reverse: Uint32Array;
};

const tableCache = new Map<number, FftTables>();

function getTables(size: number): FftTables {
  const cached = tableCache.get(size);
  if (cached) {
    return cached;
  }

  const bits = Math.log2(size);
  if (!Number.isInteger(bits)) {
    throw new Error(`FFT size must be a power of two, got ${size}`);
  }

  const cos = new Float32Array(size / 2);
  const sin = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++) {
    const angle = (-2 * Math.PI * i) / size;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }

  // Hann window: keeps a steady tone from smearing across every band.
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  }

  const reverse = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    let reversed = 0;
    for (let bit = 0; bit < bits; bit++) {
      reversed |= ((i >> bit) & 1) << (bits - 1 - bit);
    }
    reverse[i] = reversed;
  }

  const tables = { cos, sin, window, reverse };
  tableCache.set(size, tables);
  return tables;
}

/**
 * Magnitude of each frequency bin (0 .. size/2) of a real signal. Scaled so a
 * full-scale sine wave reads close to 1.
 */
export function magnitudeSpectrum(samples: Float32Array): Float32Array {
  const size = samples.length;
  const { cos, sin, window, reverse } = getTables(size);
  const real = new Float32Array(size);
  const imag = new Float32Array(size);

  for (let i = 0; i < size; i++) {
    real[reverse[i]!] = samples[i]! * window[i]!;
  }

  for (let span = 2; span <= size; span *= 2) {
    const half = span / 2;
    const step = size / span;
    for (let start = 0; start < size; start += span) {
      for (let k = 0; k < half; k++) {
        const wr = cos[k * step]!;
        const wi = sin[k * step]!;
        const evenIndex = start + k;
        const oddIndex = evenIndex + half;
        const oddReal = real[oddIndex]! * wr - imag[oddIndex]! * wi;
        const oddImag = real[oddIndex]! * wi + imag[oddIndex]! * wr;
        real[oddIndex] = real[evenIndex]! - oddReal;
        imag[oddIndex] = imag[evenIndex]! - oddImag;
        real[evenIndex] = real[evenIndex]! + oddReal;
        imag[evenIndex] = imag[evenIndex]! + oddImag;
      }
    }
  }

  // 2/size undoes the transform gain; the extra 2 undoes the Hann window.
  const scale = 4 / size;
  const magnitudes = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++) {
    magnitudes[i] = Math.hypot(real[i]!, imag[i]!) * scale;
  }
  return magnitudes;
}

/** Band boundaries in Hz, spaced evenly on a log scale (bandCount + 1 edges). */
export function logBandEdges(
  bandCount: number,
  minHz: number,
  maxHz: number,
): number[] {
  const edges: number[] = [];
  const ratio = maxHz / minHz;
  for (let i = 0; i <= bandCount; i++) {
    edges.push(minHz * Math.pow(ratio, i / bandCount));
  }
  return edges;
}

/**
 * Loudest bin inside each log-spaced band. Low bands are narrower than one
 * FFT bin, so those read the bin their center frequency falls into.
 */
export function bandMagnitudes(
  magnitudes: Float32Array,
  sampleRate: number,
  bandCount: number,
  minHz: number,
  maxHz: number,
): number[] {
  const binHz = sampleRate / (magnitudes.length * 2);
  const lastBin = magnitudes.length - 1;
  const edges = logBandEdges(bandCount, minHz, maxHz);
  const bands: number[] = [];

  for (let band = 0; band < bandCount; band++) {
    const low = edges[band]!;
    const high = edges[band + 1]!;
    const firstBin = Math.min(lastBin, Math.max(1, Math.ceil(low / binHz)));
    const endBin = Math.min(lastBin, Math.floor(high / binHz));

    if (endBin < firstBin) {
      const center = Math.sqrt(low * high);
      const bin = Math.min(lastBin, Math.max(1, Math.round(center / binHz)));
      bands.push(magnitudes[bin]!);
      continue;
    }

    let peak = 0;
    for (let bin = firstBin; bin <= endBin; bin++) {
      peak = Math.max(peak, magnitudes[bin]!);
    }
    bands.push(peak);
  }

  return bands;
}
