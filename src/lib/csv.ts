/**
 * CSV for a spreadsheet, safe to open in one.
 *
 * A cell that begins with `=`, `+`, `-` or `@` is a formula to Excel, Sheets and
 * LibreOffice, and a subscriber chooses their own email address: `=HYPERLINK(...)`
 * in the list would run on the machine of whoever opens the export. Those cells
 * are prefixed with an apostrophe, which every one of them reads as "this is
 * text". Tab and carriage return are included in the set because a few
 * spreadsheet versions treat a leading one as the start of a formula too.
 *
 * Fields are always quoted and embedded quotes doubled (RFC 4180), and lines end
 * in CRLF.
 */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
