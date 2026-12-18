import { readSheet } from 'read-excel-file/browser';
import type { TaxCalendarEntry, TaxResponsibility } from '../types';

export interface ParsedTaxCalendarImport {
  entries: TaxCalendarEntry[];
  warnings: string[];
}

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_');
}

function normalizeDateToISO(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const text = String(raw ?? '').trim();
  if (!text) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

function detectCategory(
  impuesto: string,
  formulario: string
): TaxResponsibility {
  const combined = `${impuesto} ${formulario}`.toLowerCase();
  if (combined.includes('300') || combined.includes('iva')) return 'iva';
  if (
    combined.includes('350') ||
    combined.includes('retenc') ||
    combined.includes('retefuente')
  ) {
    return 'retencion';
  }
  if (
    combined.includes('exog') ||
    combined.includes('medios') ||
    combined.includes('prevalidador')
  ) {
    return 'exogena';
  }
  return 'renta';
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function rowsToEntries(
  rows: unknown[][],
  fallbackYear: number
): ParsedTaxCalendarImport {
  const warnings: string[] = [];
  if (rows.length < 2) {
    return {
      entries: [],
      warnings: ['El archivo debe incluir fila de encabezados y al menos una fila de datos.'],
    };
  }

  const headers = rows[0].map(normalizeHeader);
  const idxYear = headers.findIndex(
    (h) => h.includes('ano') || h.includes('year') || h === 'anio_gravable'
  );
  const idxImpuesto = headers.findIndex(
    (h) => h.includes('impuesto') || h.includes('obligacion') || h.includes('tax')
  );
  const idxForm = headers.findIndex(
    (h) => h.includes('formulario') || h.includes('form')
  );
  const idxDigitos = headers.findIndex(
    (h) => h.includes('digito') || h.includes('nit') || h.includes('digit')
  );
  const idxFecha = headers.findIndex(
    (h) => h.includes('fecha') || h.includes('vencimiento') || h.includes('date')
  );

  if (idxImpuesto === -1 || idxDigitos === -1 || idxFecha === -1) {
    return {
      entries: [],
      warnings: [
        'Encabezados requeridos: año_gravable, impuesto, formulario, digitos, fecha_vencimiento.',
      ],
    };
  }

  const entries: TaxCalendarEntry[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;

    const rawYear = idxYear >= 0 ? Number(row[idxYear]) : fallbackYear;
    const taxYear =
      Number.isFinite(rawYear) && rawYear >= 2020 && rawYear <= 2050
        ? Math.round(rawYear)
        : fallbackYear;

    const impuesto = String(row[idxImpuesto] ?? '').trim();
    const formulario =
      idxForm >= 0 ? String(row[idxForm] ?? '').trim() : 'Formulario DIAN';
    const digitos = String(row[idxDigitos] ?? '').trim();
    const fechaISO = normalizeDateToISO(row[idxFecha]);

    if (!impuesto || !digitos || !fechaISO) {
      warnings.push(`Fila ${r + 1} omitida por datos o fecha inválidos.`);
      continue;
    }

    entries.push({
      id: `cal-${taxYear}-${r}-${digitos.replace(/[^a-zA-Z0-9]/g, '')}`,
      taxYear,
      impuesto: impuesto.slice(0, 120),
      formulario: (formulario || 'Formulario DIAN').slice(0, 60),
      digitos: digitos.slice(0, 30),
      fechaVencimiento: fechaISO,
      categoria: detectCategory(impuesto, formulario),
    });
  }

  return { entries, warnings };
}

export async function parseTaxCalendarFile(
  file: File,
  fallbackYear: number
): Promise<ParsedTaxCalendarImport> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    const rows = await readSheet(file);
    return rowsToEntries(rows, fallbackYear);
  }

  const text = await file.text();
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { entries: [], warnings: ['El archivo CSV está vacío.'] };
  }

  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter =
    tabCount > commaCount && tabCount > semiCount
      ? '\t'
      : semiCount > commaCount
        ? ';'
        : ',';

  const rows = lines.map((line) => splitCsvLine(line, delimiter));
  return rowsToEntries(rows, fallbackYear);
}

export function buildTaxCalendarCsvTemplate(year: number): string {
  const rows = [
    ['año_gravable', 'impuesto', 'formulario', 'digitos', 'fecha_vencimiento'],
    [String(year), 'Renta Persona Natural', 'Declaración de Renta Persona Natural', '01-02', `${year + 1}-08-12`],
    [String(year), 'Renta Persona Natural', 'Declaración de Renta Persona Natural', '03-04', `${year + 1}-08-13`],
    [String(year), 'IVA Bimestral (Ene-Feb)', 'Formulario 300', '1', `${year}-03-11`],
    [String(year), 'Retención en la Fuente', 'Formulario 350', '1', `${year}-02-11`],
  ];
  return rows.map((r) => r.join(',')).join('\n');
}
