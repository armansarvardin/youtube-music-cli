// One track in a list: "> ▶  3. Artist - Title · Album            3:45"
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { formatTime } from "../../utils/format.ts";
import { ICONS } from "../../utils/icons.ts";

type Props = {
  track: Track;
  selected: boolean;
  /** 1-based position shown before the title. */
  position?: number;
  /** Width reserved for the position, so titles line up. */
  positionWidth?: number;
  playing?: boolean;
  favorite?: boolean;
  /** Dim text after the title instead of the album (e.g. "played 2h ago"). */
  detail?: string;
  /** Short dim text before the duration (e.g. a play count or "LOCAL"). */
  trailing?: string;
};

export default function TrackRow({
  track,
  selected,
  position,
  positionWidth = 0,
  playing = false,
  favorite = false,
  detail,
  trailing,
}: Props) {
  const { theme } = useTheme();
  const artists = track.artists?.map(artist => artist.name).join(", ");
  const title = artists ? `${artists} - ${track.title}` : track.title;
  const secondary = detail ?? track.album?.name;
  const titleColor = playing
    ? theme.colors.accent
    : selected
      ? theme.colors.text
      : undefined;

  return (
    <Box width="100%">
      <Box flexShrink={0}>
        <Text
          bold
          color={theme.colors.accent}
        >
          {selected ? ">" : " "}
        </Text>
        <Text
          bold
          color={theme.colors.primary}
        >
          {playing ? `${ICONS.PLAY} ` : "  "}
        </Text>
        {position !== undefined ? (
          <Text color={selected || playing ? undefined : theme.colors.dim}>
            {String(position).padStart(positionWidth)}.{" "}
          </Text>
        ) : null}
      </Box>
      <Box
        flexGrow={1}
        flexBasis={0}
        height={1}
        overflow="hidden"
      >
        <Text
          bold={selected || playing}
          color={titleColor}
          wrap="truncate-end"
        >
          {title}
          {secondary ? (
            <Text
              bold={false}
              color={theme.colors.dim}
            >
              {" "}
              · {secondary}
            </Text>
          ) : null}
        </Text>
      </Box>
      <Box flexShrink={0}>
        {favorite ? (
          <Text color={theme.colors.error}> {ICONS.HEART}</Text>
        ) : null}
        {trailing ? <Text color={theme.colors.dim}> {trailing}</Text> : null}
        {track.duration ? (
          <Text color={theme.colors.dim}> {formatTime(track.duration)}</Text>
        ) : null}
      </Box>
    </Box>
  );
}
