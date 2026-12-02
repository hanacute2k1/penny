/**
 * A trip's itinerary as a plain document (headings and rows), ready to be laid
 * out on pages. Labels are in the chosen language; what the user typed stays as is.
 */
import {
  formatDayHeader,
  formatPlanDates,
  isJourney,
  isOvernightJourney,
  itineraryByDay,
  planDays,
  type ItineraryStop,
} from '@/lib/helper/spendPlans';
import { interpolate, type Dictionary, type Locale } from '@/lib/i18n';
import type { PlanActivity, SpendPlan } from '@/lib/type';

export type DocRow = { left: string; main: string; sub: string[] };
export type DocSection = { title: string; rows: DocRow[]; empty?: string };
export type ItineraryDoc = {
  heading: string;
  title: string;
  facts: Array<{ label: string; value: string }>;
  sections: DocSection[];
  /** Says what the document is: the traveller's own plan, not a booking. */
  footer: string;
};

export type ItineraryPlan = Pick<
  SpendPlan,
  'title' | 'startDate' | 'endDate' | 'people' | 'activities'
>;

type Options = {
  t: Dictionary;
  locale: Locale;
  /** Names as in the passport; empty leaves the line out. */
  travellers: string;
  notes: boolean;
  /** Day the document is made ("YYYY-MM-DD"). */
  today: string;
};

export function buildItineraryDoc(plan: ItineraryPlan, options: Options): ItineraryDoc {
  const { t, locale, notes } = options;
  const sp = t.spendPlans;
  const pdf = t.itineraryPdf;
  // Always with the year, unlike the labels in the app.
  const fullDate = (date: string) => formatPlanDates({ startDate: date }, locale);
  const nameOf = (a: PlanActivity) => a.title || sp.kinds[a.kind];
  const at = (date: string, time?: string) => [fullDate(date), time].filter(Boolean).join(' ');

  const dates = planDays(plan);
  const { days } = itineraryByDay(plan);
  const starts = days
    .flatMap((day) => day.stops)
    .filter((stop) => stop.role !== 'checkOut' && stop.role !== 'arrive')
    .map((stop) => stop.activity);

  const sections: DocSection[] = [];

  const journeys = starts.filter(isJourney);
  if (journeys.length) {
    sections.push({
      title: pdf.transport,
      rows: journeys.map((a) => ({
        left: fullDate(a.date),
        main: nameOf(a),
        sub: [
          route(a),
          [
            a.time ? `${sp.depart} ${a.time}` : '',
            a.endTime
              ? `${sp.arrive} ${isOvernightJourney(a) ? at(a.endDate as string, a.endTime) : a.endTime}`
              : '',
          ]
            .filter(Boolean)
            .join(' · '),
        ].filter(Boolean),
      })),
    });
  }

  const stays = starts.filter((a) => a.kind === 'stay');
  if (stays.length) {
    sections.push({
      title: pdf.stays,
      rows: stays.map((a) => ({
        left: fullDate(a.date),
        main: nameOf(a),
        sub: [
          a.place ?? '',
          [
            `${sp.checkIn} ${at(a.date, a.time)}`,
            a.endDate ? `${sp.checkOut} ${at(a.endDate, a.endTime)}` : '',
          ]
            .filter(Boolean)
            .join(' – '),
        ].filter(Boolean),
      })),
    });
  }

  const dayRow = (stop: ItineraryStop): DocRow => {
    const a = stop.activity;
    const label =
      stop.role === 'checkIn'
        ? sp.checkIn
        : stop.role === 'checkOut'
          ? sp.checkOut
          : stop.role === 'arrive'
            ? sp.arrive
            : '';
    const secondHalf = stop.role === 'checkOut' || stop.role === 'arrive';
    const where = stop.role === 'depart' ? route(a) : (a.place ?? '');
    return {
      left: stop.time ?? '',
      main: label ? `${label}: ${nameOf(a)}` : nameOf(a),
      sub: [where, notes && !secondHalf ? (a.note ?? '') : ''].filter(Boolean),
    };
  };

  days.forEach((day, index) => {
    const rows = day.stops.map(dayRow);
    if (day.sleepAt) {
      rows.push({
        left: '',
        main: interpolate(sp.sleepAt, { name: nameOf(day.sleepAt) }),
        sub: [],
      });
    }
    sections.push({
      title: `${interpolate(sp.dayLabel, { n: index + 1 })} · ${formatDayHeader(day.date, locale)}`,
      rows,
      empty: rows.length ? undefined : pdf.freeDay,
    });
  });

  const first = dates[0];
  const last = dates[dates.length - 1];
  const travellers = options.travellers.trim();
  return {
    heading: pdf.heading,
    title: plan.title,
    facts: [
      ...(travellers ? [{ label: pdf.travellers, value: travellers }] : []),
      {
        label: pdf.dates,
        value: first === last ? fullDate(first) : `${fullDate(first)} – ${fullDate(last)}`,
      },
      { label: pdf.length, value: interpolate(sp.dayCount, { count: dates.length }) },
      { label: pdf.people, value: String(plan.people) },
    ],
    sections,
    footer: interpolate(pdf.footer, { date: fullDate(options.today) }),
  };
}

/** "Noi Bai Airport → Suvarnabhumi Airport" */
function route(a: PlanActivity): string {
  return [a.from, a.place].filter(Boolean).join(' → ');
}

/** "Thái Lan & Malaysia" → "itinerary-thai-lan-malaysia-2026-12-05.pdf" */
export function itineraryFileName(plan: Pick<SpendPlan, 'title' | 'startDate'>): string {
  const slug = plan.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ['itinerary', slug, plan.startDate].filter(Boolean).join('-') + '.pdf';
}
