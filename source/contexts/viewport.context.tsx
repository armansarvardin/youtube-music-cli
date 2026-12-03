// Size of the area a view is drawn into. The app shell keeps a persistent
// player deck and hint bar on screen, so a view gets less than the whole
// terminal; views size their lists from this instead of the raw window size.
import { createContext, useContext } from "react";

export type ViewportSize = {
  columns: number;
  rows: number;
};

const ViewportContext = createContext<ViewportSize | null>(null);

export const ViewportProvider = ViewportContext.Provider;

export function useViewport(): ViewportSize | null {
  return useContext(ViewportContext);
}
