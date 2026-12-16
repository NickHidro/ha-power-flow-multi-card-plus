/**
 * Fork addition (Power Flow Multi Card Plus): full-size battery bank circles.
 *
 * Upstream draws each bank as a 16-unit pill under the battery showing only its charge. In the
 * horizontal layout the fork draws them as big as consumer circles while they fit, with the
 * charge, a battery icon and the bank's power (↑ discharging, ↓ charging), and the bank's name
 * below the circle or inside it (`battery.show_bank_names`, `battery.bank_names_inside`).
 * The vertical layout keeps upstream's pills.
 */
import { NORMAL_R, type Slot } from './layout';
import type { CardConfig } from './types';

/** Gap between neighbouring bank circles, and between the battery and the row. */
export const BANK_GAP = 8;
export const BANK_ROW_OFFSET = 24;
/** Width the row of bank circles may take, centred under the battery. */
export const BANK_ROW_WIDTH = 300;
/** Circles at least this big get the icon, the power and the name; smaller ones are upstream's pill. */
export const FULL_BANK_R = 28;
/** Width (view-box units) a name may take inside a bank circle; longer names get a smaller font. */
const INSIDE_NAME_WIDTH = 46;

/** A centred row of bank circles under `top`, NORMAL_R each while they fit in `maxWidth`. */
export function bankRow(n: number, centerX: number, top: number, maxWidth = BANK_ROW_WIDTH): Slot[] {
  const r = Math.min(NORMAL_R, (maxWidth / Math.max(n, 1) - BANK_GAP) / 2);
  const spacing = 2 * r + BANK_GAP;
  return Array.from({ length: n }, (_, i) => ({ x: centerX + (i - (n - 1) / 2) * spacing, y: top + r, r, labelBelow: true }));
}

export type BankNameMode = 'below' | 'inside' | 'none';

/** Where bank names go: below the circles by default; `show_bank_names: false` hides them. */
export function bankNameMode(battery: CardConfig['battery']): BankNameMode {
  if (battery?.show_bank_names === false) return 'none';
  return battery?.bank_names_inside === true ? 'inside' : 'below';
}

export interface BankLine { text: string; color?: string; size?: number }

/** The power line: ↑ and the discharge colour while discharging (w > 0), ↓ and the charge colour while charging. */
export function bankPowerLine(w: number | null, fmt: (w: number | null) => string, colors: { discharge: string; charge: string }): BankLine {
  if (w === null || Math.round(w) === 0) return { text: fmt(w) };
  return w > 0 ? { text: `↑ ${fmt(w)}`, color: colors.discharge } : { text: `↓ ${fmt(Math.abs(w))}`, color: colors.charge };
}

/** Name line for inside a bank circle: at most 8 px, smaller for long names. */
export function insideNameLine(name: string, color: string): BankLine {
  return { text: name, size: Math.min(8, INSIDE_NAME_WIDTH / (Math.max(name.length, 1) * 0.55)), color };
}
