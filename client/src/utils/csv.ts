/**
 * A leading =, +, - or @ makes a spreadsheet treat the value as a formula, so a
 * customer named `=cmd|...` becomes executable on open. Prefixing with a single
 * quote keeps the text intact and inert.
 */
const neutraliseFormula = (value: string): string => (/^[=+\-@]/.test(value) ? `'${value}` : value);

/** Quotes only when it has to, and doubles any quote already inside. */
export const escapeCsvCell = (value: unknown): string => {
    if (value === null || value === undefined) {
        return '';
    }

    const text = neutraliseFormula(String(value));

    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (headers: string[], rows: unknown[][]): string => [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

export const downloadCsv = (filename: string, csv: string): void => {
    // The BOM is what makes Excel read it as UTF-8 rather than the local
    // codepage, which otherwise mangles anything non-ASCII.
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};
