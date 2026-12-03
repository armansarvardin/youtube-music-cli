// Export playlists to files: pick the format, pick the playlist (or all of
// them), then see where the files went.
import { homedir } from "node:os";

import { Box, Text } from "ink";
import { useCallback, useMemo, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import {
  type ExportFormat,
  getExportService,
} from "../../services/export/export.service.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

type Step = "format" | "playlist" | "exporting" | "result";

type ExportOutcome = {
  playlistName: string;
  success: boolean;
  files: string[];
  error?: string;
};

type ResultLine = {
  kind: "exported" | "file" | "failed";
  text: string;
};

const FORMATS: Array<{ key: ExportFormat; label: string; detail: string }> = [
  { key: "json", label: "JSON", detail: "everything, for re-importing" },
  { key: "m3u8", label: "M3U8", detail: "a playlist file other players read" },
  { key: "both", label: "Both", detail: "JSON and M3U8" },
];
const DEFAULT_FORMAT_INDEX = 2; // both

const STEP_META: Record<Step, string> = {
  format: "1/2 format",
  playlist: "2/2 playlist",
  exporting: "exporting",
  result: "done",
};

const STEP_HINTS: Record<Step, readonly Hint[]> = {
  format: [["Enter", "Next"]],
  playlist: [
    ["Enter", "Export"],
    ["Esc", "Back"],
  ],
  exporting: [],
  result: [["Enter", "Done"]],
};

/** One line per exported playlist, each followed by the files written. */
export function toResultLines(results: readonly ExportOutcome[]): ResultLine[] {
  const lines: ResultLine[] = [];
  for (const result of results) {
    if (result.success) {
      lines.push({ kind: "exported", text: result.playlistName });
      for (const file of result.files) {
        lines.push({ kind: "file", text: file });
      }
    } else {
      lines.push({
        kind: "failed",
        text: `${result.playlistName}: ${result.error ?? "failed"}`,
      });
    }
  }
  return lines;
}

/** "~/..." instead of the full home directory. */
function shortenPath(path: string): string {
  const home = homedir();
  return home && path.startsWith(`${home}/`)
    ? `~${path.slice(home.length)}`
    : path;
}

/** A written file. A long path loses its start, never the file name. */
function FileRow({ selected, path }: { selected: boolean; path: string }) {
  const { theme } = useTheme();

  return (
    <Box width="100%">
      <Box flexShrink={0}>
        <Text
          bold
          color={theme.colors.accent}
        >
          {selected ? "> " : "  "}
        </Text>
        <Text>{"   "}</Text>
      </Box>
      <Box
        flexGrow={1}
        flexBasis={0}
        height={1}
        overflow="hidden"
      >
        <Text
          color={selected ? undefined : theme.colors.dim}
          wrap="truncate-start"
        >
          {shortenPath(path)}
        </Text>
      </Box>
    </Box>
  );
}

export default function ExportLayout() {
  const { dispatch } = useNavigation();
  const config = getConfigService();
  const exportService = getExportService();

  const [step, setStep] = useState<Step>("format");
  const [results, setResults] = useState<ExportOutcome[]>([]);

  const playlists = useMemo(() => config.get("playlists") || [], [config]);
  const resultLines = useMemo(() => toResultLines(results), [results]);

  const goBack = useCallback(() => {
    if (step === "format") {
      dispatch({ category: "GO_BACK" });
    } else if (step === "playlist") {
      setStep("format");
    } else if (step === "result") {
      setStep("format");
      setResults([]);
    }
  }, [step, dispatch]);

  const { selectedIndex: selectedFormat, setPageRows: setFormatPageRows } =
    useListNavigation(FORMATS.length, {
      enabled: step === "format",
      initialIndex: DEFAULT_FORMAT_INDEX,
    });

  // `playlistIndex` -1 means "all playlists".
  const startExport = useCallback(
    async (playlistIndex: number) => {
      setStep("exporting");

      const format = FORMATS[selectedFormat]!.key;

      try {
        if (playlistIndex === -1) {
          const exportResults = await exportService.exportAllPlaylists(
            playlists,
            {
              format,
            },
          );
          setResults(exportResults);
        } else {
          const result = await exportService.exportPlaylist(
            playlists[playlistIndex]!,
            {
              format,
            },
          );
          setResults([result]);
        }
      } catch (error) {
        setResults([
          {
            playlistName: "Error",
            success: false,
            files: [],
            error: error instanceof Error ? error.message : String(error),
          },
        ]);
      } finally {
        setStep("result");
      }
    },
    [selectedFormat, playlists, exportService],
  );

  // Row 0 is "all playlists"; the playlists follow.
  const { selectedIndex: selectedRow, setPageRows: setPlaylistPageRows } =
    useListNavigation(playlists.length + 1, { enabled: step === "playlist" });
  const selectedPlaylist = selectedRow - 1;

  const { selectedIndex: selectedLine, setPageRows: setResultPageRows } =
    useListNavigation(resultLines.length, {
      enabled: step === "result" && resultLines.length > 0,
    });

  useKeyBinding(resolveKeybinding("SELECT"), () => {
    if (step === "format") setStep("playlist");
    else if (step === "playlist") void startExport(selectedPlaylist);
    else if (step === "result") goBack();
  });

  useKeyBinding(resolveKeybinding("BACK"), goBack);

  const failures = results.filter(result => !result.success).length;

  return (
    <Screen
      title="Export"
      meta={STEP_META[step]}
      hints={STEP_HINTS[step]}
    >
      {step === "format" ? (
        <>
          {playlists.length === 0 ? (
            <Notice kind="error">
              No playlists yet. Create or import one first.
            </Notice>
          ) : (
            <Notice>Which file format?</Notice>
          )}
          <ScrollList
            items={FORMATS}
            selectedIndex={selectedFormat}
            onVisibleRowsChange={setFormatPageRows}
            getKey={format => format.key}
            renderItem={(format, _index, selected) => (
              <MenuRow
                selected={selected}
                label={format.label}
                detail={format.detail}
              />
            )}
          />
        </>
      ) : null}

      {step === "playlist" ? (
        <>
          <Notice>Which playlist?</Notice>
          <ScrollList
            items={[null, ...playlists]}
            selectedIndex={selectedRow}
            onVisibleRowsChange={setPlaylistPageRows}
            getKey={(playlist, index) => playlist?.playlistId ?? `all-${index}`}
            renderItem={(playlist, _index, selected) =>
              playlist ? (
                <MenuRow
                  selected={selected}
                  label={playlist.name}
                  trailing={`${playlist.tracks.length} tracks`}
                />
              ) : (
                <MenuRow
                  selected={selected}
                  label="All playlists"
                  trailing={`${playlists.length} playlists`}
                />
              )
            }
          />
        </>
      ) : null}

      {step === "exporting" ? (
        <Notice kind="warning">
          {selectedPlaylist === -1
            ? `Exporting ${playlists.length} playlists…`
            : `Exporting ${playlists[selectedPlaylist]?.name || "playlist"}…`}
        </Notice>
      ) : null}

      {step === "result" ? (
        <>
          {failures === 0 ? (
            <Notice kind="success">✓ Export finished</Notice>
          ) : (
            <Notice kind="error">
              Export finished with {failures}{" "}
              {failures === 1 ? "failure" : "failures"}
            </Notice>
          )}
          <ScrollList
            items={resultLines}
            selectedIndex={selectedLine}
            onVisibleRowsChange={setResultPageRows}
            getKey={(_line, index) => String(index)}
            renderItem={(line, _index, selected) =>
              line.kind === "file" ? (
                <FileRow
                  selected={selected}
                  path={line.text}
                />
              ) : (
                <MenuRow
                  selected={selected}
                  icon={line.kind === "exported" ? "✓" : "✗"}
                  label={line.text}
                  active={line.kind === "exported"}
                />
              )
            }
          />
        </>
      ) : null}
    </Screen>
  );
}
