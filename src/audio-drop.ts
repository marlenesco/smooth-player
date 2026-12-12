import { strings } from "./i18n/strings.js";
import type { AudioTrack } from "./types.js";

const MAX_PLAYLIST_BYTES = 1024 * 1024;
const MAX_TRACKS = 1000;

function isPlaylist(file: File): boolean {
  return /\.m3u8?$/i.test(file.name) || /^(application|audio)\/(vnd\.apple\.mpegurl|x-mpegurl)$/i.test(file.type);
}

function isAudio(file: File): boolean {
  return file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(file.name);
}

function baseName(value: string): string {
  const name = value.split(/[?#]/, 1)[0]?.split(/[\\/]/).pop() ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function playlistUrl(line: string, origins?: readonly string[]): string | null {
  try {
    const url = new URL(line, window.location.href);
    if (url.username || url.password) return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && url.origin === window.location.origin)) {
      return null;
    }
    if (origins && !origins.includes(url.origin)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function parsePlaylist(
  content: string,
  files: File[],
  localUrl: (file: File) => string,
  origins?: readonly string[],
): AudioTrack[] {
  const localFiles = new Map(files.map((file) => [file.name.toLowerCase(), file]));
  const tracks: AudioTrack[] = [];
  let title = "";
  let entries = 0;

  for (const [raw] of content.matchAll(/[^\r\n]+/g)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      const comma = line.indexOf(",");
      title = comma < 0 ? "" : line.slice(comma + 1).trim();
      continue;
    }
    if (line.startsWith("#")) continue;
    if (++entries > MAX_TRACKS) throw new Error(strings.errors.dropLimitExceeded);

    const name = baseName(line);
    const file = localFiles.get(name.toLowerCase());
    const src = file ? localUrl(file) : playlistUrl(line, origins);
    if (src) {
      const track: AudioTrack = {
        id: `dropped-m3u-${Date.now()}-${entries}`,
        src,
        metadata: {
          title: title || name.replace(/\.[^/.]+$/, "") || strings.track.unknownTitle,
          artist: file ? strings.track.localFileArtist : strings.track.m3uArtist,
        },
      };
      if (file?.type) track.type = file.type;
      tracks.push(track);
    }
    title = "";
  }
  return tracks;
}

export async function readAudioDrop(files: FileList, origins?: readonly string[]) {
  if (files.length > MAX_TRACKS + 1) throw new Error(strings.errors.dropLimitExceeded);
  const items = Array.from(files);
  const playlist = items.find(isPlaylist);
  const audio = items.filter((file) => !isPlaylist(file) && isAudio(file));
  if (audio.length > MAX_TRACKS || (playlist && playlist.size > MAX_PLAYLIST_BYTES)) {
    throw new Error(strings.errors.dropLimitExceeded);
  }

  const urls = new Map<File, string>();
  const localUrl = (file: File): string => {
    const url = urls.get(file) ?? URL.createObjectURL(file);
    urls.set(file, url);
    return url;
  };
  const dispose = () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
  };

  try {
    const tracks = playlist
      ? parsePlaylist(await playlist.text(), audio, localUrl, origins)
      : audio.map((file, index): AudioTrack => ({
          id: `dropped-${Date.now()}-${index}`,
          src: localUrl(file),
          ...(file.type ? { type: file.type } : {}),
          metadata: {
            title: file.name.replace(/\.[^/.]+$/, ""),
            artist: strings.track.localFileArtist,
          },
        }));
    const file = playlist ?? audio[0];
    const track = tracks[0];
    if (!file || !track) throw new Error(strings.errors.noPlayableTracksDropped);
    const kind = playlist ? "playlist" as const : "audio" as const;
    return { payload: { file, track, tracks, kind }, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
