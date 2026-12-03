import { useWindowSize } from "ink";

import { useViewport } from "../contexts/viewport.context.tsx";

// Views written before the app shell size their lists as "terminal rows minus
// the old frame" (a border plus a four-line shortcuts bar) and their text as
// "terminal columns minus the border and padding". Inside the shell they are
// handed the size that makes that arithmetic land on the real view area.
const LEGACY_FRAME_ROWS = 6;
const LEGACY_FRAME_COLUMNS = 4;

export function useTerminalSize(): { columns: number; rows: number } {
  const { columns, rows } = useWindowSize();
  const viewport = useViewport();

  if (viewport) {
    return {
      columns: viewport.columns + LEGACY_FRAME_COLUMNS,
      rows: viewport.rows + LEGACY_FRAME_ROWS,
    };
  }

  return { columns, rows };
}
