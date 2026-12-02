'use client';

import { Download, Send } from 'lucide-react';
import { useState } from 'react';
import { Segmented } from '@/components/Base/Segmented';
import { Sheet } from '@/components/Base/Sheet';
import { Switch } from '@/components/Base/Switch';
import { useI18n } from '@/contexts/I18nContext';
import { todayIso } from '@/lib/helper/date';
import { dictionaries, interpolate, type Locale } from '@/lib/i18n';
import { buildItineraryDoc, itineraryFileName } from '@/lib/pdf/itineraryDoc';
import { renderItineraryPdf } from '@/lib/pdf/render';
import type { SpendPlan } from '@/lib/type';

type Props = { plan: SpendPlan; onClose: () => void };

/** The itinerary as a PDF to show at the border: language, names, then save or send it. */
export function ExportSheet({ open, ...props }: Props & { open: boolean }) {
  return open ? <SheetBody {...props} /> : null;
}

/** Phones can hand the file to Files, mail or a chat app. */
function canShareFiles(): boolean {
  try {
    const probe = new File([''], 'itinerary.pdf', { type: 'application/pdf' });
    return Boolean(navigator.canShare?.({ files: [probe] }));
  } catch {
    return false;
  }
}

function SheetBody({ plan, onClose }: Props) {
  const { t } = useI18n();
  const pdf = t.itineraryPdf;
  // Border officers read English.
  const [language, setLanguage] = useState<Locale>('en');
  const [travellers, setTravellers] = useState('');
  const [notes, setNotes] = useState(false);
  const [failed, setFailed] = useState(false);
  const [canSend] = useState(canShareFiles);

  function makeFile(): File | null {
    setFailed(false);
    try {
      const labels = dictionaries[language];
      const doc = buildItineraryDoc(plan, {
        t: labels,
        locale: language,
        travellers,
        notes,
        today: todayIso(),
      });
      const bytes = renderItineraryPdf(doc, (n, total) =>
        interpolate(labels.itineraryPdf.page, { n, total }),
      );
      return new File([bytes], itineraryFileName(plan), { type: 'application/pdf' });
    } catch {
      setFailed(true);
      return null;
    }
  }

  function download() {
    const file = makeFile();
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    // Some browsers read the file a moment after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function send() {
    const file = makeFile();
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share menu isn't a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
    }
  }

  return (
    <Sheet title={pdf.open} onClose={onClose}>
      <p className="-mt-2 mb-4 text-[0.9375rem] text-ink-soft">{pdf.intro}</p>

      <div className="mb-4">
        <p className="field-label mb-1.5">{pdf.language}</p>
        <Segmented
          value={language}
          onChange={setLanguage}
          ariaLabel={pdf.language}
          options={[
            { value: 'en', label: t.languages.en },
            { value: 'vi', label: t.languages.vi },
            { value: 'ko', label: t.languages.ko },
          ]}
        />
      </div>

      <label className="mb-4 block">
        <span className="field-label mb-1.5 block">{pdf.travellersField}</span>
        <input
          value={travellers}
          onChange={(e) => setTravellers(e.target.value)}
          placeholder="NGUYEN VAN A"
          maxLength={300}
          autoComplete="name"
          className="min-h-12 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none placeholder:text-ink-muted focus:border-ink focus:ring-2 focus:ring-ink/10"
        />
        <span className="mt-1.5 block px-2 text-[0.8125rem] text-ink-muted">
          {pdf.travellersHint}
        </span>
      </label>

      <button
        type="button"
        role="switch"
        aria-checked={notes}
        onClick={() => setNotes((on) => !on)}
        className="tap mb-5 flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-paper px-4 text-left font-medium"
      >
        {pdf.withNotes}
        <Switch on={notes} />
      </button>

      {failed ? (
        <p role="alert" className="mb-3 text-sm text-coral">
          {pdf.failed}
        </p>
      ) : null}

      <button
        type="button"
        onClick={download}
        className="btn-primary tap flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold"
      >
        <Download size={19} aria-hidden="true" />
        {pdf.download}
      </button>
      {canSend ? (
        <button
          type="button"
          onClick={send}
          className="btn-secondary tap mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl font-semibold"
        >
          <Send size={18} aria-hidden="true" />
          {pdf.send}
        </button>
      ) : null}
      <p className="mt-4 text-[0.8125rem] text-ink-muted">{pdf.disclaimer}</p>
    </Sheet>
  );
}
