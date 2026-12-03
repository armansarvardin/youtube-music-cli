// Plugin install prompt: asks for a plugin name or a GitHub URL.
import { useCallback, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { usePlugins } from "../../stores/plugins.store.tsx";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import InputLine from "../shell/InputLine.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";

interface PluginInstallDialogProps {
  onClose: () => void;
}

const HINTS = [
  ["Enter", "Install"],
  ["Esc", "Cancel"],
] as const;

export default function PluginInstallDialog({
  onClose,
}: PluginInstallDialogProps) {
  const { installPlugin, state } = usePlugins();
  const [input, setInput] = useState("");
  const [installing, setInstalling] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleSubmit = useCallback(async () => {
    if (!input.trim() || installing) return;

    setInstalling(true);
    setResult(null);

    const installResult = await installPlugin(input.trim());

    setInstalling(false);
    setResult({
      success: installResult.success,
      message: installResult.success
        ? `Successfully installed ${installResult.pluginId}`
        : installResult.error || "Installation failed",
    });

    if (installResult.success) {
      // Close after a brief delay on success
      setTimeout(onClose, 1500);
    }
  }, [input, installing, installPlugin, onClose]);

  const handleClose = useCallback(() => {
    if (!installing) {
      onClose();
    }
  }, [installing, onClose]);

  // The URL input is focused: block global shortcuts while typing so the
  // plugin name/URL can't trigger app actions. Escape still cancels via
  // the bypass BACK handler.
  useKeyboardBlocker(true);
  useKeyBinding(resolveKeybinding("BACK"), handleClose, { bypassBlock: true });

  return (
    <Screen
      title="Plugins"
      meta={installing ? "installing" : "install"}
      hints={HINTS}
    >
      <Notice>
        A plugin name from the default repository, or a GitHub URL.
      </Notice>
      <InputLine
        label="Install"
        value={input}
        onChange={setInput}
        onSubmit={() => void handleSubmit()}
        placeholder="adblock or https://github.com/user/plugin"
      />
      {installing ? <Notice kind="warning">Installing…</Notice> : null}
      {result ? (
        <Notice kind={result.success ? "success" : "error"}>
          {result.success ? "✓" : "✗"} {result.message}
        </Notice>
      ) : null}
      {state.error && !result ? (
        <Notice kind="error">Error: {state.error}</Notice>
      ) : null}
    </Screen>
  );
}
