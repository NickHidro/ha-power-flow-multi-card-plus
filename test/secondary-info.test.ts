import { afterEach, describe, expect, it } from 'vitest';
import '../src/power-flow-multi-card';
import { deviceFromForm, deviceToForm } from '../src/editor-config';
import { secondaryText } from '../src/secondary-info';
import type { CardConfig, HassLike } from '../src/types';

type Card = HTMLElement & { setConfig(c: CardConfig): void; hass: HassLike; updateComplete: Promise<boolean> };

const st = (state: string, unit?: string) => ({ state, attributes: unit ? { unit_of_measurement: unit } : {} });
const hass = (states: Record<string, { state: string; attributes: Record<string, unknown> }>): HassLike => ({ states });

describe('secondaryText', () => {
  const h = hass({
    'sensor.soc': st('64', '%'), 'sensor.temp': st('21.46', '°C'), 'sensor.range': st('312.0', 'km'), 'sensor.kwh': st('12.345', 'kWh'),
    'sensor.status': st('charging'), 'sensor.long': st('waiting for schedule'), 'sensor.off': st('unavailable', '%'), 'sensor.bare': st('7'),
  });

  it('is undefined without a secondary entity', () => {
    expect(secondaryText(h, undefined)).toBeUndefined();
    expect(secondaryText(h, { entity: '' })).toBeUndefined();
  });

  it("uses the entity's own unit: % against the number, other units after a space", () => {
    expect(secondaryText(h, { entity: 'sensor.soc' })).toBe('64%');
    expect(secondaryText(h, { entity: 'sensor.temp' })).toBe('21.5 °C');
    expect(secondaryText(h, { entity: 'sensor.range' })).toBe('312 km');
    expect(secondaryText(h, { entity: 'sensor.bare' })).toBe('7');
  });

  it('takes a unit and decimals from the config', () => {
    expect(secondaryText(h, { entity: 'sensor.kwh', decimals: 2 })).toBe('12.35 kWh');
    expect(secondaryText(h, { entity: 'sensor.kwh', decimals: 0, unit_of_measurement: 'units' })).toBe('12 units');
    expect(secondaryText(h, { entity: 'sensor.soc', unit_of_measurement: '' })).toBe('64');
  });

  it('shows text states as they are, shortened, and a dash when unavailable or missing', () => {
    expect(secondaryText(h, { entity: 'sensor.status' })).toBe('charging');
    expect(secondaryText(h, { entity: 'sensor.long' })).toBe('waiting f…');
    expect(secondaryText(h, { entity: 'sensor.off' })).toBe('—');
    expect(secondaryText(h, { entity: 'sensor.nope' })).toBe('—');
  });
});

describe('secondary entity on consumer circles', () => {
  const car = { entity: 'sensor.car', name: 'TARS', icon: 'mdi:car', secondary_info: { entity: 'sensor.tars_battery_level' } };
  const config = (devices: CardConfig['consumers'] extends infer C ? C extends { devices: infer D } ? D : never : never, extra = {}): CardConfig => ({
    type: 'custom:power-flow-multi-card-plus', grid: { entity: 'sensor.grid' }, home: { entity: 'sensor.home' },
    consumers: { devices, ...extra },
  });
  const states = {
    'sensor.grid': st('100', 'W'), 'sensor.home': st('2000', 'W'), 'sensor.car': st('1800', 'W'), 'sensor.tars_battery_level': st('64', '%'),
    ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`sensor.d${i}`, st(String(900 - i * 100), 'W')])),
  };
  async function mount(c: CardConfig): Promise<Card> {
    const el = document.createElement('power-flow-multi-card-plus') as Card;
    el.setConfig(c);
    el.hass = hass(states);
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
  }
  const consumer = (el: Card, i = 0) => el.shadowRoot!.querySelectorAll('[data-node^="consumer"]')[i];
  const texts = (n: Element) => Array.from(n.querySelectorAll('text:not(.label)')).map((t) => t.textContent!.trim());

  afterEach(() => { document.body.innerHTML = ''; });

  it("shows the car's charge above its icon, then the power and the name", async () => {
    const el = await mount(config([car]));
    const n = consumer(el);
    expect(texts(n)).toEqual(['64%', '1.8 kW', 'TARS']);
    // the charge line sits above the icon, the power below it
    const ys = Array.from(n.querySelectorAll('text:not(.label)')).map((t) => Number(t.getAttribute('y')));
    const iconY = Number(n.querySelector('foreignObject')!.getAttribute('y'));
    expect(ys[0]).toBeLessThan(iconY);
    expect(ys[1]).toBeGreaterThan(iconY);
    expect(n.querySelector('title')!.textContent).toBe('TARS: 1.8 kW · 64%');
  });

  it('works with the name outside the circle too', async () => {
    const el = await mount(config([car], { name_inside: false }));
    expect(texts(consumer(el))).toEqual(['64%', '1.8 kW']);
  });

  it('leaves consumers without one as upstream draws them', async () => {
    const el = await mount(config([{ entity: 'sensor.car', name: 'TARS', icon: 'mdi:car' }]));
    expect(texts(consumer(el))).toEqual(['1.8 kW', 'TARS']);
  });

  it('is left off small grid-mode circles, which have no room for it', async () => {
    // Three columns don't fit at full size, so the last ones shrink; the car, using the least, goes last.
    const many = [...Array.from({ length: 6 }, (_, i) => ({ entity: `sensor.d${i}`, name: `D${i}` })), car];
    const el = document.createElement('power-flow-multi-card-plus') as Card;
    el.setConfig(config(many, { columns: 3, max_visible: 7 }));
    el.hass = hass({ ...states, 'sensor.car': st('50', 'W') });
    document.body.appendChild(el);
    await el.updateComplete;
    const nodes = Array.from(el.shadowRoot!.querySelectorAll('[data-node^="consumer"]'));
    const carNode = nodes.find((n) => n.querySelector('title')!.textContent!.startsWith('TARS'))!;
    expect(Number(carNode.querySelector('circle.bg')!.getAttribute('r'))).toBeLessThan(28);
    expect(texts(carNode)).toEqual(['50 W']);
    expect(carNode.querySelector('title')!.textContent).toBe('TARS: 50 W');
  });
});

describe('secondary entity in the editor form', () => {
  it('round-trips through the device form', () => {
    const d = { entity: 'sensor.car', name: 'TARS', secondary_info: { entity: 'sensor.tars_battery_level', unit_of_measurement: '%', decimals: 1 } };
    const f = deviceToForm(d);
    expect(f).toMatchObject({ secondary_entity: 'sensor.tars_battery_level', secondary_unit: '%', secondary_decimals: 1 });
    expect(deviceFromForm(f)).toEqual(d);
  });

  it('drops the block when the entity is cleared, and keeps decimals of 0', () => {
    expect(deviceFromForm({ entity: 'sensor.car', secondary_unit: '%', secondary_decimals: 2 })).toEqual({ entity: 'sensor.car' });
    expect(deviceFromForm({ entity: 'sensor.car', secondary_entity: 'sensor.x', secondary_decimals: 0 }))
      .toEqual({ entity: 'sensor.car', secondary_info: { entity: 'sensor.x', decimals: 0 } });
  });
});
