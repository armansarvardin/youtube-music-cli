// Most played artists, each with a bar scaled to the top one.
import { Box } from "ink";

import type { TopArtist } from "../../types/stats.types.ts";
import Notice from "../shell/Notice.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";
import BarRow from "./BarRow.tsx";
import { getBarWidth } from "./TopTracksList.tsx";

type Props = {
  artists: TopArtist[];
  /** How many artists there is room for. */
  maxRows: number;
  /** Width of the column this list is drawn in. */
  width: number;
};

export default function TopArtistsList({ artists, maxRows, width }: Props) {
  const visible = artists.slice(0, Math.max(0, maxRows));
  const maxPlayCount = artists[0]?.playCount ?? 1;
  const countWidth = String(maxPlayCount).length;

  return (
    <Box
      flexDirection="column"
      flexShrink={0}
    >
      <SectionHeader title="Top Artists" />
      {artists.length === 0 ? <Notice>No artist data yet.</Notice> : null}
      {visible.map((artist, index) => (
        <BarRow
          key={artist.name}
          position={index + 1}
          positionWidth={String(visible.length).length}
          label={artist.name}
          detail={`${artist.uniqueTracks} ${artist.uniqueTracks === 1 ? "track" : "tracks"}`}
          value={artist.playCount}
          max={maxPlayCount}
          barWidth={getBarWidth(width)}
          trailing={`${String(artist.playCount).padStart(countWidth)} ${artist.playCount === 1 ? "play " : "plays"}`}
        />
      ))}
    </Box>
  );
}
