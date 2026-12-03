// Settings has more rows than most terminals have lines. The list must stay
// inside the height it is given and scroll so the selected row is on screen.
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";

import { Box } from "ink";
import { render } from "ink-testing-library";
import type { ReactNode } from "react";

import Settings, {
  resetSettingsSelectionForTests,
} from "../source/components/settings/Settings.tsx";
import { ThemeProvider } from "../source/contexts/theme.context.tsx";
import {
  KeyboardManager,
  resetKeyboardRegistryForTests,
} from "../source/hooks/useKeyboard.ts";
import { KeyboardBlockProvider } from "../source/hooks/useKeyboardBlocker.tsx";
import { getLLMService } from "../source/services/llm/llm.service.ts";
import { NavigationProvider } from "../source/stores/navigation.store.tsx";
import { PlayerProvider } from "../source/stores/player.store.tsx";

const VIEW_HEIGHT = 24;
const FIRST_SETTING = "Account →";
const LAST_SETTING = "Play On Launch";
const TOTAL = 36;
const KEY_DOWN = "\u001B[B";
const KEY_UP = "\u001B[A";
const KEY_END = "\u001B[F";
const KEY_HOME = "\u001B[H";
const KEY_PAGE_DOWN = "\u001B[6~";

function Screen({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <PlayerProvider skipMediaRestore>
        <NavigationProvider>
          <KeyboardBlockProvider>
            <KeyboardManager />
            <Box
              flexDirection="column"
              height={VIEW_HEIGHT}
            >
              {children}
            </Box>
          </KeyboardBlockProvider>
        </NavigationProvider>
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

describe("Settings scrolling", () => {
  let fetchModels: ReturnType<typeof spyOn>;

  beforeEach(() => {
    // Settings refreshes the model list on mount; keep the test offline.
    fetchModels = spyOn(
      getLLMService(),
      "fetchAvailableModels",
    ).mockResolvedValue([]);
  });

  afterEach(() => {
    fetchModels.mockRestore();
    resetKeyboardRegistryForTests();
    resetSettingsSelectionForTests();
  });

  test("clips the list to the available height", async () => {
    const { lastFrame, unmount } = render(
      <Screen>
        <Settings />
      </Screen>,
    );

    const frame = await waitForFrame(lastFrame, `1/${TOTAL}`);
    expect(frame.split("\n").length).toBeLessThanOrEqual(VIEW_HEIGHT);
    expect(frame).toContain(FIRST_SETTING);
    expect(frame).not.toContain(LAST_SETTING);
    unmount();
  });

  test("scrolls to keep the selected setting visible", async () => {
    const { lastFrame, stdin, unmount } = render(
      <Screen>
        <Settings />
      </Screen>,
    );
    await waitForFrame(lastFrame, `1/${TOTAL}`);

    for (let position = 2; position <= TOTAL; position++) {
      stdin.write(KEY_DOWN);
      await waitForFrame(lastFrame, `${position}/${TOTAL}`);
    }

    const bottom = await waitForFrame(lastFrame, LAST_SETTING);
    expect(bottom).toContain(`${TOTAL}/${TOTAL}`);
    expect(bottom).toContain(LAST_SETTING);
    expect(bottom).not.toContain(FIRST_SETTING);
    expect(bottom.split("\n").length).toBeLessThanOrEqual(VIEW_HEIGHT);

    for (let position = TOTAL - 1; position >= 1; position--) {
      stdin.write(KEY_UP);
      await waitForFrame(lastFrame, `${position}/${TOTAL}`);
    }

    const top = await waitForFrame(lastFrame, FIRST_SETTING);
    expect(top).toContain(`[1/${TOTAL}]`);
    expect(top).toContain(FIRST_SETTING);
    expect(top).not.toContain(LAST_SETTING);
    unmount();
  });
  test("Home, End and Page Down jump through the list", async () => {
    const { lastFrame, stdin, unmount } = render(
      <Screen>
        <Settings />
      </Screen>,
    );
    await waitForFrame(lastFrame, `[1/${TOTAL}]`);

    stdin.write(KEY_END);
    const bottom = await waitForFrame(lastFrame, `[${TOTAL}/${TOTAL}]`);
    expect(bottom).toContain(`> ${LAST_SETTING}`);

    stdin.write(KEY_HOME);
    const top = await waitForFrame(lastFrame, `[1/${TOTAL}]`);
    expect(top).toContain(`> ${FIRST_SETTING}`);

    // A page is as many rows as the list shows: the view is VIEW_HEIGHT
    // lines with one taken by the heading.
    stdin.write(KEY_PAGE_DOWN);
    const paged = await waitForFrame(lastFrame, `[${VIEW_HEIGHT}/${TOTAL}]`);
    expect(paged).toContain(`[${VIEW_HEIGHT}/${TOTAL}]`);
    unmount();
  });
});
