import { afterEach, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const __fileTeardowns = [];
afterEach(() => {
  while (__fileTeardowns.length) {
    const fn = __fileTeardowns.pop();
    fn();
  }
});

function makeTempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), "ymc-lyrics-test-"));
  __fileTeardowns.push(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

// Parse fetch input into a real URL so mock routing matches exact hosts and
// paths (avoids CodeQL js/incomplete-url-substring-sanitization).
function toUrl(input) {
  return new URL(String(input instanceof Request ? input.url : input));
}

const isMusixmatchEndpoint = (url, endpoint) =>
  url.host === "apic-desktop.musixmatch.com" &&
  url.pathname.endsWith(`/${endpoint}`);

test("lyrics: parseRichsyncBody maps richsync JSON to timed lines", async () => {
  const { parseRichsyncBody } =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const rawBody = JSON.stringify([
    {
      ts: 1.5,
      te: 5,
      x: "Hello world",
      l: [
        { c: "Hello", o: 0 },
        { c: " ", o: 500 },
        { c: "world", o: 800 },
      ],
    },
    {
      ts: 0.2,
      te: 1,
      x: "",
      l: [],
    },
  ]);

  const lines = parseRichsyncBody(rawBody);

  expect(lines.length).toBe(1);
  expect(lines[0]?.start).toBe(1.5);
  expect(lines[0]?.end).toBe(5);
  expect(lines[0]?.text).toBe("Hello world");
  expect(lines[0]?.words.map(word => word.text)).toEqual([
    "Hello",
    " ",
    "world",
  ]);
  // word time = line start + offset ms / 1000
  expect(lines[0]?.words[0]?.time).toBeCloseTo(1.5);
  expect(lines[0]?.words[2]?.time).toBeCloseTo(2.3);
});

test("lyrics: parseRichsyncBody sorts lines and rejects malformed input", async () => {
  const { parseRichsyncBody } =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const unsorted = JSON.stringify([
    { ts: 10, te: 12, x: "second", l: [] },
    { ts: 1, te: 3, x: "first", l: [] },
  ]);
  const sorted = parseRichsyncBody(unsorted);
  expect(sorted.map(line => line.text)).toEqual(["first", "second"]);

  expect(parseRichsyncBody("not json")).toEqual([]);
  expect(parseRichsyncBody(JSON.stringify({ nope: true }))).toEqual([]);
  expect(parseRichsyncBody(JSON.stringify([{ x: "no timestamps" }]))).toEqual(
    [],
  );
});

test("lyrics: parseMusixmatchSearchPayload prefers exact name match", async () => {
  const { parseMusixmatchSearchPayload } =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const payload = {
    message: {
      header: { status_code: 200 },
      body: {
        track_list: [
          {
            track: {
              track_id: 111,
              commontrack_id: 900,
              track_name: "Test Song (Live)",
              artist_name: "Tester",
              has_richsync: true,
            },
          },
          {
            track: {
              track_id: 42,
              commontrack_id: 7,
              track_name: "Test Song",
              artist_name: "The Testers",
              has_richsync: 1,
            },
          },
          {
            track: {
              track_id: 222,
              commontrack_id: 901,
              track_name: "Unrelated",
              artist_name: "Someone Else",
              has_richsync: false,
            },
          },
        ],
      },
    },
  };

  const info = parseMusixmatchSearchPayload(payload, "Test Song", "Tester");
  expect(info?.trackId).toBe("42");
  expect(info?.commonTrackId).toBe("7");
  expect(info?.hasRichsync).toBe(true);

  const noArtistMatch = parseMusixmatchSearchPayload(
    payload,
    "Test Song",
    "Someone Else",
  );
  // no track named "Test Song" belongs to this artist
  expect(noArtistMatch).toBeNull();
});

test("lyrics: parseMusixmatchSearchPayload falls back to partial match", async () => {
  const { parseMusixmatchSearchPayload } =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const payload = {
    message: {
      body: {
        track_list: [
          {
            track: {
              track_id: 55,
              commontrack_id: 66,
              track_name: "Midnight City (Remastered 2016)",
              artist_name: "M83",
              has_richsync: true,
            },
          },
        ],
      },
    },
  };

  expect(
    parseMusixmatchSearchPayload(payload, "Midnight City", "M83")?.trackId,
  ).toBe("55");
  expect(
    parseMusixmatchSearchPayload(payload, "Missing Song", "M83"),
  ).toBeNull();
  expect(parseMusixmatchSearchPayload({}, "Anything", "Anyone")).toBeNull();
  expect(parseMusixmatchSearchPayload(null, "Anything", "Anyone")).toBeNull();
});

test("lyrics: validateMusixmatchTokenFile enforces schema", async () => {
  const { validateMusixmatchTokenFile } =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const valid = validateMusixmatchTokenFile({
    schemaVersion: 1,
    updatedAt: 123,
    usertoken: "abc",
    cookies: "a=b",
    expiresAt: 456,
  });
  expect(valid?.usertoken).toBe("abc");
  expect(valid?.cookies).toBe("a=b");

  expect(validateMusixmatchTokenFile(null)).toBeNull();
  expect(validateMusixmatchTokenFile({ schemaVersion: 99 })).toBeNull();
  expect(
    validateMusixmatchTokenFile({
      schemaVersion: 1,
      usertoken: "",
      expiresAt: 1,
    }),
  ).toBeNull();

  // missing cookies is fine
  const noCookies = validateMusixmatchTokenFile({
    schemaVersion: 1,
    usertoken: "tok",
    expiresAt: 9999999999999,
  });
  expect(noCookies?.cookies).toBeNull();
});

test("lyrics: cleanTrackName strips video title noise", async () => {
  const { cleanTrackName } =
    await import("../source/services/lyrics/lyrics.service.ts");

  expect(cleanTrackName("Song Name (Official Lyric Video)")).toBe("Song Name");
  expect(cleanTrackName("Song Name [Official Audio]")).toBe("Song Name");
  expect(cleanTrackName("Song Name (HD)")).toBe("Song Name");
  expect(cleanTrackName("Artist - Song Name", "Artist")).toBe("Song Name");
  expect(cleanTrackName("AC/DC - Song (Official Video)", "AC/DC")).toBe("Song");
  expect(cleanTrackName("(Official Video)", "X")).toBe("(Official Video)");
  expect(cleanTrackName("Tester – Great Song", "Tester")).toBe("Great Song");
  expect(cleanTrackName("Tester — Great Song", "Tester")).toBe("Great Song");
  expect(cleanTrackName("Tester: Great Song", "Tester")).toBe("Great Song");
  expect(cleanTrackName("Plain Song")).toBe("Plain Song");
});

test("lyrics: getCurrentLineIndex handles edge cases", async () => {
  const { getLyricsService } =
    await import("../source/services/lyrics/lyrics.service.ts");

  const service = getLyricsService();
  const lines = [
    { time: 10, text: "a" },
    { time: 20, text: "b" },
    { time: 30, text: "c" },
  ];

  expect(service.getCurrentLineIndex([], 100)).toBe(-1);
  expect(service.getCurrentLineIndex(lines, 0)).toBe(0);
  expect(service.getCurrentLineIndex(lines, 10)).toBe(0);
  expect(service.getCurrentLineIndex(lines, 25)).toBe(1);
  expect(service.getCurrentLineIndex(lines, 100)).toBe(2);
});

test("lyrics: buildWordSpans estimates timing from line sync", async () => {
  const {
    buildWordSpans,
    buildKaraokeCells,
    precomputeLineTiming,
    resolveKaraokeColors,
  } = await import("../source/utils/karaoke.ts");

  const colors = resolveKaraokeColors({
    colors: { primary: "cyan", accent: "yellow", text: "white" },
  });

  // estimated spans: line at t=10, next line at t=14
  const spans = buildWordSpans({ time: 10, text: "ab cd" }, 14);
  expect(spans.length).toBe(3); // 'ab', ' ', 'cd'
  const textTokens = spans.filter(span => span.text.trim().length > 0);
  expect(textTokens.length).toBe(2);
  for (const span of spans) {
    expect(span.start).toBeGreaterThanOrEqual(10);
    expect(span.end).toBeLessThanOrEqual(14);
  }
  expect(spans[0]?.start).toBeLessThanOrEqual(spans.at(-1)?.end ?? Infinity);

  // real word timings are used when available
  const wordSynced = buildWordSpans(
    {
      time: 5,
      endTime: 8,
      text: "hello there",
      words: [
        { text: "hello", time: 5 },
        { text: " ", time: 6 },
        { text: "there", time: 6.5 },
      ],
    },
    20,
  );
  expect(wordSynced[0]?.start).toBe(5);
  expect(wordSynced[0]?.end).toBe(6);
  expect(wordSynced[2]?.end).toBe(8); // last word falls back to endTime

  const precomputed = precomputeLineTiming(spans);
  const cellsAhead = buildKaraokeCells(precomputed, 100, colors);
  expect(new Set(cellsAhead.map(cell => cell.color)).size).toBe(1);
  expect(cellsAhead[0]?.color).toBe(colors.sung);

  const cellsBehind = buildKaraokeCells(precomputed, -100, colors);
  expect(cellsBehind.every(cell => cell.color === colors.upcoming)).toBe(true);

  // mid-sweep progress produces a mix of colors (line spans ~[10, 10.4])
  const mixed = new Set(
    buildKaraokeCells(precomputed, 10.05, colors).map(cell => cell.color),
  );
  expect(mixed.size).toBeGreaterThan(1);
});

test("lyrics: lerpHexColor interpolates and clamps", async () => {
  const { lerpHexColor } = await import("../source/utils/karaoke.ts");

  expect(lerpHexColor("#000000", "#ffffff", 0)).toBe("#000000");
  expect(lerpHexColor("#000000", "#ffffff", 1)).toBe("#ffffff");
  expect(lerpHexColor("#000000", "#ffffff", 0.5)).toBe("#808080");
  // clamped out-of-range t values
  expect(lerpHexColor("#000000", "#ffffff", 5)).toBe("#ffffff");
  expect(lerpHexColor("#000000", "#ffffff", -5)).toBe("#000000");
});

test(
  "lyrics: MusixmatchService fetches token, search and richsync",
  async () => {
    const { resetMusixmatchServiceForTests, parseRichsyncBody } =
      await import("../source/services/lyrics/musixmatch.service.ts");

    const tempDir = makeTempDir();
    const tokenFile = path.join(tempDir, "musixmatch-token.json");

    const richsyncLines = [
      {
        ts: 2,
        te: 4.5,
        x: "line one",
        l: [
          { c: "line", o: 0 },
          { c: " one", o: 250 },
        ],
      },
      { ts: 5, te: 7, x: "line two", l: [{ c: "line", o: 0 }] },
    ];

    const requestedUrls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async input => {
      const url = toUrl(input);
      requestedUrls.push(url.href);

      if (isMusixmatchEndpoint(url, "token.get")) {
        return new Response(
          JSON.stringify({
            message: {
              header: { status_code: 200 },
              body: { user_token: "tok123" },
            },
          }),
          { status: 200 },
        );
      }

      if (isMusixmatchEndpoint(url, "track.search")) {
        expect(url.href).toContain("q_duration=120");
        return new Response(
          JSON.stringify({
            message: {
              body: {
                track_list: [
                  {
                    track: {
                      track_id: 42,
                      commontrack_id: 7,
                      track_name: "Test Song",
                      artist_name: "Tester",
                      has_richsync: true,
                    },
                  },
                ],
              },
            },
          }),
          { status: 200 },
        );
      }

      if (isMusixmatchEndpoint(url, "track.richsync.get")) {
        expect(url.href).toContain("track_id=42");
        return new Response(
          JSON.stringify({
            message: {
              body: {
                richsync: { richsync_body: JSON.stringify(richsyncLines) },
              },
            },
          }),
          { status: 200 },
        );
      }

      return new Response("{}", { status: 404 });
    };
    __fileTeardowns.push(() => {
      globalThis.fetch = originalFetch;
    });

    const service = resetMusixmatchServiceForTests(tokenFile);
    const result = await service.getRichSync("Test Song", "Tester", 120);

    expect(result).not.toBeNull();
    expect(result?.length).toBe(2);
    expect(result?.[0]?.text).toBe("line one");
    expect(result?.[0]?.words[1]?.time).toBeCloseTo(2.25);
    expect(requestedUrls[0]).toContain("/token.get");

    // token persisted to disk
    expect(existsSync(tokenFile)).toBe(true);
    const persisted = JSON.parse(readFileSync(tokenFile, "utf8"));
    expect(persisted.usertoken).toBe("tok123");
    expect(persisted.schemaVersion).toBe(1);

    // fresh instance reuses the persisted token without hitting token.get
    requestedUrls.length = 0;
    const secondService = resetMusixmatchServiceForTests(tokenFile);
    await secondService.getRichSync("Test Song", "Tester", 120);
    expect(requestedUrls.some(url => url.includes("/token.get"))).toBe(false);

    // corrupted token file is ignored gracefully
    writeFileSync(tokenFile, "{broken json", "utf8");
    const thirdService = resetMusixmatchServiceForTests(tokenFile);
    requestedUrls.length = 0;
    await thirdService.getRichSync("Test Song", "Tester", 120);
    expect(requestedUrls[0]).toContain("/token.get");

    expect(parseRichsyncBody("").length).toBe(0);
  },
  { timeout: 60_000 },
);

test("lyrics: a placeholder Musixmatch token is not searched with", async () => {
  const { resetMusixmatchServiceForTests, isPlaceholderMusixmatchToken } =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const placeholder = "0".repeat(56);
  expect(isPlaceholderMusixmatchToken(placeholder)).toBe(true);
  expect(isPlaceholderMusixmatchToken("00a1b2")).toBe(false);
  expect(isPlaceholderMusixmatchToken("")).toBe(false);

  const tempDir = makeTempDir();
  const tokenFile = path.join(tempDir, "musixmatch-token.json");

  const requested = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = toUrl(input);
    requested.push(url.pathname.split("/").pop());

    if (isMusixmatchEndpoint(url, "token.get")) {
      return new Response(
        JSON.stringify({
          message: {
            header: { status_code: 200 },
            body: { user_token: placeholder },
          },
        }),
        { status: 200 },
      );
    }

    // A search that would match, to show it is never asked.
    return new Response(
      JSON.stringify({
        message: {
          body: {
            track_list: [
              {
                track: {
                  track_id: 1,
                  commontrack_id: 1,
                  track_name: "Test Song",
                  artist_name: "Tester",
                  has_richsync: true,
                },
              },
            ],
          },
        },
      }),
      { status: 200 },
    );
  };
  __fileTeardowns.push(() => {
    globalThis.fetch = originalFetch;
  });

  const service = resetMusixmatchServiceForTests(tokenFile);
  expect(await service.getRichSync("Test Song", "Tester", 120)).toBeNull();
  expect(requested).toEqual(["token.get"]);

  // Neither the next lookup nor a restart asks again.
  expect(await service.getRichSync("Other Song", "Tester", 90)).toBeNull();
  const restarted = resetMusixmatchServiceForTests(tokenFile);
  expect(await restarted.getRichSync("Test Song", "Tester", 120)).toBeNull();
  expect(requested).toEqual(["token.get"]);

  // The pause is hours long, and the token is asked for again once it is over.
  const persisted = JSON.parse(readFileSync(tokenFile, "utf8"));
  expect(persisted.expiresAt - Date.now()).toBeGreaterThan(60 * 60 * 1000);
  writeFileSync(
    tokenFile,
    JSON.stringify({ ...persisted, expiresAt: Date.now() - 1 }),
    "utf8",
  );
  const later = resetMusixmatchServiceForTests(tokenFile);
  expect(await later.getRichSync("Test Song", "Tester", 120)).toBeNull();
  expect(requested).toEqual(["token.get", "token.get"]);
});

test("lyrics: getLyrics falls back to LRCLIB when richsync unavailable", async () => {
  const lyricsModule =
    await import("../source/services/lyrics/lyrics.service.ts");
  const musixmatchModule =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const tempDir = makeTempDir();
  const tokenFile = path.join(tempDir, "musixmatch-token.json");
  musixmatchModule.resetMusixmatchServiceForTests(tokenFile);
  lyricsModule.getLyricsService().clearCache();

  const requestedUrls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = toUrl(input);
    requestedUrls.push(url.href);

    if (isMusixmatchEndpoint(url, "token.get")) {
      return new Response(
        JSON.stringify({
          message: { header: { status_code: 200 }, body: { user_token: "t" } },
        }),
        { status: 200 },
      );
    }

    if (isMusixmatchEndpoint(url, "track.search")) {
      // no results from musixmatch
      return new Response(
        JSON.stringify({ message: { body: { track_list: [] } } }),
        {
          status: 200,
        },
      );
    }

    if (url.host === "lrclib.net") {
      return new Response(
        JSON.stringify({
          syncedLyrics:
            "[00:01.00]fallback line one\n[00:02.50]fallback line two",
          plainLyrics: "fallback plain",
        }),
        { status: 200 },
      );
    }

    return new Response("{}", { status: 404 });
  };
  __fileTeardowns.push(() => {
    globalThis.fetch = originalFetch;
  });

  const lyrics = await lyricsModule
    .getLyricsService()
    .getLyrics("Fallback Song (Official Video)", "Tester", 100);

  expect(lyrics?.synced?.length).toBe(2);
  expect(lyrics?.synced?.[0]).toEqual({ time: 1, text: "fallback line one" });
  expect(lyrics?.plain).toBe("fallback plain");

  // cleaned title used for provider lookups (URLSearchParams encodes ' ' as '+')
  expect(
    requestedUrls.some(url => url.includes("track_name=Fallback+Song")),
  ).toBe(true);
  expect(requestedUrls.some(url => url.includes("%28Official"))).toBe(false);
});

test("lyrics: transient lookup errors are retried instead of cached", async () => {
  const lyricsModule =
    await import("../source/services/lyrics/lyrics.service.ts");
  const musixmatchModule =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const tempDir = makeTempDir();
  musixmatchModule.resetMusixmatchServiceForTests(
    path.join(tempDir, "musixmatch-token.json"),
  );
  const service = lyricsModule.getLyricsService();
  service.clearCache();

  let lrclibShouldFail = true;
  let lrclibCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = toUrl(input);

    if (isMusixmatchEndpoint(url, "token.get")) {
      return new Response(
        JSON.stringify({
          message: {
            header: { status_code: 200 },
            body: { user_token: "tok" },
          },
        }),
        { status: 200 },
      );
    }

    if (isMusixmatchEndpoint(url, "track.search")) {
      return new Response(
        JSON.stringify({ message: { body: { track_list: [] } } }),
        {
          status: 200,
        },
      );
    }

    if (url.host === "lrclib.net") {
      if (lrclibShouldFail) {
        lrclibCalls += 1;
        return new Response("boom", { status: 500 });
      }
      if (url.pathname.endsWith("/search")) {
        // nothing in the search; the exact lookup below still has it
        return new Response("[]", { status: 200 });
      }
      lrclibCalls += 1;
      return new Response(
        JSON.stringify({
          syncedLyrics: "[00:01.00]recovered line",
          plainLyrics: "",
        }),
        { status: 200 },
      );
    }

    return new Response("{}", { status: 404 });
  };
  __fileTeardowns.push(() => {
    globalThis.fetch = originalFetch;
  });

  // first attempt fails (HTTP 500) -> null but NOT cached as "no lyrics"
  expect(await service.getLyrics("Flaky Song", "A", 90)).toBeNull();

  lrclibShouldFail = false;
  const lyrics = await service.getLyrics("Flaky Song", "A", 90);
  // failed search + failed exact lookup, then the exact lookup again: the
  // second call actually hit the network instead of a cached "no lyrics"
  expect(lrclibCalls).toBe(3);
  expect(lyrics?.synced?.[0]?.text).toBe("recovered line");
});

test("lyrics: stripTitleExtras drops featured artists and edition notes", async () => {
  const { stripTitleExtras } =
    await import("../source/services/lyrics/lyrics.service.ts");

  expect(
    stripTitleExtras("Get Lucky (feat. Pharrell Williams and Nile Rodgers)"),
  ).toBe("Get Lucky");
  expect(stripTitleExtras("Dive (Radio Edit)")).toBe("Dive");
  expect(stripTitleExtras("Teardrop feat. Elizabeth Fraser")).toBe("Teardrop");
  expect(stripTitleExtras("Heroes - 2017 Remaster")).toBe("Heroes");
  expect(stripTitleExtras("Weird Fishes / Arpeggi")).toBe(
    "Weird Fishes / Arpeggi",
  );
  // never strips a title down to nothing
  expect(stripTitleExtras("(Intro)")).toBe("(Intro)");
});

test("lyrics: pickLrclibLyrics takes the fullest recording that fits the track", async () => {
  const { pickLrclibLyrics } =
    await import("../source/services/lyrics/lyrics.service.ts");
  const lrc = count =>
    Array.from(
      { length: count },
      (_, index) =>
        `[00:${String(index + 10).padStart(2, "0")}.00]line ${index + 1}`,
    ).join("\n");
  const wanted = {
    trackName: "Nightcall",
    artistName: "Kavinsky",
    duration: 258,
  };

  // The one-line stub is what the exact-match endpoint used to return.
  const picked = pickLrclibLyrics(
    [
      {
        trackName: "Nightcall",
        artistName: "Kavinsky",
        duration: 258,
        syncedLyrics: "[00:12.42] There is a nightcall",
        plainLyrics: "There is a nightcall",
      },
      {
        trackName: "Nightcall",
        artistName: "Kavinsky",
        duration: 247, // a different cut: its timings would be off
        syncedLyrics: lrc(40),
        plainLyrics: "x",
      },
      {
        trackName: "Nightcall",
        artistName: "Kavinsky",
        duration: 259,
        syncedLyrics: lrc(30),
        plainLyrics: "full text",
      },
      {
        trackName: "Nightcall (Dustin N'Guyen Remix)",
        artistName: "Someone Else",
        duration: 258,
        syncedLyrics: lrc(50),
      },
    ],
    wanted,
  );

  expect(picked?.synced).toHaveLength(30);
  expect(picked?.plain).toBe("full text");
});

test("lyrics: pickLrclibLyrics shows untimed text when no recording is the right length", async () => {
  const { pickLrclibLyrics } =
    await import("../source/services/lyrics/lyrics.service.ts");
  const records = [
    {
      trackName: "Get Lucky",
      artistName: "Daft Punk",
      duration: 248,
      syncedLyrics: "[00:10.00]radio edit one\n[00:12.00]radio edit two",
      plainLyrics: "radio edit one\nradio edit two",
    },
    {
      trackName: "Get Lucky",
      artistName: "Daft Punk feat. Pharrell Williams",
      duration: 370,
      syncedLyrics: "[00:20.00]album one\n[00:24.00]album two",
      plainLyrics: "",
    },
  ];

  // An 8-minute upload matches neither: text only, from the closest one.
  const far = pickLrclibLyrics(records, {
    trackName: "Get Lucky (feat. Pharrell Williams and Nile Rodgers)",
    artistName: "Daft Punk",
    duration: 480,
  });
  expect(far?.synced).toBeNull();
  expect(far?.plain).toBe("album one\nalbum two");

  // The right length gets its timings.
  const album = pickLrclibLyrics(records, {
    trackName: "Get Lucky",
    artistName: "Daft Punk",
    duration: 369,
  });
  expect(album?.synced?.[0]).toEqual({ time: 20, text: "album one" });

  // Without a length there is nothing to compare: keep the timings.
  const unknown = pickLrclibLyrics(records, {
    trackName: "Get Lucky",
    artistName: "Daft Punk",
  });
  expect(unknown?.synced).toHaveLength(2);
});

test("lyrics: pickLrclibLyrics ignores other songs, other artists and empty records", async () => {
  const { pickLrclibLyrics } =
    await import("../source/services/lyrics/lyrics.service.ts");
  const wanted = { trackName: "Kids", artistName: "MGMT", duration: 303 };

  expect(pickLrclibLyrics([], wanted)).toBeNull();
  expect(
    pickLrclibLyrics(
      [
        {
          trackName: "Kidsos",
          artistName: "MGMT",
          duration: 303,
          plainLyrics: "no",
        },
        {
          trackName: "Kids",
          artistName: "Robbie Williams",
          duration: 303,
          plainLyrics: "no",
        },
        {
          trackName: "Kids",
          artistName: "MGMT",
          duration: 303,
          plainLyrics: "  ",
          syncedLyrics: null,
        },
      ],
      wanted,
    ),
  ).toBeNull();
  expect(
    pickLrclibLyrics(
      [
        {
          trackName: "Kids",
          artistName: "MGMT",
          duration: 303,
          plainLyrics: "yes",
        },
      ],
      wanted,
    ),
  ).toEqual({ synced: null, plain: "yes" });
});

test("lyrics: getLyrics searches LRCLIB and retries without the featured artists", async () => {
  const lyricsModule =
    await import("../source/services/lyrics/lyrics.service.ts");
  const musixmatchModule =
    await import("../source/services/lyrics/musixmatch.service.ts");

  musixmatchModule.resetMusixmatchServiceForTests(
    path.join(makeTempDir(), "musixmatch-token.json"),
  );
  const service = lyricsModule.getLyricsService();
  service.clearCache();

  const lrclibRequests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = toUrl(input);

    if (isMusixmatchEndpoint(url, "token.get")) {
      return new Response(
        JSON.stringify({
          message: { header: { status_code: 200 }, body: { user_token: "t" } },
        }),
        { status: 200 },
      );
    }
    if (isMusixmatchEndpoint(url, "track.search")) {
      return new Response(
        JSON.stringify({ message: { body: { track_list: [] } } }),
        { status: 200 },
      );
    }
    if (url.host === "lrclib.net") {
      lrclibRequests.push(
        `${url.pathname.split("/").pop()}:${url.searchParams.get("track_name")}`,
      );
      if (
        url.pathname.endsWith("/search") &&
        url.searchParams.get("track_name") === "Night Drive"
      ) {
        return new Response(
          JSON.stringify([
            {
              trackName: "Night Drive",
              artistName: "Tester",
              duration: 200,
              syncedLyrics: "[00:05.00]first\n[00:09.00]second",
              plainLyrics: "first\nsecond",
            },
          ]),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/search")) {
        return new Response("[]", { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }
    return new Response("{}", { status: 404 });
  };
  __fileTeardowns.push(() => {
    globalThis.fetch = originalFetch;
  });

  const lyrics = await service.getLyrics(
    "Night Drive (feat. Someone)",
    "Tester",
    201,
  );

  expect(lyrics?.synced).toHaveLength(2);
  expect(lrclibRequests).toEqual([
    "search:Night Drive (feat. Someone)",
    "search:Night Drive",
  ]);
});

test("lyrics: musixmatch token follows cookie redirect and retries captcha", async () => {
  const musixmatchModule =
    await import("../source/services/lyrics/musixmatch.service.ts");

  const tempDir = makeTempDir();
  const tokenFile = path.join(tempDir, "musixmatch-token.json");

  let tokenCalls = 0;
  const seenCookieHeaders = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = toUrl(input);

    if (isMusixmatchEndpoint(url, "token.get")) {
      tokenCalls += 1;
      seenCookieHeaders.push(init?.headers?.cookie ?? null);

      if (tokenCalls === 1) {
        // redirect dance: set-cookie must be captured and replayed
        return new Response(null, {
          status: 301,
          headers: { location: url.href, "set-cookie": "mxm=abc123; Path=/" },
        });
      }

      if (tokenCalls === 2) {
        return new Response(
          JSON.stringify({
            message: { header: { status_code: 401, hint: "captcha" } },
          }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          message: {
            header: { status_code: 200 },
            body: { user_token: "retry-tok" },
          },
        }),
        { status: 200 },
      );
    }

    return new Response(
      JSON.stringify({ message: { body: { track_list: [] } } }),
      {
        status: 200,
      },
    );
  };
  __fileTeardowns.push(() => {
    globalThis.fetch = originalFetch;
  });

  const service = musixmatchModule.resetMusixmatchServiceForTests(tokenFile, {
    captchaRetryDelayMs: 1,
  });
  // search returns nothing; the point is exercising the token lifecycle
  expect(await service.getRichSync("Any Song", "Any Artist", 100)).toBeNull();

  expect(tokenCalls).toBe(3);
  expect(seenCookieHeaders[0]).toBeNull();
  expect(seenCookieHeaders[1]).toContain("mxm=abc123");
  expect(seenCookieHeaders[2]).toContain("mxm=abc123");

  const persisted = JSON.parse(readFileSync(tokenFile, "utf8"));
  expect(persisted.usertoken).toBe("retry-tok");
});

test("lyrics: resolveKaraokeColors rejects malformed custom hex", async () => {
  const { resolveKaraokeColors } = await import("../source/utils/karaoke.ts");

  const colors = { primary: "cyan", accent: "yellow", text: "white" };
  const resolved = resolveKaraokeColors({
    karaoke: { sung: "#f00", peak: "not-a-color", upcoming: "#aabbcc" },
    colors,
  });

  expect(resolved.sung).toBe("#56b6c2"); // cyan fallback
  expect(resolved.peak).toBe("#e5c07b"); // yellow fallback
  expect(resolved.upcoming).toBe("#aabbcc"); // valid custom value kept

  // valid karaoke triples pass through untouched
  const exact = resolveKaraokeColors({
    karaoke: { sung: "#123456", peak: "#abcdef", upcoming: "#000000" },
    colors,
  });
  expect(exact).toEqual({
    sung: "#123456",
    peak: "#abcdef",
    upcoming: "#000000",
    sungRgb: { r: 18, g: 52, b: 86 },
    peakRgb: { r: 171, g: 205, b: 239 },
    upcomingRgb: { r: 0, g: 0, b: 0 },
  });
});
