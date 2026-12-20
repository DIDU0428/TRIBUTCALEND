import React from 'react';

interface DiduMarkdownProps {
  text: string;
  className?: string;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  // Resaltar etiquetas de resultado y **negritas** de forma segura (sin HTML crudo)
  const parts = line.split(/(\*\*[^*]+\*\*|PENDIENTE DE VERIFICACIÓN|NO OBLIGADO A DECLARAR|OBLIGADO A DECLARAR|NO OBLIGADO|OBLIGADO)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#2E1065]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part === 'OBLIGADO A DECLARAR' || part === 'OBLIGADO') {
      return (
        <span
          key={key}
          className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-300"
        >
          {part}
        </span>
      );
    }
    if (part === 'NO OBLIGADO A DECLARAR' || part === 'NO OBLIGADO') {
      return (
        <span
          key={key}
          className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-300"
        >
          {part}
        </span>
      );
    }
    if (part === 'PENDIENTE DE VERIFICACIÓN') {
      return (
        <span
          key={key}
          className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800 border border-violet-300"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function isTableDivider(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export function DiduMarkdown({ text, className = '' }: DiduMarkdownProps) {
    const normalized = (text || '')
    .replace(/\r\n/g, '\n')
    // Separar títulos inline (### ...)
    .replace(/\s*(#{1,3})\s+/g, '\n\n$1 ')
    // Separar cabecera de tabla cuando viene pegada al texto anterior
    .replace(/:\s*\|/g, ':\n|')
    // Separar filas consecutivas de tabla pegadas como "| | "
    .replace(/\|\s*\|\s*/g, '|\n| ')
    // Separar texto que sigue justo después de la última celda de tabla
    .replace(/\|\s*(Estado:|Por favor|Recomendaci|Fundamento:|Mi recomendaci|Si cumples|Si no superaste)/gi, '|\n\n$1')
    // Separar viñetas inline (": - ", ". - ", "? - ")
    .replace(/([:.?!])\s+-\s+/g, '$1\n- ')
    // Separar "Por favor confírmame:" y "Estado:" en líneas limpias
    .replace(/\.\s+(Por favor conf|Para darte|Mi recomendaci|Recomendaci|Fundamento:)/gi, '.\n\n$1');
  const rawLines = normalized.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Tabla Markdown
    if (line.includes('|') && i + 1 < rawLines.length && isTableDivider(rawLines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < rawLines.length && rawLines[i].trim().includes('|')) {
        rows.push(splitTableRow(rawLines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-xl border border-violet-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gradient-to-r from-[#2E1065] to-[#5B21B6] text-white">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-violet-50/60'}>
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 border-t border-violet-100 text-slate-700">
                      {renderInline(cell, `t-${i}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Títulos (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const titleText = headingMatch[2];
      blocks.push(
        <div
          key={`h-${i}`}
          className={
            level === 1
              ? 'mt-2 mb-1 text-sm font-bold text-[#2E1065]'
              : 'mt-2.5 mb-1 text-xs font-bold uppercase tracking-wide text-[#5B21B6]'
          }
        >
          {renderInline(titleText, `h-${i}`)}
        </div>
      );
      i++;
      continue;
    }

    // Lista con viñetas (- o *)
    if (/^[-•*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < rawLines.length && /^[-•*]\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^[-•*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1 pl-4 list-disc marker:text-[#6D28D9]">
          {items.map((item, idx) => (
            <li key={idx} className="text-[13px] leading-relaxed text-slate-700 text-justify">
              {renderInline(item, `ul-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Lista numerada (1. )
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < rawLines.length && /^\d+\.\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 space-y-1 pl-4 list-decimal marker:font-semibold marker:text-[#5B21B6]">
          {items.map((item, idx) => (
            <li key={idx} className="text-[13px] leading-relaxed text-slate-700 text-justify">
              {renderInline(item, `ol-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Párrafo normal
    blocks.push(
      <p key={`p-${i}`} className="text-[13px] leading-relaxed text-slate-700 text-justify">
        {renderInline(line, `p-${i}`)}
      </p>
    );
    i++;
  }

  return <div className={`space-y-1.5 ${className}`}>{blocks}</div>;
}
