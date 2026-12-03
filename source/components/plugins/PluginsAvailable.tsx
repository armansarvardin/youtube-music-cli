// Plugins from the default repository that are not installed yet.
import { useMemo } from "react";

import { usePlugins } from "../../stores/plugins.store.tsx";
import type { AvailablePlugin } from "../../types/plugin.types.ts";
import MenuRow from "../shell/MenuRow.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";

interface PluginsAvailableProps {
  selectedIndex: number;
  /** Reports how many rows fit, for page up / page down. */
  onVisibleRowsChange?: (rows: number) => void;
}

// Mock available plugins (in production, these would be fetched from the repo)
const AVAILABLE_PLUGINS: AvailablePlugin[] = [
  {
    id: "adblock",
    name: "Adblock",
    version: "1.0.0",
    description: "Blocks ads by filtering known ad video IDs",
    author: "involvex",
    repository: "https://github.com/involvex/youtube-music-cli-plugins",
    installUrl: "adblock",
    tags: ["audio", "filter"],
  },
  {
    id: "now-playing",
    name: "Now Playing",
    version: "1.0.0",
    description: "Shows system notifications when track changes",
    author: "involvex",
    repository: "https://github.com/involvex/youtube-music-cli-plugins",
    installUrl: "now-playing",
    tags: ["notifications"],
  },
  {
    id: "lyrics",
    name: "Lyrics",
    version: "1.0.0",
    description: "Displays lyrics for the current track",
    author: "involvex",
    repository: "https://github.com/involvex/youtube-music-cli-plugins",
    installUrl: "lyrics",
    tags: ["ui", "lyrics"],
  },
];

export default function PluginsAvailable({
  selectedIndex,
  onVisibleRowsChange,
}: PluginsAvailableProps) {
  const { state } = usePlugins();

  // Use useMemo instead of useEffect to avoid setState in effect
  const plugins = useMemo(() => {
    const installedIds = new Set(
      state.installedPlugins.map(p => p.manifest.id),
    );
    return AVAILABLE_PLUGINS.filter(p => !installedIds.has(p.id));
  }, [state.installedPlugins]);

  return (
    <>
      <SectionHeader
        title="Available"
        meta={
          plugins.length > 0
            ? `${Math.min(selectedIndex, plugins.length - 1) + 1}/${plugins.length}`
            : "none"
        }
      />
      <ScrollList
        items={plugins}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={onVisibleRowsChange}
        getKey={plugin => plugin.id}
        emptyText="  All available plugins are already installed."
        renderItem={(plugin, _index, selected) => (
          <MenuRow
            selected={selected}
            icon="+"
            label={plugin.name}
            detail={plugin.description}
            trailing={`v${plugin.version}`}
          />
        )}
      />
    </>
  );
}
