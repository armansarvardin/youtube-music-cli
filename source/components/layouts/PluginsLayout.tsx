// Plugins screen: installed plugins, details of the selected one, install.
import { useCallback, useEffect, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlugins } from "../../stores/plugins.store.tsx";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import PluginInstallDialog from "../plugins/PluginInstallDialog.tsx";
import PluginsList from "../plugins/PluginsList.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";

type ViewMode = "list" | "install" | "details";

const LIST_HINTS = [
  ["i", "Install"],
  ["e", "Enable/Disable"],
  ["r", "Remove"],
  ["u", "Update"],
] as const;
const EMPTY_HINTS = [["i", "Install"]] as const;

export default function PluginsLayout() {
  const { dispatch: navDispatch } = useNavigation();
  const {
    state,
    dispatch,
    enablePlugin,
    disablePlugin,
    uninstallPlugin,
    updatePlugin,
  } = usePlugins();
  const [viewMode, setViewMode] = useState<ViewMode>("list");

  const { installedPlugins, isLoading, error, lastAction } = state;

  // Arrows, j/k, PgUp/PgDn, Home/End and the mouse wheel move the selection.
  const { selectedIndex, setPageRows } = useListNavigation(
    installedPlugins.length,
    { enabled: viewMode === "list", initialIndex: state.selectedIndex },
  );

  // The plugin store keeps the selection too; keep it in step.
  useEffect(() => {
    if (state.selectedIndex !== selectedIndex) {
      dispatch({ type: "SET_SELECTED", index: selectedIndex });
    }
  }, [dispatch, selectedIndex, state.selectedIndex]);

  // Actions
  const togglePlugin = useCallback(async () => {
    const plugin = installedPlugins[selectedIndex];
    if (!plugin) return;

    if (plugin.enabled) {
      await disablePlugin(plugin.manifest.id);
    } else {
      await enablePlugin(plugin.manifest.id);
    }
  }, [installedPlugins, selectedIndex, enablePlugin, disablePlugin]);

  const removePlugin = useCallback(async () => {
    const plugin = installedPlugins[selectedIndex];
    if (!plugin) return;

    await uninstallPlugin(plugin.manifest.id);
  }, [installedPlugins, selectedIndex, uninstallPlugin]);

  const handleUpdate = useCallback(async () => {
    const plugin = installedPlugins[selectedIndex];
    if (!plugin) return;

    await updatePlugin(plugin.manifest.id);
  }, [installedPlugins, selectedIndex, updatePlugin]);

  const openInstall = useCallback(() => {
    setViewMode("install");
  }, []);

  const closeInstall = useCallback(() => {
    setViewMode("list");
  }, []);

  // Key bindings
  useKeyBinding(["e"], togglePlugin);
  useKeyBinding(["r"], removePlugin);
  useKeyBinding(["u"], handleUpdate);
  useKeyBinding(["i"], openInstall);
  // The install prompt (when open) registers its own BACK handler later, so
  // LIFO dispatch lets it win.
  useKeyBinding(resolveKeybinding("BACK"), () => {
    if (viewMode === "list") {
      navDispatch({ category: "GO_BACK" });
    } else {
      closeInstall();
    }
  });

  if (viewMode === "install") {
    return <PluginInstallDialog onClose={closeInstall} />;
  }

  const selectedPlugin = installedPlugins[selectedIndex];
  const count = installedPlugins.length;

  return (
    <Screen
      title="Plugins"
      meta={count > 0 ? `${selectedIndex + 1}/${count}` : "none installed"}
      hints={count > 0 ? LIST_HINTS : EMPTY_HINTS}
    >
      {isLoading ? <Notice kind="warning">Loading…</Notice> : null}
      {error ? <Notice kind="error">Error: {error}</Notice> : null}
      {lastAction && !error ? (
        <Notice kind="success">✓ {lastAction}</Notice>
      ) : null}

      <PluginsList
        plugins={installedPlugins}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
      />

      {selectedPlugin ? (
        <>
          <SectionHeader title={selectedPlugin.manifest.name} />
          <Notice>{selectedPlugin.manifest.description}</Notice>
          <Notice>Author: {selectedPlugin.manifest.author}</Notice>
          <Notice>
            Permissions: {selectedPlugin.manifest.permissions.join(", ")}
          </Notice>
        </>
      ) : null}
    </Screen>
  );
}
