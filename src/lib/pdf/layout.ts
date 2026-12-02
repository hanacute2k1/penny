/** Places an itinerary document on A4 pages: which text goes where. No drawing. */
import type { ItineraryDoc } from './itineraryDoc';

/** A4 in PDF points. */
export const PAGE = { width: 595, height: 842, margin: 48 } as const;

export type TextStyle = { size: number; bold: boolean; muted: boolean };
export type TextOp = TextStyle & { kind: 'text'; x: number; y: number; text: string };
export type LineOp = { kind: 'line'; x1: number; x2: number; y: number };
export type PageOps = Array<TextOp | LineOp>;

/** Width of a text in points, with the fonts it will be drawn in. */
export type Measure = (text: string, style: TextStyle) => number;

const STYLE = {
  heading: { size: 11, bold: true, muted: true },
  title: { size: 24, bold: true, muted: false },
  factLabel: { size: 10.5, bold: false, muted: true },
  fact: { size: 10.5, bold: true, muted: false },
  section: { size: 13, bold: true, muted: false },
  left: { size: 10.5, bold: true, muted: true },
  main: { size: 11, bold: true, muted: false },
  sub: { size: 10, bold: false, muted: true },
  footer: { size: 8.5, bold: false, muted: true },
} satisfies Record<string, TextStyle>;

const LINE = 1.38;
const LEFT_COLUMN = 92;
const FOOTER_SPACE = 40;

/** User-perceived characters, so Thai vowels and emoji aren't torn apart. */
function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter !== 'function') return Array.from(text);
  return Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);
}

/** Breaks text into lines no wider than `width`: at spaces, or inside words too long for a line. */
export function wrapText(
  text: string,
  style: TextStyle,
  width: number,
  measure: Measure,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined, style) <= width) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const char of graphemes(word)) {
        if (line && measure(line + char, style) > width) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export function layoutItinerary(
  doc: ItineraryDoc,
  measure: Measure,
  pageLabel: (n: number, total: number) => string,
): PageOps[] {
  const { width, height, margin } = PAGE;
  const right = width - margin;
  const bottom = height - margin - FOOTER_SPACE;
  const pages: PageOps[] = [[]];
  let y: number = margin;

  const page = () => pages[pages.length - 1];
  /** Starts a new page when `needed` points don't fit any more. */
  const room = (needed: number) => {
    if (y + needed <= bottom || y === margin) return;
    pages.push([]);
    y = margin;
  };
  const put = (text: string, x: number, style: TextStyle, top: number) =>
    page().push({ kind: 'text', x, y: top + style.size, text, ...style });
  /** A paragraph; returns its height. */
  const block = (lines: string[], x: number, style: TextStyle, top: number) => {
    lines.forEach((line, i) => put(line, x, style, top + i * style.size * LINE));
    return lines.length * style.size * LINE;
  };
  const heightOf = (lines: string[], style: TextStyle) => lines.length * style.size * LINE;

  y += block([doc.heading.toUpperCase()], margin, STYLE.heading, y) + 4;
  y += block(wrapText(doc.title, STYLE.title, right - margin, measure), margin, STYLE.title, y) + 8;
  for (const fact of doc.facts) {
    const lines = wrapText(fact.value, STYLE.fact, right - margin - LEFT_COLUMN, measure);
    put(fact.label, margin, STYLE.factLabel, y);
    y += Math.max(block(lines, margin + LEFT_COLUMN, STYLE.fact, y), STYLE.fact.size * LINE) + 2;
  }

  for (const section of doc.sections) {
    const rows = section.rows.map((row) => {
      const textWidth = right - margin - LEFT_COLUMN;
      const left = wrapText(row.left, STYLE.left, LEFT_COLUMN - 10, measure);
      const main = wrapText(row.main, STYLE.main, textWidth, measure);
      const sub = row.sub.flatMap((text) => wrapText(text, STYLE.sub, textWidth, measure));
      const tall = Math.max(
        heightOf(left, STYLE.left),
        heightOf(main, STYLE.main) + heightOf(sub, STYLE.sub),
      );
      return { left, main, sub, height: tall + 8 };
    });
    const title = wrapText(section.title, STYLE.section, right - margin, measure);
    const titleHeight = heightOf(title, STYLE.section) + 10;

    // A section title never stays alone at the bottom of a page.
    room(18 + titleHeight + (rows[0]?.height ?? STYLE.sub.size * LINE));
    if (y > margin) y += 18;
    block(title, margin, STYLE.section, y);
    page().push({ kind: 'line', x1: margin, x2: right, y: y + titleHeight - 5 });
    y += titleHeight;

    if (section.empty) y += block([section.empty], margin, STYLE.sub, y);
    for (const row of rows) {
      room(row.height);
      block(row.left, margin, STYLE.left, y);
      const mainHeight = block(row.main, margin + LEFT_COLUMN, STYLE.main, y);
      block(row.sub, margin + LEFT_COLUMN, STYLE.sub, y + mainHeight);
      y += row.height;
    }
  }

  pages.forEach((ops, index) => {
    const label = pageLabel(index + 1, pages.length);
    const labelWidth = measure(label, STYLE.footer);
    const lines = wrapText(doc.footer, STYLE.footer, right - margin - labelWidth - 20, measure);
    const top = height - margin - heightOf(lines, STYLE.footer);
    ops.push({ kind: 'line', x1: margin, x2: right, y: top - 8 });
    lines.forEach((line, i) =>
      ops.push({
        kind: 'text',
        x: margin,
        y: top + STYLE.footer.size + i * STYLE.footer.size * LINE,
        text: line,
        ...STYLE.footer,
      }),
    );
    ops.push({
      kind: 'text',
      x: right - labelWidth,
      y: top + STYLE.footer.size,
      text: label,
      ...STYLE.footer,
    });
  });
  return pages;
}
