# Review images (not part of the card)

This branch only holds images for Nick to review; it is never merged.

`fork-vs-custom-build-themed.png`: Nick's custom build next to the fork (bank names below, and inside),
with the car idle and charging, using the readings from Nick's HA screenshot of 2026-12-16.

`secondary-entity-tars-charge.png`: TARS charging with `secondary_info: { entity: sensor.tars_battery_level }`
(64 %, read live from HA on 2026-12-16), names inside and outside, next to the custom build. Page: `harness/secondary-entity.html`.

`power-units-and-subtract.png`: the fork with auto units, every circle in kW, and kW with `home.subtract_consumers`
(TARS at 1.8 kW is more than the 427 W home, so home floors at 0.00 kW). Page: `harness/power-units.html`.

`consumers-in-main-ring.png`: today's two rings (sources outside, consumers inside) against
`home.consumers_in_main_ring`, with TARS at 1.0 kW of a 2.4 kW home, and idle. Page: `harness/consumers-in-main-ring.html`.

How it's rendered (`harness/`): headless Chromium (Playwright 1.64.1) loads the custom build's code
(`inline.js`, copied from HA's dashboard resources) and `dist/power-flow-multi-card-plus.js`.
- Colours: the card background `#ece8e3` is sampled from Nick's HA screenshot, where it fills the circles
  too (the card uses `--card-background-color`). Text colours are HA's light defaults.
- `ha-card` and `ha-icon` exist only inside HA, so the page defines small stand-ins; `ha-icon` draws
  the real Material Design Icons path from `@mdi/js`.
