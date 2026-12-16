/**
 * Fork addition (Power Flow Multi Card Plus): power units per circle, and the home figure without
 * the consumers.
 *
 * `power_unit` is 'auto' (upstream: W below 1 kW, kW above), 'W' or 'kW'. It can be set on the card
 * and on each circle; a circle without its own follows its group (a bank its battery, a consumer
 * `consumers.power_unit`), then the card. Energy mode always shows kWh.
 *
 * `home.subtract_consumers` shows home's figure less every top-level consumer that is on.
 */
import type { CardConfig, PowerUnit, Readings } from './types';

export const POWER_UNITS: PowerUnit[] = ['auto', 'W', 'kW'];

const isUnit = (u: unknown): u is PowerUnit => POWER_UNITS.includes(u as PowerUnit);

/** W as text in `unit`: W are whole; kW have 2 decimals below 1 kW (0.43 kW) and 1 from there (6.3 kW). */
export function formatPowerIn(w: number, unit: PowerUnit = 'auto'): string {
  const abs = Math.abs(w);
  if (unit === 'W') return `${Math.round(abs)} W`;
  // Rounded in whole hundredths or tenths first: toFixed alone gives 0.175 → "0.17", as 0.175 is stored as 0.17499….
  if (unit === 'kW') return abs < 1000 ? `${(Math.round(abs / 10) / 100).toFixed(2)} kW` : `${(Math.round(abs / 100) / 10).toFixed(1)} kW`;
  const whole = Math.round(abs);
  return whole < 1000 ? `${whole} W` : `${(whole / 1000).toFixed(1)} kW`;
}

/** The unit of each circle, after inheritance. */
export interface CircleUnits {
  card: PowerUnit; grid: PowerUnit; lowCarbon: PowerUnit; solar: PowerUnit; battery: PowerUnit; home: PowerUnit;
  bank(i: number): PowerUnit;
  /** A consumer by its entity: its own unit, else `consumers.power_unit`, else the card's. */
  device(entity: string): PowerUnit;
}

export function circleUnits(cfg: CardConfig): CircleUnits {
  const pick = (own: unknown, parent: PowerUnit): PowerUnit => (isUnit(own) ? own : parent);
  const card = pick(cfg.power_unit, 'auto');
  const battery = pick(cfg.battery?.power_unit, card);
  const consumers = pick(cfg.consumers?.power_unit, card);
  return {
    card, battery,
    grid: pick(cfg.grid?.power_unit, card),
    lowCarbon: pick(cfg.low_carbon?.power_unit, card),
    solar: pick(cfg.solar?.power_unit, card),
    home: pick(cfg.home?.power_unit, card),
    bank: (i) => pick(cfg.battery?.banks[i]?.power_unit, battery),
    device: (entity) => pick(cfg.consumers?.devices.find((d) => d.entity === entity)?.power_unit, consumers),
  };
}

/** Home's figure: the whole home, or with `subtract` less the top-level consumers that are on (never below 0). */
export function homeFigure(homeW: number | null, consumers: Readings['consumers'], subtract: boolean | undefined): number | null {
  if (!subtract || homeW === null) return homeW;
  const used = consumers.filter((c) => !c.parent && c.w !== null && c.w > 0).reduce((a, c) => a + c.w!, 0);
  return Math.max(0, homeW - used);
}
