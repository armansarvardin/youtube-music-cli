// One-line key hints along the bottom: the current view's keys first, then
// the keys that work everywhere.
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";
import { VIEW } from "../../utils/constants.ts";

export type Hint = readonly [key: string, label: string];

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
  [VIEW.SEARCH]: [
    ["Enter", "Find/Play"],
    ["Tab", "Type"],
  ],
};

export function getHints(view: string): readonly Hint[] {
  return [...(VIEW_HINTS[view] ?? []), ...GLOBAL_HINTS];
}

export default function HintBar({ view }: { view: string }) {
  const { theme } = useTheme();

  return (
    <Box
      height={1}
      flexShrink={0}
      overflow="hidden"
    >
      <Text wrap="truncate-end">
        {getHints(view).map(([key, label], index) => (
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
