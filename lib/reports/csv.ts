/**
 * CSV that Excel (Brazilian settings) opens as columns: `;` between fields
 * and a UTF-8 BOM so "ç" and "ã" read right.
 */

function cell(value: string | number): string {
  // A text starting like a formula would run when the file is opened.
  const text = typeof value === "string" && /^[=+\-@\t]/.test(value) ? `'${value}` : String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvLine(values: (string | number)[]): string {
  return values.map(cell).join(";");
}

export function csvResponse(rows: string[], filename: string): Response {
  return new Response(`﻿${rows.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
