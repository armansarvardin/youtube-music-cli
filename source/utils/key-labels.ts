// Human-readable labels for key bindings ("shift+p" -> "Shift+P").

const NAMED_KEYS: Record<string, string> = {
  " ": "Space",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
  enter: "Enter",
  return: "Enter",
  escape: "Esc",
  tab: "Tab",
  backspace: "Backspace",
  delete: "Del",
  pageup: "PgUp",
  pagedown: "PgDn",
  home: "Home",
  end: "End",
  ctrl: "Ctrl",
  shift: "Shift",
  alt: "Alt",
  meta: "Alt",
};

export function formatKey(binding: string): string {
  if (binding === "+" || binding === " ") {
    return NAMED_KEYS[binding] ?? binding;
  }

  // A lone capital letter is typed with Shift.
  if (/^[A-Z]$/.test(binding)) {
    return `Shift+${binding}`;
  }

  const parts = binding.split("+");
  return parts
    .map(part => {
      const named = NAMED_KEYS[part.toLowerCase()];
      if (named) {
        return named;
      }
      // "p" stays lowercase; with a modifier it reads better as "Shift+P".
      return parts.length > 1 && part.length === 1 ? part.toUpperCase() : part;
    })
    .join("+");
}

/** Label for every key bound to one action, de-duplicated ("Enter", "↑ / K"). */
export function formatKeys(bindings: readonly string[]): string {
  return [...new Set(bindings.map(formatKey))].join(" / ");
}
