// Side panel with the playback state at a glance and the key that changes
// each item.
import { Box, Text } from "ink";
import type { ReactNode } from "react";

import { usePlayer } from "../../hooks/usePlayer.ts";
import { useSleepTimer } from "../../hooks/useSleepTimer.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { formatTime } from "../../utils/format.ts";
import SectionHeader from "./SectionHeader.tsx";

export const STATUS_PANEL_WIDTH = 30;
const VOLUME_BAR_WIDTH = 12;

function titleCase(value: string): string {
  return value
    .split("_")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const { theme } = useTheme();

  return (
    <Box
      height={1}
      justifyContent="space-between"
    >
      <Text wrap="truncate-end">
        <Text bold>{label.padEnd(4)}</Text>
        {children}
      </Text>
      {hint ? <Text color={theme.colors.dim}>{hint}</Text> : null}
    </Box>
  );
}

function Tag({ value, active = true }: { value: string; active?: boolean }) {
  const { theme } = useTheme();

  return (
    <Text color={theme.colors.dim}>
      [
      <Text
        bold={active}
        color={active ? theme.colors.accent : theme.colors.dim}
      >
        {value}
      </Text>
      ]
    </Text>
  );
}

export default function StatusPanel() {
  const { theme } = useTheme();
  const { state: player } = usePlayer();
  const { isActive: sleepActive, remainingSeconds } = useSleepTimer();
  const config = getConfigService();

  const volume = Math.max(0, Math.min(100, Math.round(player.volume)));
  const filled = Math.round((volume / 100) * VOLUME_BAR_WIDTH);
  const repeat =
    player.repeat === "one" ? "One" : player.repeat === "all" ? "All" : "Off";
  const source = player.radioIsActive
    ? "Radio"
    : player.playbackMode === "stream"
      ? "Stream"
      : player.mediaSource === "local"
        ? "Local"
        : "YouTube";
  const queueCount = player.queue.length;

  return (
    <Box
      flexDirection="column"
      width={STATUS_PANEL_WIDTH}
      flexShrink={0}
    >
      <SectionHeader title="Player" />
      <Row
        label="VOL"
        hint="+ -"
      >
        <Text color={theme.colors.primary}>{"█".repeat(filled)}</Text>
        <Text color={theme.colors.dim}>
          {"░".repeat(VOLUME_BAR_WIDTH - filled)} {volume}%
        </Text>
      </Row>
      <Row
        label="SHF"
        hint="S"
      >
        <Tag
          value={player.shuffle ? "On" : "Off"}
          active={player.shuffle}
        />
      </Row>
      <Row
        label="RPT"
        hint="r"
      >
        <Tag
          value={repeat}
          active={player.repeat !== "off"}
        />
      </Row>
      <Row
        label="AUT"
        hint="A"
      >
        <Tag
          value={player.autoplay ? "On" : "Off"}
          active={player.autoplay}
        />
      </Row>
      <Row
        label="SPD"
        hint="< >"
      >
        <Tag
          value={`${player.speed || 1}x`}
          active={(player.speed || 1) !== 1}
        />
      </Row>
      <Row
        label="EQ"
        hint="E"
      >
        <Tag value={titleCase(config.get("equalizerPreset") ?? "flat")} />
      </Row>
      <Row label="SRC">
        <Tag value={source} />
        {queueCount > 0 ? (
          <Text color={theme.colors.dim}>
            {" "}
            {Math.min(player.queuePosition + 1, queueCount)}/{queueCount}
          </Text>
        ) : null}
      </Row>
      {sleepActive && remainingSeconds !== null ? (
        <Row label="SLP">
          <Tag value={formatTime(remainingSeconds)} />
        </Row>
      ) : null}
    </Box>
  );
}
