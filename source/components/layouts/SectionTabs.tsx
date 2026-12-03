// One line of tabs above a list: "  [New albums]  Music videos   Charts".
// When the tabs are wider than the view, the line starts further along so
// the active tab is always on screen.
import { Box, Text } from "ink";

import { useViewport } from "../../contexts/viewport.context.tsx";
import { useTheme } from "../../hooks/useTheme.ts";

const DEFAULT_COLUMNS = 80;
/** The indent, or the "‹ " that replaces it when earlier tabs are hidden. */
const LEAD_WIDTH = 2;
/** Brackets (active) or spaces (inactive) around a title. */
const TAB_PADDING = 2;
const TAB_GAP = 1;

/**
 * Index of the first tab to draw so that the active one fits in `columns`,
 * keeping as many of the tabs before it as there is room for.
 */
export function getFirstVisibleTab(
  titles: readonly string[],
  activeIndex: number,
  columns: number,
): number {
  if (titles.length === 0) {
    return 0;
  }

  const active = Math.max(0, Math.min(activeIndex, titles.length - 1));
  const available = columns - LEAD_WIDTH;
  let first = active;
  let used = (titles[active]?.length ?? 0) + TAB_PADDING;

  while (first > 0) {
    const previous = (titles[first - 1]?.length ?? 0) + TAB_PADDING + TAB_GAP;
    if (used + previous > available) {
      break;
    }
    used += previous;
    first -= 1;
  }

  return first;
}

type Props = {
  titles: readonly string[];
  activeIndex: number;
};

export default function SectionTabs({ titles, activeIndex }: Props) {
  const { theme } = useTheme();
  const columns = useViewport()?.columns ?? DEFAULT_COLUMNS;
  const first = getFirstVisibleTab(titles, activeIndex, columns);

  return (
    <Box
      flexShrink={0}
      height={1}
      overflow="hidden"
    >
      <Text wrap="truncate-end">
        <Text color={theme.colors.dim}>{first > 0 ? "‹ " : "  "}</Text>
        {titles.slice(first).map((title, offset) => {
          const index = first + offset;
          const active = index === activeIndex;
          return (
            <Text
              // Section titles can repeat, so the position is part of the key.
              key={`${index}-${title}`}
              bold={active}
              color={active ? theme.colors.accent : theme.colors.dim}
            >
              {offset > 0 ? " " : ""}
              {active ? `[${title}]` : ` ${title} `}
            </Text>
          );
        })}
      </Text>
    </Box>
  );
}
