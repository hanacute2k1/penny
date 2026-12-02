/**
 * Draws the itinerary's pages in the browser and returns the PDF file. Pages are
 * drawn with the device's own fonts, so Vietnamese, Korean, Thai… all show
 * without shipping fonts, and it works offline. Synchronous on purpose: sharing
 * a file must happen right inside the tap.
 */
import type { ItineraryDoc } from './itineraryDoc';
import { PAGE, layoutItinerary, type TextStyle } from './layout';
import { writePdf, type JpegPage } from './writer';

/** Pixels per point: about 200 dpi, sharp enough to print. */
const SCALE = 2.8;
const FONT = '-apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif';
/** Paper and ink, the same in light and dark theme. */
const PAPER = 'white';
const INK = 'black';
const MUTED = 'dimgray';
const RULE = 'lightgray';

const fontOf = (style: TextStyle) => `${style.bold ? 600 : 400} ${style.size}px ${FONT}`;

export function renderItineraryPdf(
  doc: ItineraryDoc,
  pageLabel: (n: number, total: number) => string,
): Uint8Array<ArrayBuffer> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE.width * SCALE);
  canvas.height = Math.round(PAGE.height * SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.scale(SCALE, SCALE);

  const measure = (text: string, style: TextStyle) => {
    ctx.font = fontOf(style);
    return ctx.measureText(text).width;
  };

  const pages = layoutItinerary(doc, measure, pageLabel).map((ops): JpegPage => {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, PAGE.width, PAGE.height);
    for (const op of ops) {
      if (op.kind === 'line') {
        ctx.fillStyle = RULE;
        ctx.fillRect(op.x1, op.y, op.x2 - op.x1, 0.75);
      } else {
        ctx.font = fontOf(op);
        ctx.fillStyle = op.muted ? MUTED : INK;
        ctx.fillText(op.text, op.x, op.y);
      }
    }
    const base64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    return { bytes, width: canvas.width, height: canvas.height };
  });

  return writePdf(pages, { width: PAGE.width, height: PAGE.height, title: doc.title });
}
