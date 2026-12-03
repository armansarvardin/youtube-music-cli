// Restyled list screens: they share the shell look (ruled heading, one line
// per row, a scrolling list) and keep working at any height.
import { afterEach, describe, expect, spyOn, test } from "bun:test";

import { Box } from "ink";
import { render } from "ink-testing-library";
import type { ReactNode } from "react";

import ExploreLayout from "../source/components/layouts/ExploreLayout.tsx";
import HistoryLayout from "../source/components/layouts/HistoryLayout.tsx";
import { getFirstVisibleTab } from "../source/components/layouts/SectionTabs.tsx";
import TrendingLayout from "../source/components/layouts/TrendingLayout.tsx";
import { ThemeProvider } from "../source/contexts/theme.context.tsx";
import {
  KeyboardManager,
  resetKeyboardRegistryForTests,
} from "../source/hooks/useKeyboard.ts";
import { KeyboardBlockProvider } from "../source/hooks/useKeyboardBlocker.tsx";
import { getConfigService } from "../source/services/config/config.service.ts";
import { getMusicService } from "../source/services/youtube-music/api.ts";
import { FavoritesProvider } from "../source/stores/favorites.store.tsx";
import { HistoryProvider } from "../source/stores/history.store.tsx";
import { NavigationProvider } from "../source/stores/navigation.store.tsx";
import { PlayerProvider } from "../source/stores/player.store.tsx";
import type { Track } from "../source/types/youtube-music.types.ts";

const KEY_DOWN = "\u001B[B";
const KEY_END = "\u001B[F";
const KEY_RIGHT = "\u001B[C";
const KEY_TAB = "\t";

function makeTracks(count: number, prefix: string): Track[] {
  return Array.from({ length: count }, (_, index) => ({
    videoId: `${prefix}-${index + 1}`,
    title: `${prefix} song ${index + 1}`,
    artists: [{ artistId: `artist-${index + 1}`, name: `Artist ${index + 1}` }],
    duration: 180 + index,
  }));
}

function Fixed({ height, children }: { height: number; children: ReactNode }) {
  return (
    <ThemeProvider>
      <PlayerProvider skipMediaRestore>
        <FavoritesProvider>
          <HistoryProvider>
            <NavigationProvider>
              <KeyboardBlockProvider>
                <KeyboardManager />
                <Box
                  flexDirection="column"
                  height={height}
                >
                  {children}
                </Box>
              </KeyboardBlockProvider>
            </NavigationProvider>
          </HistoryProvider>
        </FavoritesProvider>
      </PlayerProvider>
    </ThemeProvider>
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

let restore: Array<() => void> = [];

afterEach(() => {
  for (const undo of restore) {
    undo();
  }
  restore = [];
  resetKeyboardRegistryForTests();
});

describe("section tabs", () => {
  const titles = ["Albums", "Singles", "Videos", "Charts"];

  test("start at the first tab while the active one fits", () => {
    expect(getFirstVisibleTab(titles, 0, 80)).toBe(0);
    expect(getFirstVisibleTab(titles, 3, 80)).toBe(0);
  });

  test("start further along when the active tab would be cut off", () => {
    // 2 lead + "[Albums]" 8 + " Singles " 10 + " Videos " 9 = 29 columns.
    expect(getFirstVisibleTab(titles, 2, 29)).toBe(0);
    expect(getFirstVisibleTab(titles, 2, 28)).toBe(1);
    expect(getFirstVisibleTab(titles, 3, 20)).toBe(2);
  });

  test("always show the active tab, however narrow the view", () => {
    for (let columns = 1; columns <= 40; columns++) {
      for (let active = 0; active < titles.length; active++) {
        const first = getFirstVisibleTab(titles, active, columns);
        expect(first).toBeGreaterThanOrEqual(0);
        expect(first).toBeLessThanOrEqual(active);
      }
    }
    expect(getFirstVisibleTab([], 0, 80)).toBe(0);
  });
});

describe("track screens", () => {
  test("trending lists ranked tracks and scrolls with the selection", async () => {
    const config = getConfigService();
    const showNetworkStatus = config.get("showNetworkStatus");
    config.set("showNetworkStatus", false);
    restore.push(() => config.set("showNetworkStatus", showNetworkStatus));
    const spy = spyOn(getMusicService(), "getTrending").mockResolvedValue(
      makeTracks(30, "Trend"),
    );
    restore.push(() => spy.mockRestore());

    const { lastFrame, stdin, unmount } = render(
      <Fixed height={8}>
        <TrendingLayout />
      </Fixed>,
    );

    const top = await waitForFrame(lastFrame, "[1/30]");
    expect(top).toContain("── Trending ──");
    expect(top).toContain(">   1. Artist 1 - Trend song 1");
    expect(top).toContain("3:00");
    expect(top.split("\n").length).toBeLessThanOrEqual(8);

    stdin.write(KEY_DOWN);
    const second = await waitForFrame(lastFrame, "[2/30]");
    expect(second).toContain(">   2. Artist 2 - Trend song 2");

    stdin.write(KEY_END);
    const bottom = await waitForFrame(lastFrame, "[30/30]");
    expect(bottom).toContain(">  30. Artist 30 - Trend song 30");
    expect(bottom).not.toContain("Trend song 1 ");
    expect(bottom.split("\n").length).toBeLessThanOrEqual(8);
    unmount();
  });

  test("trending says so when there is nothing to list", async () => {
    const spy = spyOn(getMusicService(), "getTrending").mockResolvedValue([]);
    restore.push(() => spy.mockRestore());

    const { lastFrame, unmount } = render(
      <Fixed height={8}>
        <TrendingLayout />
      </Fixed>,
    );

    const frame = await waitForFrame(lastFrame, "No trending tracks found.");
    expect(frame).toContain("[empty");
    unmount();
  });

  test("explore switches sections with the arrows and restarts the list", async () => {
    const spy = spyOn(
      getMusicService(),
      "getExploreSections",
    ).mockResolvedValue([
      { title: "Fresh albums", tracks: makeTracks(12, "Album") },
      { title: "Fresh videos", tracks: makeTracks(5, "Video") },
    ]);
    restore.push(() => spy.mockRestore());

    const { lastFrame, stdin, unmount } = render(
      <Fixed height={8}>
        <ExploreLayout />
      </Fixed>,
    );

    const first = await waitForFrame(lastFrame, "[1/12]");
    expect(first).toContain("[Fresh albums]");
    expect(first).toContain(">   1. Artist 1 - Album song 1");

    stdin.write(KEY_DOWN);
    await waitForFrame(lastFrame, "[2/12]");

    stdin.write(KEY_RIGHT);
    const second = await waitForFrame(lastFrame, "[1/5]");
    expect(second).toContain("[Fresh videos]");
    expect(second).toContain(">  1. Artist 1 - Video song 1");
    expect(second.split("\n").length).toBeLessThanOrEqual(8);
    unmount();
  });

  test("history opens on recent plays and Tab shows the queue", async () => {
    const { lastFrame, stdin, unmount } = render(
      <Fixed height={8}>
        <HistoryLayout />
      </Fixed>,
    );

    const history = await waitForFrame(lastFrame, "── History ──");
    expect(history).toContain("[Recently played (");
    expect(history).not.toContain("[Queue (");

    stdin.write(KEY_TAB);
    const queue = await waitForFrame(lastFrame, "[Queue (0)]");
    expect(queue).toContain("The queue is empty.");
    unmount();
  });
});
