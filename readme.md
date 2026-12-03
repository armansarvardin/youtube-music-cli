<div align="center">

# Y T · M U S I C

**A full-screen, cliamp-style terminal player for YouTube Music**

<p>
  <a href="https://github.com/involvex/youtube-music-cli"><img alt="Fork of involvex/youtube-music-cli" src="https://img.shields.io/badge/fork%20of-involvex%2Fyoutube--music--cli-7aa2f7?style=flat-square"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-9ece6a?style=flat-square"></a>
  <img alt="Built with Ink, React and Bun" src="https://img.shields.io/badge/built%20with-Ink%20%C2%B7%20React%20%C2%B7%20Bun-bb9af7?style=flat-square">
  <img alt="Plays through mpv and yt-dlp" src="https://img.shields.io/badge/plays%20through-mpv%20%2B%20yt--dlp-e0af68?style=flat-square">
</p>

<img src="assets/screenshots/queue.png" alt="The queue screen: the playing track, a live spectrum, a seek bar, the queue, and a player status panel" width="880">

[What's different](#whats-different) · [Screens](#screens) · [Install](#install) · [Keys](#keys) · [Status](#status) · [Credits](#credits)

</div>

---

This is a fork of [involvex/youtube-music-cli](https://github.com/involvex/youtube-music-cli). Everything under the hood is upstream's work: search, playback through mpv, your library, downloads, plugins. What changes is the interface.

The original draws into your scrollback, and several of its screens are taller than the terminal, so the selection walks off screen and the mouse wheel scrolls the whole player away. This version takes the full window, keeps the player in view at all times, and makes every redesigned list fit the space it has. The look is borrowed from [cliamp](https://github.com/bjarneo/cliamp).

## What's different

- **Full screen.** It runs on the terminal's alternate screen, like vim or htop, and your shell comes back untouched when you quit. The mouse wheel moves the selection instead of scrolling the interface out of view.
- **A player deck that never leaves.** The track, time, status, spectrum and seek bar sit above every screen, so you always see what is playing.
- **A live spectrum.** A real FFT of the audio, not an animation. [How it works](#the-spectrum) and how to turn it off are below.
- **It just plays.** Open it and music starts: the last session carries on, and when there is none it shuffles a mix of your favorites and listening history. An empty queue is one `Enter` (or `Space`) away from the same mix. Turn it off with **Settings → Play On Launch**.
- **Lists that fit and follow.** Every list sizes itself to the room it has and scrolls to keep the selection on screen. `↑` `↓`, `PgUp` `PgDn`, `Home` and `End` all work.
- **Playback keys on every screen.** Pause, skip, volume, shuffle and repeat no longer depend on which screen you are on, and `←` `→` now seek.
- **One line of hints.** The bottom line shows the current screen's keys first, then the global ones. `?` opens a scrollable list of every key.
- **Shortcuts with the Russian layout active.** There the `c` key sends `с`; shortcuts now follow the key, not the letter, so you do not have to switch layouts to use the player.
- **It adapts to the window.** The spectrum shrinks and then hides on short terminals, and the status panel appears once there is room for it. Checked from 70×16 up to 160×50.

A few fixes came along with the redesign:

- `Ctrl+C` now ends the process instead of leaving it running in the background.
- A slow stream lookup is no longer reported as "Playback stopped unexpectedly".
- `Enter` on a track plays it even when playback was paused, on every screen.
- With autoplay on, a track that is slow to load is no longer skipped when the suggestions arrive first.
- A radio carried over from the last session keeps finding tracks instead of going silent after one.
- Clearing the queue takes a second press and no longer stops the music: the playing track stays.
- Deleting a playlist works again (`Del`, twice); its old key was the same keypress as download.
- Rebinding a key that is already in use can be confirmed.

## Screens

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/browse.png" alt="Browse: every destination in one list, with its shortcut on the right"></td>
    <td width="50%"><img src="assets/screenshots/search.png" alt="Search: the query, the search type, filters, and ten results with the selected one highlighted"></td>
  </tr>
  <tr>
    <td align="center"><b>Browse</b><br>Everywhere you can go, with the key that jumps straight there.</td>
    <td align="center"><b>Search</b><br>Songs, albums, artists and playlists, with filters.</td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/stats.png" alt="Stats: headline numbers, top tracks and top artists with bars, and a column chart of the last 14 days"></td>
    <td><img src="assets/screenshots/radio.png" alt="Radio: local stations and stations by country in one scrolling list"></td>
  </tr>
  <tr>
    <td align="center"><b>Stats</b><br>What you played, who you played most, and when.</td>
    <td align="center"><b>Radio</b><br>Internet radio by country, with search and favorites.</td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/history.png" alt="History: recently played tracks with the time each one started"></td>
    <td><img src="assets/screenshots/settings.png" alt="Settings: one setting per line with the selected one highlighted"></td>
  </tr>
  <tr>
    <td align="center"><b>History</b><br>Everything you played; <code>Tab</code> flips to the queue.</td>
    <td align="center"><b>Settings</b><br>One line per setting, all 36 reachable.</td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/keys.png" alt="Keys: a scrollable list of every shortcut, grouped by purpose"></td>
    <td><img src="assets/screenshots/compact.png" alt="The queue in an 80 by 24 terminal: the spectrum is hidden and everything still fits"></td>
  </tr>
  <tr>
    <td align="center"><b>Keys</b><br>Every shortcut in one scrollable list.</td>
    <td align="center"><b>Small terminals</b><br>At 80×24 the spectrum steps aside and the list takes the space.</td>
  </tr>
</table>

<sub>The screenshots are rendered from real terminal captures of the running app, shown in Tokyo Night colours. The queue, favorites and listening history in them are demo data, and the session was kept silent, so the spectrum is fed by a test signal rather than the listed track.</sub>

Colours come from your terminal's own palette, so the player matches whatever theme you use. The four built-in themes (Settings → Theme) pick different palette slots.

## Install

You need:

- [mpv](https://mpv.io/) and [yt-dlp](https://github.com/yt-dlp/yt-dlp) for playback
- [Bun](https://bun.sh/) to build (built and tested with 1.4.5)
- Optionally `parec` (PulseAudio or PipeWire's pulse layer) or `pw-record` for the spectrum

```bash
git clone https://github.com/armansarvardin/youtube-music-cli.git
cd youtube-music-cli
bun install
bun run scripts/build-cli.ts
install -Dm755 dist/youtube-music-cli ~/.local/bin/ymc
```

Then run `ymc`. Make sure `~/.local/bin` is on your `PATH`.

> [!NOTE]
> Upstream's install script, npm package, Homebrew formula and Scoop bucket install the **original** interface, not this one. Build from this repository to get the redesign.

Built and tested on Linux (Arch, in kitty and tmux). Nothing in the interface code is specific to Linux, but macOS and Windows have not been tried with this fork, and the spectrum needs PulseAudio or PipeWire.

For development, `bun run dev` starts the app from source. `bun test`, `bun run lint`, `bun run typecheck` and `bun run format:check` are the checks CI runs.

### The spectrum

mpv plays the audio, so the interface never sees the samples. Like [cava](https://github.com/karlstav/cava), the player records the monitor of your default output device with `parec` (or `pw-record`) and runs an FFT over the most recent samples. That has three consequences worth knowing:

- It only records while this player is playing, and stops when you pause.
- It hears the whole output device, so other programs' sound moves the bars too.
- Without either tool the spectrum is simply not shown; nothing else changes.

Turn it off in **Settings → Spectrum Visualizer**.

The bars are painted straight onto the terminal rather than going through the UI renderer, which keeps the cost low: about 1% of one CPU core on the machine this was built on.

## Keys

Press `?` in the app for the full list. Every binding can be changed in **Settings → Custom Keybindings**.

**Playback** (works on every screen)

| Key                   | Action                     |
| --------------------- | -------------------------- |
| `Space`               | Play / pause               |
| `n` / `b`             | Next / previous track      |
| `←` / `→`             | Seek 5 seconds             |
| `Shift+←` / `Shift+→` | Seek 30 seconds            |
| `+` / `-`             | Volume up / down           |
| `<` / `>`             | Slower / faster            |
| `Shift+S`             | Shuffle                    |
| `r`                   | Repeat: off, all, one      |
| `Shift+A`             | Autoplay                   |
| `f`                   | Favorite the playing track |
| `Shift+E`             | Cycle equalizer preset     |

**Moving around**

| Key                | Action                                         |
| ------------------ | ---------------------------------------------- |
| `↑` `↓` or `k` `j` | Move the selection (the mouse wheel works too) |
| `PgUp` / `PgDn`    | Move a page                                    |
| `Home` / `End`     | First / last row                               |
| `Enter`            | Open or play the selected row                  |
| `Esc`              | Back                                           |
| `q`                | Back, or quit from the queue                   |
| `Ctrl+C`           | Quit                                           |

**Screens**

| Key | Screen    | Key       | Screen   |
| --- | --------- | --------- | -------- |
| `1` | Queue     | `/`       | Search   |
| `2` | Browse    | `,`       | Settings |
| `3` | Search    | `?`       | Keys     |
| `4` | Favorites | `l`       | Lyrics   |
| `5` | Playlists | `Shift+H` | History  |

In the queue, `Enter` plays the selected track, `d` removes it and `c` twice clears everything but the playing track. The app opens on the queue.

Two defaults differ from upstream: `←` `→` used to be previous / next (that is now only `b` / `n`), and `q` used to quit only from the player screen.

## Status

Every screen now has the new look: the shell (deck, status panel, hint bar), Queue, Browse, Search, Favorites, Playlists, Smart Playlists, History, Library, Trending, New Releases, Explore, Genres, Suggestions, Radio, Live Streams, Mood Radio, Lyrics, Stats, Offline, Plugins, Import / Export, the AI screens, Account, Settings, the key-binding editor and Keys.

The mini player (`v`) and the Windows immersive mode (`--win32`) are unchanged.

Checked on Linux in tmux at 80×24 and 120×40. The screens that need a signed-in account, an AI provider key, a plugin download or a real import were checked with stand-in data rather than the real services.

---

# Everything else

The rest of this page is upstream's documentation for the parts this fork does not change. Commands are written as `youtube-music-cli`; use `ymc` if you installed it under that name as above.

## Usage

### Interactive Mode

Launch the TUI:

```bash
youtube-music-cli
```

### CLI Commands

```bash
# Play a specific track
youtube-music-cli play <video-id|youtube-url>

# Search for music
youtube-music-cli search "artist or song name"

# Play a playlist
youtube-music-cli playlist <playlist-id>

# Get suggestions based on current track
youtube-music-cli suggestions

# Playback control
youtube-music-cli pause
youtube-music-cli resume
youtube-music-cli skip
youtube-music-cli back

# Sync a YouTube Music playlist to local config
ymc sync <playlist-id|ytm-url>

# Search your synced playlists
ymc sync search "query"

# List your synced playlists
ymc sync list
```

### Authentication

Authenticate with your YouTube Music account to access personalized features (library, playlists, and ad-free playback for Premium users) via the OAuth2 Device Flow or cookie-based auth:

```bash
# Sign in (displays device code and verification URL)
ymc login

# Sign in with a cookies.txt file (useful if OAuth2 is blocked)
ymc login --cookies-file "/path/to/cookies.txt"

# Sign in by extracting cookies from a browser
ymc login --cookies-from-browser edge

# Check current account status
ymc whoami

# Sign out and remove stored credentials
ymc logout
```

**Cookie-based auth** is a fallback for when OAuth2 Device Flow is blocked by YouTube. You can either pass a `cookies.txt` file exported from your browser, or let the CLI extract cookies automatically from Chrome, Edge, Brave, or Firefox. On Windows, browser cookie extraction uses a Python fallback because browsers lock the SQLite database; if you hit that limitation, use `--cookies-file` instead (export from `edge://settings/cookies` or a browser extension).

**Security & Credential Storage:**

- Credentials are stored securely in `~/.youtube-music-cli/credentials.json` with strict file permissions (`0600` on Unix-like systems) so only the owner can read/write them.
- You can also navigate to the **Account** section in the settings view (`Settings → Account`) inside the TUI or immersive mode to view status or sign out.

Launch a fullscreen visual player with real playback, queue controls, and audio visualization. Requires `mpv` and `yt-dlp` (same as normal playback).

```bash
# Standard immersive mode
youtube-music-cli --win32

# Search and play immediately
youtube-music-cli --win32 --search "artist song"

# With disco mode enabled
DISCO_MODE=true youtube-music-cli --win32

# Standalone Windows binary (Bun compile)
bun run build:win32
dist/ymc-win32.exe
```

### Web Companion UI

Every production build (`bun run build`) includes the browser companion at `dist/web/`. No separate `build:web` step is required for users.

```bash
# TUI + web UI (default http://0.0.0.0:3000 → open http://localhost:3000)
youtube-music-cli --web

# Web UI only (no terminal interface)
youtube-music-cli --web-only

# Custom host/port and optional auth token
youtube-music-cli --web --host 127.0.0.1 --port 8080 --web-auth secret
```

Open the printed URL in a browser for synced playback controls, queue, search, volume, shuffle/repeat/autoplay, and dark/light theme. State stays in sync with the CLI over WebSocket (`/ws`).

**Hotkeys in Immersive Mode:**

| Key        | Action                                       |
| ---------- | -------------------------------------------- |
| `/` or `S` | Open search overlay                          |
| `Tab`      | Cycle search type (query view)               |
| `Ctrl+A`   | Edit artist filter                           |
| `Ctrl+L`   | Edit album filter                            |
| `=` / `+`  | Volume up (+5%, player view)                 |
| `-`        | Volume down (-5%, player view)               |
| `+`        | Increase search result limit (query view)    |
| `-`        | Decrease search result limit (query view)    |
| `Shift+D`  | Download selected search result              |
| `Space`    | Play / Pause                                 |
| `F`        | Toggle favorite (current track or search)    |
| `L`        | Library menu (playlists, favorites)          |
| `P`        | Open saved playlist picker                   |
| `E`        | Play all favorites                           |
| `Shift+S`  | Toggle shuffle                               |
| `R`        | Cycle repeat (off → all → one)               |
| `,`        | Open settings overlay (Ctrl+, on WT also)    |
| `M`        | Create mix from search result (results view) |
| `D`        | Toggle disco mode                            |
| `↑` / `↓`  | Navigate lists (overlays)                    |
| `←` / `→`  | Previous / Next track                        |
| `Enter`    | Select / play (overlays)                     |
| `Esc`      | Back / close overlay                         |
| `Q`        | Quit immersive mode                          |
| `Ctrl+C`   | Force quit                                   |

The footer shows shuffle/repeat/disco status on one line and prioritized shortcuts on the next. Random favorite is available from the library menu (`L`). Right-click the system tray icon for **Settings** or **Exit** (uses `assets/icon.ico`).

Global media keys (Alt+Media keys) also work when the terminal is unfocused on Windows with Bun runtime.

**Troubleshooting immersive playback**

- **Track info shows but time does not move / no audio:** Press `Space` to resume. Immersive auto-starts the last session; if mpv was paused externally (screen share, focus loss), the UI now syncs to `PAUSED` — press `Space` again.
- **Screen sharing (Discord, Teams, OBS):** Remote viewers often do not hear your PC audio unless you enable “share computer sound” / system audio capture. That is a Windows capture limitation, not the player routing audio only to you.
- **Requires Bun for Win32 native features:** Global hotkeys and native console title use `@bun-win32/*` via Bun. Run with `bun run dev:win32` or the compiled `ymc-win32.exe` binary.

### Shell completions

Generate shell completion helpers through the lightweight `ymc` alias that ships with the CLI. Run `ymc completions <bash|zsh|powershell|fish>` to print the completion script for your shell, then source it or persist it in your profile:

```bash
# Bash
source <(ymc completions bash)
ymc completions bash >> ~/.bash_completion

# Zsh
source <(ymc completions zsh)

# PowerShell
ymc completions powershell | Out-File -Encoding utf8 $PROFILE
Invoke-Expression (ymc completions powershell)

# Fish
ymc completions fish > ~/.config/fish/completions/ymc.fish
```

If you installed the CLI globally with an alias or script name, make sure `ymc` points at the same binary before generating completions so that the script matches your install path.

### Options

| Flag         | Short | Description                                  |
| ------------ | ----- | -------------------------------------------- |
| `--theme`    | `-t`  | Theme: `dark`, `light`, `midnight`, `matrix` |
| `--volume`   | `-v`  | Initial volume (0-100)                       |
| `--shuffle`  | `-s`  | Enable shuffle mode                          |
| `--repeat`   | `-r`  | Repeat mode: `off`, `all`, `one`             |
| `--headless` |       | Run without TUI                              |
| `--web`      |       | Enable web companion UI (bundled in build)   |
| `--web-only` |       | Web UI only (no TUI)                         |
| `--host`     |       | Web server host (default: `0.0.0.0`)         |
| `--port`     |       | Web server port (default: `3000`)            |
| `--web-auth` |       | Optional auth token for the web server       |
| `--win32`    |       | Immersive fullscreen mode (Windows only)     |
| `--help`     | `-h`  | Show help                                    |

### Examples

```bash
# Launch with matrix theme at 80% volume
youtube-music-cli --theme=matrix --volume=80

# Search and play in headless mode
youtube-music-cli search "lofi beats" --headless

# Play with shuffle enabled
youtube-music-cli play dQw4w9WgXcQ --shuffle
```

## Plugins

Extend youtube-music-cli with plugins!

### Managing Plugins

**TUI Mode:** Press `p` to open the plugins manager.

**CLI Mode:**

```bash
# List installed plugins
youtube-music-cli plugins list

# Install from default repository
youtube-music-cli plugins install adblock

# Install from GitHub URL
youtube-music-cli plugins install https://github.com/user/my-plugin

# Enable/disable
youtube-music-cli plugins enable my-plugin
youtube-music-cli plugins disable my-plugin

# Update
youtube-music-cli plugins update my-plugin

# Remove
youtube-music-cli plugins remove my-plugin
```

### Available Plugins

| Plugin          | Description                             |
| --------------- | --------------------------------------- |
| `adblock`       | Block ads and sponsored content         |
| `lyrics`        | Display synchronized lyrics             |
| `scrobbler`     | Scrobble to Last.fm                     |
| `discord-rpc`   | Discord Rich Presence integration       |
| `notifications` | Desktop notifications for track changes |

### Developing Plugins

See [Plugin Development Guide](docs/PLUGIN_DEVELOPMENT.md) and [Plugin API Reference](docs/PLUGIN_API.md).

```bash
# Start from a template
cp -r templates/plugin-basic my-plugin
cd my-plugin

# Edit plugin.json and index.ts
# Install for testing
youtube-music-cli plugins install /path/to/my-plugin
```

## Configuration

Config is stored in `~/.youtube-music-cli/config.json`:

```json
{
  "theme": "dark",
  "volume": 70,
  "shuffle": false,
  "repeat": "off",
  "streamQuality": "high",
  "downloadsEnabled": false,
  "downloadDirectory": "D:/Music/youtube-music-cli",
  "downloadFormat": "mp3"
}
```

### Stream Quality

| Quality  | Description             |
| -------- | ----------------------- |
| `low`    | 64kbps - Save bandwidth |
| `medium` | 128kbps - Balanced      |
| `high`   | 256kbps+ - Best quality |

### Download Settings

- Enable/disable downloads in **Settings** (`,`).
- Set your download directory in **Settings → Download Folder**.
- Choose format in **Settings → Download Format** (`mp3` or `m4a`).
- Download from the TUI with `Shift+D` (press again to cancel), or headless with `ymc download <track-id|url|playlist-id>`.
- Interrupted yt-dlp downloads keep the partial `.source` file and resume on the next attempt; stream/mpv fallbacks restart from scratch.
- Downloads are saved as:
  - `<downloadDirectory>/<artist>/<album>/<title> [<videoId>].mp3` (or `.m4a`)
- MP3/M4A files are tagged with metadata (`title`, `artist`, `album`) and include cover art when available.
- When a track is available on disk, playback prefers the local file (`preferLocalPlayback`, default `true`; Settings toggle). An index is kept at `~/.youtube-music-cli/downloads-index.json`. Legacy title-only filenames are still detected.

### mpv Extra Args

YMC already launches mpv with `--no-video`, `--force-window=no`, and `--speed` matching the player. If your `mpv.conf` still interferes (or you need flags like `--no-config`), set **Settings → mpv Extra Args** or `"mpvExtraArgs"` in `~/.youtube-music-cli/config.json`.

Example:

```json
"mpvExtraArgs": "--no-config"
```

Args apply on the next track spawn. Conflicting flags (especially a second `--af=`) can break playback. `--input-ipc-server` and disabling idle are stripped so IPC keeps working.

## Troubleshooting

### mpv not found

Ensure mpv is installed and in your PATH:

```bash
mpv --version
```

On startup, the CLI now checks for `mpv` and `yt-dlp`. In interactive terminals it can prompt to run an install command automatically (with explicit confirmation first).

### No audio

1. Check volume isn't muted (`=` to increase)
2. Verify yt-dlp is working: `yt-dlp --version`
3. Try a different track

### TUI rendering issues

If rendering looks wrong, try resizing your terminal window or restarting the app.

### Plugin not loading

1. Check `plugin.json` syntax is valid
2. Verify the plugin is enabled: `youtube-music-cli plugins list`
3. Check logs for errors

## Credits

- [involvex/youtube-music-cli](https://github.com/involvex/youtube-music-cli) by [involvex](https://github.com/involvex) is the player this fork is built on. If you find it useful, [sponsor the original author](https://github.com/sponsors/involvex).
- [cliamp](https://github.com/bjarneo/cliamp) by bjarneo is where the look comes from.
- [Ink](https://github.com/vadimdemedes/ink) renders the interface, and [mpv](https://mpv.io/) with [yt-dlp](https://github.com/yt-dlp/yt-dlp) plays the music.

## License

MIT, the same as upstream. See [LICENSE](LICENSE).
