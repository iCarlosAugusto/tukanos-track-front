import { saveAs } from 'file-saver';
import { fromCents } from './money';

// Tukanos: CSV made for Excel in Portuguese, which splits cells on ';', takes ',' for decimals and
// needs the byte order mark to read the file as UTF-8.

// A cell that starts like a formula would run as one when the file is opened, so it is kept as
// text. Numbers keep their sign.
const escapeCell = (value) => {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?[\d.,]+$/.test(text)) {
    text = `'${text}`;
  }
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const csvLine = (cells) => cells.map(escapeCell).join(';');

// Money in cents as a plain decimal number, without currency or thousands separator, so that the
// spreadsheet reads it as a number.
export const csvMoney = (cents) =>
  fromCents(cents).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  });

// Sections one below the other in one file, with a blank line between them. Each has an optional
// title line, an optional header line (columns) and its rows, each row an array of cells.
const exportCsv = (fileName, sections) => {
  const text = sections
    .map(({ title, columns, rows }) =>
      [title && csvLine([title]), columns && csvLine(columns), ...rows.map(csvLine)]
        .filter(Boolean)
        .join('\r\n'),
    )
    .join('\r\n\r\n');
  const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
  saveAs(new Blob([bom, `${text}\r\n`], { type: 'text/csv;charset=utf-8' }), fileName);
};

export default exportCsv;
