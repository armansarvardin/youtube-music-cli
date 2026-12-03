// Installed plugins, one per line: "> ● Adblock · v1.0.0            enabled"
import type { PluginInstance } from "../../types/plugin.types.ts";
import MenuRow from "../shell/MenuRow.tsx";
import ScrollList from "../shell/ScrollList.tsx";

interface PluginsListProps {
  plugins: PluginInstance[];
  selectedIndex: number;
  /** Reports how many rows fit, for page up / page down. */
  onVisibleRowsChange?: (rows: number) => void;
}

export default function PluginsList({
  plugins,
  selectedIndex,
  onVisibleRowsChange,
}: PluginsListProps) {
  return (
    <ScrollList
      items={plugins}
      selectedIndex={selectedIndex}
      onVisibleRowsChange={onVisibleRowsChange}
      getKey={plugin => plugin.manifest.id}
      emptyText="  No plugins installed. Press i to install one."
      renderItem={(plugin, _index, selected) => (
        <MenuRow
          selected={selected}
          icon={plugin.enabled ? "●" : "○"}
          label={plugin.manifest.name}
          detail={`v${plugin.manifest.version}`}
          trailing={plugin.enabled ? "enabled" : "disabled"}
          active={plugin.enabled}
        />
      )}
    />
  );
}
