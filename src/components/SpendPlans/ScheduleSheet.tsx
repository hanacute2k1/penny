'use client';

import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '@/components/Base/Sheet';
import { useI18n } from '@/contexts/I18nContext';
import { formatDayHeader, itineraryByDay } from '@/lib/helper/spendPlans';
import type { PlanActivity, SpendPlan } from '@/lib/type';
import { KindBadge } from './kinds';

type Props = {
  plan: Pick<SpendPlan, 'startDate' | 'endDate' | 'activities'>;
  /** The place kept for spare time being put on a day. */
  activity: PlanActivity;
  onPick: (date: string, time?: string) => void;
  onClose: () => void;
};

/** Picks the day (and, if wanted, the time) a place kept for spare time goes on. */
export function ScheduleSheet({
  activity,
  ...props
}: Omit<Props, 'activity'> & {
  activity: PlanActivity | null;
}) {
  return activity ? <SheetBody activity={activity} {...props} /> : null;
}

function SheetBody({ plan, activity, onPick, onClose }: Props) {
  const { t, tx, locale } = useI18n();
  const sp = t.spendPlans;
  const [time, setTime] = useState('');
  const { days } = itineraryByDay(plan);
  const name = activity.title || sp.kinds[activity.kind];

  return (
    <Sheet title={sp.scheduleTitle} onClose={onClose}>
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-paper px-3 py-2.5">
        <KindBadge kind={activity.kind} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          {activity.place ? (
            <p className="truncate text-sm text-ink-muted">{activity.place}</p>
          ) : null}
        </div>
      </div>

      <label className="mb-4 block">
        <span className="field-label mb-1.5 block">{sp.scheduleTime}</span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="min-h-12 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-ink focus:ring-2 focus:ring-ink/10"
        />
      </label>

      <p className="field-label mb-1.5">{sp.scheduleDay}</p>
      <ul className="space-y-2">
        {days.map((day, index) => {
          const busy = day.stops.length;
          return (
            <li key={day.date}>
              <button
                type="button"
                onClick={() => {
                  onPick(day.date, time || undefined);
                  onClose();
                }}
                className="tap flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-surface px-3 text-left hover:bg-paper"
              >
                <span className="num grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper font-bold">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{tx(sp.dayLabel, { n: index + 1 })}</span>
                  <span className="block truncate text-sm text-ink-muted">
                    {formatDayHeader(day.date, locale)}
                    {' · '}
                    {busy ? tx(sp.activityCount, { count: busy }) : sp.scheduleDayFree}
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-ink-muted" />
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
