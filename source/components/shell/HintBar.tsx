// One-line key hints along the bottom: the current view's keys first, then
// the keys that work everywhere.
import { Box, Text } from "ink";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useIsKeyboardBlocked } from "../../hooks/useKeyboardBlocker.tsx";
import { useTheme } from "../../hooks/useTheme.ts";
import { VIEW } from "../../utils/constants.ts";

export type { Hint } from "../../contexts/hints.context.tsx";

// Most useful first: the bar is cut off on narrow terminals.
const GLOBAL_HINTS: readonly Hint[] = [
  ["Space", "Pause"],
  ["/", "Search"],
  ["?", "Keys"],
  ["q", "Back"],
  ["←→", "Seek"],
  ["n b", "Skip"],
  ["+ -", "Volume"],
  ["1-5", "Screens"],
];

const VIEW_HINTS: Record<string, readonly Hint[]> = {
  [VIEW.PLAYER]: [
    ["Enter", "Play"],
    ["d", "Remove"],
    ["c", "Clear"],
  ],
  [VIEW.HOME]: [["Enter", "Open"]],
  [VIEW.SETTINGS]: [["Enter", "Change"]],
  [VIEW.HELP]: [["↑↓", "Scroll"]],
};

/**
 * Hints for the bar: what the view on screen asked for (or the defaults for
 * that view), then the keys that work everywhere.
 */
export function getHints(
  view: string,
  viewHints?: readonly Hint[] | null,
  typing = false,
): readonly Hint[] {
  const own = viewHints ?? VIEW_HINTS[view] ?? [];
  // While a text field has the keyboard the global keys type text.
  if (typing) {
    return own;
  }
  // A view that uses a global key for something else (←→ for tabs) shows
  // its own meaning only.
  const taken = new Set(own.map(([key]) => key));
  return [...own, ...GLOBAL_HINTS.filter(([key]) => !taken.has(key))];
}

type Props = {
  view: string;
  /** Hints the current view registered with useViewHints. */
  viewHints?: readonly Hint[] | null;
};

export default function HintBar({ view, viewHints }: Props) {
  const { theme } = useTheme();
  const typing = useIsKeyboardBlocked();

  return (
    <Box
      height={1}
      flexShrink={0}
      overflow="hidden"
    >
      <Text wrap="truncate-end">
        {getHints(view, viewHints, typing).map(([key, label], index) => (
          <Text key={`${key}-${label}`}>
            {index > 0 ? "   " : ""}
            <Text
              bold
              color={theme.colors.text}
            >
              {key}
            </Text>
            <Text color={theme.colors.dim}> {label}</Text>
          </Text>
        ))}
      </Text>
    </Box>
  );
}
