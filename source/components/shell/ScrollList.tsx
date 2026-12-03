// A selectable list that fills whatever height its parent leaves it and
// scrolls so the selected row is always on screen. Every row is one line.
import { Box, type DOMElement, Text, useBoxMetrics } from "ink";
import { type ReactNode, useEffect, useRef } from "react";

import { useTheme } from "../../hooks/useTheme.ts";
import { getScrollWindowStart } from "../../utils/scroll-window.ts";

type Props<T> = {
  items: readonly T[];
  selectedIndex: number;
  /** Content of one row. It is clipped to a single line. */
  renderItem: (item: T, index: number, selected: boolean) => ReactNode;
  getKey?: (item: T, index: number) => string;
  /** Shown instead of the list when there are no items. */
  emptyText?: string;
  /** Reports how many rows fit, for page up / page down. */
  onVisibleRowsChange?: (rows: number) => void;
};

export default function ScrollList<T>({
  items,
  selectedIndex,
  renderItem,
  getKey,
  emptyText,
  onVisibleRowsChange,
}: Props<T>) {
  const { theme } = useTheme();
  const viewportRef = useRef<DOMElement>(null);
  const { height } = useBoxMetrics(viewportRef);
  const visibleRows = Math.max(1, height);

  useEffect(() => {
    onVisibleRowsChange?.(visibleRows);
  }, [onVisibleRowsChange, visibleRows]);

  const start = getScrollWindowStart(selectedIndex, items.length, visibleRows);
  const visibleItems = items.slice(start, start + visibleRows);

  return (
    <Box
      ref={viewportRef}
      flexDirection="column"
      flexGrow={1}
      minHeight={1}
      overflow="hidden"
    >
      {/* Absolutely positioned so the rows can't stretch the viewport. */}
      <Box
        position="absolute"
        width="100%"
        flexDirection="column"
      >
        {items.length === 0 && emptyText ? (
          <Text
            color={theme.colors.dim}
            wrap="truncate-end"
          >
            {emptyText}
          </Text>
        ) : null}
        {visibleItems.map((item, offset) => {
          const index = start + offset;
          return (
            <Box
              key={getKey ? getKey(item, index) : index}
              height={1}
              flexShrink={0}
              overflow="hidden"
            >
              {renderItem(item, index, index === selectedIndex)}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
