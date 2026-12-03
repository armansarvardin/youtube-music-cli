// One line in a menu or a list of things that are not tracks:
// "> ♥  Favorites · 12 tracks                                 Shift+F"
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";

type Props = {
  selected: boolean;
  label: string;
  /** One or two characters shown before the label. */
  icon?: string;
  /** Dim text after the label. */
  detail?: string;
  /** Dim text at the right edge: a shortcut, a count, a state. */
  trailing?: string;
  /** Marks the item in use (current theme, playing station). */
  active?: boolean;
  /** For items that cannot be chosen right now. */
  disabled?: boolean;
  /**
   * Extra columns before the label, to line up with track rows in a list
   * that mixes both (a track row's marker is one column wider).
   */
  indent?: number;
};

export default function MenuRow({
  selected,
  label,
  icon,
  detail,
  trailing,
  active = false,
  disabled = false,
  indent = 0,
}: Props) {
  const { theme } = useTheme();
  const labelColor = disabled
    ? theme.colors.dim
    : active
      ? theme.colors.accent
      : selected
        ? theme.colors.text
        : undefined;

  return (
    <Box width="100%">
      <Box flexShrink={0}>
        <Text
          bold
          color={theme.colors.accent}
        >
          {selected ? "> " : "  "}
          {" ".repeat(Math.max(0, indent))}
        </Text>
        {icon !== undefined ? (
          <Text
            color={selected || active ? theme.colors.primary : theme.colors.dim}
          >
            {icon.padEnd(2)}{" "}
          </Text>
        ) : null}
      </Box>
      <Box
        flexGrow={1}
        flexBasis={0}
        height={1}
        overflow="hidden"
      >
        <Text
          bold={(selected || active) && !disabled}
          color={labelColor}
          wrap="truncate-end"
        >
          {label}
          {detail ? (
            <Text
              bold={false}
              color={theme.colors.dim}
            >
              {" "}
              · {detail}
            </Text>
          ) : null}
        </Text>
      </Box>
      {trailing ? (
        <Box flexShrink={0}>
          <Text color={active ? theme.colors.accent : theme.colors.dim}>
            {" "}
            {trailing}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}
