# 4.0: tracking only (branch v40/tracker, from 11 Nov)

Owner decision 11-11: drop cues; the app tracks any lift or gymnastics clip and shows it on the real video, every frame. Keep it small.

## Bug sweep 24-11-2026 (seven reviewers; shipped fixes are in PRs #278 and the one after it)
Left to do, most valuable first. Each was reported with file:line; "read" = I checked the code, "claimed" = the reviewer's word only.
- [ ] (Yash's go: purchase code) A subscriber offline at a cold start is shown as free for about 25 s: `usePurchases.ts:146` awaits `getSession()` (the auth library's refresh backoff) before `Purchases.configure`, and `tier` starts free and is not saved. One with no free video left is sent to the paywall in airplane mode. Claimed.
- [ ] (Yash's go: purchase code) Entitlements are thrown away when offerings fail: `Promise.all([getCustomerInfo, getOfferings])` at `usePurchases.ts:157`. The paywall then shows hard-coded USD prices (`storePrices.ts:14`) for the whole session. Claimed.
- [ ] (Yash's go: purchase code) Restore purchases says nothing when there is nothing to restore, offline, or on an error (`app/paywall/index.tsx:53`); the buy button has no in-flight guard; offline at buy and Ask to Buy both say "Nothing was charged"; success waits up to 12 s on `settleServerPlan`. Read (restore), claimed (rest).
- [ ] Adjust plate → Track does nothing while another lift is tracking (`app/analysis/plate.tsx:30` ignores `retrackLift` returning null); the same screen is a bare black view with no Back when the analysis is missing. Read.
- [ ] The plate check spins with no way out while a cancelled lift finishes its pass (`app/capture/plate.tsx:34`, `submit.ts:76`). Claimed.
- [ ] Landscape share videos: every overlay size is 1.78x too big (`trackShare.ts:86` works in the 1080-tall analysis space, `TrackRenderer.swift:373` draws in clip pixels). Portrait is right. Claimed; needs a landscape lift shared on a phone.
- [ ] Recorded fps instead of the clip's real rate in the share preview (`TrackShareScreen.tsx:86`), adjust plate (`app/analysis/plate.tsx:27`) and the story replay window (`trackShare.ts:133`). The CSV is fixed. Claimed.
- [ ] Bar speed includes camera movement: it differentiates picture y, not the stabilised y (`speed.ts:62`, `pipeline.ts:522`). About 14% on a handheld clip that drifts 1% of its height. Needs the gate. Claimed.
- [ ] Plate-follow gap is 6 frames, not 0.2 s (`plateNet.ts:41`, `PlateNet.swift:16`): half as forgiving at 60 fps. Native + gate. Claimed.
- [ ] One clock change forward and back gives a free user unlimited videos until real time catches up (`freeLifts.ts:27`, `usageStore.ts:30`). Claimed.
- [ ] Analytics: `share_exported` fires before anything is exported (`TrackShareScreen.tsx:253`); `paywall_viewed` counts subscribers opening Plan and carries no tier; only the founding card sends `paywall_plan_selected`; a resumed run sends `track_started` twice; four events have no call site (`SIGNUP_STARTED`, `SIGNUP_COMPLETED`, `ACCOUNT_DELETED`, `FRAMING_CHECKED`); offline events are dropped while the lift itself syncs later; Apple sign-in splits one lifter into two PostHog persons. Read (first two), claimed (rest).
- [ ] Decimal point beside decimal comma: bar speed uses `.toFixed(2)` (`TrackerScreen.tsx:379,646`, `SpeedChart.tsx:103`, `FirstLook.tsx:64`, share) while times and loads use the locale; the native story number uses a dot too, so change both together. Claimed.
- [ ] (next store build) iOS permission prompts are English in the 8 other languages: `app.json` has no `locales`. Claimed.
- [ ] French "Enregistrer" breaks mid-word in the three-button share row with both apps installed (`TrackShareScreen.tsx:407`). Claimed.
- [ ] Push re-ask only fires after a failed lift and is spent either way (`notifications/ask.ts:57`, `processing.tsx:192`); the invite line is marked prompted before it is visible (`TrackShareScreen.tsx:268`). Claimed.
- [ ] Path / Body chips do nothing during the first look; Draw turned on then is stuck under the result card (`TrackerScreen.tsx:150`). Result card may overflow on an iPhone SE. Claimed.
- [ ] Launch flushes of queued reports and the contact email read their stores before they load (`problemReports.ts:49`, `contact.ts:30`). Claimed.
- [ ] Two concurrent Apple sign-ins void the account transfer (`appleSignIn.ts:33`; unguarded caller `InviteScreen.tsx:68`). Claimed.
- [ ] Copy: Spanish "la App Store" / "el App Store" on the same video, Japanese keeps English "by" in share lines. Claimed.

## Carried over from Apple Reminders (closed 24-11-2026)
- [x] Sentry on (30-11-2026): org `catchline` (EU), project `catchline-ios`; `EXPO_PUBLIC_SENTRY_DSN` is in EAS production, so native crashes and app hangs report from the next update or build on. App Privacy declares Crash Data and Performance Data; the privacy policy names Sentry. Source maps and debug files upload on production and preview builds from 4.0.14 on (02-12-2026: `SENTRY_AUTH_TOKEN` is an EAS secret; org, project and the EU URL are in `eas.json`); earlier builds and every OTA bundle stay minified.
- [ ] (Yash) App Store header video: needs a screen recording of the app tracking a lift in airplane mode; then Claude cuts the 21:9 header and the 3:2 search asset (plan: liftcheck-research/launch/store-listing.md).
- [ ] (Claude, next store build, native `StoryRenderer.swift`) 9:16 story share, owner 24-11: the big number counts up from 0 to the peak on an easing curve, so mid-lift it shows speeds the bar never had and read as nonsense ("numbers going up to 2"). Show the bar's real speed at each frame, then hold the peak; make "peak bar speed" large enough to read; add the bar speed graph (today the story drops it even with `graph` on).
- [x] In-app changelog (What's new), in-app report and feedback (`/report`, `problem_reports`, Telegram alert), push ask (at notify time and once after a first lift), trim before tracking, launch recovery screen: all shipped by 4.0.8.
- [x] Not doing: FP16 pose models (settled, accuracy fails; real download is 181 MB, under the 200 MB cellular limit), the 3.1.1 phase-label share video (replaced by the 4.0 share: path, body, graph, speed), Intercom + Fin (SDK removed in 4.0.7).

## Phase 1: the viewer (JS only, runs on the 3.1 binary)
- [x] Any clip tracked the same way, no movement check: `src/analysis/device/tracking.ts` (`track`, `trackTrace`), the path over the whole clip plus the joints on every frame (`body.json`)
- [x] The trimmed clip is kept with its lift (`clip.mp4`), deleted with the lift
- [x] `TrackerScreen`: real video (expo-video), scrubber, frame step, 0.25/0.5/1x, path + start line + floor line + body + angles toggles, draw
- [x] A lift with a kept clip opens on the tracker from processing, the library and a notification (reveal/cue redirect)
- [ ] (Yash) Test on a phone: plate path through the plan loop (follow over the whole clip), overlay lag while playing, 60 fps and variable-frame-rate imports
- [ ] Path colour per rep / attempts layered; circle in the draw tool
## Phase 2: strip back
- [x] Remove movement picker, reveal/cue/miss/compare routes, Cues and Trends tabs, cue tracking, retest, drills, review and import screens; processing copy; Lifts is a plain list (branch v40/strip-ui)
- [ ] Delete what only the old onboarding demo and paywall proof rows still hold up: `RevealScreen`, `CueScreen` (cut down to the sample), `PathReplay`, `ResultNumbers`, `LibraryState.cues/sessions`, `sessionsDone`, the `cue` strings; `PlayerScreen.onCompare` (passed by `SampleScreen`); `routeAfterAnalysis()` has no caller since the cue route went
- [x] Onboarding (3 steps: welcome, how to film, add a video), paywall (free 3 a week at the time; 1 a week since 3d88fde, one plan Catchline Pro) (branch v40/onboard-paywall)
- [ ] Store listing copy and screenshots
- [ ] Follow-ups from the onboarding/paywall pass: Lifts chip, capture `freeUsed` and library `freeVideosUsed` still read the lifetime count (use `useVideosLeft()`); `app/(tabs)` still links `/onboarding/demo` and `/paywall/plans` (both gone); drop `captureHref`, `routeAfterAnalysis`, submit's 'paywall'/'trial' branches and devicePipeline's `writeFreeUsed`; nothing asks for notifications before the first result any more
## Phase 3: store build
- [x] Burned-in share video and image (path, lines, body, 0.25/0.5/1x): `modules/clip-transcoder/ios/TrackRenderer.swift`, spec from `src/features/share/trackShare.ts`, screen `TrackShareScreen` (branch v40/native-share)
- [x] 60 fps camera: `modules/lift-camera` (1080p60 where the back camera has the format, else 30); `expo.version` 4.0.0, so this ships in a store build only
- [ ] (Yash) On a phone: film at 60 fps (portrait and landscape hold), check the badge, the file's frame rate and that the tracker stays in step to the last frame; share a video and an image from the share sheet
- [ ] Faster tracking (detector every Nth frame)
- [x] Plate from the trained model (branch v40/plate-path): native `Stages/PlateNet.swift` reads PlateNet (`ios/plate/PlateNet.mlmodelc`) on a square around the hands and one on the plate last seen, trace call `plate_net` (6 peaks a frame); `src/analysis/device/plateNet.ts` picks the lifter's plate from the mark. Owner phone clips: 80% of hand-labelled frames within 0.25 plate radii (rules 19%). Old traces keep the rules.
- [ ] (Yash) On a phone: time the plate pass (8 ms a frame on the Mini under load) and check a marked lift; IMG_0976 sits 0.5 r off the hub (the model reads the sleeve end), IMG_0591 overhead is jagged
- [ ] Faster tracking (detector every Nth frame): built and measured, off (`detectInterval = 1`); at 4 the pose pass is ~1.7x faster on the Mini but the far arm's p95 misses the bar on 4-6 of 17 clips (12-11, v40/speed). Owner call. Track-the-lift: `docs/catchline/track-the-lift.md` (no gain on the eval clips, not built)
- [ ] (Claude, next store build) Share loop, native parts (JS is ready, see `docs/catchline/analytics-4.0.md`): add `expo-store-review` (the rating ask in `src/features/share/rating.ts` turns itself on when the module is in the binary); wordmark anchor and separate x/y insets in `TrackRenderer.swift` (today fixed bottom-right, inside the zone Reels and TikTok cover); a `UIActivityItemSource` so the default share text goes to Messages, Mail and X but not to Instagram or WhatsApp
## Go-to-market (`docs/catchline/gtm-4.0.md`, channel decision 12 Nov)
- [ ] (Yash) Name the first 5 coaches; decide Pro free for life for coaches (recommended yes)
- [ ] (Yash) Add 2 or 3 competition-style clips to the 10 gate clips for going loud
- [x] Wordmark out of the Reels/TikTok covered zone: 'Catchline · free on the App Store' on every plan, inset a fifth up (JS, 41fc4b7); build 43 clamps it inside the frame (55cffd6)
- [x] Bar speed (m/s), owner yes 12-11: per-frame plate radius on the path (r), 450 mm plate scale, player shows speed at the playhead and the lift's peak (24fa565); radius matches labels (median 1.01, n 116); owner snatches peak 1.9-2.5 m/s
- [x] CSV export of a lift on the share page (a138c04)
- [ ] (Claude) Side-by-side any two lifts, synced at lift start (WL's most praised feature): needs a simulator look before it ships
## Tester feedback 12 Nov (OTA on build 42 unless noted)
- [x] Trim drag no longer swipes the screen away (8bbbeb3); plate-mark example loop + why (6de1c32, 5468a55); "No plate? Skip" (5bc2ade)
- [x] Trim and mark screens: picture fills the space left, Track stays on screen on iPhone SE (f3f98b5, 5468a55). Not yet seen on a phone
- [x] Path, lines and body on by default on every lift and share (55dd95c); compare only with the same kind of lift (d10900f)
- [x] Hip trail draws only its last second on the player (5cd0172); gate baseline re-recorded at 24fa565 with the hip rows
- [x] Hanging clips (pull-ups, muscle-ups): read as hanging when the hands stay still on the bar for 2 s, hip trail over the time on the bar (d502bf0, gate 17ad21b)
- [ ] (Yash) AirDrop the originals of the 12 Nov clean & jerk (line hops between near and far plate in the blur of the pull) and bar muscle-up (body lines glitch in the kip)
- [ ] (Claude, after the originals) Hold the marked plate's size and side through blur; stop drawing at the drop
## Build 43 (branch v40/build43, expo.version 4.0.1)
- [x] 2x/4x share renders (every 2nd/4th frame, supportsFastShare), mark clamped in frame, expo-store-review (55cffd6); checked in the macOS harness: 8.2 s -> 4.1 s -> 2.07 s at 30 fps
- [x] Share video holds only the lift (TrackRenderer never read startFrame/endFrame: every share was the whole clip) and the hip trail is its last second (1a78752)
- [ ] Default share text (UIActivityItemSource); optional end card "Made with Catchline · free on the App Store"
- [x] 13 Nov: 4.0.0 (build 42) released to the App Store (READY_FOR_SALE); 4.0 privacy page published on the catchline branch (Pages)
- [x] Build 44 (4.0.1, e07e319; 43 failed: expo-store-review 56.0.4 needs SceneGeometry, pinned 56.0.3) gated (full, 14 clips), Release sim walk on iPhone SE, submitted for review 13 Nov (WAITING_FOR_REVIEW)
- [x] 13 Nov: 4.0.1 withdrawn before review; 4.0.2 (build 47: share logo lockup + end card, plate hint on the picture, share page fits an SE) submitted, WAITING_FOR_REVIEW
- [ ] (Yash) Release 4.0.2 when Apple approves it; then publish v40/build43's JS to runtime 4.0.2 (it holds per-rep lines and the You page too)
- [x] Per-rep bar path: current rep in flare, earlier reps faint and dotted, speed peak per rep (2c623fc); You page down to Settings, Privacy, Help (b0f1322); both live on 4.0.0
- [ ] (Claude, next build) Per-rep in the share video (native: pass rep starts in the spec)
- [ ] (Claude) After 4.0.1 is out: OTAs for its users go from v40/build43 (runtime 4.0.1); keep publishing JS fixes to 4.0.0 from v40/tracker until most users have updated, then merge build43 into tracker
- [ ] (Yash, after 4.0 is live) Apple Search Ads, about $5 a day, exact "bar path" / "barbell tracker"
## First lift (branch v40/first-wow, JS only)
- [x] Onboarding is one screen: a bundled tracked lift plays (`assets/sample`, made by `scripts/make-sample.sh <lift folder>`), then "Pick one of your lifts" / "Film a lift now"
- [ ] (Yash) Choose the clip that is bundled: today's is a stand-in from a test lift and shows a real person
- [x] Tracking shows the real percentage and time left over the lifter's clip, then goes straight to the lift (`reveal=1`): it plays once at 0.5x, a tick at the top, stops on the last frame with Share
- [x] "Compare with your last lift": the earlier bar path as a dotted bone line (`compare.ts`: anchored at the lowest point before the peak, scaled by shoulder-to-ankle height, mirrored when facing the other way)
- [x] Lifts list grouped by day (Today, Yesterday, date)
- [ ] Nothing asks for notifications any more on the way to the first result (the alert would land on the first look); decide where, if anywhere
## 14 Nov: 4.0.2 live, audit, WL Analysis parity (branch v40/you2, OTA on runtime 4.0.2)
- [x] 4.0.2 (build 47) released by the owner 14 Nov; JS published to runtime 4.0.2
- [x] Reports: a queued report whose screenshot iOS cleared goes without it (the queue no longer blocks). NOT yet confirmed on the owner's phone: `problem_reports` still had 0 rows at 08:40
- [x] Thumbnails: stills are pointed at the lift folder on read (iOS moved the app container on update)
- [x] Audit (5 agents): one lift at a time + job-scoped patch, double-tap guard, hidden lift on the Lifts tab, delete account removes lift folders and outbox, load bounded to 0-500 kg and a refused record never blocks sync, share races, /you/states dev only, What is stored drops cues
- [x] Parity: 2x/4x in the player, bar speed chart + now/avg/min/max, path coloured by speed, lifts named by kind
- [x] Parity: side-by-side comparison (/analysis/compare, the last lift of the same kind), filter chips by kind on the Lifts list. Filter chips are covered by tests only (the sim had one kind of lift)
- [ ] Parity left: pick any earlier lift to compare (not only the last), video zoom, rename a lift, export options (graph, date, weight), 4 more languages. Power/force skipped (needs bar weight and bodyweight)
- [ ] Next build (native): bar speed + per-rep lines in the share video, background protection while preparing the clip, subtitle "On-device. Video stays private", primary category Sports
- [ ] Owner to decide: founding seats 500 -> 100. Decided: sign-out keeps the lifts on the phone
- [ ] Unverified: a real purchase on 4.0.x (no RevenueCat purchase event since 2 Nov)
- [ ] Later (owner, 14 Nov: "we will add later on"): gamification. Not started; do not build until asked. Plan from the Mobbin look:
  - personal-best bar speed per lift kind, shown after a lift ("Fastest snatch pull yet: 2.20 m/s") and usable as a share end card
  - training days this week as seven marks at the top of the Lifts tab (days per week, not a daily streak: lifters rest)
  - day headings with a count ("Today · 4 lifts")
  - references: WHOOP day streak, Insight Timer and Brilliant streak moments, Nike Training Club achievements; ideas only, none of the card/gradient/badge styling
- Sim gotcha: a swapped main.jsbundle is ignored until `.expo-internal` in the data container is deleted

## Notes
- Release gate (11-11): `scripts/eval31/gate.sh` (`--check`, `--replay`, `--record`, `--sheets`, `--original`) runs the 14 clips of `gate-clips.json` on the Mini in `~/catchline-gate`, prepared by the app's own transcoder code (`modules/clip-transcoder/harness` `probe` / `transcode`, behind a stand-in ExpoModulesCore) and tracked like the phone. `ota.sh publish` and `store-build.sh` need a passing result for the commit; read `.claude/skills/release-verify` before any release. The gate also scores the path against the hand plate labels on the Mini (`L` = share of labelled plate frames within 0.25 r; label frame i = prepared frame i, checked by packet count). Gotchas (12-11): a parsed trace does not survive `JSON.stringify` (replay must re-merge the raw `pose`/`pixN` files); never edit `gate.sh` while a run is going (bash reads the script by offset); IMG_0976 got a 350-point plate path in one run and none in the next on the same code, so a single run can flip a clip.
- [ ] (Claude) Re-record the gate baseline when the trained plate model (`v40/plate-path`, build 42) lands; the `L` column is the number to move.
- A lift is submitted and synced as movement 'snatch' whatever it shows (`toSubmission`); a 4.0 lift is titled by date, time and load (`liftTitle` in library/derive), never by that movement.
- The session scratchpad is shared by every agent of a team: keep scripts in a subfolder of your own (another agent's `i18n.py` overwrote one of the same name and was run by mistake).
- The native pass is always asked for as 'snatch' (standing lifter selection); a hanging clip is told apart in TS (`family(signals)`), so a crowded gymnastics clip may pick the wrong person until the native side changes.
- A symlinked node_modules runs the other checkout's code in Metro: clone it (`cp -cR`) for simulator checks. Fast Refresh did not pick up edits on the sim; relaunch the app.
- Share renderer off-device: `modules/clip-transcoder/harness` (`swift build -c release`, then `track-share video|image <clip> --spec spec.json --out file`); the spec is `JSON.stringify(buildTrackSpec(...))`. A decoded frame from AVAssetReader has no duration (CMSampleBufferGetDuration is invalid), so frame lengths come from the next frame's timestamp.
- Variable-frame-rate clips: the transcoder keeps every frame's own timestamp (not constant rate) and `analysis.video.fps` is 1 / the shortest frame, so `frameAt(time)` in the player can drift on such a clip; the share render goes by frame order and is not affected.
- Simulator check without running pose: `trackTrace` on a phone trace + the clip into `Documents/lifts/<id>/` (analysis.json, body.json, clip.mp4), then `catchline://analysis/player?fixture=<id>`.

- [ ] (Claude, build 29, Yash 15-10) Compare with a past lift: pick any earlier lift of the same movement, ghost its bar path aligned at lift-off, side by side (compare is dev-only today, fixtures)
- [ ] (Claude, build 29) Movement picker defaults to "Auto": worker already detects snatch/clean/jerk (cv/detect.py); add gymnastics detection, keep manual override
- [ ] (Claude, build 30) Long video (10 min, 5 sets): find sets on the phone (Apple Vision body pose at low fps or bar motion), upload each set as its own lift; `detectSets` in src/features/capture/sets.ts is a stub today; Supabase Free caps uploads at 50 MB
- [ ] (Yash decision) Speed: today upload 3-11 s, analysis 41-66 s idle (262 s when the Mini is busy). Options: pose on fewer/smaller frames (2-3x), GPU worker on Modal (5-10x, parallel), pose on the phone with Apple Vision (seconds, no video upload)
- Note (15-10): camera angle. Measurements need true side-on (camera at 90 deg to the bar); at 45 deg forward/back bar drift shows ~30% smaller and plates hide the bar. The "~43 deg off side-on" warnings on Yash's cleans were correct (filmed front three-quarter), not an angle-estimator bug.
# Catchline: first slice

Goal: the Analysis flow running in the iOS simulator on real measurements from one of Yash's own lifts. Branch `catchline`. Parallax is preserved at tag `parallax-final` and branch `archive/parallax`.

Design source: `~/dev/liftcheck-research/design/` (Claude Design export; `Catchline Design System.dc.html`, `Catchline 04 Analysis.dc.html`, `exports/04-analysis/*.png`). Research: `~/dev/liftcheck-research/SYNTHESIS.md`.

## Track A: UI slice (app)
- [x] Strip Parallax product screens/features from the branch; keep auth, RevenueCat wiring, EAS/OTA config, shared infra
- [x] Strobe tokens (colours, type scale, radii, spacing) + fonts (Big Shoulders Display, Schibsted Grotesk, Sometype Mono)
- [x] Analysis JSON contract (`src/analysis/types.ts`) shared with the CV spike
- [x] Processing sheet (in progress, long wait, done)
- [x] Result reveal (strobe pops, path draw, dimension line, cue type-in, haptics, Reduce Motion)
- [x] Cue screen + "why this" drawer
- [x] Player (4:5 stage, path overlay, phase chips, scrubber with phase ticks, jog wheel, speed, overlay toggles)
- [x] Compare (ghost, side by side), low confidence, why did I miss
- [x] typecheck + tests green; simulator screenshots of every state vs design

### Track A notes (11 Oct)
- Run it: `npm run ios` builds the debug app (`expo run:ios`); Expo Go cannot run this repo (reanimated 4.5 / worklets 0.10 vs Expo Go SDK 56's 4.3.1 / 0.8.3, pre-existing). The dev entry at `/` opens every state; deep links work too, e.g. `catchline://analysis/player?frame=446`, `catchline://analysis/cue?fixture=snatch-mock-low`.
- Fixtures: `src/analysis/fixtures/snatch-mock.json` (bar-end trace measured by eye on the 7 real frames, so the path sits on the far plate). Low-confidence, miss and compare targets are derived in `fixtures/index.ts`. To load the CV output, drop `snatch-real.json` next to it and add one line to `ANALYSES`; `parseAnalysis` rejects pixel (non-normalised) traces.
- v1 "video" is the keyframe image sequence (`asset:` ids in `KeyFrame.image`, resolved by `src/analysis/frames.ts`; any other string is used as a uri). `Stage` is the seam for a real expo-video surface.
- Join note: `snatch-real.json` parses, but its `KeyFrame.image` values are repo-relative paths (`assets/analysis/snatch-real/r1-1-setup.jpg`), which RN cannot load as a uri. Register them in `src/analysis/frames.ts` (bundled `require`s, keyed as `asset:snatch-real/r1-1-setup`) and emit those ids, then add the fixture to `ANALYSES`.
- Contract unchanged. Assumption the CV side should match: `pxPerCm` is in the same pixel space as `video.width`, and the lifter faces +x (signed compare deltas use it).
- Not built: 4c landscape (app is portrait-locked), 4e skeleton, 4f overflow sheet, 4g move markers, 5c compare empty, 7 gymnastics result (needs a bar MU fixture + hip trace). `···` is inert.
- Left for later: `supabase/` migrations, `src/types/db.ts`, auth UI screens (login/callback) were removed with the product; `authActions`/`useSession` remain.

## Track B: CV spike (runs on the Mini)
- [x] `cv/` pipeline: RTMPose (Apache) + plate tracking (no Ultralytics/AGPL) on a real clip
- [x] Phase segmentation + metrics + rule for "hips rise early" / bar drift
- [x] Emits the Analysis JSON contract
- [x] Run on Yash's snatch clip; output committed as a fixture the UI loads (cee8b2f)

## Join
- [x] UI renders the spike's real JSON for Yash's snatch (dev entry "Real CV · cue")

## Integration (catchline-integrate)
- [x] Identity: display name Catchline, scheme `catchline`, Catchline permission copy; bundle id, package, slug, EAS projectId and updates URL unchanged (same App Store record). Parallax widget target + live-activity module removed; Parallax docs in `docs/archive/parallax/`
- [x] Monogram "C" (from `~/dev/liftcheck-research/brand/`): app icon, Android adaptive foreground, splash mark on black, web favicon; `src/components/Mark` (static + launch draw after the native splash, Reduce Motion aware). Flare is now signal red `#FF1F3D` (light `#D90F2D`)
- [x] One data source: Supabase via `src/lib/api` when `EXPO_PUBLIC_SUPABASE_*` is set, local fixtures otherwise (`src/data/`)
- [x] Analyse → paywall gate → consent → createLift + TUS → live processing → reveal/cue on the real Analysis; failure and cap routes; usage recorded; `routeAfterAnalysis()` on leaving the cue
- [x] Founding seats counter: `founding_seats()` RPC (0004, live on hosted); the app reads it when the backend is on, stub in fixture mode (0b4f4dc)
- [ ] Settings stay on-device (no settings table); usage gate reads the local counter, the server cap is authoritative and a `cap_reached` from `create_lift` opens the paywall
- [ ] Trim and rep choice are not sent to the backend (the worker analyses the whole clip)
- Notes: local smoke needs `enable_anonymous_sign_ins = true` (in `supabase/config.toml`; restart the stack after changing it) and the worker running (`uv run python -m catchline_worker`). The app reaches the Mini at `http://yash-mac-mini:55421` (Tailscale) through `.env.local`.

## Goal: a fully working Catchline 3.0 on TestFlight (11-10-2026)
- [x] Integration (merged): real flow capture → paywall gate → upload → processing → cue; rename to Catchline; signal red #FF1F3D; C monogram icon + launch animation (agent, worktree parallax-integrate)
- [x] Hosted backend: Parallax Supabase project slowxjhvrdswdabjfydk wiped and reset to Catchline (Singapore); 109/109 pgTAP; anonymous auth
- [x] Worker: always-on launchd service on the Mac Mini against the hosted project (Modal later)
- [x] CV v2 (merged a8b790c, live on the Mini worker): clean, jerk, kipping pull-up, bar muscle-up, kipping HSPU; bystander blur (agent, worktree parallax-cv2)
- [x] ASC: version 3.0 created; name "Catchline: Lift Form Check" (en-GB)
- [x] ASC: Catchline subscription group + Hook/Pull/Platform (+ trial variants) + Founding lifetime (review screenshots still needed)
- [x] RevenueCat: project renamed Catchline; entitlements hook/pull/platform/founding
- [x] RevenueCat: 9 products imported and attached; offerings `default` (7 Catchline packages) and `ad_trial` (2 trial packages)
- [x] Clip compression before upload (50 MB free-plan cap): 58 MB → 12.4 MB, fps kept
- [x] Mobbin P0 polish merged (29d3219)
- [x] app.json version 3.0 (done 6c1d236); build 21 VALID in TestFlight 2026-10-11; EAS env vars; `eas build -p ios --profile production` + submit to TestFlight
- [ ] Smoke test on Yash's phone via TestFlight: onboarding → film/import → real cue
- [x] 14-10 evening, build 25 (EAS 61179849, submitted): post-purchase upload fix (6bd2a75), Sign in with Apple + anon→Apple transfer (0006, live in prod), `sync-plan` edge function (deployed), no sample/fixture reachable in release, Catchline legal pages on GitHub Pages (source: `catchline` /docs), ASC copy/URLs/review notes/categories applied via API
- [ ] (Yash) Log in to App Store Connect in Chrome so App Privacy labels can be filled (no API); confirm age rating 4+ saved; confirm support address pirsquare.yash+catchline@gmail.com
- [ ] (Dani/Yash, 14-10) Rethink the "one cue" flow: keep one headline cue (the biggest fault) but show the other detected faults under it; users are fine with several cues. Needs the worker to return ranked faults, then a result screen revision
- Note (14-10): the account transfer (0006) moves rows, never storage objects; keyframes stay under the old user folder, so bucket policies key on the lift (0007), not on `foldername[1] = auth.uid()`. Any new bucket must follow that.
- [x] IAP review screenshot + six 6.9" store screenshots uploaded via asc_replace.py (14-10 evening); App Privacy labels published (6 types, App Functionality, linked, no tracking); categories Health & Fitness / Sports; age rating 4+
 → `asc_replace.py --only iaps,subscriptions --iap-review-screenshot`; new 6.9" store screenshots (ghost cutouts + real screens; drop "You vs your best")
- [x] Push when a lift finishes: worker POSTs to the Expo push API on done / failed (`worker/catchline_worker/push.py`, payload is title + body + `{ liftId }`, never media); "Notify me" awaits the token write; a tapped push opens the reveal or the failure screen (`routeForLift`). pgTAP proves `push_token` is owner-scoped. APNs key already on EAS (key `5KKY3JZJ3T`, team `P6QG53Y747`). Not yet proven on a real phone.
- Note: `eas credentials` has no read-only or `--non-interactive` mode. Inspect iOS push keys without touching them via the Expo GraphQL API (`api.expo.dev/graphql`, header `expo-session` from `~/.expo/state.json`, query `app.byId(appId).iosAppCredentials { pushKey { keyIdentifier } }`).
- [x] Purchases reach the server: RevenueCat app user id = Supabase user id; `revenuecat-webhook` (live) sets `profiles.plan` via `apply_plan`; app waits for the server plan after purchase/restore (ad93d8a, 9e36aa4, 9a023b6). Proven on hosted with a synthetic INITIAL_PURCHASE/EXPIRATION
- [x] (Yash) RevenueCat webhook created 14-10, test event answered 200 (TEST events are ignored by design, so revenuecat_events stays empty until a real purchase)
- [x] `sync-plan` edge function (live 14-10, secret `REVENUECAT_SECRET_KEY`): the app syncs the plan from RevenueCat when the webhook is missed or slow (after purchase/restore, on launch when RevenueCat ranks above the server, and on `cap_reached` for a paid lifter with one retry); a purchase the Apple ID already holds (RevenueCat code 6) becomes a restore. The owner's 04:42 sandbox purchase (before the webhook existed) lands on his next app open. Supabase Management API logs endpoint answered "Backend error" for every query on 14-10, so webhook deliveries could not be read from logs; `revenuecat_events` was still empty at 11:15 UTC.
- [ ] Founding refunds do not revoke the seat or plan (founding is permanent in `apply_plan`); consumable 10-packs not wired

## Polish pass (catchline-polish, 11 Oct)
- [x] Mobbin P0 + S-effort P1 (27-mobbin-fitness, 28-mobbin-polish): baseline sentence, sample lift, last-free heads-up, chip fades, player toggles low, signed compare deltas, Lifts headline number, Trends recap + cue markers, small-text contrast
- [ ] (Claude) Deferred, capture path owned elsewhere: import rep filmstrip (27 #3, 28 #32), capture failure wrong/right frames (27 #4), upload first-frame backdrop (28 #4, needs a clip thumbnail), Import `Cancel` underline (28 #33)
- [ ] (Dani) Design-led: cue check before reveal (27 #7), coach-link disclosure + flags (27 #9), merge the tier table into the paywall sheet (27 #10; plans + founding are already one sheet), low-confidence copy template (28 #23, CV copy)
- Note: `userInterfaceStyle: dark` needs a native rebuild before the photo picker turns dark. Never run `npx prettier` here: there is no config and it rewrites whole files.
- [x] Compress before upload (Free plan 50 MB cap): local Expo module `modules/clip-transcoder` (AVAssetReader/Writer on iOS, Media3 Transformer on Android) applies the trim, H.264, 1080 px long edge, source fps kept (240 → 120), no audio, 8/10/12 Mbps by fps, re-encode or "Too long to send" over 45 MB. Sim: 58.4 MB ref → 12.4 MB, 364/364 frames at 29.97 fps, hosted lift `done`. Android not compiled yet (no SDK on laptop or Mini).
- [ ] (Claude) Send the chosen rep to the backend: `create_lift` only takes movement + load; the trim is baked into the uploaded clip.
- [ ] (Claude) Simulator encoder overshoots the bitrate on synthetic high-motion clips (12 Mbps target → 17.7 Mbps); check on a real phone and add `AVVideoDataRateLimitsKey` if real clips overshoot too.

## Movement check (14 Oct)
- [x] Prod: a clean uploaded with the selector left on snatch got a snatch analysis. The CV now reads the lift from where the bar was received (`cv/catchline_cv/detect.py`, README "Movement detection"); the worker runs the detected rule set at confidence ≥ 0.8 and records `movementUsed` (`movement` stays the lifter's choice, `detectedMovement` the read); the reveal screen says "Looks like a clean, not a snatch. Analysed as a clean." (or "Keep as snatch?" when weak). Real clips: 2 bot snatches + the reference snatch 0.9, 3 cleans 0.9, the front-on presses jerk 0.7, 3 hanging clips unknown.
- [x] Import/share/capture routes now wait for the capture store to hydrate before reading `movement`; before, the picker could open on the default (snatch) while the saved lift was still loading.
- [ ] (Claude) `complete_lift_job` keys the cue memory on `lifts.movement` (the choice), so a switched analysis files its cue under the chosen lift; a follow-up migration should prefer `p_analysis->>'movementUsed'`.
- [ ] (Claude) No clean or jerk clip in `~/.catchline-bot/clips` yet; the clean reads come from the 45° Photos clips on the Mini and the only "jerk" is a front-on press set. Film a side-on clean and jerk to pin the rack and dip thresholds.
- Note: pose heights in torsos (shoulder to hip joint centres): a snatch lockout reads 0.78-0.88 (the wrist point sits below the hand), a front rack 0.10-0.26, so the lockout cut is 0.5 (sure at 0.7) and the rack 0.35 (sure at 0.3). A bar muscle-up reads rack-then-overhead like a jerk; the feet rising > 0.4 torsos tells them apart.
- Note: on the Mini `cat` is aliased to `bat` (pipe through `/bin/cat -v`), and a script run from outside the synced `cv/` dir imports the venv's editable `~/catchline-cv2/cv` instead (run from inside the dir, or set PYTHONPATH).

## Scale vs encoding (catchline-scale, 11 Oct)
- [x] Root cause for FF600EFA (orig 3.53 px/cm + jump_forward vs re-encode 2.96 + no cue): the plate ellipse was stable (210x220 px on every encoding); the side-on depth ratio (wrist rise / plate rise) was a slope anchored at the lift-off sample (far wrist guessed behind the plate) over a plate track quantised to 0.05-diameter (~11 px) grid steps, so it read 0.75-0.89 by encoding; jump forward compared two single frames while the catch frame moved +-2 frames with the feet still travelling; analysis windows began one frame late on iPhone 600-timescale files. Fixed in f92b0c6, 197e8a5, 23c5f0a: FF600EFA orig / under50 / 1080x1920 ffmpeg / avconvert now 3.39-3.51 px/cm, jump_forward on all four.
- [ ] (Claude) Not fixed: on the app's real format (608x1080, HLG tone-mapped to Rec.709) the eval set still drifts (same cue 18/27, pxPerCm within 5% 15/30). Causes: `plate_mask` uses a fixed `V < 75` and tone mapping darkens frames ~20%, so plates sit either side of the cut (21B27BAF plate 241 vs 402 px); and the scale method flips between parallax and near-plate-only when the track survives or not (20-40% jumps). An exposure-relative cut (0.5 x median V) helped some clips and broke others (tried, reverted). Needs a colour-invariant plate detector, and the eval should run on app-format clips. FF600EFA on app format: scale stable (+0.5%) but bar_forward_off_hips 8.9 -> 12.3 cm, so its cue changes.
- Note: Theil-Sen on the depth ratio reads ~16% lower than least squares (0.72 vs 0.86 on FF600EFA), the same size as the known "scale ~15% high on floor cameras". Worth checking against a measured clip.
- Note: the app uploads 1080 px on the LONG edge (608x1080 portrait), below the CV's 1280 px inference height, and tone-mapped to Rec.709. Test re-encodes must match that (avconvert Preset1920x1080 then ffmpeg scale; ffmpeg on the Mini has no zscale/tonemap).

## From Huilong's feedback (12-10-2026, ~/dev/liftcheck-research/29-huilong-feedback.md)
- [ ] (Claude) Root cause as the headline of the result; the cue comes second
- [ ] (Claude) Cue side effects: after a cue, flag a NEW fault on the next lifts; after N misses rotate the cue wording, then switch to a drill
- [ ] (Claude) Trends finds cross-session patterns (fault vs load %, drift vs load, recurring faults), not only recaps
- [ ] (Claude) Soft mobility hint once a fault survives the cue over several sessions ("may be mobility, not technique", prep drills, ask a coach; never diagnose)
- [ ] (Dani) Onboarding asks experience + "do you have a coach"; output adapts by level (copy + design)
## Release-build fixture sweep (14 Oct)
Rule now enforced by tests: a release build never shows fixture or sample content as the lifter's own data, and no dev route is reachable. `getAnalysis()` with no id resolves only in `__DEV__`; result routes without an id show the missing state and processing goes home; Review/Trim/Share with no draft go to `/capture`; `?demo` links, `/dev`, `/paywall/dev` and `/analysis/compare` are dev-build only. Tests flip `(global as unknown as { __DEV__: boolean }).__DEV__` to cover the release branch.
- [ ] (Claude) Compare needs real targets (the lifter's own best / last session for that movement, fetched by lift id) and the 5c empty state before it comes back in release; today `COMPARE_TARGETS` are fixture variants of the demo snatch.
- [ ] (Dani) Paywall / cap copy promises a queue ("Not now, keep it queued", "Your queued snatch is first in line") that does not exist: the draft stays on Review (in memory only; `useCapture` does not persist it, so a relaunch loses it) and nothing uploads later. Either persist the draft and build the queue, or reword.
- [ ] (Claude) A release build with `EXPO_PUBLIC_SUPABASE_URL` unset silently runs on the fixture stores (`backendEnabled()` false): seeded library, fixture analyse. Fail loudly at startup instead.
- [ ] (Claude) `/analysis/processing?live=1&lift=<id>` follows a lift from the library after a relaunch, but a stale failed job still in memory would route it to that job's failure. Clear the job when its lift is done or failed.
- Why-this sheet: a Close button was added (the scrim behind a tall sheet was the only way out). The scrim press itself passes in the render test, so the bot's "cannot dismiss" was not reproduced as a logic bug; most likely the sheet covered the scrim on a small screen.
- Session storage is AsyncStorage (`src/lib/supabase.ts`), not Keychain: deleting the app deletes the anonymous session, so a reinstall is a fresh anonymous user.

## Cues and Trends on real data (14 Oct, worktree branch off catchline)
Build 26: Cues crashed and Trends was empty on a real account. Root cause: the CV writes measurement ids equal to its fault ids (`jump_forward`, `hips_rise_early`, `bar_forward_off_hips`, plus `catch_depth`, `turnover_time`, `bar_peak_height`) and a `cues` row's `fault_id` is the cue's metric, but `METRICS` only knew the design-era ids (`bar_drift_hip`, `pull_time`...), so `METRICS[cue.metricId].caption` threw and every Trends series was empty. Rules now:
- `metricFor(id)` never throws (label from the id, cm, lower is better); `measuredMetrics()` / `measuredMovements()` drive the Trends chips and switcher from the data the account actually has. Add a `METRICS` entry when the CV learns a fault (cv/catchline_cv/rules.py FAULTS + lifts.py LABELS).
- The library store boots **empty** with `synced=false` when Supabase is configured (never the design fixtures); `syncLibrary()` flips `synced`. Jest sets the Supabase env, so a test that wants the fixtures must call `loadLibrary('seeded')` in `beforeEach`.
- A cue's session count is the server's `cues.sessions` (`sessionsDone`), not a local count; cue outcomes write through `updateCue()` and a rejected write re-syncs.
- RN's jest `RefreshControl` mock drops its props: test pull-to-refresh with `container.queryAll(i => i.type === 'RCTRefreshControl')` + `fireEvent(el, 'refresh')`.
- `npm install` must run **after** the worktree is on the right commit; an install at an old commit leaves `expo-file-system` and the fonts missing (jest "Super expression must either be null", export "Unable to resolve @expo-google-fonts").
- [ ] (Claude) `PRIMARY_METRIC` / `COMPARE_IDS` / `baselineSentence` still use the design ids, so the Lifts row headline and the cue-screen baseline sentence fall back to the cue caption on real data. Point them at the CV ids per movement.
- [ ] (Yash) Every prod cue today is `jump_forward`; see the CV note in the Cues/Trends report before deciding whether `choose_cue` needs a threshold change.

## Worker speed (14 Oct, worktree branch off catchline)
- Profile of a 364-frame app-format clip on the Mini: 77 s, of which YOLOX-m 39 s + RTMPose-m 28 s (88%, 5-9 people per gym frame, all needed for the blur), plates 4.5 s, keyframes 1.9 s, decode < 1 s. Download and the 7 keyframe uploads are < 2 s per job (worker log timestamps). 4K originals decode 10x slower but the app never sends them.
- Landed, all bit-identical on the 10 reference goldens (`cv/tests/test_golden.py`): ORT `session.intra_op.allow_spinning=0` (1.11x in a per-frame interleaved A/B on the loaded Mini), keyframe seeks in a thread pool, `ellipse_search` vectorised over ratios, `_refine` opening on a padded crop. Mini A/B on FF600EFA-app608: 75.2/73.2 s -> 64.4/61.7 s.
- Rejected because they change numbers: CoreML EP (MLProgram, 2x faster, keypoints move up to 8.7 px; the default CoreML format fails on YOLOX's NMS node), other ORT thread counts / EXTENDED optimisation (kernel choice changes keypoints by 0.4-8.7 px), batched RTMPose (slower and 5e-6 drift), videotoolbox decode (identical on sequential decode, but a `-ss` seek on the 1080p H.264 app clip returned a different frame), rawvideo keyframes instead of PNG (max diff 4).
- The Mini itself: Spotlight (`mds_stores`, `mds`, `corespotlightd`, 8+ `mdworker_shared`) has averaged ~35% CPU for 3 days, plus `mediaanalysisd`, the OpenClaw gateway and the colima VM (7.9 GB); load average 50-60 on 10 cores while the 128-142 s jobs ran. (Yash) exclude `~/catchline-worker/tmp`, `~/.openclaw`, colima and the runner dirs from Spotlight, or `mdutil -i off` the data volume, before buying any more CPU.
- `ssh mini '<cmd>'` is a zsh function that always exits 0 (SetProfile echo); use `command ssh mini` in until-loops.

## Sign in with Apple (14 Oct, worktree branch off catchline)

- [x] Native Sign in with Apple (nonce, id-token) + anonymous -> Apple transfer (0006) + onboarding account step + You tab sign in/out (Claude)
- [ ] (Yash) `supabase db push` 0006 to the hosted project; new dev build (expo-crypto is a new native module)
- [ ] (Claude) Apple token revocation on account deletion: Apple requires apps using Sign in with Apple to call the revoke endpoint when the user deletes their account; `supabase/functions/delete-account` does not do it yet (needs the Apple services key / client secret)
- [ ] (Claude) Orphaned anonymous auth users after a transfer are never deleted (harmless, but they accumulate; Supabase's anonymous-user cleanup query or a cron)
- [ ] (Claude) After a transfer the local usage store keeps the phone's count; the server's merged counter is what enforces the cap, so only the "N of 3 videos left" label can drift until the next launch

### TestFlight journey audit (14 Oct evening, build 25 code)

- [x] Pay once on a fresh install: RevenueCat `logIn` never moves a receipt, so a lifter who paid as anonymous and reinstalled saw the paywall again. After the Apple session the app logs RevenueCat in, restores once while the tier is still free, then adopts the server plan when it ranks above RevenueCat (`adoptServerPlan`), 3c92799
- [x] Leaving a live result (Hide, Notify me, Not for me, Film another set) went `router.back()` to the Review of the clip already sent, inviting a second upload; now `dismissTo('/')` (Lifts tab), c48dcca. Same commit: a paid lifter the server still caps after the sync retry gets `/paywall/cap`, not `/paywall`; coming back to the foreground resubscribes to the lift (Realtime can drop in the background)
- [x] A server-queued lift (uploaded, worker not yet on it) showed the library's "Unlock" row and opened the paywall, 5425479
- [x] Sign out left RevenueCat logged in as the Apple user, so its next customer-info refresh handed the paid plan back to the anonymous account, d8f1074
- [ ] (Dani) An anonymous lifter upgrading from build 24 never sees the account step: `completed` is already true so the tabs never redirect to onboarding; Sign in with Apple is only on the You tab. Decide whether to surface it once (e.g. a one-time prompt from the Lifts tab)
- [ ] (Yash, device) `restorePurchases` runs silently after every Apple sign-in whose RevenueCat tier is free. If an App Store / sandbox login prompt appears right after the Apple sheet, switch `settlePlanAfterSignIn` to `Purchases.syncPurchases()` (never prompts)
- [ ] (Claude) You tab sign-out has no catch: an offline `auth.signOut()` rejects unhandled (busy flag still resets). Show the app's own error copy
- Gotchas: RNTL v14 `unmount()` is async; an un-awaited one leaks an act() into the next test ("overlapping act() calls") and every later render in the file fails. The RN jest preset stubs `AppState.addEventListener` with a bare `jest.fn()` (returns undefined, so `.remove()` throws on cleanup); `jest-setup.ts` now gives it a subscription

## Build 28 (15 Oct, worktree branch off catchline)

- [x] One plan: the paywall offers Pull (Monthly / Annual toggle, annual preselected, "save X%" from the store's own Pull prices) plus the Founding seat. Hook and Platform are gone from the paywall, plans table, cap sheet and dev menu; the upgrade sheet and `/paywall/upgrade` are deleted. A Pull or founding lifter at the cap sees "You've used your 40 this month" and the reset date, no upgrade. Free stays 3 for life; the ad trial is unchanged
- [ ] (Yash) RevenueCat's `default` offering still holds the `hook_*` and `platform_*` packages. The app now ignores them (it only reads `pull_monthly`, `pull_annual`, `founding`), so nothing breaks; remove them from the offering when convenient. Product ids, entitlements and `tierFromEntitlements` stay so a Hook or Platform receipt (none exist) still resolves
## Share as an overlay video (15 Oct, worktree branch off catchline)
- [x] (Claude) Share renders a 9:16 / 4:5 MP4 on the phone from the lifter's own clip (path drawing in sync, phase dots, label + number + cue, wordmark), Share video + Save to Photos, still card fallback when the original is gone. Research: ~/dev/liftcheck-research/35-share-card.md. Needs build 28 (new native code + expo-media-library).
- [ ] (Yash) Facebook App ID, so Share can open the Instagram Story composer directly (`instagram-stories://share?source_application=<id>` + pasteboard), one tap fewer than the share sheet.
- [ ] (Claude) Blurred letterbox instead of black bars when the clip is not 9:16 (4:5 feed and landscape clips).
- [ ] (Claude) Android: renderShareVideo is iOS only; Android shows the still card.
- Gotchas: `AVVideoCompositionCoreAnimationTool` crashes the iOS 26 simulator (CA::OGL IOSurfaceCreate), so the overlay is drawn per frame with Core Image; iPhone HLG clips need the composition pinned to Rec.709 or the overlay's white exports grey.

## On-device analysis foundations (20 Oct, `feat/od-foundations` -> `release/3.1`, docs/catchline/on-device-plan.md phase 1)
- [x] (Claude) `PoseCoreML.analyseOnDevice(uri, movement, plan?)` (`modules/pose-coreml/ios/AnalyseOnDevice.swift`): pose + `Lifter.swift` (lifter.py port, identical pick on 153/153 frames, <= 0.07 px) + camera path on the first call, then the pixel stages on exactly the frames the TS replayer asks for (the plan from `planFromMisses`), written as a trace.py TRACE_VERSION 1 trace (`TraceJSON.swift`: NaN tokens, Python float repr, gzip). Stage signatures in `Stages/StageAPI.swift`; the stage files throw `not implemented` until their PRs land
- [x] (Claude) macOS harness `modules/pose-coreml/harness` (`swift build -c release`, symlinks `../ios`): `harness pose <clip> --models <dir> --out trace.json.gz [--no-camera] [--pose-json p.json]`, `harness analyse ... --plan plan.json --stills dir`; `cv/scripts/trace_parity.py device.trace server.trace --pose p.json` compares every recorded call and replays the device trace through the Python pipeline
- Parity (21B27BAF, Core ML on the M4 laptop vs the Mini's onnxruntime): app-format SDR 608x1080 clip, lifter keypoints p50 1.5 px, p95 7.4, max 118 (40 of 153 frames have one joint > 10 px: occluded wrists/feet flipping); the 4K HLG 10-bit `.mov` original reads p50 2.6 / p95 22 px because AVFoundation hands the Swift path 8-bit 4:2:0 while ffmpeg scales the 10-bit planes. Only the app format matters (the app transcodes before analysis)
- Speed (release build, M4 laptop under load, app clip, 5.6 people/frame): 133 ms/frame = decode 1, upright YUV->BGR 33, YOLOX 46 (pre 7, Core ML 35, NMS 5), RTMPose 53 for all people (pre 9, Core ML 43, post 1). Before: NMS read the Core ML output through `MLShapedArray(converting:)` and allocated per IoU, 58 ms/frame; now 5 (trace byte-identical). Left: `uprightBGR` (bicubic in Swift loops, parity-sensitive) could move to vImage; Core ML is ~80 ms/frame on the Mac, unmeasured on an iPhone 12
- Gotchas: the trace records the pipeline's *calls* (plates keyed by frame, stabilise by window), so stills and plates need the TS replay first: 2-3 native calls per lift, pose cached per uri. `find_plates(seed)` is called twice in Python; one recording serves both. ffprobe `rotation` is the negated AVFoundation transform angle; `fps` must be timescale / minFrameDuration as a double division (nominalFrameRate is Float32)

## On-device pose, stage 1 (15-16 Oct, worktree branch off catchline)
- [x] (Claude) `modules/pose-coreml`: pose.py's own YOLOX-m + RTMPose-m (halpe26) as FP32 Core ML, rtmlib pre/post in Swift, frames rebuilt from the decoded 4:2:0 planes the way pose.py's ffmpeg scales them. Keypoints upload as `<clip>.pose.json`; `enqueue_lift` marks `pose_source = 'device'` (0010); the worker skips RTMPose for those lifts. Any model error, a missing pose object or a kipping HSPU (two-pass) falls back to server pose. Apple Vision was a no-go (~/dev/liftcheck-research/36-on-device-pose.md)
- [x] (Claude) Build 30 (TestFlight only): models BUNDLED, `EXPO_PUBLIC_ON_DEVICE_POSE=1` in the eas.json `production` profile
- [x] (Claude) Before the public release: download the models on first use instead of bundling them (~150 MB FP32; FP16 and 8-bit weights failed parity, see below). 3.1 (`feat/od-foundations` into `release/3.1`): `PoseModelStore.swift` fetches `YoloxHuman.mlmodelc.aar` + `RTMPoseHalpe26.mlmodelc.aar` from GitHub release `models-pose-v1` (published 18-10, assets match the pinned SHAs), checks each SHA-256, unpacks with AppleArchive into Application Support (no backup), skips Low Data Mode, reports `fraction`. Opening any capture screen starts it (`prefetchPoseModels`); `analyseOnDevice` waits for it (stage `models`). `catchline://dev-pose` shows the status. New weights: `scripts/publish-pose-models.sh <tag>` (Yash), then the tag + SHAs in the Swift
- [ ] (Yash, device) Measure on-device pose fps on a real iPhone (dev route `catchline://dev-pose?uri=...`); the M4 Mac runs it at 6-9 fps, the simulator (CPU only) at 0.5
- [ ] (Claude) 21B27BAF's plate scale jumps 4.5 -> 11.2 px/cm on a sub-pixel pose change (bar peak 123 -> 50 cm); fragile in lifts.py, not the pose. Re-record goldens after the flag goes on (Core ML != onnxruntime bit for bit)
- Export step (only to publish new weights; models are gitignored and no longer bundled, `.easignore` is gone): `cd cv && uv run --with coremltools --with onnx2torch --with torch --with onnx python scripts/export_coreml.py` -> `modules/pose-coreml/ios/models/{YoloxHuman,RTMPoseHalpe26}.mlmodelc`. Without them the build still works and every lift uses server pose
- Deploy order: `supabase db push --include-all` (0010 lands after 0011), then the worker, then the build
- Gotchas: FP16 RTMPose moves the lifter's keypoints ~13 px p95 and flipped a made call; 8-bit linear/k-means weights 23-61 px. YOLOX's ONNX carries TopK/NMS (cut before it, per-class NMS in Swift). onnx2torch chokes on Clip nodes with an empty optional input (drop it). ffmpeg 8.1's yuv420p -> bgr24 sits ~2 levels below an exact BT.709 conversion; VideoToolbox BGRA scaling differs by 2 levels mean and moved boxes 20 px p95

## Line and angle tool (16 Oct, issue #9, worktree branch off catchline)
- [x] (Claude) Player: "draw" chip when paused. Drag = straight line (cm from `pxPerCm`, no label without a scale), three taps = angle (degrees at the vertex), up to 3 shapes, "clear". Marks are stored in normalised video coordinates (`src/features/analysis/drawGeometry.ts`, `DrawLayer.tsx`); scrubbing, stepping, a phase chip or play exits draw mode and keeps the marks
- [ ] (Claude) Save marks to the lift and include them in the shared still (issue #9 asks for both; drawing is local only today)
- [ ] (Claude) Move or delete a single mark (today only "clear" removes them)
- Gotcha: the 15 Oct debug client is missing `ExpoMediaLibraryNext` (share video, build 28), so the dev client shows a red box on launch; dismiss it and the player still renders. Rebuild the debug client to get rid of it

## Keep the numbers for re-runs (16-17 Oct, owner decision 16-10: keypoints and bar track only, no faces, no video)
- [x] (Claude) The worker saves a trace per lift, `lift-traces/<user>/<lift>.json.gz` (gzip JSON, ~60 KB): what the pipeline read from the clip, i.e. the lifter's keypoints (head points dropped), camera path, window stabilisation, plate fits and plate track, fps and frame size, scale and analysis version (`cv/catchline_cv/trace.py`, recorded around `pipeline` without changing it). Works for server and phone pose. Service role writes; the lift's owner reads (0014, keyed on the lift like 0007); `delete_my_account` + the `delete-account` function delete traces; `purge_storage` only sweeps traces whose lift is gone
- [x] (Claude) `python -m catchline_worker rerun --since <date> [--user <id>] [--dry-run]`: replays each done lift's trace through the same `analyse()` with the current cv code, saves via `save_reanalysis` (old analysis into `analysis_history`, `analyses` stays the current one and gets `reanalysedAt`; cues move only when the headline changed), skips identical results and ones that now fail, prints counts. A replay with unchanged cv code reproduces the golden analyses exactly (`cv/tests/test_trace.py`, traces in `cv/tests/fixtures/traces/`; re-record them with the goldens: `CATCHLINE_CLIPS=<dir> CATCHLINE_GOLDEN_UPDATE=1 uv run pytest tests/test_trace.py -k recording`; only 21B27BAF and A1F2F738 are committed, the other athletes' traces stay in the Mini's `~/catchline-traces-fixtures`)
- [x] (Claude) Lift detail shows "Re-analysed on <date> with the improved analysis" when `reanalysedAt` is set (es/pt-BR/fr/de lines marked `// REVIEW`); privacy page and What is stored copy updated
- [ ] (Yash) App Store Connect App Privacy: no change expected. Positions and bar path are derived from the clip, already declared as Photos or Videos and Fitness (App Functionality, linked to you, no tracking). Check those two types are still ticked; nothing new to add
- [ ] (Yash) Deploy order: `supabase db push` (0014) -> deploy `delete-account` -> redeploy the worker (it starts saving traces) -> app build for the re-analysed line. Run `rerun --dry-run` first; lifts analysed before the worker deploy have no trace and are counted as `no_trace`
- Gotcha: a replay makes no JPEGs, so a re-run keyframe that names a still the lift does not have takes the nearest existing still. When new cv code asks the trace for a window or plate frame it never recorded, the nearest recorded value stands in and the lift counts as `approximate`
- [ ] (Yash) Decide: `cv/tests/fixtures/2026-10-05_21B27BAF.mp4.pose.json.gz` (committed earlier, public repo) is every person's pose from a clip INDEX.md lists as another athlete (teal tee), not the owner. Its trace was committed on the same footing; the other athletes' traces were kept off the repo

## Full on-device analysis, no Modal / Mini (planned 18 Oct, ships as 3.1)
- Plan, phases, decisions and risks: `docs/catchline/on-device-plan.md` (~4-6 weeks to switch the servers off; plate detector after)
- [ ] (Yash) Phase 0: time `catchline://dev-pose` on your iPhone (and an older one) and answer the 7 decisions in the plan
- [x] (Claude) Rules + cues in TS (PR #53, 0c899e8)
- [ ] (Claude) First, separately: the "no cue when filmed off side-on" fix (`fix/angle-cue`), helps every user now
- [x] (Claude) Camera motion in Swift (`Stages/CameraMotion.swift`, `feat/od-camera`): a step-by-step port of the OpenCV calls track.py makes (Shi-Tomasi, pyramidal LK in OpenCV's fixed point, RANSAC similarity with cv::RNG), no OpenCV, no Vision. On 13 clips it equals OpenCV run on the same frames (to 1e-3 px); the only gap to the server is the decode, 0.1-1 px median on the camera path, same cue and failure on 13/13. Apple Vision registration lost: no mask, integer translation, 20-200 px off, one 1,600 px blow-up. Harness: `swift build -c release --product camera-path` in `modules/pose-coreml/harness`, driven by `cv/scripts/camera_parity.py`. M4: 1.2 ms/frame at 360 px, 12 ms/frame per stabilise frame at 1280 px.
- Gotcha (20-10): ffmpeg's bicubic scale stretches the kernel by the ratio when downscaling (1 + ceil(4 x ratio) taps, anti-aliased); a fixed 4-tap bicubic leaves 360 px frames ~50% sharper and the camera path drifted 12 px (A1F2F738). `Resampler` in PoseCoreMLCore.swift now does what swscale does, for pose frames too (1920 -> 1280 is 7 taps).
- Note (20-10): the pipeline has knife edges. yt_Qwk3wDVFA4A: affines within 0.05 px of the server's still moved the setup phase 6 frames and `hips_too_low_at_start` 24.7 -> 15.5 cm (cue unchanged); yt_mub6RmN4IMc reports `bar_forward_off_hips` as 2.4e16 cm on the server too (scale ~0).

## Clean no-reps + angled snatch cue (19 Oct, `fix/clean-angle`)
- [x] (Claude) Clean 2d294d90/4fa57cd4 (same clip, tester) no longer "no reps": the tracked plate sat 219 px under the hands at setup, 79 px across, never moved; `plate_on_bar` drops a plate more than a diameter from the hands (no follows-the-bar test, no angle, body scale). Clean cues now use the snatch's `cue_confidence`, so a timing fault (early arm bend) is not held back for a missing plate scale
- [x] (Claude) Off side-on, `on_screen` corrects forward distances for off less 10 deg (the angle estimate's error) instead of not at all: e97d83bb (48 deg) and 742f6bde (43 deg) get "Brush the bar up"
- [x] (Claude) Slow turnover ends at the first relock after the elbows' deepest bend (3-frame medians), not the first lockout after a late bar peak: e97d83bb read 0.63 s, really 0.37 s. Gotcha: raw argmin picked 9fb313e4's one-frame 6 deg wrist flip and dropped its real 0.77 s slow turnover
- Replays: all 10 golden traces byte-identical; of 22 prod traces only these 4 lifts change. E0DF8887 golden is red on origin/catchline too (pre-existing)
- [x] (Claude) Mirror `on_screen`/`confirmed_off_side`/ANGLE_ERR_DEG in `src/analysis/device/rules.ts` (`feat/od-logic`)

## Core analysis flow pass (20 Oct, `fix/cv-flow`, from a Fable 5 review of all 22 prod traces)
- [x] (Claude) Jerk: the dip starts where the bar leaves the rack plateau by a tenth of the dip depth (a smooth dip's bottom is a turning point, so every jerk read dip start = bottom = "a press"); the window starts 1.5 s before overhead, so a clean and jerk is not measured in the clean
- [x] (Claude) Elbow: when the wrists disagree in height by > 0.12 body heights, the arm whose wrist continues the bar (bar_from_wrists) gives the elbow angle (9fb313e4: false 0.77 s slow turnover from a 5-frame wrist misread, really 0.3 s)
- [x] (Claude) Plate track cut where it drops a tenth of a diameter in a frame while the bar rises (re-lock onto a static patch: 8611a672, E0DF8887 frame 75)
- [x] (Claude) A plate ellipse within 10 deg of side-on while the hands are a grip apart is overruled by the body's angle (8611a672, 6b6204f4: 0 deg vs wrists 2.2-2.3 torsos apart)
- [x] (Claude) Snatch reps judge "overhead" from bar_from_wrists, not the wrist midpoint; no plate at setup sizes the lift from the body instead of failing (24d4c6df x3)
- Replays: 22 prod traces, only the intended 6 lifts change (4 no_reps -> analysed, 9fb313e4 false cue gone, 6b6204f4 reason); goldens identical except E0DF8887 (plate cut at 75, scale -1%; that golden was already red)
- [ ] (Claude) All 3 "bar_lost" snatches (44c07c15, ee231b89, 24d4c6df) are the smallest lifters in frame (34-36% of height): bar/peak tracking at low resolution is the next accuracy gap
- [x] (Claude) Mirror on_screen + angle veto in src/analysis/device (`feat/od-logic`)

## On-device logic (20 Oct, `feat/od-logic`, phase 3 of docs/catchline/on-device-plan.md)
- [x] (Claude) `src/analysis/device/analyseTrace.ts`: `analyseTrace(trace, movement)` gives Python's `pipeline.run` under `trace.replaying` for a TRACE_VERSION 1 trace, `planFromMisses(trace, movement)` the windows, plate frames, plate tracks and stills the native pixel stages still owe it (trace.ts replays with Python's Replayer fallbacks: nearest plate frame, affines composed from the camera path, stitched track)
- [x] (Claude) Parity: `cv/scripts/dump_device_parity.py` writes Python's intermediates + Analysis per trace; `parity.test.ts` holds TS to them on the 4 committed traces x 16 movement runs (exact frames/cues, floats within 1e-6, in practice ~1e-12); `npx tsx scripts/device-parity.ts <expected dir> <trace dir>` runs private sets. 22 of 22 prod traces identical, miss lists included; 507 frames analyse in 65 ms in node (parse included)
- Gotchas: Python traces carry bare `NaN` tokens (`parseTraceJson`); refine_plate is keyed by Python's `key(plate)` float repr, so match it by value; the seed frame can read one frame later on camera-path affines than on the window's own stabilisation, so a device trace needs 3 native calls to settle. kipping_hspu is not ported (needs the two-pass pose)

## Tracking-first results (27 Oct, `v31/tracks311` -> `release/3.1`)
- [x] (Claude) Rep gains `tracks` (feet, hips, shoulders, knees, elbows: joint mid-points per frame in the path's stabilised frame, a missing joint skipped) and the track readings hip_rise, bar_over_shoulder, knee_catch, elbow_pull; forward/back key numbers hide past 45 deg (VALUE_MAX_DEG), not 20
- [x] (Claude) no_reps / no_plate / no_body_scale / not_side_on (and the hanging gym no_reps / shoulders_cut_off / no_body_scale) give one path-only rep over the whole clip (`noCueReason.code = 'path_only'`, `gate`), setup + peak stills, start line + ring; the failure screen stays for no_person, clip_unreadable, too_long, native errors. `lifts.no_cue_code` is plain text (0018), no migration
- [x] (Claude) PathReplay draws hips / shoulders / feet marks with a legend toggle and a hip-height curve; ResultNumbers lists the readings and says why forward/back ones are hidden; "Path only · couldn't find the phases" in 5 locales
- [x] (Claude) `scripts/eval31/tracks.ts`: the track eval (bar vs plate labels, plate seen, feet/hip continuity, path produced); table in docs/catchline/on-device-plan.md
- Gotchas: a path-only rep must ask `window(0, n)` or the first native pass has no misses and no stills; the harness wants an absolute `--models` dir of `.mlmodelc` (a relative one looks for `.mlpackage`); the bar path is wrist-derived everywhere, so "plate-tagged share" is 0 by construction

### 14 Nov (pm): plate found first, player tools, notes
- [x] Track goes straight to tracking; "adjust plate" in the player opens the plate the tracker found, move or resize, track again (`retrackLift`, no free lift used, a failed re-track keeps the old result). d823e03, live on 4.0.2.
- [x] Player: grid, vertical line, freehand draw, draggable divider, whole path as a ghost, chart with m/s and seconds axes, pinch to zoom and loop.
- [x] Lifts: name, tags, note (phone only), search from 8 lifts.
- [ ] Apple sign-in: no new Apple identity since 26 Oct and no purchase since 2 Nov; a purchase needs sign-in first. `sign_in_failed` (stage, code, message) now recorded; read it in PostHog after the next failed attempt. (Claude)
- [ ] Small phones: the player's second chip row leaves the video small on an SE; consider a header menu. (Claude)
- [ ] Next build: a first-frame plate check before tracking (needs a native single-frame detect), graph and date in the share video, voice start. (Claude)
- Gotcha: `idb ui text` hangs on the Mini's simulator; the text does land, kill the command after a few seconds.

### 14 Nov (evening): 4.0.3, branch v40/build403
- [x] Shared video: whole path faint behind each rep, bar speed graph, date and weight line (TrackRenderer `ghost`, `repStarts`, `chart`, `caption`; `supportsShareDetails`). Rendered through the Mac harness and in the app on the simulator.
- [x] Plate found on one frame before tracking and checked by the lifter (`findPlate`, `/capture/plate`); falls back 0.5 s and 1 s later when the first frame has none. 58 of 63 frames agree with the full run on the gate clips.
- [x] Preparing a clip carries on when the app is left (`beginBackgroundTask`). Phone only: not checked.
- [x] Italian, Japanese, Korean, Simplified Chinese (machine drafts, need a native lifter). `CFBundleLocalizations` lists all nine.
- [x] Pinch to zoom the video; side by side against any lift of the same kind (also live on 4.0.2).
- [ ] TestFlight phone pass by the owner, then a day on internal TestFlight, then submit for review (owner's go). Store listing for 4.0.3: subtitle "On-device. Video stays private", category Sports.
- [ ] A takeaway line per lift (owner to decide): only 3 people have come back on a second day; a tester asked what to do with a bar path.
- Gotcha: the Mini cannot hold a local Release simulator build (needs ~7 GB, has ~5). `eas build --profile release-simulator` builds it in the cloud; download the .tar.gz on the Mini and `simctl install` the .app.
- Gotcha: the gate marks a run "dirty" if any tracked file is uncommitted when it starts, even one unrelated to tracking; commit first.
- Gotcha: Supabase log queries moved to `/analytics/endpoints/logs` (ClickHouse SQL, one `logs` table, no `select *`).
