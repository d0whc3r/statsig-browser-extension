# Review: Statsig Browser Extension demo

The demo is a 23.7 s silent film at 1280x800 and 30 fps. It plays as a muted autoplay loop on the website. Render: `images/demo.mp4`. Preview: `images/demo.webp`.

## Creative calls

- Three scenes: an intro card (0–3.4 s), the real demo footage (3.4–20.5 s), and an end card (20.5–23.7 s).
- The footage is `images/demo-raw.webm` in four cuts of the same take. Idle stretches play faster: the search at 1.4x, the details and override at 1.15x, and the experiments at 1.7x. The audit log plays at 1x.
- The footage sits 60 px high so that the captions have a clear band under the popup. A gradient at the bottom blends the footage edge into the ground.
- Four captions in white pills follow the actions: search and rules, the override, experiments, and the audit log.
- One punch-in (1.12x) frames the new override row while it is added. It pulls back before the cut to experiments.
- The logo is on screen from frame 0, so the first frame works as a thumbnail.
- The colours and the type (Inter) come from `web/styles.css`. The logo and the icon are the files in `assets/`.
- Storylines that were not built: no story options were offered, because the request fixed the content and asked for no stops.

## What was measured and what was only looked at

- `check --json` is clean for the film: no errors. The film has one craft warning and four lint warnings, listed below.
- `snapshot --review` sheets (beats, seams, phone) and the decoded MP4 frames at 3, 8, 11, 15, 19, and 21.5 s were looked at.
- `ffprobe` confirms 1280x800, 30 fps, 23.7 s, and one H.264 video stream with no audio stream.
- Nobody watched the film at full speed in a player. Caption read times come from `check` (no `line_unread` findings).

## Weakest shot

The experiments cut at 1.7x is the busiest part: list, detail, groups, and overrides go by in five seconds. With more time, record a shorter experiments pass, or cut the experiment overrides and play the groups at 1x.

## Warnings kept on purpose

- `film_silent`: the film is silent on purpose. It autoplays muted on the website.
- `nested_media_start_basis_ambiguous` (three clips): the `data-start` values in `compositions/demo.html` are local to the scene, as intended.
- `timeline_track_too_dense`: the four footage clips are one continuous take, so they stay in one scene.
- The `store/` and `promo/` projects are stills. Their `line_unread`, `text_below_floor` (the 14 px address pill), and `first_frame_empty` warnings measure motion that a still does not have.

## If the footage changes

A new `pnpm screenshots` run can change the length of `demo-raw.webm`. Retime the four `<video>` clips, the four captions, and the punch-in in `compositions/demo.html`, then update the scene lengths in `index.html`.
