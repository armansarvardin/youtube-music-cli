import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import React, { useCallback, useState } from "react";

import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
// Search bar component
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { SEARCH_TYPE } from "../../utils/constants.ts";

type Props = {
  onInput: (input: string) => void;
  isActive?: boolean;
  tabEnabled?: boolean;
};

function SearchBar({ onInput, isActive = true, tabEnabled = true }: Props) {
  const { theme } = useTheme();
  const { state: navState, dispatch } = useNavigation();
  const [input, setInput] = useState("");
  const config = getConfigService();

  const searchTypes = Object.values(SEARCH_TYPE);

  // Handle type switching
  const cycleType = useCallback(() => {
    const currentIndex = searchTypes.indexOf(navState.searchType);
    const nextIndex = (currentIndex + 1) % searchTypes.length;
    const nextType = searchTypes[nextIndex];
    if (nextType) {
      dispatch({
        category: "SET_SEARCH_CATEGORY",
        searchType: nextType,
      });
    }
  }, [navState.searchType, searchTypes, dispatch]);

  // Handle Tab to cycle search type via direct useInput (fix #43: the
  // registry path does not fire reliably while the text input is focused).
  // tabEnabled (not isActive) so Tab works both while typing AND while
  // results are shown; only filter editing disables it.
  useInput(
    (input, key) => {
      if (key.tab) {
        cycleType();
      }
    },
    { isActive: tabEnabled },
  );

  // Handle submit via ink-text-input's onSubmit
  const handleSubmit = useCallback(
    (value: string) => {
      if (value && isActive) {
        config.addToSearchHistory(value);
        dispatch({ category: "SET_SEARCH_QUERY", query: value });
        onInput(value);
      }
    },
    [dispatch, onInput, isActive, config],
  );

  // Note: Escape is intentionally NOT handled here. While typing, Escape
  // leaves the search view via SearchLayout's BACK handler (bypass), so Esc
  // reliably means "back" instead of sometimes clearing, sometimes leaving.
  useKeyboardBlocker(isActive);

  return (
    <Box flexDirection="column">
      <Box>
        <Text
          bold
          color={theme.colors.accent}
        >
          {isActive ? "> " : "  "}
        </Text>
        <Text bold>Find </Text>
        {isActive ? (
          <TextInput
            value={input}
            onChange={setInput}
            onSubmit={handleSubmit}
            placeholder="type and press Enter"
            focus={isActive}
          />
        ) : (
          <Text color={input ? undefined : theme.colors.dim}>
            {input || "type and press Enter"}
          </Text>
        )}
      </Box>
      <Box>
        <Text color={theme.colors.dim}>{"  "}Type </Text>
        {searchTypes.map(type => (
          <Text
            key={type}
            color={
              navState.searchType === type
                ? theme.colors.accent
                : theme.colors.dim
            }
            bold={navState.searchType === type}
          >
            {navState.searchType === type ? `[${type}]` : ` ${type} `}
          </Text>
        ))}
        <Text color={theme.colors.dim}> Tab</Text>
      </Box>
    </Box>
  );
}

export default React.memo(SearchBar);
