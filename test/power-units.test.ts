import { afterEach, describe, expect, it } from 'vitest';
import '../src/power-flow-multi-card';
import { circleUnits, formatPowerIn, homeFigure } from '../src/power-units';
import type { CardConfig, HassLike, Readings } from '../src/types';

type Card = HTMLElement & { setConfig(c: CardConfig): void; hass: HassLike; updateComplete: Promise<boolean> };
type Editor = HTMLElement & { setConfig(c: CardConfig): void; hass: unknown; updateComplete: Promise<boolean> };

const st = (state: string, unit: string) => ({ state, attributes: { unit_of_measurement: unit } });
const states: HassLike['states'] = {
  'sensor.grid': st('175', 'W'), 'sensor.solar': st('6300', 'W'), 'sensor.home': st('2000', 'W'),
  'sensor.b1': st('799', 'W'), 'sensor.soc1': st('50', '%'), 'sensor.b2': st('-4700', 'W'), 'sensor.soc2': st('72', '%'),
  'sensor.car': st('1800', 'W'), 'sensor.tv': st('90', 'W'), 'sensor.lamp': st('40', 'W'),
};
const base: CardConfig = {
  type: 'custom:power-flow-multi-card-plus',
  grid: { entity: 'sensor.grid' },
  solar: { entity: 'sensor.solar', sources: [] },
  battery: { banks: [{ power: 'sensor.b1', soc: 'sensor.soc1', name: 'Solaredge', invert: true }, { power: 'sensor.b2', soc: 'sensor.soc2', name: 'FoxESS' }] },
  consumers: { devices: [{ entity: 'sensor.car', name: 'TARS' }] },
  home: { entity: 'sensor.home' },
};

async function mount(config: CardConfig, extra: HassLike['states'] = {}): Promise<Card> {
  const el = document.createElement('power-flow-multi-card-plus') as Card;
  el.setConfig(config);
  el.hass = { states: { ...states, ...extra } };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}
const values = (el: Card, sel: string, i = 0) =>
  Array.from(el.shadowRoot!.querySelectorAll(sel)[i].querySelectorAll('text.value')).map((t) => t.textContent!.trim());
const homeText = (el: Card) => values(el, '[data-node="home"]')[0];

afterEach(() => { document.body.innerHTML = ''; });

describe('formatPowerIn', () => {
  it('auto: W below 1 kW, kW with 1 decimal above (as upstream)', () => {
    expect(formatPowerIn(427, 'auto')).toBe('427 W');
    expect(formatPowerIn(6300)).toBe('6.3 kW');
    expect(formatPowerIn(-999.6)).toBe('1.0 kW');
  });
  it('W: always whole watts', () => {
    expect(formatPowerIn(6300, 'W')).toBe('6300 W');
    expect(formatPowerIn(-0.4, 'W')).toBe('0 W');
  });
  it('kW: 2 decimals below 1 kW, 1 from there', () => {
    expect(formatPowerIn(427, 'kW')).toBe('0.43 kW');
    expect(formatPowerIn(0, 'kW')).toBe('0.00 kW');
    expect(formatPowerIn(6300, 'kW')).toBe('6.3 kW');
    expect(formatPowerIn(-4700, 'kW')).toBe('4.7 kW');
    expect(formatPowerIn(175, 'kW')).toBe('0.18 kW');
    expect(formatPowerIn(1050, 'kW')).toBe('1.1 kW');
  });
});

describe('circleUnits', () => {
  it('follows circle, then group, then card, then auto', () => {
    const u = circleUnits({
      ...base, power_unit: 'kW', grid: { ...base.grid, power_unit: 'W' },
      battery: { ...base.battery!, banks: [{ ...base.battery!.banks[0], power_unit: 'W' }, base.battery!.banks[1]] },
      consumers: { power_unit: 'auto', devices: [{ entity: 'sensor.car', power_unit: 'W' }, { entity: 'sensor.tv' }] },
    });
    expect([u.card, u.grid, u.solar, u.battery, u.home, u.lowCarbon]).toEqual(['kW', 'W', 'kW', 'kW', 'kW', 'kW']);
    expect([u.bank(0), u.bank(1)]).toEqual(['W', 'kW']);
    expect([u.device('sensor.car'), u.device('sensor.tv'), u.device('sensor.unknown')]).toEqual(['W', 'auto', 'auto']);
    expect(circleUnits(base).card).toBe('auto');
  });
  it('ignores a value that is not a unit', () => {
    expect(circleUnits({ ...base, power_unit: 'MW' as never }).card).toBe('auto');
  });
});

describe('homeFigure', () => {
  const c = (w: number | null, parent?: string) => ({ id: String(w), entity: 'x', name: 'x', color: '#000', w, parent }) as Readings['consumers'][number];
  it('takes off top-level consumers that are on, never below 0, only when asked', () => {
    const list = [c(1800), c(90), c(40, 'sensor.tv'), c(null), c(-5)];
    expect(homeFigure(2000, list, true)).toBe(110);
    expect(homeFigure(2000, list, false)).toBe(2000);
    expect(homeFigure(1000, list, true)).toBe(0);
    expect(homeFigure(null, list, true)).toBeNull();
  });
});

describe('units in the card', () => {
  it('shows every circle in the card unit', async () => {
    const el = await mount({ ...base, power_unit: 'kW' });
    expect(values(el, '[data-node="grid"]')).toEqual(expect.arrayContaining(['← 0.00 kW', '→ 0.18 kW']));
    expect(values(el, '[data-node="solar"]')[0]).toBe('6.3 kW');
    expect(homeText(el)).toBe('2.0 kW');
    expect(values(el, '[data-node="bank"]', 0)).toContain('↓ 0.80 kW');
    expect(values(el, '[data-node="consumer"]')[0]).toBe('1.8 kW');
  });

  it('lets each circle choose its own', async () => {
    const el = await mount({
      ...base, grid: { ...base.grid, power_unit: 'kW' }, home: { ...base.home, power_unit: 'W' },
      battery: { ...base.battery!, power_unit: 'kW', banks: [{ ...base.battery!.banks[0], power_unit: 'W' }, base.battery!.banks[1]] },
      consumers: { devices: [{ entity: 'sensor.car', name: 'TARS', power_unit: 'W' }] },
    });
    expect(values(el, '[data-node="grid"]')).toContain('→ 0.18 kW');
    expect(homeText(el)).toBe('2000 W');
    expect(values(el, '[data-node="battery"]')).toEqual(expect.arrayContaining(['↑ 0.00 kW', '↓ 5.5 kW']));
    expect(values(el, '[data-node="bank"]', 0)).toContain('↓ 799 W');
    expect(values(el, '[data-node="bank"]', 1)).toContain('↓ 4.7 kW');
    expect(values(el, '[data-node="consumer"]')[0]).toBe('1800 W');
    expect(values(el, '[data-node="solar"]')[0]).toBe('6.3 kW');
  });

});

describe('subtract consumers', () => {
  it("shows home less the consumers that are on, and leaves the consumers ring on the whole home", async () => {
    const cfg: CardConfig = { ...base, home: { ...base.home, subtract_consumers: true }, consumers: { devices: [{ entity: 'sensor.car', name: 'TARS' }, { entity: 'sensor.tv', name: 'TV' }] } };
    const el = await mount(cfg);
    expect(homeText(el)).toBe('110 W');
    const segs = Array.from(el.shadowRoot!.querySelectorAll('[data-ring="home"] circle:not(.ring-bg)'));
    const [, , len, circ] = segs[0].getAttribute('stroke-dasharray')!.split(' ').map(Number);
    expect(len / circ).toBeCloseTo(1800 / 2000, 2);
  });

  it('is off by default', async () => {
    const el = await mount(base);
    expect(homeText(el)).toBe('2.0 kW');
  });
});

describe('editor', () => {
  async function editor(config: CardConfig): Promise<{ el: Editor; changes: CardConfig[] }> {
    const Card = customElements.get('power-flow-multi-card-plus') as unknown as { getConfigElement(): Promise<HTMLElement> };
    const el = (await Card.getConfigElement()) as Editor;
    const changes: CardConfig[] = [];
    el.addEventListener('config-changed', (e) => changes.push((e as CustomEvent).detail.config));
    el.hass = { states: {}, locale: { language: 'en' } };
    el.setConfig(structuredClone(config));
    document.body.appendChild(el);
    await el.updateComplete;
    return { el, changes };
  }
  type Form = HTMLElement & { data: Record<string, unknown>; schema: { name: string }[] };
  const form = (el: Editor, name: string) => el.shadowRoot!.querySelector(`ha-form[data-form="${name}"]`) as Form;
  const change = (el: Editor, name: string, v: Record<string, unknown>) =>
    form(el, name).dispatchEvent(new CustomEvent('value-changed', { detail: { value: v }, bubbles: true, composed: true }));
  const last = (c: CardConfig[]) => c[c.length - 1];

  it('the units section sets and clears each circle', async () => {
    const { el, changes } = await editor(base);
    expect(form(el, 'units').data).toEqual({ card: 'auto', grid: 'inherit', solar: 'inherit', battery: 'inherit', home: 'inherit', consumers: 'inherit' });
    change(el, 'units', { ...form(el, 'units').data, card: 'kW', grid: 'W', home: 'auto' });
    const c = last(changes);
    expect(c.power_unit).toBe('kW');
    expect(c.grid.power_unit).toBe('W');
    expect(c.home).toEqual({ entity: 'sensor.home', power_unit: 'auto' });
    expect(c.solar).not.toHaveProperty('power_unit');
    el.setConfig(c);
    await el.updateComplete;
    change(el, 'units', { ...form(el, 'units').data, card: 'auto', grid: 'inherit' });
    expect(last(changes)).not.toHaveProperty('power_unit');
    expect(last(changes).grid).not.toHaveProperty('power_unit');
  });

  it("other forms keep a circle's unit", async () => {
    const cfg: CardConfig = {
      ...base, grid: { ...base.grid, power_unit: 'kW' }, solar: { ...base.solar!, power_unit: 'kW' },
      battery: { ...base.battery!, power_unit: 'kW' }, home: { ...base.home, power_unit: 'kW' },
    };
    const { el, changes } = await editor(cfg);
    change(el, 'grid-name', { ...form(el, 'grid-name').data, show_name: false });
    expect(last(changes).grid.power_unit).toBe('kW');
    change(el, 'solar', { ...form(el, 'solar').data, show_idle_sources: true });
    expect(last(changes).solar!.power_unit).toBe('kW');
    change(el, 'battery', { ...form(el, 'battery').data, grid_link: false });
    expect(last(changes).battery!.power_unit).toBe('kW');
    change(el, 'home', { ...form(el, 'home').data, subtract_consumers: true });
    expect(last(changes).home).toEqual({ entity: 'sensor.home', power_unit: 'kW', subtract_consumers: true });
  });

  it('banks and devices have their own unit, "same as" by default', async () => {
    const { el, changes } = await editor(base);
    expect(form(el, 'bank-0').data.power_unit).toBe('inherit');
    change(el, 'bank-0', { ...form(el, 'bank-0').data, power_unit: 'W' });
    expect(last(changes).battery!.banks[0].power_unit).toBe('W');
    expect(form(el, 'device-0').data.power_unit).toBe('inherit');
    change(el, 'device-0', { ...form(el, 'device-0').data, power_unit: 'kW' });
    expect(last(changes).consumers!.devices[0].power_unit).toBe('kW');
    change(el, 'device-0', { ...form(el, 'device-0').data, power_unit: 'inherit' });
    expect(last(changes).consumers!.devices[0]).not.toHaveProperty('power_unit');
  });

  it('the subtract toggle is stored only when on', async () => {
    const { el, changes } = await editor(base);
    expect(form(el, 'home').data.subtract_consumers).toBe(false);
    change(el, 'home', { ...form(el, 'home').data, subtract_consumers: true });
    expect(last(changes).home!.subtract_consumers).toBe(true);
    change(el, 'home', { ...form(el, 'home').data, subtract_consumers: false });
    expect(last(changes).home).not.toHaveProperty('subtract_consumers');
  });
});
