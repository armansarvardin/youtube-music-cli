// The text field of the AI screens: "> Ask play something calm▏".
// Looks like the shell's one-line InputLine, but a long prompt wraps onto
// more rows instead of running off the edge, so what is typed stays visible.
import { Box, Text } from "ink";
import TextInput from "ink-text-input";
import stringWidth from "string-width";

import { useTheme } from "../../hooks/useTheme.ts";
import { wrapText } from "./wrap-text.ts";

const MARKER = "> ";
const DEFAULT_MAX_ROWS = 4;

function fieldWidth(label: string, width: number): number {
  return Math.max(8, width - stringWidth(MARKER) - stringWidth(label) - 1);
}

/** Rows the field needs for this value, so callers can make room for it. */
export function getPromptRows(
  label: string,
  value: string,
  width: number,
  maxRows = DEFAULT_MAX_ROWS,
): number {
  // One more cell for the cursor after the last character.
  const lines = wrapText(`${value}_`, fieldWidth(label, width)).length;
  return Math.max(1, Math.min(maxRows, lines));
}

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  /** Columns available to the whole field. */
  width: number;
  maxRows?: number;
};

export default function PromptInput({
  label,
  value,
  onChange,
  onSubmit,
  placeholder = "",
  width,
  maxRows = DEFAULT_MAX_ROWS,
}: Props) {
  const { theme } = useTheme();
  const textWidth = fieldWidth(label, width);
  const shownPlaceholder =
    stringWidth(placeholder) > textWidth
      ? `${[...placeholder].slice(0, textWidth - 1).join("")}…`
      : placeholder;

  return (
    <Box
      flexShrink={0}
      height={getPromptRows(label, value, width, maxRows)}
      overflow="hidden"
    >
      <Box flexShrink={0}>
        <Text
          bold
          color={theme.colors.accent}
        >
          {MARKER}
        </Text>
        <Text bold>{label} </Text>
      </Box>
      <Box
        flexGrow={1}
        flexBasis={0}
      >
        <TextInput
          value={value}
          onChange={onChange}
          onSubmit={onSubmit}
          placeholder={shownPlaceholder}
          focus
        />
      </Box>
    </Box>
  );
}
