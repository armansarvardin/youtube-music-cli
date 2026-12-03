import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildMyMusicTracks,
  isAnotherInstancePlaying,
} from "../source/services/my-music/my-music.service.ts";
import { playerReducer } from "../source/stores/player.store.tsx";

const track = (id, artist = "Artist") => ({
  videoId: id,
  title: `Title ${id}`,
  artists: [{ name: artist }],
});
const played = (id, artist) => ({
  track: track(id, artist),
  playedAt: "2026-12-03T00:00:00.000Z",
});
// Deterministic "random": always picks the last candidate, so the shuffle
// leaves the order unchanged.
const noShuffle = () => 0.999999;

describe("buildMyMusicTracks", () => {
  test("uses favorites and history, each track once", () => {
    const mix = buildMyMusicTracks(
      [track("a", "One"), track("b", "Two")],
      [played("b", "Two"), played("c", "Three"), played("c", "Three")],
      { random: noShuffle },
    );
    expect(mix.map(item => item.videoId).sort()).toEqual(["a", "b", "c"]);
  });

  test("keeps one copy of a song saved under two video ids", () => {
    const mix = buildMyMusicTracks(
      [],
      [
        { track: track("x1", "Kavinsky"), playedAt: "" },
        {
          track: { ...track("x2", "Kavinsky"), title: "Title x1" },
          playedAt: "",
        },
      ],
    );
    expect(mix).toHaveLength(1);
  });

  test("is empty without favorites or history", () => {
    expect(buildMyMusicTracks([], [])).toEqual([]);
  });

  test("skips entries without a video id and respects the limit", () => {
    const history = [
      { track: { title: "broken" }, playedAt: "" },
      ...["a", "b", "c", "d"].map((id, index) => played(id, `A${index}`)),
    ];
    const mix = buildMyMusicTracks([], history, { limit: 3 });
    expect(mix).toHaveLength(3);
    expect(mix.every(item => Boolean(item.videoId))).toBe(true);
  });

  test("keeps one artist from playing twice in a row when it can", () => {
    const history = [
      played("a1", "Same"),
      played("a2", "Same"),
      played("a3", "Same"),
      played("b1", "Other"),
      played("c1", "Third"),
    ];
    for (let seed = 1; seed <= 20; seed++) {
      let state = seed;
      const random = () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
      };
      const artists = buildMyMusicTracks([], history, { random }).map(
        item => item.artists[0].name,
      );
      const repeats = artists.filter(
        (artist, index) => index > 0 && artist === artists[index - 1],
      ).length;
      // Three "Same" tracks among five can always be kept apart.
      expect(repeats).toBe(0);
    }
  });

  test("shuffles: different random streams give different orders", () => {
    const history = Array.from({ length: 30 }, (_, index) =>
      played(`t${index}`, `Artist ${index}`),
    );
    const order = seed => {
      let state = seed;
      const random = () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
      };
      return buildMyMusicTracks([], history, { random })
        .map(item => item.videoId)
        .join(",");
    };
    expect(order(1)).not.toBe(order(2));
  });
});

describe("isAnotherInstancePlaying", () => {
  const directory = mkdtempSync(join(tmpdir(), "ymc-sockets-"));
  for (const name of ["mpvsocket-111-1", "mpvsocket-222-1", "unrelated.txt"]) {
    writeFileSync(join(directory, name), "");
  }
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  test("probes other instances' sockets, never its own", async () => {
    const probed = [];
    const answer = await isAnotherInstancePlaying(
      directory,
      111,
      async path => {
        probed.push(path);
        return true;
      },
    );
    expect(answer).toBe(true);
    expect(probed).toEqual([join(directory, "mpvsocket-222-1")]);
  });

  test("is false when no other socket answers (stale leftovers)", async () => {
    expect(
      await isAnotherInstancePlaying(directory, 111, async () => false),
    ).toBe(false);
  });

  test("is false when the directory cannot be read", async () => {
    expect(
      await isAnotherInstancePlaying(
        join(directory, "missing"),
        111,
        async () => true,
      ),
    ).toBe(false);
  });

  test("a leftover socket file nobody listens on does not count", async () => {
    // Real probe against plain files: connecting to them fails.
    expect(await isAnotherInstancePlaying(directory, 111)).toBe(false);
  });
});

describe("player queue reducers", () => {
  const base = playerReducer(
    {
      queue: [],
      queuePosition: 0,
      currentTrack: null,
      isPlaying: false,
      shuffle: false,
      repeat: "off",
      playRequestId: 0,
      explicitQueueLength: 0,
      playbackOrder: null,
    },
    { category: "SET_QUEUE", queue: [track("a"), track("b"), track("c")] },
  );

  test("CLEAR_UPCOMING keeps the playing track and keeps it playing", () => {
    const playing = {
      ...base,
      currentTrack: base.queue[1],
      queuePosition: 1,
      isPlaying: true,
      playRequestId: 7,
    };
    const cleared = playerReducer(playing, { category: "CLEAR_UPCOMING" });
    expect(cleared.queue.map(item => item.videoId)).toEqual(["b"]);
    expect(cleared.queuePosition).toBe(0);
    expect(cleared.currentTrack.videoId).toBe("b");
    expect(cleared.isPlaying).toBe(true);
    // Same play request: the track is not restarted.
    expect(cleared.playRequestId).toBe(7);
  });

  test("CLEAR_UPCOMING empties the queue when nothing is loaded", () => {
    const cleared = playerReducer(base, { category: "CLEAR_UPCOMING" });
    expect(cleared.queue).toEqual([]);
    expect(cleared.explicitQueueLength).toBe(0);
  });

  test("restoring a saved track with no saved queue puts it in the queue", () => {
    const restored = playerReducer(base, {
      category: "RESTORE_STATE",
      currentTrack: track("z"),
      queue: [],
      queuePosition: 0,
      progress: 0,
      volume: 70,
      shuffle: false,
      repeat: "off",
      explicitQueueLength: 120,
    });
    expect(restored.queue.map(item => item.videoId)).toEqual(["z"]);
    expect(restored.explicitQueueLength).toBe(1);
    expect(restored.isPlaying).toBe(false);
  });

  test("restoring a saved queue leaves it as it was", () => {
    const restored = playerReducer(base, {
      category: "RESTORE_STATE",
      currentTrack: track("b"),
      queue: [track("a"), track("b")],
      queuePosition: 1,
      progress: 0,
      volume: 70,
      shuffle: false,
      repeat: "off",
      startPlayback: true,
    });
    expect(restored.queue.map(item => item.videoId)).toEqual(["a", "b"]);
    expect(restored.queuePosition).toBe(1);
    expect(restored.isPlaying).toBe(true);
  });
});
