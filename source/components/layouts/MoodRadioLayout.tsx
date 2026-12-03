// Mood radio: pick a mood, get an endless station seeded from it.
import { useCallback, useState } from "react";

import { BUILTIN_MOODS } from "../../data/builtin-moods.ts";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import type { RadioSeed } from "../../types/radio.types.ts";
import { VIEW } from "../../utils/constants.ts";
import { ICONS } from "../../utils/icons.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

export default function MoodRadioLayout() {
  const { dispatch } = useNavigation();
  const { state: player, startRadio } = usePlayer();
  const [isLoading, setIsLoading] = useState(false);
  // Remembered with the row it belongs to, so moving the cursor clears it.
  const [error, setError] = useState<{ index: number; text: string } | null>(
    null,
  );

  const startMood = useCallback(
    async (index: number) => {
      const mood = BUILTIN_MOODS[index];
      if (!mood || isLoading) return;

      setIsLoading(true);
      setError(null);

      const seed: RadioSeed = { type: "mood", id: mood.id, name: mood.name };
      const success = await startRadio(seed);

      setIsLoading(false);

      if (success) {
        dispatch({ category: "NAVIGATE", view: VIEW.PLAYER });
      } else {
        setError({
          index,
          text: `No tracks found for "${mood.name}". Try another mood or check your connection.`,
        });
      }
    },
    [dispatch, isLoading, startRadio],
  );

  const { selectedIndex, setPageRows } = useListNavigation(
    BUILTIN_MOODS.length,
    {
      onSelect: index => {
        void startMood(index);
      },
    },
  );

  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });
  useKeyBinding(resolveKeybinding("QUIT"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const mood = BUILTIN_MOODS[selectedIndex];
  const playingMoodId =
    player.radioIsActive && player.radioSeed?.type === "mood"
      ? player.radioSeed.id
      : null;
  const visibleError = error?.index === selectedIndex ? error.text : null;

  return (
    <Screen
      title="Mood Radio"
      meta={
        isLoading ? "starting" : `${selectedIndex + 1}/${BUILTIN_MOODS.length}`
      }
      hints={[["Enter", "Start radio"]]}
    >
      <ScrollList
        items={BUILTIN_MOODS}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        getKey={(item, index) => `${item.id}-${index}`}
        renderItem={(item, _index, selected) => (
          <MenuRow
            selected={selected}
            icon={ICONS.MOOD}
            label={item.name}
            detail={item.description}
            active={item.id === playingMoodId}
            trailing={item.id === playingMoodId ? "on air" : undefined}
          />
        )}
      />
      {isLoading ? (
        <Notice>Starting {mood?.name} radio...</Notice>
      ) : visibleError ? (
        <Notice kind="error">{visibleError}</Notice>
      ) : null}
    </Screen>
  );
}
