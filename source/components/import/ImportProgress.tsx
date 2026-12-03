// Import progress: what is happening, a bar, and the track being matched.
import { Box, Text } from "ink";
import { useEffect, useState } from "react";

import { useTheme } from "../../hooks/useTheme.ts";
import type { ImportProgress } from "../../types/import.types.ts";
import Notice from "../shell/Notice.tsx";

interface Props {
  progress: ImportProgress;
}

const PROGRESS_BLOCKS = 24;

function getStatusLabel(status: ImportProgress["status"]): string {
  switch (status) {
    case "fetching":
      return "Fetching playlist…";
    case "matching":
      return "Matching tracks…";
    case "creating":
      return "Creating playlist…";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return "Starting…";
  }
}

function getStatusKind(
  status: ImportProgress["status"],
): "info" | "error" | "success" | "warning" {
  switch (status) {
    case "completed":
      return "success";
    case "failed":
    case "cancelled":
      return "error";
    default:
      return "warning";
  }
}

export default function ImportProgress({ progress }: Props) {
  const { theme } = useTheme();
  const [animatedBlocks, setAnimatedBlocks] = useState(0);

  // Animate progress blocks
  useEffect(() => {
    if (progress.total > 0) {
      const targetBlocks = Math.floor(
        (progress.current / progress.total) * PROGRESS_BLOCKS,
      );
      const delay = Math.max(50, 500 / PROGRESS_BLOCKS); // Max 500ms total animation

      const interval = setInterval(() => {
        setAnimatedBlocks(prev => {
          if (prev >= targetBlocks) {
            clearInterval(interval);
            return prev;
          }
          return prev + 1;
        });
      }, delay);

      return () => clearInterval(interval);
    }
    return undefined;
  }, [progress]);

  const completedBlocks = Math.min(animatedBlocks, PROGRESS_BLOCKS);
  const progressPercent =
    progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <>
      <Notice kind={getStatusKind(progress.status)}>
        {getStatusLabel(progress.status)}
      </Notice>

      <Box
        flexShrink={0}
        height={1}
        overflow="hidden"
      >
        <Text wrap="truncate-end">
          {"  "}
          {progress.total > 0 ? (
            <>
              <Text color={theme.colors.primary}>
                {"█".repeat(completedBlocks)}
              </Text>
              <Text color={theme.colors.dim}>
                {"░".repeat(PROGRESS_BLOCKS - completedBlocks)}{" "}
              </Text>
            </>
          ) : null}
          <Text color={theme.colors.dim}>
            {progress.total > 0 ? `${progressPercent}%` : "…"} ·{" "}
            {progress.current}/{progress.total || "?"}{" "}
            {progress.total === 1 ? "track" : "tracks"}
          </Text>
        </Text>
      </Box>

      {progress.currentTrack && progress.status === "matching" ? (
        <Notice>{progress.currentTrack}</Notice>
      ) : null}
      {progress.message ? <Notice>{progress.message}</Notice> : null}
    </>
  );
}
