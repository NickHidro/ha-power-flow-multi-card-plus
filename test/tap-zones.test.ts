import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/power-flow-multi-card';
import { batterySocEntity } from '../src/tap-zones';
import type { CardConfig, HassLike } from '../src/types';

type Card = HTMLElement & { setConfig(c: CardConfig): void; hass: HassLike; updateComplete: Promise<boolean> };

const st = (state: string, unit: string, name?: string) => ({ state, attributes: { unit_of_measurement: unit, ...(name ? { friendly_name: name } : {}) } });
const states: HassLike['states'] = {
  'sensor.grid': st('100', 'W'), 'sensor.home': st('2000', 'W'), 'sensor.solar': st('3000', 'W'),
  'sensor.b1': st('799', 'W'), 'sensor.soc1': st('50', '%'), 'sensor.b2': st('-4700', 'W'), 'sensor.soc2': st('72', '%'),
  'sensor.total': st('63', '%', 'Total battery charge'),
  'sensor.car': st('1800', 'W'), 'sensor.tars_battery_level': st('64', '%', 'TARS Battery level'),
};
const nick: CardConfig = {
  type: 'custom:power-flow-multi-card-plus',
  grid: { entity: 'sensor.grid' },
  solar: { entity: 'sensor.solar', sources: [] },
  battery: {
    banks: [{ power: 'sensor.b1', soc: 'sensor.soc1', name: 'Solaredge', invert: true }, { power: 'sensor.b2', soc: 'sensor.soc2', name: 'FoxESS' }],
    soc_entity: 'sensor.total',
  },
  consumers: { devices: [{ entity: 'sensor.car', name: 'TARS', icon: 'mdi:car', secondary_info: { entity: 'sensor.tars_battery_level' } }] },
  home: { entity: 'sensor.home' },
};

async function mount(config: CardConfig): Promise<{ el: Card; opened: string[] }> {
  const el = document.createElement('power-flow-multi-card-plus') as Card;
  el.setConfig(config);
  el.hass = { states };
  document.body.appendChild(el);
  await el.updateComplete;
  const opened: string[] = [];
  el.addEventListener('hass-more-info', (e) => opened.push((e as CustomEvent).detail.entityId));
  return { el, opened };
}
const click = (n: Element) => n.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
const node = (el: Card, sel: string, i = 0) => el.shadowRoot!.querySelectorAll(sel)[i];
const zone = (n: Element) => n.querySelector('.tap-zone');
const circle = (n: Element) => n.querySelector('circle.bg')!;

afterEach(() => { document.body.innerHTML = ''; vi.useRealTimers(); });

describe('batterySocEntity', () => {
  it('uses soc_entity, else the only bank, else nothing', () => {
    expect(batterySocEntity(nick.battery)).toBe('sensor.total');
    expect(batterySocEntity({ banks: [{ power: 'sensor.b1', soc: 'sensor.soc1' }] })).toBe('sensor.soc1');
    expect(batterySocEntity({ banks: nick.battery!.banks })).toBeUndefined();
    expect(batterySocEntity(undefined)).toBeUndefined();
  });
});

describe('tapping a line opens its own entity', () => {
  it("consumer: the secondary value opens it, the rest of the circle the consumer's power", async () => {
    const { el, opened } = await mount(nick);
    const car = node(el, '[data-node="consumer"]');
    expect(zone(car)!.getAttribute('data-tap-entity')).toBe('sensor.tars_battery_level');
    expect(zone(car)!.querySelector('title')!.textContent).toBe('TARS Battery level');
    click(zone(car)!);
    click(circle(car));
    expect(opened).toEqual(['sensor.tars_battery_level', 'sensor.car']);
  });

  it("bank: the charge opens the bank's charge sensor, the rest its power", async () => {
    const { el, opened } = await mount(nick);
    const fox = node(el, '[data-node="bank"]', 1);
    click(zone(fox)!);
    click(circle(fox));
    expect(opened).toEqual(['sensor.soc2', 'sensor.b2']);
  });

  it("battery: the % opens soc_entity, the rest the first bank's power", async () => {
    const { el, opened } = await mount(nick);
    const bat = node(el, '[data-node="battery"]');
    click(zone(bat)!);
    click(circle(bat));
    expect(opened).toEqual(['sensor.total', 'sensor.b1']);
  });

  it('battery with several banks and no soc_entity: the % has no zone of its own', async () => {
    const { el } = await mount({ ...nick, battery: { ...nick.battery!, soc_entity: undefined } });
    expect(zone(node(el, '[data-node="battery"]'))).toBeNull();
  });

  it('only one zone per circle, and none on consumers without a secondary entity', async () => {
    const plain = { ...nick, consumers: { devices: [{ entity: 'sensor.car', name: 'TARS' }] } };
    const { el } = await mount(plain);
    expect(zone(node(el, '[data-node="consumer"]'))).toBeNull();
    expect(node(el, '[data-node="bank"]').querySelectorAll('.tap-zone').length).toBe(1);
  });

  it('the zone covers the line, inside the circle', async () => {
    const { el } = await mount(nick);
    const car = node(el, '[data-node="consumer"]');
    const z = zone(car)!;
    const text = car.querySelector('text.value')!;
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => Number(z.getAttribute(a)));
    const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => Number(circle(car).getAttribute(a)));
    const ty = Number(text.getAttribute('y'));
    expect(y).toBeLessThan(ty);
    expect(y + h).toBeGreaterThan(ty);
    expect(x).toBeGreaterThanOrEqual(cx - r);
    expect(x + w).toBeLessThanOrEqual(cx + r);
    expect(y).toBeGreaterThanOrEqual(cy - r);
  });

  it("acts at once even with a double tap action, and doesn't count toward a double tap", async () => {
    const withDouble = { ...nick, battery: { ...nick.battery!, double_tap_action: { action: 'more-info' as const, entity: 'sensor.soc1' } } };
    const { el, opened } = await mount(withDouble);
    vi.useFakeTimers();
    const bat = node(el, '[data-node="battery"]');
    click(zone(bat)!);
    expect(opened).toEqual(['sensor.total']);
    click(circle(bat));
    expect(opened).toEqual(['sensor.total']);
    vi.advanceTimersByTime(300);
    expect(opened).toEqual(['sensor.total', 'sensor.b1']);
  });
});

describe('battery charge entity in the editor', () => {
  it('stores soc_entity when set and drops it when cleared', async () => {
    type Editor = HTMLElement & { setConfig(c: CardConfig): void; hass: unknown; updateComplete: Promise<boolean> };
    const Card = customElements.get('power-flow-multi-card-plus') as unknown as { getConfigElement(): Promise<HTMLElement> };
    const el = (await Card.getConfigElement()) as Editor;
    const changes: CardConfig[] = [];
    el.addEventListener('config-changed', (e) => changes.push((e as CustomEvent).detail.config));
    el.hass = { states: {}, locale: { language: 'en' } };
    el.setConfig(structuredClone({ ...nick, battery: { ...nick.battery!, soc_entity: undefined } }));
    document.body.appendChild(el);
    await el.updateComplete;
    const form = () => el.shadowRoot!.querySelector('ha-form[data-form="battery"]') as HTMLElement & { data: Record<string, unknown>; schema: { name: string }[] };
    const change = (v: Record<string, unknown>) => form().dispatchEvent(new CustomEvent('value-changed', { detail: { value: v }, bubbles: true, composed: true }));
    expect(form().schema.map((s) => s.name)).toContain('soc_entity');
    change({ ...form().data, soc_entity: 'sensor.total' });
    expect(changes[changes.length - 1].battery).toMatchObject({ soc_entity: 'sensor.total' });
    change({ ...form().data, soc_entity: '' });
    expect(changes[changes.length - 1].battery).not.toHaveProperty('soc_entity');
  });
});
