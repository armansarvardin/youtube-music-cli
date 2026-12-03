/**
 * Index of the first visible item in a fixed-size list window that follows the
 * selection: the selected item is kept centered, and the window is clamped so
 * it never scrolls past either end of the list.
 */
export function getScrollWindowStart(
  selectedIndex: number,
  itemCount: number,
  maxVisible: number,
): number {
  const lastStart = Math.max(0, itemCount - maxVisible);
  const centered = selectedIndex - Math.floor(maxVisible / 2);
  return Math.max(0, Math.min(centered, lastStart));
}
