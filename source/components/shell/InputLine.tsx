// A labelled one-line text field: "> Name my playlist▏"
// The caller decides when it has focus and blocks the global keys meanwhile
// (useKeyboardBlocker), exactly as the search field does.
import { Box, Text } from "ink";
import TextInput from "ink-text-input";

import { useTheme } from "../../hooks/useTheme.ts";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  focus?: boolean;
  /** Hide the typed characters (passwords, tokens). */
  mask?: string;
};

export default function InputLine({
  label,
  value,
  onChange,
  onSubmit,
  placeholder,
  focus = true,
  mask,
}: Props) {
  const { theme } = useTheme();

  return (
    <Box
      flexShrink={0}
      height={1}
    >
      {/* The marker and label keep their width; long text is clipped. */}
      <Box flexShrink={0}>
        <Text
          bold
          color={theme.colors.accent}
        >
          {focus ? "> " : "  "}
        </Text>
        <Text bold>{label} </Text>
      </Box>
      <Box
        flexGrow={1}
        flexBasis={0}
        height={1}
        overflow="hidden"
      >
        {focus ? (
          <TextInput
            value={value}
            onChange={onChange}
            onSubmit={onSubmit}
            placeholder={placeholder}
            focus={focus}
            mask={mask}
          />
        ) : (
          <Text
            color={value ? undefined : theme.colors.dim}
            wrap="truncate-end"
          >
            {value ? (mask ? mask.repeat(value.length) : value) : placeholder}
          </Text>
        )}
      </Box>
    </Box>
  );
}
