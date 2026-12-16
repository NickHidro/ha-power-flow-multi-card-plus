import { afterEach, describe, expect, it } from 'vitest';
import '../src/power-flow-multi-card';
import { BANK_GAP, bankNameMode, bankPowerLine, bankRow, insideNameLine } from '../src/bank-pills';
import { NODES, NORMAL_R } from '../src/layout';
import type { CardConfig, HassLike } from '../src/types';

type Card = HTMLElement & { setConfig(c: CardConfig): void; hass: HassLike; updateComplete: Promise<boolean> };
type Editor = HTMLElement & { setConfig(c: CardConfig): void; hass: unknown; updateComplete: Promise<boolean> };

function hass(states: Record<string, string>): HassLike {
  const out: HassLike['states'] = {};
  for (const [id, v] of Object.entries(states)) {
    out[id] = { state: v, attributes: { unit_of_measurement: id.includes('soc') ? '%' : 'W', friendly_name: id } };
  }
  return { states: out };
}

const nick: CardConfig = {
  type: 'custom:power-flow-multi-card-plus',
  grid: { entity: 'sensor.grid' },
  solar: { entity: 'sensor.solar', sources: [] },
  battery: { banks: [{ power: 'sensor.b1', soc: 'sensor.soc1', name: 'Solaredge', invert: true }, { power: 'sensor.b2', soc: 'sensor.soc2', name: 'FoxESS' }], show_name: false },
  home: { entity: 'sensor.home' },
};
const states = {
  'sensor.grid': '175', 'sensor.solar': '6300', 'sensor.b1': '799', 'sensor.soc1': '50', 'sensor.b2': '-4700', 'sensor.soc2': '72', 'sensor.home': '427',
};

async function mount(config: CardConfig): Promise<Card> {
  const el = document.createElement('power-flow-multi-card-plus') as Card;
  el.setConfig(config);
  el.hass = hass(states);
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}
const banks = (el: Card) => Array.from(el.shadowRoot!.querySelectorAll('[data-node^="bank"]'));
const texts = (n: Element) => Array.from(n.querySelectorAll('text:not(.label)')).map((t) => t.textContent!.trim());
const labels = (el: Card) => Array.from(el.shadowRoot!.querySelectorAll('text.label')).map((t) => t.textContent!.trim());

afterEach(() => { document.body.innerHTML = ''; });
const last = <T,>(xs: T[]): T => xs[xs.length - 1];

describe('bank-pills helpers', () => {
  it('lays out full-size circles centred under the battery while they fit', () => {
    const row = bankRow(2, 170, 387);
    expect(row.map((s) => s.r)).toEqual([NORMAL_R, NORMAL_R]);
    expect(row[1].x - row[0].x).toBe(2 * NORMAL_R + BANK_GAP);
    expect((row[0].x + row[1].x) / 2).toBe(170);
    expect(row[0].y).toBe(387 + NORMAL_R);
  });

  it('shrinks the circles when there are too many for the row', () => {
    const row = bankRow(6, 170, 387);
    expect(row[0].r).toBe(21);
    expect(row[5].x + row[5].r - (row[0].x - row[0].r)).toBeLessThanOrEqual(300);
  });

  it('puts names below by default, inside or nowhere when asked', () => {
    expect(bankNameMode(nick.battery)).toBe('below');
    expect(bankNameMode({ ...nick.battery!, bank_names_inside: true })).toBe('inside');
    expect(bankNameMode({ ...nick.battery!, show_bank_names: false, bank_names_inside: true })).toBe('none');
    expect(bankNameMode(undefined)).toBe('below');
  });

  it('shows ↑ for discharge, ↓ for charge and no arrow at zero', () => {
    const fmt = (w: number | null) => (w === null ? '—' : `${w} W`);
    const colors = { discharge: 'pink', charge: 'teal' };
    expect(bankPowerLine(500, fmt, colors)).toEqual({ text: '↑ 500 W', color: 'pink' });
    expect(bankPowerLine(-799, fmt, colors)).toEqual({ text: '↓ 799 W', color: 'teal' });
    expect(bankPowerLine(0.2, fmt, colors)).toEqual({ text: '0.2 W' });
    expect(bankPowerLine(null, fmt, colors)).toEqual({ text: '—' });
  });

  it('makes long inside names smaller, never over 8 px', () => {
    expect(insideNameLine('Fox', 'grey').size).toBe(8);
    expect(insideNameLine('Solaredge LG', 'grey').size).toBeLessThan(8);
  });
});

describe('bank circles in the card', () => {
  it("draws Nick's banks full size with charge, power and their names below", async () => {
    const el = await mount(nick);
    const [se, fox] = banks(el);
    expect(se.querySelector('circle.bg')!.getAttribute('r')).toBe(String(NORMAL_R));
    expect(texts(se)).toEqual(['50%', '↓ 799 W']);
    expect(texts(fox)).toEqual(['72%', '↓ 4.7 kW']);
    expect(labels(el)).toEqual(expect.arrayContaining(['Solaredge', 'FoxESS']));
    expect(se.querySelector('[data-icon-for], foreignObject')).not.toBeNull();
  });

  it('puts the names inside the circles with the toggle on', async () => {
    const el = await mount({ ...nick, battery: { ...nick.battery!, bank_names_inside: true } });
    const [se, fox] = banks(el);
    expect(texts(se)).toEqual(['50%', '↓ 799 W', 'Solaredge']);
    expect(texts(fox)).toEqual(['72%', '↓ 4.7 kW', 'FoxESS']);
    expect(labels(el)).not.toContain('Solaredge');
  });

  it('hides the names with show_bank_names off', async () => {
    const el = await mount({ ...nick, battery: { ...nick.battery!, show_bank_names: false } });
    expect(texts(banks(el)[0])).toEqual(['50%', '↓ 799 W']);
    expect(labels(el)).not.toContain('Solaredge');
  });

  it('leaves the vertical layout with upstream pills', async () => {
    const el = await mount({ ...nick, layout: 'vertical' });
    const [se] = banks(el);
    expect(Number(se.querySelector('circle.bg')!.getAttribute('r'))).toBeLessThan(20);
    expect(texts(se)).toEqual(['50%']);
  });

  it('makes the card taller so the names below fit', async () => {
    const el = await mount(nick);
    const [, top, , h] = el.shadowRoot!.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number);
    const bottom = NODES.battery.y + NODES.battery.r + 24 + 2 * NORMAL_R + 12;
    expect(top + h).toBeGreaterThan(bottom);
  });
});

describe('bank name toggles in the editor', () => {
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
  const form = (el: Editor) => el.shadowRoot!.querySelector('ha-form[data-form="battery"]') as HTMLElement & { data: Record<string, unknown>; schema: { name: string }[] };
  const change = (el: Editor, value: Record<string, unknown>) =>
    form(el).dispatchEvent(new CustomEvent('value-changed', { detail: { value }, bubbles: true, composed: true }));

  it('shows both toggles, names below by default, and stores only what differs from the defaults', async () => {
    const { el, changes } = await editor(nick);
    expect(form(el).data).toMatchObject({ show_bank_names: true, bank_names_inside: false });
    expect(form(el).schema.map((s) => s.name)).toEqual(expect.arrayContaining(['show_bank_names', 'bank_names_inside']));
    change(el, { ...form(el).data, bank_names_inside: true });
    expect(last(changes).battery).toMatchObject({ bank_names_inside: true });
    expect(last(changes).battery).not.toHaveProperty('show_bank_names');
    change(el, { ...form(el).data, bank_names_inside: false });
    expect(last(changes).battery).not.toHaveProperty('bank_names_inside');
  });

  it('hides the inside toggle while names are off, and keeps its setting', async () => {
    const { el, changes } = await editor({ ...nick, battery: { ...nick.battery!, bank_names_inside: true } });
    const { bank_names_inside: _, ...data } = form(el).data;
    change(el, { ...data, show_bank_names: false });
    expect(last(changes).battery).toMatchObject({ show_bank_names: false, bank_names_inside: true });
    el.setConfig(last(changes));
    await el.updateComplete;
    expect(form(el).schema.map((s) => s.name)).not.toContain('bank_names_inside');
  });
});
