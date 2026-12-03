// Import a playlist from Spotify or YouTube: pick the source, paste the
// link, optionally name it, then watch it being matched.
import { Text } from "ink";
import { useCallback, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getImportService } from "../../services/import/import.service.ts";
import type { ImportProgress, ImportSource } from "../../types/import.types.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import InputLine from "../shell/InputLine.tsx";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";
import ImportProgressComponent from "./ImportProgress.tsx";

type Step = "source" | "url" | "name" | "importing" | "result";

const SOURCES: Array<{ key: ImportSource; label: string; example: string }> = [
  {
    key: "spotify",
    label: "Spotify",
    example: "https://open.spotify.com/playlist/...",
  },
  {
    key: "youtube",
    label: "YouTube",
    example: "https://www.youtube.com/playlist?list=...",
  },
];

const STEP_META: Record<Step, string> = {
  source: "1/3 source",
  url: "2/3 link",
  name: "3/3 name",
  importing: "importing",
  result: "done",
};

const STEP_HINTS: Record<Step, readonly Hint[]> = {
  source: [["Enter", "Next"]],
  url: [
    ["Enter", "Next"],
    ["Esc", "Back"],
  ],
  name: [
    ["Enter", "Import"],
    ["Esc", "Skip"],
  ],
  importing: [],
  result: [["Enter", "Done"]],
};

export default function ImportLayout() {
  const { theme } = useTheme();
  const { dispatch } = useNavigation();
  const importService = getImportService();

  const [step, setStep] = useState<Step>("source");
  const [url, setUrl] = useState("");
  const [customName, setCustomName] = useState("");
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<{
    playlistName: string;
    matched: number;
    total: number;
    errors: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errors = result?.errors ?? [];

  const { selectedIndex: selectedSource, setPageRows: setSourcePageRows } =
    useListNavigation(SOURCES.length, { enabled: step === "source" });

  const startImport = useCallback(async () => {
    setStep("importing");
    setError(null);

    try {
      const unsubscribe = importService.onProgress(prog => {
        setProgress(prog);
      });

      const source = SOURCES[selectedSource]!.key;
      const importResult = await importService.importPlaylist(
        source,
        url,
        customName || undefined,
      );

      unsubscribe();

      setResult({
        playlistName: importResult.playlistName,
        matched: importResult.matched,
        total: importResult.total,
        errors: importResult.errors,
      });
      setStep("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStep("source");
    }
  }, [selectedSource, url, customName, importService]);

  const goBack = useCallback(() => {
    if (step === "source") {
      dispatch({ category: "GO_BACK" });
    } else if (step === "url") {
      setStep("source");
    } else if (step === "name") {
      // Name is optional: Escape skips it and starts the import.
      void startImport();
    } else if (step === "result") {
      setStep("source");
      setResult(null);
    }
  }, [step, dispatch, startImport]);

  const submitUrl = useCallback(() => {
    if (url.trim()) {
      setStep("name");
    }
  }, [url]);

  const submitName = useCallback(() => {
    void startImport();
  }, [startImport]);

  // The errors of a finished import scroll like any other list.
  const { selectedIndex: selectedError, setPageRows: setErrorPageRows } =
    useListNavigation(errors.length, {
      enabled: step === "result" && errors.length > 0,
    });

  useKeyBinding(resolveKeybinding("SELECT"), () => {
    if (step === "source") setStep("url");
    else if (step === "url") submitUrl();
    else if (step === "name") submitName();
    else if (step === "result") goBack();
  });

  // Block global shortcuts while typing the URL/name so pasted text can't
  // trigger app actions. Escape still works via the bypass BACK handler.
  const isTypingStep = step === "url" || step === "name";
  useKeyboardBlocker(isTypingStep);
  useKeyBinding(resolveKeybinding("BACK"), goBack, { bypassBlock: true });

  const source = SOURCES[selectedSource]!;

  return (
    <Screen
      title="Import"
      meta={STEP_META[step]}
      hints={STEP_HINTS[step]}
    >
      {error ? <Notice kind="error">Error: {error}</Notice> : null}

      {step === "source" ? (
        <>
          <Notice>Where is the playlist you want to bring in?</Notice>
          <ScrollList
            items={SOURCES}
            selectedIndex={selectedSource}
            onVisibleRowsChange={setSourcePageRows}
            getKey={item => item.key}
            renderItem={(item, _index, selected) => (
              <MenuRow
                selected={selected}
                label={item.label}
                detail={item.example}
              />
            )}
          />
        </>
      ) : null}

      {step === "url" ? (
        <>
          <Notice>Paste the {source.label} playlist link or its ID.</Notice>
          <InputLine
            label="Link"
            value={url}
            onChange={setUrl}
            onSubmit={submitUrl}
            placeholder={source.example}
          />
        </>
      ) : null}

      {step === "name" ? (
        <>
          <Notice>
            Name for the new playlist. Leave it empty to keep the original.
          </Notice>
          <InputLine
            label="Name"
            value={customName}
            onChange={setCustomName}
            onSubmit={submitName}
            placeholder="original name"
          />
        </>
      ) : null}

      {step === "importing" ? (
        progress ? (
          <ImportProgressComponent progress={progress} />
        ) : (
          <Notice kind="warning">Starting…</Notice>
        )
      ) : null}

      {step === "result" && result ? (
        <>
          <Notice kind="success">✓ Imported {result.playlistName}</Notice>
          <Notice>
            Matched <Text color={theme.colors.primary}>{result.matched}</Text>/
            {result.total} tracks
          </Notice>
          {errors.length > 0 ? (
            <>
              <SectionHeader
                title="Errors"
                meta={`${selectedError + 1}/${errors.length}`}
              />
              <ScrollList
                items={errors}
                selectedIndex={selectedError}
                onVisibleRowsChange={setErrorPageRows}
                getKey={(_item, index) => String(index)}
                renderItem={(item, _index, selected) => (
                  <MenuRow
                    selected={selected}
                    icon="!"
                    label={item}
                  />
                )}
              />
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
