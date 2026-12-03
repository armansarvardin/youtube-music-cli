// The restyled search results, library and lyrics screens: rows line up with
// the rest of the app and long content scrolls inside the view area.
import { afterEach, describe, expect, test } from "bun:test";

import { Box } from "ink";
import { render } from "ink-testing-library";
import { type ReactNode, useEffect } from "react";

import AccountLibraryLayout from "../source/components/layouts/AccountLibraryLayout.tsx";
import LyricsLayout from "../source/components/layouts/LyricsLayout.tsx";
import ResultRow, {
  describeResult,
} from "../source/components/search/ResultRow.tsx";
import { ThemeProvider } from "../source/contexts/theme.context.tsx";
import { ViewportProvider } from "../source/contexts/viewport.context.tsx";
import {
  KeyboardManager,
  resetKeyboardRegistryForTests,
} from "../source/hooks/useKeyboard.ts";
import { KeyboardBlockProvider } from "../source/hooks/useKeyboardBlocker.tsx";
import { getAuthService } from "../source/services/auth/auth.service.ts";
import {
  getLyricsService,
  type Lyrics,
} from "../source/services/lyrics/lyrics.service.ts";
import { getMusicService } from "../source/services/youtube-music/api.ts";
import { NavigationProvider } from "../source/stores/navigation.store.tsx";
import {
  PlayerProvider,
  usePlayer as usePlayerStore,
} from "../source/stores/player.store.tsx";
import type {
  SearchResult,
  Track,
} from "../source/types/youtube-music.types.ts";

const KEY_DOWN = "\u001B[B";
const KEY_ESCAPE = "\u001B";
const KEY_TAB = "\t";
const KEY_END = "\u001B[F";
const KEY_HOME = "\u001B[H";

const TRACK: Track = {
  videoId: "lyrics-test-track",
  title: "Test Song",
  artists: [{ artistId: "a1", name: "Test Artist" }],
  duration: 200,
};

/** Puts a paused track at the given position into the player. */
function LoadTrack({ progress }: { progress: number }) {
  const { dispatch } = usePlayerStore();
  useEffect(() => {
    dispatch({
      category: "RESTORE_STATE",
      currentTrack: TRACK,
      queue: [TRACK],
      queuePosition: 0,
      progress,
      volume: 70,
      shuffle: false,
      repeat: "off",
    });
    dispatch({ category: "UPDATE_PROGRESS", progress });
  }, [dispatch, progress]);
  return null;
}

function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <PlayerProvider skipMediaRestore>
        <NavigationProvider>
          <KeyboardBlockProvider>
            <KeyboardManager />
            {children}
          </KeyboardBlockProvider>
        </NavigationProvider>
      </PlayerProvider>
    </ThemeProvider>
  );
}

function LyricsScreen({ rows, progress }: { rows: number; progress: number }) {
  return (
    <Providers>
      <LoadTrack progress={progress} />
      <Box
        flexDirection="column"
        height={rows}
      >
        <ViewportProvider value={{ columns: 60, rows }}>
          <LyricsLayout />
        </ViewportProvider>
      </Box>
    </Providers>
  );
}

async function waitForFrame(
  lastFrame: () => string | undefined,
  text: string,
): Promise<string> {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const frame = lastFrame() ?? "";
    if (frame.includes(text)) {
      return frame;
    }
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  return lastFrame() ?? "";
}

const lyricsService = getLyricsService();
const realGetLyrics = lyricsService.getLyrics.bind(lyricsService);

function stubLyrics(lyrics: Lyrics | null): void {
  lyricsService.getLyrics = async () => lyrics;
}

const authService = getAuthService();
const realGetStatus = authService.getStatus.bind(authService);
const musicService = getMusicService();
const realGetAccountLibrary = musicService.getAccountLibrary.bind(musicService);
const realGetPlaylist = musicService.getPlaylist.bind(musicService);

/** Lets effects that bind keys run after the frame that shows them. */
const settle = () => new Promise(resolve => setTimeout(resolve, 50));

afterEach(() => {
  lyricsService.getLyrics = realGetLyrics;
  authService.getStatus = realGetStatus;
  musicService.getAccountLibrary = realGetAccountLibrary;
  musicService.getPlaylist = realGetPlaylist;
  resetKeyboardRegistryForTests();
});

describe("search result rows", () => {
  const song: SearchResult = { type: "song", data: TRACK };
  const album: SearchResult = {
    type: "album",
    data: {
      albumId: "al1",
      name: "Test Album",
      artists: [{ artistId: "a1", name: "Test Artist" }],
    },
  };

  test("describe albums, artists and playlists", () => {
    expect(describeResult(album)).toEqual({
      label: "Test Album",
      detail: "Test Artist",
    });
    expect(
      describeResult({
        type: "artist",
        data: { artistId: "a1", name: "Test Artist" },
      }),
    ).toEqual({ label: "Test Artist" });
    expect(
      describeResult({
        type: "playlist",
        data: { playlistId: "p1", name: "Mix", tracks: [TRACK, TRACK] },
      }),
    ).toEqual({ label: "Mix", detail: "2 tracks" });
  });

  test("line names up with song titles and show the kind", () => {
    const { lastFrame, unmount } = render(
      <ThemeProvider>
        <Box
          flexDirection="column"
          width={60}
        >
          <ResultRow
            result={song}
            selected
          />
          <ResultRow
            result={album}
            selected={false}
          />
        </Box>
      </ThemeProvider>,
    );

    const [songLine = "", albumLine = ""] = (lastFrame() ?? "").split("\n");
    expect(songLine.startsWith(">")).toBe(true);
    expect(songLine).toContain("Test Artist - Test Song");
    expect(songLine.trimEnd().endsWith("3:20")).toBe(true);
    expect(albumLine.indexOf("Test Album")).toBe(
      songLine.indexOf("Test Artist - Test Song"),
    );
    expect(albumLine).toContain("Test Album · Test Artist");
    expect(albumLine.trimEnd().endsWith("Album")).toBe(true);
    unmount();
  });
});

describe("lyrics view", () => {
  test("keeps the line being sung in the middle of the view", async () => {
    stubLyrics({
      synced: Array.from({ length: 40 }, (_, index) => ({
        time: index * 5,
        text: `line ${index + 1}`,
      })),
      plain: null,
    });

    // 9 rows: the heading and 8 lyric lines. At 100s line 21 is sung.
    const { lastFrame, unmount } = render(
      <LyricsScreen
        rows={9}
        progress={100}
      />,
    );

    const frame = await waitForFrame(lastFrame, "[21/40]");
    const lines = frame.split("\n");
    expect(lines.length).toBeLessThanOrEqual(9);
    expect(lines[0]).toContain("── Lyrics ──");
    const current = lines.findIndex(line => line.includes("line 21"));
    expect(lines[current]?.trimStart().startsWith("▶")).toBe(true);
    // Four lines above it, three below.
    expect(lines[1]).toContain("line 17");
    expect(lines.at(-1)).toContain("line 24");
    unmount();
  });

  test("scrolls plain lyrics that do not fit", async () => {
    stubLyrics({
      synced: null,
      plain: Array.from({ length: 30 }, (_, i) => `plain ${i + 1}`).join("\n"),
    });

    const { lastFrame, stdin, unmount } = render(
      <LyricsScreen
        rows={9}
        progress={0}
      />,
    );

    const top = await waitForFrame(lastFrame, "plain · 8/30");
    expect(top).toContain("plain 1\n");
    expect(top).toContain("plain 8");
    expect(top).not.toContain("plain 9");

    await settle();
    stdin.write(KEY_DOWN);
    const moved = await waitForFrame(lastFrame, "plain · 9/30");
    expect(moved).toContain("plain 9");
    expect(moved).not.toContain("plain 1\n");

    stdin.write(KEY_END);
    const bottom = await waitForFrame(lastFrame, "plain · 30/30");
    expect(bottom).toContain("plain 30");
    expect(bottom).toContain("plain 23");
    expect(bottom.split("\n").length).toBeLessThanOrEqual(9);

    stdin.write(KEY_HOME);
    const back = await waitForFrame(lastFrame, "plain · 8/30");
    expect(back).toContain("plain 1\n");
    unmount();
  });

  test("looks lyrics up with the track's own length, not the player's", async () => {
    // Right after a track change the player still reports the previous
    // track's duration; a lookup with it finds nothing.
    const requested: Array<number | undefined> = [];
    lyricsService.getLyrics = async (_title, _artist, duration) => {
      requested.push(duration);
      return null;
    };

    function StaleDuration() {
      const { dispatch } = usePlayerStore();
      useEffect(() => {
        dispatch({ category: "SET_DURATION", duration: 369 });
      }, [dispatch]);
      return null;
    }

    const { lastFrame, unmount } = render(
      <Providers>
        <StaleDuration />
        <LoadTrack progress={0} />
        <Box
          flexDirection="column"
          height={9}
        >
          <ViewportProvider value={{ columns: 60, rows: 9 }}>
            <LyricsLayout />
          </ViewportProvider>
        </Box>
      </Providers>,
    );

    await waitForFrame(lastFrame, "No lyrics found");
    await settle();
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.every(duration => duration === TRACK.duration)).toBe(true);
    unmount();
  });

  test("says so when the track has no lyrics", async () => {
    stubLyrics(null);

    const { lastFrame, unmount } = render(
      <LyricsScreen
        rows={9}
        progress={0}
      />,
    );

    const frame = await waitForFrame(lastFrame, "No lyrics found");
    expect(frame).toContain("No lyrics found for this track.");
    unmount();
  });
});

describe("library view", () => {
  const liked: Track[] = Array.from({ length: 30 }, (_, index) => ({
    videoId: `liked-${index + 1}`,
    title: `Liked ${index + 1}`,
    artists: [{ artistId: "a1", name: "Someone" }],
    duration: 180,
  }));
  const playlistTracks: Track[] = Array.from({ length: 12 }, (_, index) => ({
    videoId: `pl-${index + 1}`,
    title: `Road Song ${index + 1}`,
    artists: [{ artistId: "a2", name: "Driver" }],
  }));

  function LibraryScreen({ rows }: { rows: number }) {
    return (
      <Providers>
        <Box
          flexDirection="column"
          height={rows}
          width={70}
        >
          <AccountLibraryLayout />
        </Box>
      </Providers>
    );
  }

  test("asks for a sign-in when signed out", async () => {
    authService.getStatus = () => ({ loggedIn: false, tokenValid: false });

    const { lastFrame, unmount } = render(<LibraryScreen rows={8} />);
    const frame = await waitForFrame(lastFrame, "[signed out]");
    expect(frame).toContain("── Library ──");
    expect(frame).toContain("Press Enter to sign in");
    unmount();
  });

  test("lists liked songs and playlists and opens a playlist", async () => {
    authService.getStatus = () => ({ loggedIn: true, tokenValid: true });
    musicService.getAccountLibrary = async () => ({
      likedSongs: liked,
      playlists: [
        { playlistId: "p1", name: "Road Trip", trackCount: 12 },
        { playlistId: "p2", name: "Focus" },
      ],
    });
    musicService.getPlaylist = async () => ({
      playlistId: "p1",
      name: "Road Trip",
      tracks: playlistTracks,
    });

    const { lastFrame, stdin, unmount } = render(<LibraryScreen rows={8} />);

    const top = await waitForFrame(lastFrame, "[1/30]");
    expect(top).toContain("[Liked Songs 30] Playlists 2");
    expect(top).toContain(">  Someone - Liked 1");
    expect(top.split("\n").length).toBeLessThanOrEqual(8);

    await settle();
    stdin.write(KEY_END);
    const bottom = await waitForFrame(lastFrame, "[30/30]");
    expect(bottom).toContain(">  Someone - Liked 30");
    expect(bottom).not.toContain("Liked 1 ");
    expect(bottom.split("\n").length).toBeLessThanOrEqual(8);

    // w queues the selected song and says so.
    stdin.write("w");
    const queued = await waitForFrame(lastFrame, "Queued Liked 30");
    expect(queued).toContain("Queued Liked 30");

    stdin.write(KEY_TAB);
    const playlists = await waitForFrame(lastFrame, "[1/2]");
    expect(playlists).toContain("Liked Songs 30 [Playlists 2]");
    expect(playlists).toContain("> Road Trip");
    expect(playlists).toContain("12 tracks");

    stdin.write("t");
    const tracks = await waitForFrame(lastFrame, "[1/12]");
    expect(tracks).toContain("Playlist Road Trip");
    expect(tracks).toContain("Driver - Road Song 1");

    await settle();
    stdin.write(KEY_DOWN);
    const second = await waitForFrame(lastFrame, "[2/12]");
    expect(second).toMatch(/>\s+2\. Driver - Road Song 2/);

    // Esc closes the playlist and returns to the list of playlists.
    stdin.write(KEY_ESCAPE);
    const closed = await waitForFrame(lastFrame, "[1/2]");
    expect(closed).toContain("> Road Trip");
    unmount();
  });
});
