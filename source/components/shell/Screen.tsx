// Standard body of a view: a ruled heading, then whatever the view lists.
// Every screen inside the app shell is built from this.
import { Box } from "ink";
import type { ReactNode } from "react";

import { type Hint, useViewHints } from "../../contexts/hints.context.tsx";
import SectionHeader from "./SectionHeader.tsx";

type Props = {
  title: string;
  /** Short status after the title, e.g. "3/42" or "loading". */
  meta?: string;
  /** Keys for the hint bar, most useful first. */
  hints?: readonly Hint[];
  children?: ReactNode;
};

export default function Screen({ title, meta, hints, children }: Props) {
  useViewHints(hints);

  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <SectionHeader
        title={title}
        meta={meta}
      />
      {children}
    </Box>
  );
}
