import { afterEach, describe, expect, it } from 'vitest';
import '../src/power-flow-multi-card';
import { FIT_MARGIN, fittedHeight, fittedWidth, reservedConsumers } from '../src/fit-width';
import type { CardConfig, HassLike } from '../src/types';

type Card = HTMLElement & { setConfig(c: CardConfig): void; hass: HassLike; updateComplete: Promise<boolean> };

function hass(states: Record<string, string>): HassLike {
  const out: HassLike['states'] = {};
  for (const [id, v] of Object.entries(states)) {
    out[id] = { state: v, attributes: { unit_of_measurement: id.includes('soc') ? '%' : 'W', friendly_name: id } };
  }
  return { states: out };
}

/** Nick's card: grid, one solar total, two banks, home, and one consumer (the car). */
const nick: CardConfig = {
  type: 'custom:power-flow-multi-card-plus',
  grid: { entity: 'sensor.grid', invert: true, show_name: false, name_inside: false },
  solar: { entity: 'sensor.solar', sources: [] },
  battery: { banks: [{ power: 'sensor.b1', soc: 'sensor.soc1', name: 'Solaredge', invert: true }, { power: 'sensor.b2', soc: 'sensor.soc2', name: 'FoxESS' }], show_name: false },
  consumers: { devices: [{ entity: 'sensor.car', name: 'TARS', color: '#29b6f6', icon: 'mdi:car' }] },
  home: { entity: 'sensor.home' },
};
const states = (car: string) => ({
  'sensor.grid': '-175', 'sensor.solar': '6300', 'sensor.b1': '799', 'sensor.soc1': '50', 'sensor.b2': '-4700', 'sensor.soc2': '72',
  'sensor.home': '427', 'sensor.car': car,
});

async function viewBox(config: CardConfig, s: Record<string, string>): Promise<number[]> {
  const el = document.createElement('power-flow-multi-card-plus') as Card;
  el.setConfig(config);
  el.hass = hass(s);
  document.body.appendChild(el);
  await el.updateComplete;
  return el.shadowRoot!.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number);
}

afterEach(() => { document.body.innerHTML = ''; });

describe('fit-width helpers', () => {
  it('ends the width just past the rightmost circle or label, never past the full width', () => {
    expect(fittedWidth(480, [{ x: 290, y: 210, r: 42 }], [])).toBe(332 + FIT_MARGIN);
    expect(fittedWidth(480, [{ x: 100, y: 0, r: 10 }], [{ x0: 300, y0: 0, x1: 350.2, y1: 10 }])).toBe(Math.ceil(350.2 + FIT_MARGIN));
    expect(fittedWidth(480, [{ x: 600, y: 0, r: 10 }], [])).toBe(480);
    expect(fittedWidth(480, [], [])).toBe(480);
  });

  it('grows the height only for bank pills or labels below it', () => {
    expect(fittedHeight(430, [{ x: 0, y: 392, r: 16 }], [])).toBe(430);
    expect(fittedHeight(430, [{ x: 0, y: 420, r: 16 }], [{ x0: 0, y0: 0, x1: 0, y1: 440.5 }])).toBe(447);
  });

  it('keeps room for the top-level consumers, at most max_visible', () => {
    expect(reservedConsumers(nick)).toBe(1);
    expect(reservedConsumers({ ...nick, consumers: { ...nick.consumers!, max_visible: 0 } })).toBe(0);
    const child = { entity: 'sensor.x', parent: 'sensor.car' };
    expect(reservedConsumers({ ...nick, consumers: { devices: [...nick.consumers!.devices, child], max_visible: 4 } })).toBe(1);
    expect(reservedConsumers({ ...nick, consumers: undefined })).toBe(0);
  });
});

describe('card view box (horizontal)', () => {
  it("fits the drawing when no consumer is showing (Nick's card, car idle)", async () => {
    const [, , w] = await viewBox(nick, states('0'));
    // home's right edge (290 + 42) plus the margin: no empty consumer columns on the right
    expect(w).toBe(338);
  });

  it("stays the same size with the car showing: its slot is above home (Nick's card)", async () => {
    const [, , w] = await viewBox(nick, states('1800'));
    expect(w).toBe(338);
  });

  const three = { ...nick, consumers: { devices: [...nick.consumers!.devices, { entity: 'sensor.c2' }, { entity: 'sensor.c3' }] } };

  it('keeps the third consumer slot (right of home) whether or not it shows', async () => {
    const [, , none] = await viewBox(three, { ...states('0'), 'sensor.c2': '0', 'sensor.c3': '0' });
    document.body.innerHTML = '';
    const [, , all] = await viewBox(three, { ...states('1800'), 'sensor.c2': '500', 'sensor.c3': '300' });
    // the third slot is at x 420 with r 32
    expect(none).toBe(420 + 32 + FIT_MARGIN);
    expect(all).toBe(none);
  });

  it('fits tighter when max_visible leaves out the right-hand slots', async () => {
    const two = { ...three, consumers: { ...three.consumers!, max_visible: 2 } };
    const [, , w] = await viewBox(two, { ...states('1800'), 'sensor.c2': '500', 'sensor.c3': '300' });
    expect(w).toBe(338);
  });

  it('leaves the vertical layout as upstream draws it', async () => {
    const vertical = { ...nick, layout: 'vertical' as const };
    const el = await viewBox(vertical, states('0'));
    const { geometryFor } = await import('../src/geometry');
    expect(el[2]).toBe(geometryFor('vertical').viewBox(0, 2, false).width);
  });
});
