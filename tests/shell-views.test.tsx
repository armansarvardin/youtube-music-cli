// The redesigned shell: the deck and hint bar frame every view, and lists
// scroll inside whatever height they are given.
import { afterEach, describe, expect, test } from "bun:test";

import { Box } from "ink";
import { render } from "ink-testing-library";
import type { ReactNode } from "react";

import BrowseView from "../source/components/browse/BrowseView.tsx";
import KeysView from "../source/components/keys/KeysView.tsx";
import QueueView from "../source/components/queue/QueueView.tsx";
import AppShell from "../source/components/shell/AppShell.tsx";
import { APP_TITLE } from "../source/components/shell/Deck.tsx";
import { getHints } from "../source/components/shell/HintBar.tsx";
import { ThemeProvider } from "../source/contexts/theme.context.tsx";
import {
  KeyboardManager,
  resetKeyboardRegistryForTests,
} from "../source/hooks/useKeyboard.ts";
import { KeyboardBlockProvider } from "../source/hooks/useKeyboardBlocker.tsx";
import { FavoritesProvider } from "../source/stores/favorites.store.tsx";
import { NavigationProvider } from "../source/stores/navigation.store.tsx";
import { PlayerProvider } from "../source/stores/player.store.tsx";
import { VIEW } from "../source/utils/constants.ts";

const KEY_DOWN = "\u001B[B";
const KEY_END = "\u001B[F";
const KEY_HOME = "\u001B[H";

function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <PlayerProvider skipMediaRestore>
        <FavoritesProvider>
          <NavigationProvider>
            <KeyboardBlockProvider>
              <KeyboardManager />
              {children}
            </KeyboardBlockProvider>
          </NavigationProvider>
        </FavoritesProvider>
      </PlayerProvider>
    </ThemeProvider>
  );
}

function Fixed({ height, children }: { height: number; children: ReactNode }) {
  return (
    <Providers>
      <Box
        flexDirection="column"
        height={height}
      >
        {children}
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

afterEach(() => {
  resetKeyboardRegistryForTests();
});

describe("app shell", () => {
  test("frames the view with the deck and the key hints", async () => {
    const { lastFrame, unmount } = render(
      <Providers>
        <AppShell view={VIEW.HOME}>
          <BrowseView />
        </AppShell>
      </Providers>,
    );

    const frame = await waitForFrame(lastFrame, "Browse ──");
    const lines = frame.split("\n");
    expect(lines.some(line => line.includes(APP_TITLE))).toBe(true);
    expect(frame).toContain("[Browse]");
    expect(frame).toContain("Nothing playing");
    expect(frame).toContain("Stopped");
    // The hint bar is the last line of the frame.
    expect(lines.at(-1)).toContain("Space");
    expect(lines.at(-1)).toContain("Keys");
    unmount();
  });

  test("hints lead with the current view's keys", () => {
    expect(getHints(VIEW.PLAYER)[0]).toEqual(["Enter", "Play"]);
    expect(getHints(VIEW.SETTINGS)[0]).toEqual(["Enter", "Change"]);
    // Views without their own hints still get the global ones.
    expect(getHints(VIEW.LYRICS).some(([key]) => key === "?")).toBe(true);
  });

  test("a view's own hints replace the defaults and come first", () => {
    const hints = getHints(VIEW.PLAYER, [["c", "Clear the queue"]]);
    expect(hints[0]).toEqual(["c", "Clear the queue"]);
    expect(hints.some(([, label]) => label === "Remove")).toBe(false);
    expect(hints.some(([key]) => key === "Space")).toBe(true);
  });

  test("a global key the view reuses is shown once, with the view's meaning", () => {
    const hints = getHints(VIEW.GENRES, [["←→", "Section"]]);
    expect(hints.filter(([key]) => key === "←→")).toEqual([["←→", "Section"]]);
  });

  test("while a text field has the keyboard only the view's hints show", () => {
    const own = [
      ["Enter", "Save"],
      ["Esc", "Cancel"],
    ] as const;
    expect(getHints(VIEW.PLAYLISTS, own, true)).toEqual(own);
  });
});

describe("list views", () => {
  test("browse scrolls so the selected destination stays visible", async () => {
    const { lastFrame, stdin, unmount } = render(
      <Fixed height={8}>
        <BrowseView />
      </Fixed>,
    );

    const top = await waitForFrame(lastFrame, "[1/24]");
    expect(top.split("\n").length).toBeLessThanOrEqual(8);
    expect(top).toContain("> ⌕  Search");
    expect(top).not.toContain("Settings");

    stdin.write(KEY_DOWN);
    const second = await waitForFrame(lastFrame, "[2/24]");
    expect(second).toContain("> ▶  Queue");

    stdin.write(KEY_END);
    const bottom = await waitForFrame(lastFrame, "[24/24]");
    expect(bottom).toContain("> ?  Keys");
    expect(bottom).not.toContain("⌕  Search");
    expect(bottom.split("\n").length).toBeLessThanOrEqual(8);

    stdin.write(KEY_HOME);
    const back = await waitForFrame(lastFrame, "[1/24]");
    expect(back).toContain("> ⌕  Search");
    unmount();
  });

  test("the keys list covers playback and navigation", async () => {
    const { lastFrame, stdin, unmount } = render(
      <Fixed height={12}>
        <KeysView />
      </Fixed>,
    );

    const top = await waitForFrame(lastFrame, "Play / pause");
    expect(top).toContain("Space");
    expect(top).toContain("Seek 5 seconds");

    stdin.write(KEY_END);
    const bottom = await waitForFrame(lastFrame, "Re-check the network");
    expect(bottom).not.toContain("Play / pause");
    unmount();
  });

  test("an empty queue says how to get started", async () => {
    const { lastFrame, unmount } = render(
      <Fixed height={6}>
        <QueueView />
      </Fixed>,
    );

    const frame = await waitForFrame(lastFrame, "Nothing queued");
    expect(frame).toContain("Queue ── [empty]");
    unmount();
  });
});
