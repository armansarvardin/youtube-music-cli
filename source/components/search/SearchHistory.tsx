// Earlier searches, newest first. Enter runs one again.
import { useCallback } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { VIEW } from "../../utils/constants.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

type Props = {
  onSelect: (query: string) => void;
};

const HINTS: readonly Hint[] = [
  ["Enter", "Search again"],
  ["Esc", "Back"],
];

export default function SearchHistory({ onSelect }: Props) {
  const { dispatch } = useNavigation();
  const config = getConfigService();
  const history = config.getSearchHistory();

  const handleSelect = useCallback(
    (index: number) => {
      const query = history[index];
      if (query) {
        dispatch({ category: "NAVIGATE", view: VIEW.SEARCH });
        onSelect(query);
      }
    },
    [history, dispatch, onSelect],
  );

  const { selectedIndex, setPageRows } = useListNavigation(history.length, {
    onSelect: handleSelect,
  });

  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  return (
    <Screen
      title="Search History"
      meta={
        history.length > 0 ? `${selectedIndex + 1}/${history.length}` : "empty"
      }
      hints={HINTS}
    >
      <ScrollList
        items={history}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        getKey={(query, index) => `${index}-${query}`}
        emptyText="  No searches yet. Press / to search."
        renderItem={(query, _index, selected) => (
          <MenuRow
            selected={selected}
            label={query}
          />
        )}
      />
    </Screen>
  );
}
