// "My music": a queue built from the listener's own tracks (favorites and
// listening history), used whenever there is nothing queued so the player
// never opens onto silence.
import { readdirSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import { join } from "node:path";

import type { HistoryEntry } from "../../types/history.types.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { formatError } from "../../utils/error.ts";
import { loadFavorites } from "../favorites/favorites.service.ts";
import { loadHistory } from "../history/history.service.ts";
import { logger } from "../logger/logger.service.ts";

export const MY_MUSIC_LIMIT = 100;

/** Where the mix came from: the listener's own tracks, or recommendations. */
export type MyMusicSource = "library" | "discovery";

type BuildOptions = {
  limit?: number;
  /** Injected in tests; defaults to Math.random. */
  random?: () => number;
};

/** The first artist, or something unique when the track names none. */
function artistKey(track: Track): string {
  return track.artists?.[0]?.name?.trim().toLowerCase() || `#${track.videoId}`;
}

/**
 * Favorites and everything in the listening history, once each, shuffled so
 * the mix differs every time, with the same artist kept from playing twice in
 * a row whenever the pool allows it.
 */
export function buildMyMusicTracks(
  favorites: readonly Track[],
  history: readonly HistoryEntry[],
  options: BuildOptions = {},
): Track[] {
  const limit = options.limit ?? MY_MUSIC_LIMIT;
  const random = options.random ?? Math.random;

  const pool: Track[] = [];
  const seen = new Set<string>();
  const add = (track: Track | undefined) => {
    if (!track?.videoId) {
      return;
    }
    // The same song often sits in the history under two video ids (the
    // album cut and the music video), so match on artist and title as well.
    const song = `${artistKey(track)}\u0000${track.title?.trim().toLowerCase() ?? ""}`;
    if (seen.has(track.videoId) || seen.has(song)) {
      return;
    }
    seen.add(track.videoId);
    seen.add(song);
    pool.push(track);
  };
  for (const track of favorites) add(track);
  for (const entry of history) add(entry.track);

  // Fisher-Yates shuffle.
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap]!, pool[index]!];
  }

  // Take tracks in shuffled order, skipping ahead whenever the next one is by
  // the artist that just played. An artist with more tracks left than every
  // other artist together has to go first, or its tracks pile up at the end.
  const remaining = new Map<string, number>();
  for (const track of pool) {
    const key = artistKey(track);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const mix: Track[] = [];
  let previous = "";
  while (pool.length > 0 && mix.length < limit) {
    let crowded = "";
    let crowdedCount = 0;
    for (const [key, count] of remaining) {
      if (count > crowdedCount) {
        crowded = key;
        crowdedCount = count;
      }
    }

    const mustPlayCrowded =
      crowded !== previous && crowdedCount > Math.ceil((pool.length - 1) / 2);
    let pick = pool.findIndex(track =>
      mustPlayCrowded
        ? artistKey(track) === crowded
        : artistKey(track) !== previous,
    );
    if (pick < 0) {
      pick = 0;
    }

    const [track] = pool.splice(pick, 1);
    previous = artistKey(track!);
    remaining.set(previous, (remaining.get(previous) ?? 1) - 1);
    mix.push(track!);
  }

  return mix;
}

/**
 * The listener's own mix from disk. Empty when they have no favorites or
 * listening history yet (the caller then falls back to recommendations).
 */
export async function loadMyMusic(
  options: BuildOptions = {},
): Promise<Track[]> {
  try {
    const [favorites, history] = await Promise.all([
      loadFavorites().catch(() => [] as Track[]),
      loadHistory().catch(() => [] as HistoryEntry[]),
    ]);
    const tracks = buildMyMusicTracks(favorites, history, options);
    logger.info("MyMusic", "Built mix from favorites and history", {
      favorites: favorites.length,
      history: history.length,
      tracks: tracks.length,
    });
    return tracks;
  } catch (error) {
    logger.error("MyMusic", "Failed to build mix", {
      error: formatError(error),
    });
    return [];
  }
}

const PLAYER_SOCKET = /^mpvsocket-(\d+)-/;
const SOCKET_PROBE_TIMEOUT_MS = 300;

function isSocketLive(path: string): Promise<boolean> {
  return new Promise(resolve => {
    const socket = net.createConnection(path);
    const finish = (live: boolean) => {
      socket.destroy();
      resolve(live);
    };
    socket.setTimeout(SOCKET_PROBE_TIMEOUT_MS, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

/**
 * True when another running instance of this app has a player going: one of
 * the mpv control sockets left in the temp directory by a different process
 * still answers. Starting music unasked next to it would play two things at
 * once, so the launch autoplay stays quiet in that case. Sockets left behind
 * by instances that have exited refuse the connection and do not count.
 */
export async function isAnotherInstancePlaying(
  directory: string = os.tmpdir(),
  ownPid: number = process.pid,
  probe: (path: string) => Promise<boolean> = isSocketLive,
): Promise<boolean> {
  if (process.platform === "win32") {
    return false;
  }

  let names: string[];
  try {
    names = readdirSync(directory);
  } catch {
    return false;
  }

  const candidates = names.filter(name => {
    const pid = Number(PLAYER_SOCKET.exec(name)?.[1]);
    return Number.isInteger(pid) && pid > 0 && pid !== ownPid;
  });
  const results = await Promise.all(
    candidates.map(name => probe(join(directory, name))),
  );
  return results.some(Boolean);
}
