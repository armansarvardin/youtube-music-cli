// One search result. Songs look like every other track row; albums, artists
// and playlists show their name, a detail and their kind at the right edge.
import type {
  Album,
  Artist,
  Playlist,
  SearchResult,
  Track,
} from "../../types/youtube-music.types.ts";
import MenuRow from "../shell/MenuRow.tsx";
import TrackRow from "../shell/TrackRow.tsx";

type Props = {
  result: SearchResult;
  selected: boolean;
  playing?: boolean;
  favorite?: boolean;
};

const KIND_LABELS: Record<Exclude<SearchResult["type"], "song">, string> = {
  album: "Album",
  artist: "Artist",
  playlist: "Playlist",
};

function artistNames(artists: readonly Artist[] | undefined): string {
  return (artists ?? [])
    .map(artist => artist.name)
    .filter(Boolean)
    .join(", ");
}

/** Name and dim detail for a result that is not a song. */
export function describeResult(result: SearchResult): {
  label: string;
  detail?: string;
} {
  if (result.type === "album") {
    const album = result.data as Album;
    return {
      label: album.name || "Unknown album",
      detail: artistNames(album.artists) || undefined,
    };
  }

  if (result.type === "playlist") {
    const playlist = result.data as Playlist;
    const count = playlist.tracks?.length ?? 0;
    return {
      label: playlist.name || "Unknown playlist",
      detail: count > 0 ? `${count} tracks` : undefined,
    };
  }

  const data = result.data as Partial<Artist> & { title?: string };
  return { label: data.name || data.title || "Unknown" };
}

export default function ResultRow({
  result,
  selected,
  playing = false,
  favorite = false,
}: Props) {
  if (result.type === "song") {
    return (
      <TrackRow
        track={result.data as Track}
        selected={selected}
        playing={playing}
        favorite={favorite}
      />
    );
  }

  const { label, detail } = describeResult(result);
  return (
    <MenuRow
      selected={selected}
      // A track row keeps two columns for its playing mark; the extra space
      // lines these names up with the song titles around them.
      label={label}
      indent={1}
      detail={detail}
      trailing={KIND_LABELS[result.type]}
    />
  );
}
