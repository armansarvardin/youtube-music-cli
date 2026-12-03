// Lets the view on screen tell the hint bar which keys matter right now.
import { createContext, useContext, useEffect } from "react";

export type Hint = readonly [key: string, label: string];

type SetHints = (hints: readonly Hint[] | null) => void;

const HintsContext = createContext<SetHints | null>(null);

export const HintsProvider = HintsContext.Provider;

/**
 * Show these hints first in the hint bar while the calling view is mounted.
 * Pass the hints for the view's current mode; they may change between renders.
 */
export function useViewHints(hints?: readonly Hint[]): void {
  const setHints = useContext(HintsContext);
  // Hints are small arrays built inline, so compare them by content.
  const signature = hints
    ? hints.map(hint => hint.join("\u0000")).join("\u0001")
    : null;

  useEffect(() => {
    if (!setHints || signature === null) {
      return;
    }
    setHints(
      signature === ""
        ? []
        : signature.split("\u0001").map(entry => {
            const [key = "", label = ""] = entry.split("\u0000");
            return [key, label] as const;
          }),
    );
    return () => setHints(null);
  }, [setHints, signature]);
}
