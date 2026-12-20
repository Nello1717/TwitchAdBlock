# Twitch AdBlock HQ

A userscript that blocks Twitch ads **without dropping the stream to low quality**.

Existing script-based blockers (e.g. [TwitchAdSolutions](https://github.com/pixeltris/TwitchAdSolutions) `vaft` /
`video-swap-new`) replace the ad with a backup stream that is usually 360p, and often keep showing it for a while after
the ad has ended. This script keeps playing the quality you selected through the ad break whenever any Twitch session
offers it ad-free, and returns to it the moment one does.

## Install

**Userscript (recommended).** Install a userscript manager ([Violentmonkey](https://violentmonkey.github.io/),
[Tampermonkey](https://www.tampermonkey.net/)), then open
[`twitch-adblock-hq.user.js`](https://github.com/Nello1717/TwitchAdBlock/raw/main/twitch-adblock-hq.user.js).
On Chromium browsers with Manifest V3 userscript managers, enable *Allow user scripts* for the extension in
`chrome://extensions`.

**uBlock Origin.**
1. In the uBlock Origin dashboard, enable *I am an advanced user* and click the cog.
2. Set `userResourcesLocation` to
   `https://raw.githubusercontent.com/Nello1717/TwitchAdBlock/main/twitch-adblock-hq-ublock-origin.js`.
3. Add the filter `twitch.tv##+js(twitch-videoad)` under *My filters*.
4. Restart the browser.

uBlock Origin keeps its downloaded copy of the script until the address changes; restarting or "Update now" doesn't
refresh it. To get a new version, add or change a version suffix at the end of the address, e.g. `...ublock-origin.js?v=1.3.5`,
and click *Apply changes*.

Don't combine it with other Twitch-specific ad blockers.

**Stay up to date.** Every script update is published as a [release](https://github.com/Nello1717/TwitchAdBlock/releases).
To be notified, click *Watch* > *Custom* > *Releases* on this repository. Userscript managers update on their own;
uBlock Origin users can copy the address pinned in each release's notes into `userResourcesLocation`.

## Why other scripts end up in low quality

These observations come from live twitch.tv playlists (September 2026):

- Twitch stitches ads into the HLS media playlist of each playback session (access token). Full-quality player
  types (`site`, `embed`, `popout`, `frontpage`, …) get ads. The preview player types that stay ad-free (`autoplay`,
  `picture-by-picture`) only offer **360p and 160p**. Falling back to them is where the quality drop comes from.
- On most channels, ads are decided **per session**. When your session shows an ad, another fresh full-quality
  session is often ad-free. If it has its own preroll, that preroll ends after ~15–30 seconds just by polling its
  playlist.
- Some channels run **channel-wide ad breaks** instead: every session goes into the same break at the same moment,
  whatever its player type, and a session opened during the break joins it a few seconds later with a full break of
  its own. On the 24/7 rebroadcast channel jynxzi247 these breaks came every ~8 minutes and lasted ~3 minutes (six
  30-second ads), and only the 360p player types (`autoplay` / `picture-by-picture` on Android) stayed ad-free.
  On other channels (measured on itsspoit, a live channel that runs scheduled breaks) **the 360p player types get
  the break too**: all six player types went into the same midroll within one poll and came back together ~60
  seconds later. While that lasts, Twitch delivers no ad-free stream at any quality, so the script can only wait —
  the wait screen then shows how much of the break is left, read from the ad pod Twitch announces in the playlist.
- Every session carries the **same live segments**: identical sequence numbers, timestamps and segment durations.
  A session that started with an ad numbers its segments from 0, but `#EXT-X-TWITCH-LIVE-SEQUENCE` always holds the
  channel-wide number of its first live segment.
- After an ad, the `stitched-ad` marker stays in the playlist for ~30 seconds even though live video is already
  back. Scripts that look for that marker keep showing the low-quality backup during that time.
- Some ad breaks only *announce* the ad: the playlist carries ad markers while every segment stays live. Scripts that
  judge sessions by marker strings (e.g. `vaft` in the actively maintained
  [ryanbr fork](https://github.com/ryanbr/TwitchAdSolutions), whose changelog reports this as the common case) treat
  every full-quality backup as ad-laden and fall back to 360p. This script judges the segments themselves. It keeps
  playing your session at full quality and leaves the markers out of the playlist the player receives.
- Swapping whole playlists between sessions makes the sequence numbers jump (e.g. from 0 to 16913). This is a likely
  cause of the freezes, repeated segments and player reloads those scripts are known for.

## How it works

1. The script hooks the Twitch player's Web Worker and sees every playlist the player loads.
2. Without ads, playlists pass through untouched.
3. When your session shows an ad, the script opens backup sessions in parallel (`site`, `popout`, `mobile_web`, `embed` by default).
   It uses the one that is ad-free **at exactly your rendition**: same resolution, frame rate, codec and bitrate. A
   backup with its own preroll is kept alive until that preroll finishes, then used for the rest of the ad break.
   With `keepBackupsWarm` (default), the backups are opened ~15 seconds after the stream starts and checked every
   10 seconds while you watch, so their own prerolls are already over and a full-quality backup is ready the moment
   an ad break starts.
4. Live segments from your session and the backups are merged into **one continuous playlist**, aligned by the
   channel-wide sequence number. The player never sees an ad segment, a sequence jump or a duplicate segment. It keeps
   playing, so there is no reload, no black screen and no quality ramp-up.
5. When your session is ad-free again, playback switches back seamlessly.
6. If no ad-free stream at your quality exists yet (e.g. every session is in the same midroll), the `fallbackMode`
   setting decides what happens:
   - `lowres` (default): show the best lower-quality ad-free stream (usually 360p) for that gap. Switch back to your
     quality the moment any session offers it ad-free. With warm backups this gap is usually short or absent when ads
     are per session. During a channel-wide ad break it lasts as long as the break (often 1–3 minutes), and the
     notice on the player says so.
   - `hold`: never lower the quality. The picture stops behind an *Ad break blocked* overlay while the script keeps
     checking. The overlay says how much of the break is still to come when Twitch's playlist announces the length
     of the ad pod, and otherwise counts how long it has been waiting. As soon as your session or a backup is ad-free at your quality, playback continues at the
     live edge. Twitch's player often stops itself during such a wait, and Twitch then swaps the page to its offline
     channel layout (the *Most Recent Video* panel) and plays the channel's last video there: the overlay stays up
     over it, so the wait is still explained, and when the wait ends the script reloads the player on the same, now
     ad-free session (no new ad). If playback stops
     at another time within 10 minutes of an ad, it starts the player again and, if that doesn't help within about 12
     seconds, reloads it. A *Resuming the stream…* overlay covers the player meanwhile.

Tested live against twitch.tv. With a real preroll on the player's session, the stream started on time and played the
whole ad break at full quality from a backup session. It then switched back to the player's session without a stall.
The automated tests cover the playlist handling with a model of Twitch's behaviour.

## Ads outside the stream

Since mid-2026 Twitch also plays ads that never pass through the stream: separate `<video>` ads beside the player
and in chat (served from the Amazon ad CDN), and stream display ads. With `hideDisplayAds` (on by default), these are
hidden, muted and paused. The stream itself always plays from a `blob:` URL, so it can't be mistaken for one of them.
Ads rendered inside cross-origin iframes can't be reached from a userscript.

## Channel points bonus

While you watch logged in, Twitch offers a channel points bonus every ~15 minutes: a *Claim Bonus* button next to the
points balance under the chat. With `autoClaimBonus` (on by default), the script clicks it as soon as it appears, just
as you would. It checks every 5 seconds and works with both of Twitch's chat layouts and in any language. Turn it off
with `twitchAdBlockHQ.setSettings({ autoClaimBonus: false })`. `twitchAdBlockHQ.diagnostics()` shows how many bonuses
were clicked (`bonus.clicks`).

## Settings

Settings are stored in `localStorage` and changed from the browser console on twitch.tv:

```js
twitchAdBlockHQ.setSettings({ fallbackMode: 'hold' })
twitchAdBlockHQ.getSettings()
twitchAdBlockHQ.resetSettings()
```

| Setting | Default | Meaning |
| --- | --- | --- |
| `fallbackMode` | `'lowres'` | `'lowres'` briefly shows a lower-quality ad-free stream when no full-quality one is available yet. `'hold'` never lowers quality and waits instead. |
| `minFallbackHeight` | `0` | `lowres` only: never show a fallback below this height (e.g. `480`). |
| `pauseDuringHold` | `false` | `hold` only: pause the player while waiting instead of showing a loading spinner. Can leave the video stuttering after the ad (seen in Opera GX), so it's off by default. |
| `resumeAtLiveEdge` | `true` | `hold` only: after waiting more than a few seconds, continue at the live edge. `false` continues where playback stopped when that part is still available (up to ~30 s), adding delay. |
| `keepBackupsWarm` | `true` | Keep backup sessions open and checked while you watch, so they are ad-free when an ad break starts. `false` opens them only when an ad starts and closes them 30 s after it ends. |
| `backupPlayerTypes` | `['site', 'popout', 'mobile_web', 'embed']` | Player types used for full-quality backup sessions (`'type'` or `'type/platform'`). All are opened in parallel; the order only breaks ties. |
| `fallbackPlayerTypes` | `['autoplay/android']` | Player types used for the `lowres` fallback. |
| `forcePlayerType` | `'popout'` | Player type requested for your own session instead of `site` (`null` = unchanged). |
| `hideDisplayAds` | `true` | Hide, mute and pause separate video ads and stream display ads (see above). |
| `showBanner` | `true` | Show a small notice on the player while an ad is blocked, and the overlay while the picture waits for an ad-free stream or the player is being restarted. |
| `autoClaimBonus` | `true` | Claim the channel points bonus as soon as it appears (see above). |
| `debug` | `false` | Log decisions to the console (page and worker), including client-side ad requests. |
| `tuning` | `{}` | Advanced: override timing values from `TUNING` in the script, e.g. `{ sessionWaitMs: 2000 }`. Unknown keys and invalid numbers are ignored. |

Changes apply immediately, except `debug`, which needs a page reload to log client-side ad requests. Only settings
that differ from the defaults are saved, so later versions can improve the defaults. Settings that version 1.1.3 or
earlier saved in full are converted once: values that were defaults back then (such as `fallbackMode: 'hold'`) are
dropped, so the new defaults apply.

## Limitations

- During ads, the script can only play a quality that some Twitch session delivers ad-free. It checks several
  sessions at once. If none qualifies, `hold` waits and `lowres` shows lower quality; it never shows the ad.
- Channel-wide ad breaks (see above) can't be played around at full quality: `lowres` shows 360p and `hold` waits
  for the whole break. The script recognises them (every backup goes into an ad together with your session) and then
  keeps its backups instead of opening new ones, which would only join the break with a full break of their own.
  Picking a fixed quality in the player doesn't change this.
- When a channel-wide break also covers the 360p player types, no ad-free stream exists at all and the picture stops
  for the whole break, in `lowres` just as in `hold` — there is nothing left to switch to. `diagnostics()` shows this
  under `backups`: every session ready, every one of them in an ad.
- With *Auto* quality, Twitch's player may step down while `hold` waits, or right after `lowres` switches back to full
  quality (once seen: 160p for ~30 seconds after a break). It recovers on its own. Choosing a fixed quality in the
  player avoids this.
- A player type that keeps failing (Twitch sometimes answers token requests for `embed` with a GQL "server error")
  is retried with increasing delays, up to once a minute. Warm backup sessions are renewed about every 10 minutes;
  each one costs a small playlist request every 10 seconds (no video is downloaded until it is used).
- Behaviour in background tabs has not been tested as thoroughly as in visible tabs.
- 1440p and 4K renditions require being logged in (Twitch restricts them for anonymous viewers). Backup sessions
  reuse your login, so they get the same renditions as your player.
- The mobile site (`m.twitch.tv`) and VODs are not handled.
- Twitch changes its site regularly. If something breaks, enable `debug` and check the console for
  `[TwitchAdBlockHQ]` messages.

## Troubleshooting

- **Is it running?** The console should show `[TwitchAdBlockHQ] v1.3.5 active`. With `debug: true` it also logs
  `worker hooks installed` when a stream loads.
- **Try the ad path without waiting for an ad:** `twitchAdBlockHQ.simulateAd(30)` pretends your session shows a
  30-second ad. `twitchAdBlockHQ.simulateAd(30, true)` pretends full-quality backups do too, which exercises
  `hold` / `lowres`.
- `twitchAdBlockHQ.status()` returns the latest state (mode, quality, backup in use).
- **Playback problems:** run `twitchAdBlockHQ.diagnostics()` while it happens. It prints the player state, every
  video element (frames, dropped frames, buffer), the playback rate of the last minute and the script's recent actions,
  including any automatic restarts or reloads of the player.
- **Waiting instead of playing a lower quality?** The same output lists every backup session under `backups`: which
  player types are open, which are ready, how long each has been in an ad of its own, and why any of them failed
  (`failures`). If no session is ready and ad-free, there is nothing the script can show except the wait screen.

## Development

```bash
npm test        # unit and integration tests (Node 20+), and checks the uBlock Origin file is up to date
npm run build   # regenerate twitch-adblock-hq-ublock-origin.js from the userscript
```

- `twitch-adblock-hq.user.js` is the only source file. The playlist logic (`createPlaylistLib`) and worker logic
  (`workerMain`) are plain functions, injected into the player's worker and loaded by the tests.
- `tests/fake-twitch.js` models Twitch's per-session ads, session-relative numbering and live sequence tags. The
  integration tests check that every playlist the player receives is ad-free and continuous: no reused sequence
  numbers, no repeated or skipped content.
- Pushing a change to either script on `main` runs the tests and publishes a release
  ([release workflow](.github/workflows/release.yml)). Releases are named after `@version`, so bump it together with
  `VERSION` in the script; a change without a bump is still released (e.g. `v1.1.2-r7`) but userscript managers won't
  offer it. Preview the release notes with `node tools/release-info.js`.

## Credits

The Web Worker injection technique and the React player lookup are adapted from
[TwitchAdSolutions](https://github.com/pixeltris/TwitchAdSolutions) (MIT License,
Copyright (c) 2020-present TwitchAdSolutions Contributors). Field findings from the
[ryanbr fork](https://github.com/ryanbr/TwitchAdSolutions) informed the separate video ad guard, the extra ad signals
(SCTE-35 cues, `twitch-stitched-*` classes, ad segment URLs), the iframe filter and the backup retry behaviour.

## License

[MIT](LICENSE)
