// Keyboard navigation shared by every list in the redesigned views: arrows or
// j/k move one row, PageUp/PageDown move a screenful, Home/End jump to the
// ends. The mouse wheel arrives as arrow keys on the alternate screen, so it
// scrolls lists too.
import { useCallback, useEffect, useRef, useState } from "react";

import { resolveKeybinding } from "../utils/keybinding-resolver.ts";
import { useKeyBinding } from "./useKeyboard.ts";

const DEFAULT_PAGE_ROWS = 10;

type Options = {
  /** Called when Enter is pressed on a row. */
  onSelect?: (index: number) => void;
  /** Set to false to release the keys (e.g. while a text field has focus). */
  enabled?: boolean;
  initialIndex?: number;
};

export function useListNavigation(itemCount: number, options: Options = {}) {
  const { onSelect, enabled = true, initialIndex = 0 } = options;
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const pageRows = useRef(DEFAULT_PAGE_ROWS);
  const lastIndex = Math.max(0, itemCount - 1);

  // Keep the selection valid when the list shrinks.
  useEffect(() => {
    setSelectedIndex(index => Math.min(index, lastIndex));
  }, [lastIndex]);

  const move = useCallback(
    (delta: number) => {
      setSelectedIndex(index =>
        Math.max(0, Math.min(lastIndex, index + delta)),
      );
    },
    [lastIndex],
  );

  const setPageRows = useCallback((rows: number) => {
    pageRows.current = Math.max(1, rows);
  }, []);

  useKeyBinding(enabled ? resolveKeybinding("UP") : [], () => move(-1));
  useKeyBinding(enabled ? resolveKeybinding("DOWN") : [], () => move(1));
  useKeyBinding(enabled ? ["pageup"] : [], () => move(-pageRows.current));
  useKeyBinding(enabled ? ["pagedown"] : [], () => move(pageRows.current));
  useKeyBinding(enabled ? ["home"] : [], () => setSelectedIndex(0));
  useKeyBinding(enabled ? ["end"] : [], () => setSelectedIndex(lastIndex));
  useKeyBinding(enabled && onSelect ? resolveKeybinding("SELECT") : [], () => {
    if (itemCount > 0) {
      onSelect?.(Math.min(selectedIndex, lastIndex));
    }
  });

  return {
    selectedIndex: Math.min(selectedIndex, lastIndex),
    setSelectedIndex,
    setPageRows,
  };
}
