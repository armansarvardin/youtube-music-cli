// Lyrics view - synced lyrics follow the song with karaoke-style word
// highlighting and the current line kept in the middle; plain lyrics scroll.
import { Box, Text } from "ink";
import { useCallback, useEffect, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useViewport } from "../../contexts/viewport.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import {
  getLyricsService,
  type LyricLine,
} from "../../services/lyrics/lyrics.service.ts";
import { ICONS } from "../../utils/icons.ts";
import {
  buildKaraokeCells,
  buildWordSpans,
  type CharCell,
  KARAOKE_TICK_MS,
  type PrecomputedLine,
  precomputeLineTiming,
  resolveKaraokeColors,
} from "../../utils/karaoke.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import { getScrollWindowStart } from "../../utils/scroll-window.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";

/** Rows assumed for the lyrics when rendered outside the app shell. */
const FALLBACK_ROWS = 20;
const NO_LYRICS = "No lyrics found";

export default function LyricsLayout() {
  const { theme } = useTheme();
  const { state } = usePlayer();
  const { dispatch } = useNavigation();
  const viewport = useViewport();

  // l (the key that opens this view) and Esc both close it.
  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);
  useKeyBinding(resolveKeybinding("BACK"), goBack);
  useKeyBinding(["l"], goBack);
  const [lyrics, setLyrics] = useState<{
    synced: LyricLine[] | null;
    plain: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [precomputedLines, setPrecomputedLines] = useState<
    PrecomputedLine[] | null
  >(null);
  // First visible line of plain (unsynced) lyrics, moved with the arrows.
  const [plainOffset, setPlainOffset] = useState(0);
  const lyricsService = getLyricsService();

  // Resolve karaoke colors - computed directly to avoid effect setState
  const resolvedColors = lyrics?.synced ? resolveKaraokeColors(theme) : null;

  // Interpolate a smooth clock between once-a-second progress ticks so the
  // karaoke sweep doesn't visibly stair-step.
  const [smoothProgress, setSmoothProgress] = useState(state.progress);
  useEffect(() => {
    // A track that is "playing" without a duration is still loading and not
    // moving yet: hold the clock at its start instead of sweeping ahead of
    // the audio.
    const loading = state.isPlaying && state.duration === 0;
    const running = state.isPlaying && !loading;
    const anchorProgress = loading ? 0 : state.progress;
    const anchorTime = Date.now();

    const tick = () => {
      const elapsed = running ? (Date.now() - anchorTime) / 1000 : 0;
      setSmoothProgress(
        Math.min(
          anchorProgress + elapsed,
          state.duration || Number.POSITIVE_INFINITY,
        ),
      );
    };

    queueMicrotask(tick);
    if (!running) {
      return;
    }

    const interval = setInterval(tick, KARAOKE_TICK_MS);
    return () => {
      clearInterval(interval);
    };
  }, [state.progress, state.isPlaying, state.duration]);

  // Fetch lyrics when track changes
  useEffect(() => {
    const track = state.currentTrack;
    let cancelled = false;
    if (!track) {
      queueMicrotask(() => {
        if (!cancelled) {
          setLyrics(null);
          setLoading(false);
          setError(null);
        }
      });
      return;
    }

    const artist = track.artists?.[0]?.name ?? "";
    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setError(null);
      }
    });

    // The track's own length, not the player's: right after a track change
    // the player still reports the previous track's duration, and a lookup
    // with that length finds nothing.
    void lyricsService
      .getLyrics(track.title, artist, track.duration || undefined)
      .then(result => {
        if (cancelled) {
          return;
        }

        setLyrics(result);
        setPlainOffset(0);
        setLoading(false);
        if (!result) {
          setError(NO_LYRICS);
        } else if (result.synced) {
          // Precompute line timing once when lyrics are loaded
          const synced = result.synced;
          const precomputed = synced.map((line, index) => {
            const spans = buildWordSpans(line, synced[index + 1]?.time);
            return precomputeLineTiming(spans);
          });
          setPrecomputedLines(precomputed);
        }
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        setLoading(false);
        setError("Failed to load lyrics");
      });

    return () => {
      cancelled = true;
    };
  }, [lyricsService, state.currentTrack]);

  const track = state.currentTrack;

  // Determine current line
  const currentLineIndex =
    lyrics?.synced && lyrics.synced.length > 0
      ? lyricsService.getCurrentLineIndex(lyrics.synced, smoothProgress)
      : -1;

  const syncedLines = lyrics?.synced ?? [];
  const currentLine =
    currentLineIndex >= 0 ? syncedLines[currentLineIndex] : undefined;

  // Karaoke cells for the active line: real word timestamps when available
  // (Musixmatch richsync), otherwise a natural-pace estimate from line sync.
  const karaokeCells: CharCell[] | null = (() => {
    if (!currentLine || !precomputedLines) return null;
    const precomputed = precomputedLines[currentLineIndex];
    if (!precomputed) return null;
    return buildKaraokeCells(precomputed, smoothProgress, resolvedColors!);
  })();

  // Everything under the heading is lyric lines, one row each.
  const lineRows = Math.max(3, (viewport?.rows ?? FALLBACK_ROWS) - 1);
  const showSynced = !loading && syncedLines.length > 0;
  const plainLines =
    !loading && !showSynced && lyrics?.plain ? lyrics.plain.split("\n") : [];
  const maxPlainOffset = Math.max(0, plainLines.length - lineRows);
  const plainStart = Math.min(plainOffset, maxPlainOffset);
  const canScroll = maxPlainOffset > 0;

  const scrollPlain = useCallback(
    (delta: number) => {
      setPlainOffset(offset =>
        Math.max(0, Math.min(maxPlainOffset, offset + delta)),
      );
    },
    [maxPlainOffset],
  );
  useKeyBinding(canScroll ? resolveKeybinding("UP") : [], () =>
    scrollPlain(-1),
  );
  useKeyBinding(canScroll ? resolveKeybinding("DOWN") : [], () =>
    scrollPlain(1),
  );
  useKeyBinding(canScroll ? ["pageup"] : [], () => scrollPlain(-lineRows));
  useKeyBinding(canScroll ? ["pagedown"] : [], () => scrollPlain(lineRows));
  useKeyBinding(canScroll ? ["home"] : [], () => setPlainOffset(0));
  useKeyBinding(canScroll ? ["end"] : [], () => setPlainOffset(maxPlainOffset));

  // Synced lyrics keep the line being sung in the middle of the view.
  const syncedStart = getScrollWindowStart(
    Math.max(0, currentLineIndex),
    syncedLines.length,
    lineRows,
  );

  const meta = !track
    ? undefined
    : loading
      ? "loading"
      : showSynced
        ? currentLineIndex >= 0
          ? `${currentLineIndex + 1}/${syncedLines.length}`
          : "synced"
        : plainLines.length > 0
          ? canScroll
            ? `plain · ${Math.min(plainStart + lineRows, plainLines.length)}/${plainLines.length}`
            : "plain"
          : undefined;
  const hints: readonly Hint[] = canScroll
    ? [
        ["↑↓", "Scroll"],
        ["l", "Close"],
      ]
    : [["l", "Close"]];

  return (
    <Screen
      title="Lyrics"
      meta={meta}
      hints={hints}
    >
      {!track ? (
        <Notice>Nothing is playing. Play a track to see its lyrics.</Notice>
      ) : loading ? (
        <Notice>Loading lyrics…</Notice>
      ) : error ? (
        <Notice kind={error === NO_LYRICS ? "info" : "error"}>
          {error === NO_LYRICS ? "No lyrics found for this track." : error}
        </Notice>
      ) : null}

      {showSynced ? (
        <Box
          flexDirection="column"
          flexShrink={0}
        >
          {syncedLines
            .slice(syncedStart, syncedStart + lineRows)
            .map((line, offset) => {
              const index = syncedStart + offset;
              const isCurrent = index === currentLineIndex;

              return (
                <Box
                  key={index}
                  height={1}
                  flexShrink={0}
                  overflow="hidden"
                >
                  {isCurrent ? (
                    <Text
                      bold
                      wrap="truncate-end"
                    >
                      <Text color={theme.colors.primary}>{ICONS.PLAY} </Text>
                      {karaokeCells ? (
                        karaokeCells.map((cell, i) => (
                          <Text
                            key={i}
                            color={cell.color}
                          >
                            {cell.char}
                          </Text>
                        ))
                      ) : (
                        <Text color={theme.colors.accent}>
                          {line.text || "♪"}
                        </Text>
                      )}
                    </Text>
                  ) : (
                    <Text
                      color={
                        index < currentLineIndex ? theme.colors.dim : undefined
                      }
                      wrap="truncate-end"
                    >
                      {"  "}
                      {line.text || "♪"}
                    </Text>
                  )}
                </Box>
              );
            })}
        </Box>
      ) : null}

      {plainLines.length > 0 ? (
        <Box
          flexDirection="column"
          flexShrink={0}
        >
          {plainLines
            .slice(plainStart, plainStart + lineRows)
            .map((line, offset) => (
              <Box
                key={plainStart + offset}
                height={1}
                flexShrink={0}
                overflow="hidden"
              >
                <Text wrap="truncate-end">
                  {"  "}
                  {line || " "}
                </Text>
              </Box>
            ))}
        </Box>
      ) : null}
    </Screen>
  );
}
