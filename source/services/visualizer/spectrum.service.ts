// Live audio spectrum for the visualizer.
//
// mpv plays the audio, so the TUI never sees the samples. Like cava, this
// records the default output device's monitor (what the speakers are playing)
// with parec / pw-record and runs an FFT over the most recent samples. On
// systems without either tool the visualizer is simply unavailable.
import { type ChildProcess, spawn } from "node:child_process";

import { bandMagnitudes, magnitudeSpectrum } from "../../utils/spectrum.ts";
import { logger } from "../logger/logger.service.ts";

const SAMPLE_RATE = 22050;
const FFT_SIZE = 2048;
const MIN_HZ = 45;
const MAX_HZ = 10000;
/** Height of the display in dB, measured down from the recent peak. */
const DISPLAY_RANGE_DB = 40;
/** The peak reference never drops below this, so hiss is not blown up. */
const MIN_CEILING_DB = -52;
const CEILING_DECAY_DB = 0.12;
/** Music loses roughly 3 dB per octave; lift the highs so bars look even. */
const TILT_DB_PER_OCTAVE = 3;
const STALE_AFTER_MS = 400;

const CAPTURE_COMMANDS: ReadonlyArray<{ command: string; args: string[] }> = [
  {
    command: "parec",
    args: [
      "--raw",
      "--format=s16le",
      `--rate=${SAMPLE_RATE}`,
      "--channels=1",
      "--latency-msec=30",
      "--device=@DEFAULT_MONITOR@",
      "--client-name=youtube-music-cli",
      "--stream-name=visualizer",
    ],
  },
  {
    command: "pw-record",
    args: [
      "--raw",
      "--format=s16",
      `--rate=${SAMPLE_RATE}`,
      "--channels=1",
      "--latency=30ms",
      "--properties={ stream.capture.sink = true }",
      "-",
    ],
  },
];

export class SpectrumService {
  private child: ChildProcess | null = null;
  private users = 0;
  private unavailable = false;
  private readonly ring = new Float32Array(FFT_SIZE);
  private writeIndex = 0;
  private danglingByte: number | null = null;
  private lastDataAt = 0;
  private ceilingDb = MIN_CEILING_DB;

  /** False once every capture tool has failed (or in tests). */
  isAvailable(): boolean {
    return !this.unavailable;
  }

  /** Start capturing (reference counted). Pair with release(). */
  acquire(): void {
    this.users++;
    if (this.users === 1) {
      this.start(0);
    }
  }

  release(): void {
    this.users = Math.max(0, this.users - 1);
    if (this.users === 0) {
      this.stop();
    }
  }

  /** Stop capturing regardless of who still holds a reference. */
  shutdown(): void {
    this.users = 0;
    this.stop();
  }

  /**
   * Current level (0..1) of each of `bandCount` log-spaced bands, low to
   * high. All zeros while nothing is playing.
   */
  getLevels(bandCount: number): number[] {
    const levels = new Array<number>(bandCount).fill(0);
    if (!this.child || Date.now() - this.lastDataAt > STALE_AFTER_MS) {
      return levels;
    }

    // Unroll the ring buffer, oldest sample first.
    const samples = new Float32Array(FFT_SIZE);
    for (let i = 0; i < FFT_SIZE; i++) {
      samples[i] = this.ring[(this.writeIndex + i) % FFT_SIZE]!;
    }

    const bands = bandMagnitudes(
      magnitudeSpectrum(samples),
      SAMPLE_RATE,
      bandCount,
      MIN_HZ,
      MAX_HZ,
    );

    const ratio = MAX_HZ / MIN_HZ;
    const decibels = bands.map((magnitude, band) => {
      const centerHz = MIN_HZ * Math.pow(ratio, (band + 0.5) / bandCount);
      const tilt = TILT_DB_PER_OCTAVE * Math.log2(centerHz / 1000);
      return 20 * Math.log10(magnitude + 1e-9) + tilt;
    });

    // Follow the loudest band so the bars use the full height at any volume.
    const loudest = Math.max(...decibels);
    this.ceilingDb = Math.max(
      MIN_CEILING_DB,
      loudest,
      this.ceilingDb - CEILING_DECAY_DB,
    );
    const floorDb = this.ceilingDb - DISPLAY_RANGE_DB;

    for (let band = 0; band < bandCount; band++) {
      const level = (decibels[band]! - floorDb) / DISPLAY_RANGE_DB;
      levels[band] = Math.max(0, Math.min(1, level));
    }
    return levels;
  }

  private start(commandIndex: number): void {
    // Never record audio from a test run.
    if (process.env["NODE_ENV"] === "test") {
      this.unavailable = true;
      return;
    }

    const candidate = CAPTURE_COMMANDS[commandIndex];
    if (!candidate) {
      this.unavailable = true;
      logger.debug("Spectrum", "No audio capture tool available");
      return;
    }

    let child: ChildProcess;
    try {
      child = spawn(candidate.command, candidate.args, {
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      this.start(commandIndex + 1);
      return;
    }

    this.child = child;
    let receivedData = false;

    child.stdout?.on("data", (chunk: Buffer) => {
      receivedData = true;
      this.pushSamples(chunk);
    });

    const tryNext = () => {
      if (this.child !== child) {
        return;
      }
      this.child = null;
      // A tool that never produced audio is missing or broken: try the next
      // one. A tool that worked and then stopped is not restarted.
      if (!receivedData && this.users > 0) {
        this.start(commandIndex + 1);
      }
    };
    child.once("error", tryNext);
    child.once("exit", tryNext);
  }

  private stop(): void {
    const child = this.child;
    this.child = null;
    child?.kill();
    this.ring.fill(0);
    this.writeIndex = 0;
    this.danglingByte = null;
    this.ceilingDb = MIN_CEILING_DB;
  }

  /** Append signed 16-bit little-endian mono samples to the ring buffer. */
  private pushSamples(chunk: Buffer): void {
    let offset = 0;

    if (this.danglingByte !== null && chunk.length > 0) {
      const value = ((chunk[0]! << 8) | this.danglingByte) << 16;
      this.write((value >> 16) / 32768);
      this.danglingByte = null;
      offset = 1;
    }

    for (; offset + 1 < chunk.length; offset += 2) {
      this.write(chunk.readInt16LE(offset) / 32768);
    }

    if (offset < chunk.length) {
      this.danglingByte = chunk[offset]!;
    }

    this.lastDataAt = Date.now();
  }

  private write(sample: number): void {
    this.ring[this.writeIndex] = sample;
    this.writeIndex = (this.writeIndex + 1) % FFT_SIZE;
  }
}

let instance: SpectrumService | null = null;

export function getSpectrumService(): SpectrumService {
  if (!instance) {
    instance = new SpectrumService();
    // Don't leave the recorder running after the app is gone.
    process.once("exit", () => {
      instance?.shutdown();
    });
  }
  return instance;
}
