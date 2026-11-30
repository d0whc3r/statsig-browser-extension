# Marketing media

This folder holds the [HyperFrames](https://hyperframes.heygen.com) source for the demo video and the store images. HyperFrames renders HTML to video. The projects read the real product screens through the symlinks in `assets/`, so a new screenshot run updates every output.

| Project | Output | Size |
| --- | --- | --- |
| `.` (`index.html`, `compositions/intro.html`, `demo.html`, `outro.html`) | `images/demo.mp4`, `images/demo.webp` | 1280x800, 30 fps, no audio |
| `store/` (one scene file per still) | `images/store/01-gates.png` to `05-cleanup.png` | 1280x800 |
| `promo/` | `images/store/promo-small.png` | 440x280 |

## Regenerate

Run the commands from the repository root. The CLI needs Node.js 22.19 or later and FFmpeg. `hf` is the HyperFrames CLI, pinned to the release that built these files:

```sh
hf() { npx --yes hyperframes@0.10.2 "$@"; }
```

1. Capture the screens and the raw demo footage (`images/screenshots/*.png`, `images/demo-raw.webm`):

   ```sh
   pnpm screenshots
   ```

2. If the length of `images/demo-raw.webm` changed, update `data-media-start`, `data-duration` and `data-playback-rate` on the four `<video>` clips in `compositions/demo.html`, and the caption times in the same file.

3. Check and render the video:

   ```sh
   cd media/hyperframes
   hf check --json
   hf render --quality delivery -o ../../images/demo.mp4
   ```

4. Export the store stills. Each scene is one second long, so take each one at its settled frame:

   ```sh
   hf snapshot store --at 0.7,1.7,2.7,3.7,4.7 --no-end -o .hyperframes/store
   hf snapshot promo --at 0.5 --no-end -o .hyperframes/promo
   ```

   The snapshot writes `frame-00-at-0.7s.png` to `frame-04-at-4.7s.png` in scene order: gates, gate detail, overrides, user details, cleanup. Copy them to `images/store/` with the names in the table above.

5. Make the animated preview for the README from the video. The Homebrew FFmpeg has no WebP encoder, so FFmpeg extracts the frames and `img2webp` (from the `webp` package) packs them:

   ```sh
   cd ../..
   mkdir -p /tmp/demo-webp
   ffmpeg -y -i images/demo.mp4 -vf "fps=12,scale=960:-1:flags=lanczos" /tmp/demo-webp/f%04d.png
   img2webp -loop 0 -lossy -q 85 -m 6 -d 83 /tmp/demo-webp/f*.png -o images/demo.webp
   ```

The HyperFrames contract and the work loop are in the HyperFrames skill: <https://hyperframes.heygen.com/>.
