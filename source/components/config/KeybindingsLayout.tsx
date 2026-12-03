// Key-binding editor: every action with its keys; Enter rebinds, r resets.
import { Box, useInput } from "ink";
import { useCallback, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { isEscapeKey, useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { KEYBINDINGS } from "../../utils/constants.ts";
import { formatKey, formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

type BindingEntry = {
  action: string;
  label: string;
  keys: string[];
  hasConflict: boolean;
  conflictWith?: string;
};

/** A captured key that is already bound elsewhere, awaiting confirmation. */
type PendingBinding = {
  /** Row it was captured on; it only applies while that row is selected. */
  index: number;
  key: string;
  conflict: string;
};

/** Keeps the keys close to the action names instead of at the far edge. */
const MAX_LIST_WIDTH = 72;

const LIST_HINTS: readonly Hint[] = [
  ["Enter", "Rebind"],
  ["r", "Reset"],
];
const CAPTURE_HINTS: readonly Hint[] = [
  ["Any key", "Bind"],
  ["Esc", "Cancel"],
];
const CONFLICT_HINTS: readonly Hint[] = [
  ["Enter", "Override"],
  ["Esc", "Cancel"],
];

/** "SEEK_FORWARD" -> "Seek Forward" */
function toLabel(action: string): string {
  return action
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

function buildEntries(): BindingEntry[] {
  const config = getConfigService();
  const entries = Object.entries(KEYBINDINGS).map(([action, defaultKeys]) => {
    const custom = config.getKeybinding(action);
    const keys = custom ?? ([...defaultKeys] as string[]);
    return {
      action,
      label: toLabel(action),
      keys,
      hasConflict: false,
    };
  });

  // Detect conflicts
  const keyToActions = new Map<string, string[]>();
  for (const entry of entries) {
    for (const key of entry.keys) {
      const normalized = key.toLowerCase();
      if (!keyToActions.has(normalized)) {
        keyToActions.set(normalized, []);
      }
      keyToActions.get(normalized)!.push(entry.action);
    }
  }

  // Mark conflicts
  return entries.map(entry => {
    const conflicts: string[] = [];
    for (const key of entry.keys) {
      const normalized = key.toLowerCase();
      const actions = keyToActions.get(normalized) || [];
      if (actions.length > 1) {
        for (const action of actions) {
          if (action !== entry.action) {
            conflicts.push(action);
          }
        }
      }
    }
    return {
      ...entry,
      hasConflict: conflicts.length > 0,
      conflictWith: conflicts.length > 0 ? conflicts.join(", ") : undefined,
    };
  });
}

function findConflict(
  newKey: string,
  currentAction: string,
): string | undefined {
  const entries = buildEntries();
  const normalized = newKey.toLowerCase();
  for (const entry of entries) {
    if (entry.action !== currentAction) {
      for (const key of entry.keys) {
        if (key.toLowerCase() === normalized) {
          return entry.action;
        }
      }
    }
  }
  return undefined;
}

export default function KeybindingsLayout() {
  const { dispatch } = useNavigation();
  const [entries, setEntries] = useState<BindingEntry[]>(buildEntries);
  const [isCapturing, setIsCapturing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingBinding, setPending] = useState<PendingBinding | null>(null);

  const handleSelect = useCallback(
    (index: number) => {
      if (isCapturing) return;
      const entry = entries[index];
      if (!entry) return;

      const pending = pendingBinding?.index === index ? pendingBinding : null;
      if (pending) {
        // User confirmed the override despite the conflict.
        getConfigService().setKeybinding(entry.action, [pending.key]);
        setEntries(buildEntries());
        setStatusMessage(
          `Bound ${entry.label} to ${formatKey(pending.key)} (overrode ${toLabel(pending.conflict)})`,
        );
        setPending(null);
      } else {
        setIsCapturing(true);
        setStatusMessage("");
        setPending(null);
      }
    },
    [isCapturing, pendingBinding, entries],
  );

  const { selectedIndex, setPageRows } = useListNavigation(entries.length, {
    enabled: !isCapturing,
    onSelect: handleSelect,
  });

  // A pending override belongs to the row it was captured on.
  const pending =
    pendingBinding?.index === selectedIndex ? pendingBinding : null;

  // While capturing a new binding, block the global registry so the
  // pressed keys don't trigger app actions (e.g. 'r' resetting AND
  // toggling repeat). The capture handler below uses Ink's isActive gate so
  // it only listens during capture — no double-handling outside it.
  useKeyboardBlocker(isCapturing);

  useInput(
    (input, key) => {
      // Build key string from the pressed key
      const parts: string[] = [];
      if (key.ctrl) parts.push("ctrl");
      if (key.meta) parts.push("meta");
      if (key.shift) parts.push("shift");

      let keyName = input;
      if (key.upArrow) keyName = "up";
      else if (key.downArrow) keyName = "down";
      else if (key.leftArrow) keyName = "left";
      else if (key.rightArrow) keyName = "right";
      else if (key.return) keyName = "enter";
      else if (key.tab) keyName = "tab";
      else if (key.backspace || key.delete) keyName = "backspace";
      else if (isEscapeKey(input, key)) {
        // Covers terminals that deliver Escape as a raw ESC byte
        // without setting Ink's key.escape flag.
        setIsCapturing(false);
        setStatusMessage("Cancelled");
        setPending(null);
        return;
      }

      if (!keyName || keyName.length === 0) return;
      parts.push(keyName);
      const newKey = parts.join("+");

      const entry = entries[selectedIndex];
      if (!entry) return;

      // A key that is taken needs a second Enter. Capture stops here so
      // that Enter reaches the list instead of being captured as a key.
      const conflict = findConflict(newKey, entry.action);
      if (conflict) {
        setIsCapturing(false);
        setStatusMessage("");
        setPending({ index: selectedIndex, key: newKey, conflict });
        return;
      }

      // Persist new binding
      getConfigService().setKeybinding(entry.action, [newKey]);
      setEntries(buildEntries());
      setIsCapturing(false);
      setStatusMessage(`Bound ${entry.label} to ${formatKey(newKey)}`);
      setPending(null);
    },
    { isActive: isCapturing },
  );

  const handleReset = useCallback(() => {
    if (isCapturing) return;
    // Reset selected binding to default
    const entry = entries[selectedIndex];
    if (!entry) return;
    const defaultKeys = KEYBINDINGS[entry.action as keyof typeof KEYBINDINGS];
    if (defaultKeys) {
      getConfigService().setKeybinding(entry.action, [
        ...defaultKeys,
      ] as string[]);
      setEntries(buildEntries());
      setStatusMessage(`Reset ${entry.label} to default`);
      setPending(null);
    }
  }, [isCapturing, entries, selectedIndex]);

  const goBack = useCallback(() => {
    if (isCapturing || pending) {
      setIsCapturing(false);
      setStatusMessage("Cancelled");
      setPending(null);
      return;
    }
    dispatch({ category: "GO_BACK" });
  }, [isCapturing, pending, dispatch]);

  useKeyBinding(["r"], handleReset);
  useKeyBinding(resolveKeybinding("BACK"), goBack, { bypassBlock: true });

  return (
    <Screen
      title="Keybindings"
      meta={
        isCapturing ? "press a key" : `${selectedIndex + 1}/${entries.length}`
      }
      hints={
        isCapturing ? CAPTURE_HINTS : pending ? CONFLICT_HINTS : LIST_HINTS
      }
    >
      {pending ? (
        <Notice kind="warning">
          {formatKey(pending.key)} is already bound to{" "}
          {toLabel(pending.conflict)}. Enter overrides, Esc cancels.
        </Notice>
      ) : statusMessage ? (
        <Notice kind="success">{statusMessage}</Notice>
      ) : null}

      <Box
        flexDirection="column"
        flexGrow={1}
        width="100%"
        maxWidth={MAX_LIST_WIDTH}
      >
        <ScrollList
          items={entries}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={entry => entry.action}
          renderItem={(entry, _index, selected) => {
            const capturingThis = selected && isCapturing;
            const keys = formatKeys(entry.keys);
            return (
              <MenuRow
                selected={selected}
                label={entry.label}
                detail={
                  entry.hasConflict && entry.conflictWith
                    ? `shared with ${entry.conflictWith
                        .split(", ")
                        .map(toLabel)
                        .join(", ")}`
                    : undefined
                }
                trailing={
                  capturingThis
                    ? "press a key…"
                    : entry.hasConflict
                      ? `${keys} !`
                      : keys
                }
                active={capturingThis}
              />
            );
          }}
        />
      </Box>
    </Screen>
  );
}
