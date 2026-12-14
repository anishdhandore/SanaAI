# Autofill demo GIF

`demo.html` is the animation behind `docs/autofill-demo.gif`. Every frame comes from `render(t)`, so the GIF is
rendered frame by frame instead of recorded. All names and details in it are made up.

To rebuild it (needs Node, `npm i playwright-core`, a Playwright Chromium and `gifski`):

```bash
cp ../logo.png .
node render.mjs frames 20
gifski --fps 20 --width 1600 --quality 90 --motion-quality 100 --lossy-quality 90 -o ../autofill-demo.gif frames/f*.png
```

`node render.mjs stills 2.6,9.4,16` writes single frames for checking. Set the browser path at the top
of `render.mjs` for your machine. Avoid slow crossfades: gifski leaves faint ghosts where pixels change
only a little from frame to frame.
