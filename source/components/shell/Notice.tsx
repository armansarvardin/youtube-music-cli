// A one-line message inside a view: loading, nothing here, something failed.
import { Box, Text } from "ink";
import type { ReactNode } from "react";

import { useTheme } from "../../hooks/useTheme.ts";

type Props = {
  kind?: "info" | "error" | "success" | "warning";
  children: ReactNode;
};

export default function Notice({ kind = "info", children }: Props) {
  const { theme } = useTheme();
  const color =
    kind === "error"
      ? theme.colors.error
      : kind === "success"
        ? theme.colors.success
        : kind === "warning"
          ? theme.colors.warning
          : theme.colors.dim;

  return (
    <Box
      flexShrink={0}
      height={1}
      overflow="hidden"
    >
      <Text
        color={color}
        wrap="truncate-end"
      >
        {"  "}
        {children}
      </Text>
    </Box>
  );
}
