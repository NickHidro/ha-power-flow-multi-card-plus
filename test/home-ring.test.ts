import { afterEach, describe, expect, it } from 'vitest';
import '../src/power-flow-multi-card';
import { homeArcs } from '../src/home-ring';
import { COLORS } from '../src/styles';
import type { CardConfig, HassLike } from '../src/types';

type Card = HTMLElement & { setConfig(c: CardConfig): void; hass: HassLike; updateComplete: Promise<boolean> };
type Editor = HTMLElement & { setConfig(c: CardConfig): void; hass: unknown; updateComplete: Promise<boolean> };

describe('homeArcs', () => {
  const sources = [{ w: 1400, color: 'orange' }, { w: 0, color: 'pink' }, { w: 600, color: 'blue' }];
  const share = (a: { share: number }[]) => a.map((x) => Math.round(x.share * 1000) / 1000);

  it('puts consumers first, by their share of home, and splits the rest by source', () => {
    const arcs = homeArcs(sources, [{ w: 1800, color: 'car' }], 2000);
    expect(arcs.map((a) => a.color)).toEqual(['car', 'orange', 'blue']);
    expect(share(arcs)).toEqual([0.9, 0.07, 0.03]);
  });

  it('caps the consumers together at the whole ring', () => {
    const arcs = homeArcs(sources, [{ w: 1500, color: 'a' }, { w: 1500, color: 'b' }], 2000);
    expect(arcs.map((a) => a.color)).toEqual(['a', 'b']);
    expect(share(arcs)).toEqual([0.75, 0.25]);
  });

  it('is the plain source mix without consumers, and leaves out zero, negative and unknown consumers', () => {
    expect(share(homeArcs(sources, [], 2000))).toEqual([0.7, 0.3]);
    expect(homeArcs(sources, [{ w: 0, color: 'x' }, { w: -5, color: 'y' }, { w: null, color: 'z' }], 2000).map((a) => a.color)).toEqual(['orange', 'blue']);
  });

  it('has no consumer arcs when home is 0 or unknown, and no source arcs without source power', () => {
    expect(homeArcs(sources, [{ w: 500, color: 'c' }], null).map((a) => a.color)).toEqual(['orange', 'blue']);
    expect(homeArcs(sources, [{ w: 500, color: 'c' }], 0).map((a) => a.color)).toEqual(['orange', 'blue']);
    expect(share(homeArcs([{ w: 0, color: 'o' }], [{ w: 500, color: 'c' }], 2000))).toEqual([0.25]);
  });
});

const st = (state: string) => ({ state, attributes: { unit_of_measurement: 'W' } });
const states: HassLike['states'] = { 'sensor.grid': st('600'), 'sensor.solar': st('1400'), 'sensor.home': st('2000'), 'sensor.car': st('1800') };
const base: CardConfig = {
  type: 'custom:power-flow-multi-card-plus',
  grid: { entity: 'sensor.grid' }, solar: { entity: 'sensor.solar', sources: [] }, home: { entity: 'sensor.home' },
  consumers: { devices: [{ entity: 'sensor.car', name: 'TARS', color: '#29b6f6' }] },
};
async function mount(config: CardConfig): Promise<Card> {
  const el = document.createElement('power-flow-multi-card-plus') as Card;
  el.setConfig(config);
  el.hass = { states };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}
const arcs = (el: Card) => Array.from(el.shadowRoot!.querySelectorAll('circle[data-arc]')).map((c) => {
  const [, , len, circ] = c.getAttribute('stroke-dasharray')!.split(' ').map(Number);
  return [c.getAttribute('stroke'), Math.round((len / circ) * 100) / 100];
});
const innerRing = (el: Card) => el.shadowRoot!.querySelector('[data-ring="home"]');

afterEach(() => { document.body.innerHTML = ''; });

describe('consumers in the main ring', () => {
  it('off (default): upstream rings, sources outside and the consumer ring inside', async () => {
    const el = await mount(base);
    expect(innerRing(el)).not.toBeNull();
    expect(arcs(el)).toEqual([]);
  });

  it('on, with the inner ring switched off: TARS first in the outer ring, the sources in the rest', async () => {
    const el = await mount({ ...base, home: { ...base.home, consumers_in_main_ring: true, show_consumers: false } });
    expect(innerRing(el)).toBeNull();
    expect(arcs(el)).toEqual([['#29b6f6', 0.9], [COLORS.solar, 0.07], [COLORS.gridImport, 0.03]]);
  });

  it('on, with the inner ring left on: both are drawn (the two settings are independent)', async () => {
    const el = await mount({ ...base, home: { ...base.home, consumers_in_main_ring: true } });
    expect(innerRing(el)).not.toBeNull();
    expect(arcs(el)[0]).toEqual(['#29b6f6', 0.9]);
  });

  it('off, with the inner ring off: neither', async () => {
    const el = await mount({ ...base, home: { ...base.home, show_consumers: false } });
    expect(innerRing(el)).toBeNull();
    expect(arcs(el)).toEqual([]);
  });

  it('editor: two independent Home toggles, each stored only when it differs from its default', async () => {
    const Card = customElements.get('power-flow-multi-card-plus') as unknown as { getConfigElement(): Promise<HTMLElement> };
    const el = (await Card.getConfigElement()) as Editor;
    const changes: CardConfig[] = [];
    el.addEventListener('config-changed', (e) => changes.push((e as CustomEvent).detail.config));
    el.hass = { states: {}, locale: { language: 'en' } };
    el.setConfig(structuredClone(base));
    document.body.appendChild(el);
    await el.updateComplete;
    type Form = HTMLElement & { data: Record<string, unknown>; schema: { name: string }[] };
    const form = () => el.shadowRoot!.querySelector('ha-form[data-form="home"]') as Form;
    const change = (v: Record<string, unknown>) => form().dispatchEvent(new CustomEvent('value-changed', { detail: { value: v }, bubbles: true, composed: true }));
    const last = () => changes[changes.length - 1];
    expect(form().data).toMatchObject({ show_consumers: true, consumers_in_main_ring: false });
    change({ ...form().data, show_consumers: false, consumers_in_main_ring: true });
    expect(last().home).toEqual({ entity: 'sensor.home', show_consumers: false, consumers_in_main_ring: true });
    el.setConfig(last());
    await el.updateComplete;
    // Both toggles stay in the form whatever the other is set to.
    expect(form().schema.map((s) => s.name)).toEqual(expect.arrayContaining(['show_consumers', 'consumers_in_main_ring']));
    change({ ...form().data, show_consumers: true, consumers_in_main_ring: false });
    expect(last().home).toEqual({ entity: 'sensor.home' });
  });
});
