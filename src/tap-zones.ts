/**
 * Fork addition (Power Flow Multi Card Plus): lines that open their own entity.
 *
 * On full-size circles, a tap on the charge of a battery or bank, or on a consumer's secondary value,
 * opens that entity's more-info; a tap anywhere else on the circle does what it always did. Each
 * such line gets an invisible zone bigger than its text, so it's easy to hit on a phone.
 */
import { svg, type SVGTemplateResult } from 'lit';
import type { Circle } from './layout';
import type { CardConfig } from './types';

/** The entity of the tap zone a click landed in, if any. */
export function tappedEntity(e: Event): string | undefined {
  const target = e.target as Element | null;
  return target?.closest?.('[data-tap-entity]')?.getAttribute('data-tap-entity') ?? undefined;
}

/**
 * An invisible zone over the line whose baseline is `y`: 1.5 r wide, from up to 1.7 font sizes above the
 * baseline (never above the circle) to just under it, so it reaches up into the empty top of the circle
 * and stops short of the icon below.
 */
export function tapZone(c: Circle, y: number, size: number, entity: string, name?: string): SVGTemplateResult {
  const w = c.r * 1.5;
  const top = Math.max(c.y - c.r, y - size * 1.7);
  const bottom = y + size * 0.4;
  return svg`<rect class="tap-zone" data-tap-entity=${entity} x=${c.x - w / 2} y=${top} width=${w} height=${bottom - top}>
    <title>${name ?? entity}</title></rect>`;
}

/** What the battery circle's % opens: `battery.soc_entity`, else the only bank's charge, else nothing of its own. */
export function batterySocEntity(battery: CardConfig['battery']): string | undefined {
  if (battery?.soc_entity) return battery.soc_entity;
  return battery?.banks.length === 1 ? battery.banks[0].soc : undefined;
}
