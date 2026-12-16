/**
 * Fork addition (Power Flow Multi Card Plus): a consumer's secondary entity.
 *
 * `consumers.devices[].secondary_info.entity` names any entity (a car's charge, a temperature, a
 * status); its value goes above the icon on the consumer's full-size circle, as a battery's charge
 * does. The unit is the entity's own `unit_of_measurement` unless one is given; "%" sits against the
 * number (as on the battery circles), any other unit after a space. A state that isn't a number
 * ("charging") shows as it is; an unavailable or unknown entity shows a dash.
 */
import type { HassLike, SecondaryInfoConfig } from './types';

const DASH = '—';
/** Characters of a text state that fit across a full-size consumer circle. */
const MAX_TEXT = 10;

/** Up to 1 decimal place when `decimals` isn't set, with no trailing zeros (80, 21.5). */
function formatNumber(n: number, decimals: number | undefined): string {
  if (decimals !== undefined) return n.toFixed(Math.max(0, Math.min(10, Math.floor(decimals))));
  return String(Math.round(n * 10) / 10);
}

/** The secondary value as shown on the circle, or undefined when none is configured. */
export function secondaryText(hass: HassLike, info: SecondaryInfoConfig | undefined): string | undefined {
  if (!info?.entity) return undefined;
  const s = hass.states[info.entity];
  if (!s || s.state === 'unavailable' || s.state === 'unknown' || s.state === '') return DASH;
  const n = Number(s.state);
  if (!Number.isFinite(n)) return s.state.length > MAX_TEXT ? `${s.state.slice(0, MAX_TEXT - 1)}…` : s.state;
  const unit = info.unit_of_measurement ?? (s.attributes?.unit_of_measurement as string | undefined) ?? '';
  const value = formatNumber(n, info.decimals);
  if (!unit) return value;
  return unit === '%' ? `${value}%` : `${value} ${unit}`;
}
