/**
 * Fork addition (Power Flow Multi Card Plus): fit the horizontal drawing to what is drawn.
 *
 * Upstream makes the horizontal view box at least BASE_WIDTH wide and keeps room for every
 * consumer column right of home, even while no consumer is showing. The card then scales the
 * whole drawing down to fit that empty room. Here the view box ends just past the rightmost thing
 * drawn, plus the slots of the configured top-level consumers (up to `consumers.max_visible`,
 * which defaults to 6), so the drawing fills the card and its size stays steady as consumers come
 * and go. The first two consumer slots sit above and below home, so they need no extra width.
 */
import type { Circle, Rect } from './layout';
import type { CardConfig } from './types';

/** Space (view-box units) kept right of the rightmost thing drawn, and below the lowest. */
export const FIT_MARGIN = 6;

/** Consumer slots to keep room for, showing or not: the top-level devices, at most `consumers.max_visible` (normalised, default 6). */
export function reservedConsumers(cfg: CardConfig): number {
  const devices = (cfg.consumers?.devices ?? []).filter((d) => d.parent === undefined).length;
  return Math.max(0, Math.min(cfg.consumers?.max_visible ?? 6, devices));
}

/** View-box width: the right edge of everything drawn plus FIT_MARGIN, never wider than `full`. */
export function fittedWidth(full: number, circles: Circle[], rects: Rect[]): number {
  const edges = [...circles.map((c) => c.x + c.r), ...rects.map((r) => r.x1)];
  if (!edges.length) return full;
  return Math.min(full, Math.ceil(Math.max(...edges) + FIT_MARGIN));
}

/** View-box height: `full`, or more when bank pills or labels reach below it. */
export function fittedHeight(full: number, bankPills: Circle[], rects: Rect[]): number {
  return Math.max(full, ...bankPills.map((p) => p.y + p.r + FIT_MARGIN), ...rects.map((r) => Math.ceil(r.y1 + FIT_MARGIN)));
}
