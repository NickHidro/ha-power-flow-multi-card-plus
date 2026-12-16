# Review images (not part of the card)

This branch only holds images for Nick to review; it is never merged.

`fork-vs-custom-build-themed.png`: Nick's custom build next to the fork (bank names below, and inside),
with the car idle and charging, using the readings from Nick's HA screenshot of 2026-12-16.

How it's rendered (`harness/`): headless Chromium (Playwright 1.64.1) loads the custom build's code
(`inline.js`, copied from HA's dashboard resources) and `dist/power-flow-multi-card-plus.js`.
- Colours: the card background `#ece8e3` is sampled from Nick's HA screenshot, where it fills the circles
  too (the card uses `--card-background-color`). Text colours are HA's light defaults.
- `ha-card` and `ha-icon` exist only inside HA, so the page defines small stand-ins; `ha-icon` draws
  the real Material Design Icons path from `@mdi/js`.
