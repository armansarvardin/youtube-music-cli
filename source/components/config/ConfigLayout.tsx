// Quick config screen: theme, stream quality and the default volume.
import { Box } from "ink";
import { useCallback, useReducer } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { logger } from "../../services/logger/logger.service.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

type ConfigSection = "theme" | "quality" | "volumeStep";
type StreamQuality = "low" | "medium" | "high";

const SECTIONS: readonly ConfigSection[] = ["theme", "quality", "volumeStep"];
/** Keeps the values close to their labels instead of at the far edge. */
const MAX_LIST_WIDTH = 48;

export default function ConfigLayout() {
  const { theme, setTheme } = useTheme();
  const { dispatch } = useNavigation();
  const config = getConfigService();
  // The config service is not reactive: redraw after every change.
  const [, refresh] = useReducer((version: number) => version + 1, 0);

  // Handle Enter key based on selected section
  const handleSelect = useCallback(
    (index: number) => {
      const selectedSection = SECTIONS[index];
      if (selectedSection === "theme") {
        const themes = ["dark", "light", "midnight", "matrix"] as const;
        const currentTheme = theme.name;
        const currentIndex = themes.indexOf(
          currentTheme as (typeof themes)[number],
        );
        const nextIndex = (currentIndex + 1) % themes.length;
        const nextTheme = themes[nextIndex]!;
        setTheme(nextTheme);
        config.set("theme", nextTheme);
      } else if (selectedSection === "quality") {
        const qualities: StreamQuality[] = ["low", "medium", "high"];
        const currentQuality = config.get("streamQuality") as StreamQuality;
        const currentIndex = qualities.indexOf(currentQuality);
        const nextIndex = (currentIndex + 1) % qualities.length;
        config.set("streamQuality", qualities[nextIndex]!);
      }
      refresh();
    },
    [config, theme, setTheme],
  );

  const { selectedIndex, setPageRows } = useListNavigation(SECTIONS.length, {
    onSelect: handleSelect,
  });
  const selectedSection = SECTIONS[selectedIndex] ?? "theme";

  // Change volume step
  const increaseVolumeStep = useCallback(() => {
    if (selectedSection === "volumeStep") {
      const current = config.get("volume") as number;
      if (current < 100) {
        logger.debug("ConfigLayout", "increaseVolumeStep called", {
          oldVolume: current,
          newVolume: Math.min(100, current + 10),
          selectedSection,
        });
        config.set("volume", Math.min(100, current + 10));
        refresh();
      }
    }
  }, [selectedSection, config]);

  const decreaseVolumeStep = useCallback(() => {
    if (selectedSection === "volumeStep") {
      const current = config.get("volume") as number;
      if (current > 0) {
        logger.debug("ConfigLayout", "decreaseVolumeStep called", {
          oldVolume: current,
          newVolume: Math.max(0, current - 10),
          selectedSection,
        });
        config.set("volume", Math.max(0, current - 10));
        refresh();
      }
    }
  }, [selectedSection, config]);

  // Go back
  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);

  useKeyBinding(resolveKeybinding("VOLUME_UP"), increaseVolumeStep);
  useKeyBinding(resolveKeybinding("VOLUME_DOWN"), decreaseVolumeStep);
  useKeyBinding(resolveKeybinding("BACK"), goBack);

  const currentQuality =
    (config.get("streamQuality") as StreamQuality) || "high";
  const currentVolume = (config.get("volume") as number) || 70;
  const rows: Array<{ section: ConfigSection; label: string; value: string }> =
    [
      { section: "theme", label: "Theme", value: theme.name },
      { section: "quality", label: "Stream Quality", value: currentQuality },
      {
        section: "volumeStep",
        label: "Default Volume",
        value: `${currentVolume}%`,
      },
    ];
  const volumeKeys = `${formatKeys(resolveKeybinding("VOLUME_UP"))} / ${formatKeys(resolveKeybinding("VOLUME_DOWN"))}`;

  return (
    <Screen
      title="Config"
      meta={`${selectedIndex + 1}/${rows.length}`}
      hints={
        selectedSection === "volumeStep"
          ? [[volumeKeys, "Adjust"]]
          : [["Enter", "Change"]]
      }
    >
      <Box
        flexDirection="column"
        flexGrow={1}
        width="100%"
        maxWidth={MAX_LIST_WIDTH}
      >
        <ScrollList
          items={rows}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={row => row.section}
          renderItem={(row, _index, selected) => (
            <MenuRow
              selected={selected}
              label={row.label}
              trailing={row.value}
            />
          )}
        />
      </Box>
    </Screen>
  );
}
