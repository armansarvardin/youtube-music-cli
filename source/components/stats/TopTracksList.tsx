// Most played tracks, each with a bar scaled to the top one.
import { Box } from "ink";

import type { TopTrack } from "../../types/stats.types.ts";
import Notice from "../shell/Notice.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";
import BarRow from "./BarRow.tsx";

type Props = {
  tracks: TopTrack[];
  /** How many tracks there is room for. */
  maxRows: number;
  /** Width of the column this list is drawn in. */
  width: number;
};

export function getBarWidth(width: number): number {
  return Math.max(4, Math.min(16, Math.floor(width / 6)));
}

export default function TopTracksList({ tracks, maxRows, width }: Props) {
  const visible = tracks.slice(0, Math.max(0, maxRows));
  const maxPlayCount = tracks[0]?.playCount ?? 1;
  const countWidth = String(maxPlayCount).length;

  return (
    <Box
      flexDirection="column"
      flexShrink={0}
    >
      <SectionHeader title="Top Tracks" />
      {tracks.length === 0 ? <Notice>No track data yet.</Notice> : null}
      {visible.map((item, index) => {
        const artists = item.track.artists?.map(a => a.name).join(", ");
        return (
          <BarRow
            key={item.track.videoId}
            position={index + 1}
            positionWidth={String(visible.length).length}
            label={
              artists ? `${artists} - ${item.track.title}` : item.track.title
            }
            value={item.playCount}
            max={maxPlayCount}
            barWidth={getBarWidth(width)}
            trailing={`${String(item.playCount).padStart(countWidth)} ${item.playCount === 1 ? "play " : "plays"}`}
          />
        );
      })}
    </Box>
  );
}
