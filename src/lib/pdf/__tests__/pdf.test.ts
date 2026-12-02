import { describe, expect, it } from 'vitest';
import { dictionaries } from '@/lib/i18n';
import type { PlanActivity } from '@/lib/type';
import { buildItineraryDoc, itineraryFileName, type ItineraryPlan } from '../itineraryDoc';
import { PAGE, layoutItinerary, wrapText, type Measure, type TextOp } from '../layout';
import { writePdf } from '../writer';

const stop = (fields: Partial<PlanActivity> & { id: string; date: string }): PlanActivity => ({
  title: fields.id,
  kind: 'see',
  done: false,
  ...fields,
});

const plan: ItineraryPlan = {
  title: 'Thái Lan & Malaysia',
  startDate: '2026-12-05',
  endDate: '2026-12-07',
  people: 2,
  activities: [
    stop({
      id: 'palace',
      date: '2026-12-06',
      time: '09:00',
      place: 'Grand Palace',
      note: 'secret',
    }),
    stop({
      id: 'VN601',
      date: '2026-12-05',
      time: '08:00',
      kind: 'move',
      from: 'SGN',
      place: 'BKK',
      endTime: '09:30',
    }),
    stop({
      id: 'Hotel',
      date: '2026-12-05',
      time: '14:00',
      kind: 'stay',
      place: 'Sukhumvit 11',
      endDate: '2026-12-07',
      endTime: '11:00',
    }),
    stop({ id: 'outside', date: '2027-01-01' }),
  ],
};

const build = (over: { notes?: boolean; travellers?: string } = {}) =>
  buildItineraryDoc(plan, {
    t: dictionaries.en,
    locale: 'en',
    travellers: '',
    notes: false,
    today: '2026-12-01',
    ...over,
  });

const measure: Measure = (text, style) => Array.from(text).length * style.size * 0.5;

describe('buildItineraryDoc', () => {
  it('lists transport, accommodation, then every day', () => {
    const { sections, facts } = build();
    expect(sections.map((s) => s.title)).toEqual([
      'Transport',
      'Accommodation',
      'Day 1 · Saturday, Dec 5',
      'Day 2 · Sunday, Dec 6',
      'Day 3 · Monday, Dec 7',
    ]);
    expect(sections[0].rows[0].sub).toEqual(['SGN → BKK', 'Departure 08:00 · Arrival 09:30']);
    expect(sections[1].rows[0].sub[0]).toBe('Sukhumvit 11');
    expect(facts.find((f) => f.label === 'Dates')?.value).toBe('Dec 5, 2026 – Dec 7, 2026');
  });

  it('leaves out private notes, names and stops off the trip unless asked', () => {
    expect(JSON.stringify(build())).not.toMatch(/secret|outside|Travellers/);
    const full = JSON.stringify(build({ notes: true, travellers: ' NGUYEN VAN A ' }));
    expect(full).toContain('secret');
    expect(full).toContain('"NGUYEN VAN A"');
  });

  it('marks a day with nothing planned as free', () => {
    const doc = buildItineraryDoc(
      { ...plan, activities: [] },
      { t: dictionaries.en, locale: 'en', travellers: '', notes: false, today: '2026-12-01' },
    );
    expect(doc.sections[0]).toMatchObject({ rows: [], empty: 'Free day' });
  });
});

describe('layout', () => {
  it('wraps at spaces and inside words too long for a line', () => {
    const style = { size: 10, bold: false, muted: false };
    expect(wrapText('aa bb cc', style, 25, measure)).toEqual(['aa bb', 'cc']);
    expect(wrapText('abcdefgh', style, 25, measure)).toEqual(['abcde', 'fgh']);
    expect(wrapText('', style, 25, measure)).toEqual([]);
  });

  it('continues on new pages without losing rows or leaving the margins', () => {
    const doc = build();
    doc.sections.push({
      title: 'Long',
      rows: Array.from({ length: 90 }, (_, i) => ({ left: '', main: `row-${i}`, sub: [] })),
    });
    const pages = layoutItinerary(doc, measure, (n, total) => `${n}/${total}`);
    expect(pages.length).toBeGreaterThan(1);
    const texts = pages.flat().filter((op): op is TextOp => op.kind === 'text');
    for (let i = 0; i < 90; i++) expect(texts.some((op) => op.text === `row-${i}`)).toBe(true);
    expect(texts.every((op) => op.y <= PAGE.height - PAGE.margin)).toBe(true);
    expect(texts.some((op) => op.text === `1/${pages.length}`)).toBe(true);
  });
});

describe('writePdf', () => {
  it('points every object in the cross-reference table at the right byte', () => {
    const jpeg = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 10, height: 14 };
    const bytes = writePdf([jpeg, jpeg], { width: 595, height: 842, title: 'Đà Lạt' });
    const text = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(9);
    offsets.forEach((offset, i) => {
      expect(text.slice(offset, offset + 8)).toContain(`${i + 1} 0 obj`);
    });
    expect(text).toContain('/Count 2');
  });
});

describe('itineraryFileName', () => {
  it('is plain ASCII', () => {
    expect(itineraryFileName(plan)).toBe('itinerary-thai-lan-malaysia-2026-12-05.pdf');
    expect(itineraryFileName({ title: 'Đà Lạt', startDate: '2026-12-05' })).toBe(
      'itinerary-da-lat-2026-12-05.pdf',
    );
    expect(itineraryFileName({ title: '방콕', startDate: '2026-12-05' })).toBe(
      'itinerary-2026-12-05.pdf',
    );
  });
});
