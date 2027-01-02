# Discussion log

Append concise, dated summaries of decisions, rationale, and unresolved questions. Do not copy secrets, access tokens, or personal data into this file.

## 2026-12-07 — Initial scope

- User wants a simple static web app that can grow from a table or image-upload use case.
- User is comfortable with JavaScript and Python, prefers not to use React.
- Agreed first identity scope: personal Microsoft accounts; each person sees their own data.
- Proposed and accepted starter stack: vanilla JavaScript/HTML/CSS, Vite, MSAL Browser, Microsoft Graph, GitHub Pages.
- Work starts in the existing local `habits` folder; the user will create the GitLab repository and push later.
- User supplied `https://github.com/insequor/little-things.git` as the repository to use; it is configured locally as `origin`.
- User confirmed GitHub Pages as hosting. This supersedes the earlier GitLab Pages choice; use GitHub Actions to deploy the static build.
- GitHub remote authentication is working: `origin/main` was fetched and the starter work is on `feature/github-pages-starter`, based on that initial commit. The starter files are not committed or pushed yet.
- User wants project discussions and decisions captured in Markdown until additional collaboration tools are set up.
- User plans to bring Beads. GitHub CLI (`gh`) and browser-testing options are documented in [tool access checklist](tools-access.md).

## Open questions

- Which display name and visual direction should replace the temporary “Little Things” branding?
- Which browsers/devices should be the supported baseline?
- When Beads is available, how should its tasks link to the Markdown decision log and GitHub issues?
- Decide the product scope, framework, and startup/deployment path for the future main app when that work begins.

## 2026-12-07 — Spike organization

- User initially requested the current page at `/s/list/pike/list/` and a repository layout that supports multiple spikes before the main app exists.
- Current prototype source is organized under `spikes/list/pike/list/`; reserve `app/` for the future main application.
- GitHub Pages build output retains each spike route. The current Pages workflow publishes this spike only; extend it when the main app is ready.

## 2026-12-07 — GitHub Pages enabled

- User made the GitHub repository public so Pages could be used on the current plan.
- GitHub Pages was configured to use GitHub Actions; a manual workflow run completed successfully.
- The initial route was deployed at `https://insequor.github.io/little-things/s/list/pike/list/`.
- Microsoft sign-in is still in setup mode until the Entra SPA registration and `VITE_ENTRA_CLIENT_ID` Actions variable are configured.

## 2026-12-07 — Spike URL correction

- User corrected the public route: serve the current list spike at `/spikes/list/` instead of `/s/list/pike/list/`.
- Keep the implementation source isolated at `spikes/list/pike/list/`; emit its Pages artifact at `dist/spikes/list/`.
- For MSAL, the full production SPA redirect URI is `https://insequor.github.io/little-things/spikes/list/`.

## 2026-12-08 — Shared MSAL callback

- User added production/local redirect URIs and asked how to avoid one Entra URI per spike.
- User confirmed the shared callback URIs have been added to the Entra app registration.
- Adopt one shared static callback at `/auth/redirect.html`, implemented with the MSAL Browser v5 redirect bridge. Register only this callback URI for production and its localhost equivalent for development.
- Keep per-user sign-in and OneDrive access in each spike; the shared page only relays the auth response.

## 2026-12-09 — Activities concept clarification

- Confirmed that Pike is not part of the experiment convention. Use isolated source folders and public routes such as `spikes/list/` → `/spikes/list/` and `spikes/activities/` → `/spikes/activities/`.
- At that point, the List prototype still had its legacy nested source location; it was later moved to `spikes/list/`.
- Clarified the document's overall concept: activities are reusable tracked entities with flexible field definitions, sessions, goals, and rules.
- Agreed on a simplified first `/spikes/activities` slice demonstrating CRUD for definitions and sessions, numeric goal preview, and rule preview.
- Proposed activity tags for flexible grouping, but confirmed that the first implementation remains activity-specific rather than category-based or cross-activity.
- Agreed to focus on custom primitive fields: text, number, duration, date/time, and boolean, including units, required flags, and defaults.
- Proposed and accepted local-storage persistence plus versioned JSON export/import for quick validation. OneDrive sync remains the later persistence layer.
- Agreed that daily and weekly goals sum a numeric/duration field in local calendar periods. Days use the local date; weeks run Monday through Sunday.
- Agreed to a readable field-comparison rule DSL such as `duration >= 5 min`. A structured builder may edit and serialize expressions without forcing users to hand-write syntax.
- Rule evaluation should combine the selected session with relevant activity history and support OR/AND groups. The MVP should label rules as passed, violated, or unevaluable rather than blocking saves.
- AI is deferred as the application controller. It may later draft activity definitions and natural-language rules, while deterministic parsing and evaluation remain available.
- The spike will ship sample Rowing, Running, and Journal activities. The exact ownership model for built-in versus personal definitions remains unresolved.
- Charting and image/audio fields are deferred. Mobile responsiveness remains required.
- Deletion will be prevented while dependent sessions, goals, or rules exist. Field edits must preserve existing sessions or prevent incompatible edits.

## Open questions

- What is the minimal stable JSON schema and schema-version migration strategy for local storage and export/import?
- How should field names, units, and enum-like values be normalized for reliable rule expressions?

## 2026-12-09 — Activities spike implementation

- Added a working MVP at `/spikes/activities/`, isolated from `/spikes/list/`.
- Implemented seeded Rowing, Running, and Journal activities, activity/session creation, localStorage persistence, weekly numeric goal cards, simple rule preview, search, reset, and JSON export/import.
- Verified activity creation and session creation in the browser; both update dashboard counts and recent sessions.
- The current ellipsis controls combine edit/delete prompts for a fast prototype interaction and should be replaced with clearer dedicated controls after the MVP evaluation.
- Deferred OneDrive sync and authentication; this spike is intentionally browser-local.
- Added a prominent header “Log session” action and activity-card logging shortcuts. Sessions support date, start time, duration, custom fields, notes, and live rule preview.
- Verified browser session creation: saved sessions appear in recent entries, update weekly session counts, and contribute numeric values to goal progress.

## 2026-12-26 — Experiment folder cleanup

- Moved the List spike source from `spikes/list/pike/list/` to `spikes/list/` so source folders match the public experiment routes.
- Kept the route `/spikes/list/` and the shared `/auth/redirect.html` build artifact unchanged.
- Clarified that the Activities spike is an idea-building MVP; its notes describe direction, not production requirements.

## 2026-12-26 — Use-case personas

- Created discovery epics for an eating-habits list and drum-practice tracking.
- Chose **Zeru** for the eating-habits persona and **Velo** for the drum-practice persona as fictional, gender-neutral working names, to avoid steering discussion through gendered assumptions.
- The names are placeholders; the use cases' needs and behavior remain open for discussion.

## 2026-12-26 — Drum practice discovery

- Velo's minimum useful practice session is a date/time and duration.
- The next useful data is practice details such as a piece or routine, plus freeform notes.
- Session history should provide a calendar or timeline, duration totals, and recent practice details.
- Recorded audio is a potential later enhancement, not part of the first useful slice.

## Open questions

- How should duration totals be grouped: day, week, month, or a selectable period?
- What structure is useful for pieces and routines: reusable names, tags, ordered steps, or free text?
- How much detail should recent practice show without making session entry feel slow?

## 2026-12-26 — Drum practice motivation

- The experience should motivate Velo, not only store practice records.
- It should gently remind Velo when it is practice time, give Velo reasons to return by showing improvement, and encourage without being pushy.
- Improvement should be a gentle combination of returning consistently, building practice time, progressing on pieces/routines, and measurable skill signals such as tempo or accuracy.
- Reminder cadence and user control should be explored carefully; improvement should be made visible without turning progress into pressure.

## Open questions

- Should practice reminders be opt-in, and how should Velo control their timing and frequency?
- How should these different signals be combined and presented without implying that every practice session must beat the last?
- What supportive language and missed-practice behavior feel encouraging rather than guilt-inducing?

## 2026-12-26 — Velo use-case gap analysis

Usage assumption: Velo uses the app in a web browser and keeps its page open during practice. Closed-app notifications are outside this scope; in-page reminder timing and behavior still need definition.

The need and product direction are emerging, but the following parts of the experience are not yet defined:

- **Practice reminders:** What practice time is being reminded about, how Velo sets or changes it, and how an in-page cue behaves if the tab is backgrounded or the browser throttles it.
- **Meaningful progress:** How progress is captured (self-entered or measured), what baseline/time period to compare, and how to show improvement without turning goals or streaks into pressure. Tempo/accuracy are candidate signals, not yet chosen measurements.
- **Reason to return:** Progress is motivating in principle, but the app's useful next step after showing progress—such as a suggested practice focus or simply an invitation to continue—is not defined.
- **Practice-session detail and entry:** Whether pieces/routines are free text or reusable items, whether any skill measures belong in the first slice, and how to keep logging quick if Velo records after practice.
- **History and totals:** Calendar, timeline, or both; which periods duration totals cover; and what comparison or detail helps Velo understand progress.
- **Data lifecycle:** Persistence, backup, and privacy expectations for this use case need to be made explicit before implementation. Recorded audio is already deferred and should remain outside the first slice.

### Highest-value questions to resolve

- Does Velo need reminders while the app is closed, or are in-app reminders sufficient for an initial experiment? What schedule and controls feel respectful?
- Which one progress signal can be captured reliably and reviewed over time without requiring audio analysis?
- What should Velo be invited to do next after seeing their history or progress?
- What is the smallest session form that captures useful evidence of progress without interrupting practice?
- Which history view and aggregation period would make that progress easiest to notice?

## 2026-12-26 — Browser audio recording feasibility

This analysis follows the shared usage assumption above: Velo uses the web app with its page open during practice.

- Browser capture is feasible without a recording backend: on HTTPS, an explicit user action can request microphone access with `getUserMedia()`, and `MediaRecorder` can record, pause, resume, and emit chunks. The user must grant permission; the app needs clear recording state and a way to stop/discard.
- Recording formats vary by browser. Detect supported MIME types at runtime (`MediaRecorder.isTypeSupported`) and save the actual MIME type with each recording rather than assuming one universal format.
- Efficient capture should avoid holding an entire long session only in memory. A practical flow is chunked local capture, review/playback, then upload; long recordings need recovery/cleanup behavior if the page closes or the browser interrupts capture. A page being open does not guarantee recording survives every device's backgrounding, screen lock, or interruption behavior.
- Audio storage grows quickly even when compressed: at a nominal 64 kbps, one hour is about 29 MB; at 96 kbps, about 43 MB, before overhead. A full-length session and short focused clips therefore have different storage, upload, and review costs.
- The List spike already uploads binary files to the user's OneDrive app folder but caps images at 4 MB and uses a single-request upload. That is not a sufficient audio strategy. Microsoft Graph supports resumable upload sessions for range/chunk uploads; confirm that this works with the current `Files.ReadWrite.AppFolder` permission and app-folder path before implementation, without broadening permissions by assumption.
- Recording alone does not measure tempo, accuracy, or improvement. Browser-side signal analysis could derive basic activity/onset/tempo data, while reliable instrument-specific or nuanced skill analysis remains a separate, harder feature.
- Drum sound quality depends on the microphone, placement, input level, and browser audio processing. Built-in microphones may be adequate for rough playback but should not be assumed suitable for reliable skill measurement.

### Activity-aware recording preference

- Velo would like to discard or reduce sections with no drumming and accepts lower audio quality if it does not harm later analysis.
- This is feasible in principle with activity detection over short audio windows, a minimum quiet interval before trimming, and pre/post-roll around detected playing. Thresholds must avoid dropping soft hits and cymbal decay; background noise may cause false activity.
- Preserve each retained segment's original time offset and the full session duration so trimming does not distort rhythm/timing analysis or confuse active-playing time with elapsed practice time.
- Lower fidelity and silence reduction are separate choices. Reduced mono/compressed audio may preserve onset timing well enough for some analyses, but soft-hit detection, dynamics, and other future analyses may need more signal detail. Test representative recordings against the analyses we intend to support before permanently discarding source audio.

### Browser-side analysis instead of audio storage

- p5.sound provides browser microphone input (`p5.AudioIn`) and live amplitude/frequency/waveform analysis (`p5.Amplitude`, `p5.FFT`). These are useful building blocks, not a ready-made drum-hit detector or practice coach.
- The native Web Audio API also exposes live waveform/frequency data through `AnalyserNode` and avoids adding p5.js/p5.sound dependencies to this vanilla-JavaScript project. A small prototype should compare the native API with p5.sound only if p5's convenience materially helps.
- With the page open during practice, the browser could detect active-playing intervals and candidate hit onsets locally, then persist compact timestamped events and derived summaries instead of full recordings. This can support features such as active practice time, onset intervals, and rough tempo/consistency trends without uploading audio.
- Storing only aggregate scores is smallest but prevents recalculating them when the analysis improves. A compact event stream (timestamp, confidence, and limited signal features) preserves more future flexibility; optional short reference clips can help validate analysis. Neither option is equivalent to retaining raw audio.
- One microphone can make reliable kick/snare/cymbal classification difficult, especially across devices, rooms, and playing styles. Basic timing metrics are a more realistic starting point than automated judgments of technique or accuracy.
- For the first useful progress feedback, Velo prioritizes active practice time and consistency. Tempo/hit-timing analysis can follow after the simpler signal proves useful.

### Audio scope questions

- Should Velo record a whole practice session, short focused clips, or choose either? Short clips are a smaller first experiment; full sessions preserve more context but cost more storage and bandwidth.
- Is the goal playback/reference, sharing, or automatic feedback? These require different data handling and complexity; recording does not imply automatic analysis.
- Should quiet sections be removed from saved audio, kept in a lower-cost form, or only skipped during playback? What minimum quiet duration and pre/post-roll should apply?
- Is it acceptable for the first analysis to retain compact hit/event data and summaries, without keeping full audio? Would optional short clips be useful for validation?
- Which initial metric matters most: active-playing time, hit timing/tempo consistency, or something else?
- Which browser/device baseline and expected recording length should be supported and tested?
- Should recordings upload after stopping, or should long recordings be safely persisted/uploaded in chunks while practice continues?
- How should Velo preview, rename, retry, export, and delete recordings, including their OneDrive files?

References: [p5.sound `AudioIn`](https://p5js.org/reference/p5.sound/p5.AudioIn/), [`Amplitude`](https://p5js.org/reference/p5.sound/p5.Amplitude/), [`FFT`](https://p5js.org/reference/p5.sound/p5.FFT/), [MDN `AnalyserNode`](https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode), [MDN `getUserMedia()`](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [MDN `MediaRecorder`](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), [Microsoft Graph upload sessions](https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession?view=graph-rest-1.0), and [Microsoft Graph single-request file upload limits](https://learn.microsoft.com/en-us/graph/api/driveitem-put-content?view=graph-rest-1.0).

## 2026-12-29 — Velo discovery handoff

Pausing Velo discovery before implementation. Current direction: log practice date/time and duration; optionally include pieces/routines and notes; show practice history and motivate with gentle reminders and visible progress. Velo prioritizes active practice time and consistency as the first progress feedback. The app is used in a browser with its page open during practice. Audio remains deferred; local analysis and compact event data are possible alternatives to storing full recordings.

Still unresolved for the next Velo session:

- Define reminder schedule, controls, and in-page behavior without guilt-inducing missed-practice feedback.
- Decide the smallest practice-entry flow and whether pieces/routines are freeform or reusable.
- Choose history presentation and duration aggregation periods.
- Decide what derived audio data, if any, is retained and validate that it measures active practice reliably across target devices.
- Clarify persistence/backup/privacy expectations for practice records.

The eating-habits use case for Zeru remains a separate open epic and is not part of this Velo handoff.

## 2026-12-29 — Zeru food-journal use case

Zeru wants a capture-first food journal that supports nutrition or habit goals without making every entry an immediate form:

- Take a quick photo and optionally add free text.
- Revisit the entry later to add details such as meal type, date/time, portions or quantities, food/item names, notes, calorie or macro totals, and hunger/fullness/satisfaction.
- Preserve anything the app captures so the first record is useful even before enrichment.
- The initial interaction should stay quick: a photo and optional note are enough to save a meal.
- Quantity and calorie/macro totals are goal-oriented later outputs, not mandatory fields at capture time.

### Open questions

- What can the app capture reliably: only a photo and text, or also image-analysis suggestions for foods, portions, or nutrition values?
- If extraction or estimation is offered, how should it identify uncertainty and let Zeru correct it?
- Which one goal should the first experiment optimize: calorie-like daily totals, macro totals, portions of selected foods, meal timing/frequency, or another habit?
- How much meal history should be visible together, and what review period makes progress useful?
- How should missing nutrition estimates and unlogged meals be represented without implying guilt or false precision?
- Should the first prototype use local storage like Activities, or OneDrive/private app-folder storage like the production direction?

## 2026-12-29 — Zeru gap against current List spike

The current List spike only partially supports the capture-first flow: it offers a normal image file picker, requires a title, treats the image as optional, and has no edit/enrichment path. Image upload is limited to 4 MB and one Graph PUT; upload precedes saving entry metadata, and removing a note leaves its image in OneDrive.

Mobile phones are the expected primary capture device, so direct camera capture in mobile browsers is a requirement. Validate on current iOS Safari and Android Chrome. The HTML `capture="environment"` attribute can hint that a mobile browser should use its outward-facing camera, but MDN marks it as limited availability and the browser/OS controls the picker behavior. An in-page camera using `getUserMedia()` can provide a stream for a preview and capture to a Blob, which the app can upload without requiring a prior camera-roll save; it requires HTTPS, permission, and graceful gallery/file-picker fallback. Sources: [MDN capture attribute](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture) and [MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

Prepared child tasks under `lt-non`: `lt-non.3` requires and validates mobile camera capture; `lt-non.1` covers capture-first entries and later enrichment; `lt-non.2` covers upload limits and image lifecycle; `lt-non.4` decides the initial nutrition goal and handling of estimates.

## 2026-12-30 — Mobile audio capture/upload spike

- Started a separate `/spikes/audio/` proof of concept to test recording from a phone or tablet browser, reviewing the clip, and uploading it to the signed-in user's OneDrive app folder.
- The experiment uses `MediaRecorder` format detection, the shared auth redirect bridge, and single-request uploads capped at 25 MB. It is intentionally limited to short test clips and does not settle long-session recording or resumable uploads.
- The user tested recording, playback, and OneDrive upload on iPhone Safari and reports all working. Android Chrome/tablets, microphone permissions, codecs, and behavior when the browser is backgrounded or the screen locks still need verification.

## 2026-12-30 — Main list data model discussion

- Agreed to move from the prototype's single entries file toward a main list experience where users create multiple lists in their private OneDrive app folder.
- Chose JSON for both metadata and entries: it is native in the browser, while YAML would require a parser and adds complexity without a current hand-editing need.
- Chose one JSON file per entry inside each list's `entries/` folder. This avoids rewriting the full list and limits collisions between unrelated entry updates, with the tradeoff of more Graph requests and directory listing/pagination. Concurrent edits to the same entry still need consideration.
- Proposed folder layout: `lists/<stable-list-id>/list.json`, `entries/<entry-id>.json`, and `attachments/`. Metadata will describe the list and its typed custom fields; entries will refer to field IDs and their attachments. Schema versioning is part of the direction; a redundant global index is deferred.
- Keep user content in their own OneDrive app folder and the app static/framework-free. This does not imply changing the existing isolated List spike.

### Open questions for the epic

- How should list deletion and associated cleanup work?
- How should attachment deletion/cleanup and references behave when entries are edited or deleted?
- What conflict handling is appropriate for simultaneous edits to the same entry across tabs or devices?
- At what list size or measured latency should an index, caching, or batched retrieval be considered?

## 2026-12-30 — Main app landing and list settings

- The signed-in landing page will show one tile per list and an option to add a list.
- Adding a list opens a separate settings page for defining it; list settings are distinct from the interface for working with that list's entries.
- Selecting an existing list tile opens that list.
- Each list tile has a direct add-entry action, and the list view also offers Add entry.
- Generate a path-safe list ID from the initial display name, adding a readable numeric suffix only when that ID is already used by one of the user's lists. Keep it stable if the display name changes.
- A field definition has a label and a type: text, number, date/time, duration, boolean, photo, or audio. Fields are single-valued initially; multi-value fields can be considered later.
- Date/time inputs default to the current local date and time. Photo and audio fields each support their file picker plus an in-app camera or recorder action respectively.
- This page flow is part of the main app epic, not a change to the isolated List spike.

## 2026-12-30 — List settings editing

- User requested an Edit list action and the ability to change list data except for its ID.
- For now, editing changes the display name and description. Existing field definitions stay read-only and cannot be added or removed; field order can be changed and is persisted.
- Generated attachment filenames add clutter, so hide them in both the entry form and entry display while retaining image/audio previews.

## 2026-12-31 — Entry time zones and reporting

- Reporting by entry date needs an explicit timezone policy because users may travel. Storing only UTC preserves the instant but does not by itself define which local calendar day a report should use; retaining the IANA timezone at entry time may be useful.
- Date-prefixed filenames can support chronological ordering, but OneDrive folder listing does not provide a date-range `$filter`. A database stored as one OneDrive file would also need to be downloaded before client-side queries; it would not provide remote SQL querying.
- Open questions: define whether reports group by the entry-time timezone, the user's current timezone, or a list-level timezone; decide what time/zone data to persist; and measure whether date-partitioned folders or index files are warranted before changing the per-entry JSON model.

## 2027-01-01 — Editable list fields and entries

- User requested adding, removing, and renaming list fields without changing existing entries, plus editing existing entry values and removing values for fields no longer on the list.
- Accepted behavior: retained field IDs and types stay stable; the default date-time field cannot be renamed or removed. Obsolete values remain until explicitly removed during entry editing.
- Unresolved questions: none for this change.

## 2027-01-02 — Entry values follow the current list schema

- User clarified that every entry should display and edit against the current list fields. Missing values need a visual cue and can be added to that entry; values for removed fields also need a visual cue and can be deleted.
- This supersedes the earlier restriction against filling fields added after an entry was created. List edits still do not rewrite entry files.
- Unresolved questions: none for this change.

## 2027-01-02 — Shared add/edit entry form

- User requested the same UI for adding and editing entries after noticing that duration controls differed.
- Use the Add entry page and its existing field controls for both modes; edit mode preloads stored values and provides retired-value removal controls.
- Unresolved questions: none for this change.

## 2027-01-02 — Quantity field support

- Implement quantity fields using `convert-units` with the supported measure and a preferred unit in list metadata.
- Entry quantities retain the selected unit and numeric value instead of being converted automatically.
- Unresolved questions: conversion-based totals or report comparisons are deferred until a reporting need is defined.