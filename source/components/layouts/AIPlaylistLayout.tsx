// AI playlist: describe what you want to hear, get a playlist to play or save.
import { Box } from "ink";
import { useCallback, useMemo, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useViewport } from "../../contexts/viewport.context.tsx";
import {
  type AIPlaylistResult,
  useAIPlaylist,
} from "../../hooks/use-ai-playlist.ts";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { logger } from "../../services/logger/logger.service.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { truncate } from "../../utils/format.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import PromptInput from "../ai/PromptInput.tsx";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";
import TrackRow from "../shell/TrackRow.tsx";

const SAVED_ICON = "≡";
/** Longest playlist name shown in the heading above the results. */
const HEADING_NAME_WIDTH = 32;

type Phase = "input" | "generating" | "results";

export default function AIPlaylistLayout() {
  const { dispatch } = useNavigation();
  const { state: player, play, setQueue } = usePlayer();
  const viewport = useViewport();
  const configService = getConfigService();
  const { generatePlaylist, savePlaylist, loadPlaylists } = useAIPlaylist();

  const [phase, setPhase] = useState<Phase>("input");
  const [input, setInput] = useState("");
  const [generatedPlaylist, setGeneratedPlaylist] =
    useState<AIPlaylistResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedPlaylists, setSavedPlaylists] = useState<
    Array<{ id: string; name: string; trackCount: number }>
  >(() => {
    const playlists = loadPlaylists();
    return playlists.map(p => ({
      id: p.id,
      name: p.name,
      trackCount: p.tracks.length,
    }));
  });

  // The results are shown as tracks; ones the search could not match keep
  // their "search:" id and cannot be played.
  const resultTracks = useMemo<Track[]>(
    () =>
      (generatedPlaylist?.tracks ?? []).map(track => ({
        videoId: track.videoId,
        title: track.title,
        artists: track.artists.map(name => ({ name, artistId: "" })),
        duration: track.duration,
      })),
    [generatedPlaylist],
  );
  const { selectedIndex, setSelectedIndex, setPageRows } = useListNavigation(
    resultTracks.length,
    { enabled: phase === "results" },
  );

  const llmEnabled = configService.getLLMEnabled();
  function refreshSavedPlaylists() {
    const playlists = loadPlaylists();
    setSavedPlaylists(
      playlists.map(p => ({
        id: p.id,
        name: p.name,
        trackCount: p.tracks.length,
      })),
    );
  }

  useKeyboardBlocker(phase === "input");

  async function handleGenerate() {
    if (!input.trim()) return;
    if (!llmEnabled) {
      setError(
        'AI not configured. Please set up your API key in Settings (press ",")',
      );
      return;
    }

    setPhase("generating");
    setError(null);

    try {
      const result = await generatePlaylist(input.trim(), 20);
      if (result.tracks.length === 0) {
        setError("No tracks generated. Try a different prompt.");
        setPhase("input");
      } else {
        setGeneratedPlaylist(result);
        setPhase("results");
        setSelectedIndex(0);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const debugConfig = configService.getLLMConfig();
      const detail = {
        provider: debugConfig?.provider ?? "(auto)",
        model: debugConfig?.model ?? "(default)",
        endpoint: debugConfig?.endpoint || debugConfig?.baseUrl || "(default)",
        error: message,
      };
      logger.debug("AIPlaylist", "Playlist generation failed", detail);
      if (logger.isVerbose()) {
        console.error("Error generating playlist:", err);
        console.log(
          "Configured Provider:",
          detail.provider,
          ", Model:",
          detail.model,
          ", Endpoint:",
          detail.endpoint,
        );
      }
      setError(`Failed to generate playlist: ${message}`);
      setPhase("input");
    }
  }

  function handlePlay() {
    if (generatedPlaylist) {
      const tracks = generatedPlaylist.tracks
        .map(t => ({
          videoId: t.videoId.startsWith("search:") ? "" : t.videoId,
          title: t.title,
          artists: t.artists.map(a => ({ name: a, artistId: "" })),
          duration: t.duration,
        }))
        .filter(t => t.videoId);

      if (tracks.length > 0) {
        setQueue(
          tracks as unknown as import("../../types/youtube-music.types.ts").Track[],
        );
        const firstTrack = tracks[0];
        if (firstTrack) {
          play(firstTrack);
        }
      } else {
        setError(
          "No playable tracks found. The searches returned no matches — try a different prompt.",
        );
      }
    }
  }

  function handleSave() {
    if (generatedPlaylist) {
      savePlaylist(generatedPlaylist.playlist);
      refreshSavedPlaylists();
      setError(null);
      // Show saved confirmation briefly
      setGeneratedPlaylist(prev =>
        prev
          ? {
              ...prev,
              playlist: { ...prev.playlist, name: prev.playlist.name + " ✓" },
            }
          : null,
      );
      setTimeout(() => {
        if (generatedPlaylist) {
          setGeneratedPlaylist(prev =>
            prev
              ? {
                  ...prev,
                  playlist: {
                    ...prev.playlist,
                    name: generatedPlaylist.playlist.name,
                  },
                }
              : null,
          );
        }
      }, 1500);
    }
  }

  function handleRerun() {
    setPhase("input");
    setGeneratedPlaylist(null);
    setSelectedIndex(0);
  }

  function handleModify() {
    // For now, just rerun with same prompt - future enhancement could open chat
    handleRerun();
  }

  // Esc leaves the way it came. (It used to jump to Browse, which put this
  // screen on the back stack: q then led straight back into the prompt.)
  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);

  useKeyBinding(resolveKeybinding("BACK"), goBack);

  useKeyBinding(resolveKeybinding("SELECT"), () => {
    if (phase === "input") handleGenerate();
    else if (phase === "results") handlePlay();
  });

  useKeyBinding(["s"], handleSave);
  useKeyBinding(["r"], handleRerun);
  useKeyBinding(["a"], handleModify);

  if (phase === "results" && generatedPlaylist) {
    const hints: Hint[] = [
      ["Enter", "Play all"],
      ["s", "Save"],
      ["r", "New prompt"],
    ];
    const positionWidth = String(resultTracks.length).length;

    return (
      <Screen
        title="AI Playlist"
        meta={`${truncate(generatedPlaylist.playlist.name, HEADING_NAME_WIDTH)} · ${
          selectedIndex + 1
        }/${resultTracks.length}`}
        hints={hints}
      >
        <ScrollList
          items={resultTracks}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={(track, index) => `${track.videoId}-${index}`}
          renderItem={(track, index, selected) => (
            <TrackRow
              track={track}
              selected={selected}
              position={index + 1}
              positionWidth={positionWidth}
              playing={player.currentTrack?.videoId === track.videoId}
              trailing={
                track.videoId.startsWith("search:") ? "no match" : undefined
              }
            />
          )}
        />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </Screen>
    );
  }

  if (phase === "generating") {
    return (
      <Screen
        title="AI Playlist"
        meta="generating"
        hints={[]}
      >
        <Notice>Generating a playlist for "{input.trim()}"...</Notice>
        <Notice>This may take a few seconds.</Notice>
      </Screen>
    );
  }

  return (
    <Screen
      title="AI Playlist"
      meta={llmEnabled ? "describe it" : "AI is off"}
      hints={[
        ["Enter", "Generate"],
        ["Esc", "Back"],
      ]}
    >
      <PromptInput
        label="Prompt"
        value={input}
        onChange={setInput}
        onSubmit={() => {
          void handleGenerate();
        }}
        placeholder="a song, a mood like 'relaxing evening jazz', or a YouTube Music URL"
        width={viewport?.columns ?? 80}
      />
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : llmEnabled ? null : (
        <Notice kind="warning">
          AI is not set up yet: turn on AI Assistant in Settings and add an API
          key.
        </Notice>
      )}
      {savedPlaylists.length > 0 ? (
        <>
          <Box
            height={1}
            flexShrink={0}
          />
          <SectionHeader
            title="Saved"
            meta={String(savedPlaylists.length)}
          />
          <ScrollList
            items={savedPlaylists}
            selectedIndex={0}
            getKey={playlist => playlist.id}
            renderItem={playlist => (
              <MenuRow
                selected={false}
                icon={SAVED_ICON}
                label={playlist.name}
                detail={
                  playlist.trackCount === 1
                    ? "1 track"
                    : `${playlist.trackCount} tracks`
                }
              />
            )}
          />
        </>
      ) : null}
    </Screen>
  );
}
