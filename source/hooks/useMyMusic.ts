// "Play my music": one shared starter, so the launch autoplay, the Space key
// and the empty queue cannot each start a mix at the same time, and every
// screen sees the same "looking for music" status.
import { useCallback, useSyncExternalStore } from "react";

import { usePlayer } from "./usePlayer.ts";

/** idle, looking for music, or nothing playable was found. */
export type MyMusicStatus = "idle" | "loading" | "empty";

let status: MyMusicStatus = "idle";
const listeners = new Set<() => void>();

function setStatus(next: MyMusicStatus): void {
  if (status === next) {
    return;
  }
  status = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getStatus(): MyMusicStatus {
  return status;
}

export function resetMyMusicStatusForTests(): void {
  status = "idle";
}

export function useMyMusic() {
  const { playMyMusic } = usePlayer();
  const current = useSyncExternalStore(subscribe, getStatus, getStatus);

  const start = useCallback(async (): Promise<boolean> => {
    if (getStatus() === "loading") {
      return false;
    }
    setStatus("loading");
    try {
      const source = await playMyMusic();
      setStatus(source ? "idle" : "empty");
      return source !== null;
    } catch {
      setStatus("empty");
      return false;
    }
  }, [playMyMusic]);

  return { start, status: current };
}
