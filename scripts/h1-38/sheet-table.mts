/**
 * H1.40 — the callout table every sheet carries.
 *
 * A drawing sheet with leaders and no table is a puzzle. This prints the table
 * from the sheet's own model, so the rows are the callouts and the callouts are
 * the rows: there is no second list to keep in step. The renderer asserts that
 * each drawn leader names a row here before it writes the file.
 */

import type { DrawingSheet } from "../../src/core/projects/flagship/DrawingChecks";

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function calloutTable(
  sheet: DrawingSheet,
  options: { x: number; y: number; width: number; rowH?: number; columns?: number; ink?: string; dim?: string; accent?: string; limit?: number },
): string {
  const ink = options.ink ?? "#e8e4dc";
  const dim = options.dim ?? "rgba(232,228,220,0.45)";
  const accent = options.accent ?? "#7dd3fc";
  const rowH = options.rowH ?? 22;
  const columns = options.columns ?? 1;
  const rows = options.limit ? sheet.callouts.slice(0, options.limit) : sheet.callouts;
  const perColumn = Math.ceil(rows.length / columns);
  /* Clip the note to the column so two columns cannot write over each other. */
  const maxChars = Math.max(14, Math.floor((options.width / columns - 58) / 5.2));
  const clip = (text: string) => (text.length <= maxChars ? text : `${text.slice(0, maxChars - 1)}…`);
  const out: string[] = [];
  out.push(`<text x="${options.x}" y="${options.y}" fill="${dim}" font-family="ui-monospace, monospace" font-size="10" letter-spacing="1.1">CALLOUTS — ${rows.length} ROWS, EACH DRAWN ON THIS SHEET</text>`);
  for (let index = 0; index < rows.length; index += 1) {
    const column = Math.floor(index / perColumn);
    const row = index % perColumn;
    const x = options.x + column * (options.width / columns);
    const y = options.y + 20 + row * rowH;
    out.push(
      `<text x="${x}" y="${y}" fill="${accent}" font-family="ui-monospace, monospace" font-size="10">${esc(rows[index].ref)}</text>`,
      `<text x="${x + 46}" y="${y}" fill="${ink}" font-family="ui-sans-serif, system-ui" font-size="10.5">${esc(clip(rows[index].note))}</text>`,
    );
  }
  return out.join("\n  ");
}

/** Height the table needs, so a frame can be sized before it is drawn. */
export function calloutTableHeight(sheet: DrawingSheet, rowH = 22, columns = 1): number {
  return 20 + Math.ceil(sheet.callouts.length / columns) * rowH;
}

export { esc };
