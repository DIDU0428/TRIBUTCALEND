import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

interface ExogenaDiagnosticCardProps {
  isPremium?: boolean;
  userName?: string;
  onPayWompi?: (amountCop: number, description: string, taxYear: number) => void;
  onPayGooglePlay?: (productId: string, amountCop: number, taxYear: number) => void;
  allowAdminUnlock?: boolean;
}

interface YearMeta {
  uvt: number;
  exogenaAvailable: boolean;
  patrimonioUvt: number;
  ingresosUvt: number;
  consumosUvt: number;
  comprasUvt: number;
  consignacionesUvt: number;
}

const YEARS_META: Record<number, YearMeta> = {
  2024: { uvt: 47065, exogenaAvailable: true, patrimonioUvt: 4500, ingresosUvt: 1400, consumosUvt: 1400, comprasUvt: 1400, consignacionesUvt: 1400 },
  2025: { uvt: 49799, exogenaAvailable: true, patrimonioUvt: 4500, ingresosUvt: 1400, consumosUvt: 1400, comprasUvt: 1400, consignacionesUvt: 1400 },
  2026: { uvt: 52374, exogenaAvailable: false, patrimonioUvt: 4500, ingresosUvt: 1400, consumosUvt: 1400, comprasUvt: 1400, consignacionesUvt: 1400 },
};

interface YearFolders {
  rutFile: string;
  declFile: string;
  exogenaFile: string;
  exogenaRows: number;
}

function formatCOP(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

export function ExogenaDiagnosticCard({
  isPremium = false,
  userName = '',
  onPayWompi,
  onPayGooglePlay,
  allowAdminUnlock = false,
}: ExogenaDiagnosticCardProps) {
  const isAndroid = Capacitor.getPlatform() === 'android';
  const priceCop = isPremium ? 5000 : 10000;
  const playProductId = isPremium ? 'exogena_diag_premium_5k' : 'exogena_diag_free_10k';

  const [taxYear, setTaxYear] = useState<number>(2025);
  const [foldersByYear, setFoldersByYear] = useState<Record<number, YearFolders>>({});
  const [unlockedYears, setUnlockedYears] = useState<Record<number, boolean>>({});

  const [patrimonio, setPatrimonio] = useState<number>(0);
  const [ingresos, setIngresos] = useState<number>(0);
  const [consumosTc, setConsumosTc] = useState<number>(0);
  const [comprasTotales, setComprasTotales] = useState<number>(0);
  const [consignaciones, setConsignaciones] = useState<number>(0);
  const [saldoFavorAnterior, setSaldoFavorAnterior] = useState<number>(0);
  const [showDianModal, setShowDianModal] = useState<boolean>(false);

  const loadScenario = (kind: 'obligado' | 'no_obligado' | 'saldo_favor') => {
    setTaxYear(2025);
    setUnlockedYears((p) => ({ ...p, 2025: true }));
    if (kind === 'obligado') {
      setPatrimonio(180000000);
      setIngresos(84000000);
      setConsumosTc(22000000);
      setComprasTotales(35000000);
      setConsignaciones(92000000);
      setSaldoFavorAnterior(0);
    } else if (kind === 'no_obligado') {
      setPatrimonio(60000000);
      setIngresos(42000000);
      setConsumosTc(8000000);
      setComprasTotales(15000000);
      setConsignaciones(40000000);
      setSaldoFavorAnterior(0);
    } else {
      setPatrimonio(55000000);
      setIngresos(48000000);
      setConsumosTc(10000000);
      setComprasTotales(14000000);
      setConsignaciones(46000000);
      setSaldoFavorAnterior(1850000);
    }
  };

  const meta = YEARS_META[taxYear];
  const curFolders: YearFolders = foldersByYear[taxYear] || {
    rutFile: '',
    declFile: '',
    exogenaFile: '',
    exogenaRows: 0,
  };
  const isUnlocked = Boolean(unlockedYears[taxYear]);

  const updateFolder = async (
    kind: 'rut' | 'decl' | 'exogena',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let rows = 0;
    if (kind === 'exogena') {
      try {
        const text = await file.text();
        rows = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 1);
      } catch {
        rows = 0;
      }
    }
    setFoldersByYear((prev) => {
      const base = prev[taxYear] || { rutFile: '', declFile: '', exogenaFile: '', exogenaRows: 0 };
      if (kind === 'rut') return { ...prev, [taxYear]: { ...base, rutFile: file.name } };
      if (kind === 'decl') return { ...prev, [taxYear]: { ...base, declFile: file.name } };
      return { ...prev, [taxYear]: { ...base, exogenaFile: file.name, exogenaRows: rows } };
    });
  };

  const evalResult = useMemo(() => {
    const checks = [
      { key: 'Patrimonio bruto', val: patrimonio, limitUvt: meta.patrimonioUvt, limitCop: meta.patrimonioUvt * meta.uvt },
      { key: 'Ingresos brutos', val: ingresos, limitUvt: meta.ingresosUvt, limitCop: meta.ingresosUvt * meta.uvt },
      { key: 'Consumos tarjeta de crédito', val: consumosTc, limitUvt: meta.consumosUvt, limitCop: meta.consumosUvt * meta.uvt },
      { key: 'Compras y consumos totales', val: comprasTotales, limitUvt: meta.comprasUvt, limitCop: meta.comprasUvt * meta.uvt },
      { key: 'Consignaciones / depósitos', val: consignaciones, limitUvt: meta.consignacionesUvt, limitCop: meta.consignacionesUvt * meta.uvt },
    ].map((c) => ({ ...c, exceeded: c.val > c.limitCop }));

    const exceededCount = checks.filter((c) => c.exceeded).length;
    const hasSaldoFavor = saldoFavorAnterior > 0;
    return {
      checks,
      exceededCount,
      mustDeclare: exceededCount > 0,
      hasSaldoFavor,
      recommendFiling: exceededCount > 0 || hasSaldoFavor,
    };
  }, [meta, patrimonio, ingresos, consumosTc, comprasTotales, consignaciones, saldoFavorAnterior]);

  const handlePayClick = () => {
    if (!meta.exogenaAvailable) return;
    const desc = `Diagnóstico Exógena DIAN AG ${taxYear} (${isPremium ? 'Premium $5.000' : 'Estándar $10.000'})`;
    if (isAndroid) {
      if (onPayGooglePlay) onPayGooglePlay(playProductId, priceCop, taxYear);
      else alert(`Pago en Android vía Google Play Billing (${playProductId}) por ${formatCOP(priceCop)} para AG ${taxYear}.`);
    } else {
      if (onPayWompi) onPayWompi(priceCop, desc, taxYear);
      else alert(`Pago en Web vía Wompi por ${formatCOP(priceCop)} para AG ${taxYear}. Conecta WOMPI_PUBLIC_KEY y WOMPI_INTEGRITY_SECRET.`);
    }
  };

  const handlePrintReport = () => {
    const win = window.open('', '_blank', 'width=920,height=720');
    if (!win) return;
    const rows = evalResult.checks
      .map(
        (c) => `<tr>
          <td><strong>${c.key}</strong></td>
          <td>${formatCOP(c.val)}</td>
          <td>${c.limitUvt.toLocaleString('es-CO')} UVT (${formatCOP(c.limitCop)})</td>
          <td style="font-weight:800;color:${c.exceeded ? '#B91C1C' : '#047857'};">${c.exceeded ? 'SUPERA TOPE' : 'NO SUPERA'}</td>
        </tr>`
      )
      .join('');

    const saldoNote = evalResult.hasSaldoFavor
      ? `<div style="background:#EEF2FF;border:1px solid #C7D2FE;color:#312E81;padding:12px 14px;border-radius:10px;margin:14px 0;font-size:12px;">
          <strong>Sugerencia por Saldo a Favor (${formatCOP(saldoFavorAnterior)}):</strong> aunque no superes topes, te recomendamos <strong>presentar la declaración</strong> para imputar ese saldo a favor o solicitar su devolución ante la DIAN.
        </div>`
      : '';

    win.document.write(`
      <!doctype html><html lang="es"><head><meta charset="utf-8" />
      <title>Diagnóstico Exógena AG ${taxYear} — TRIBUTCALEND</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;margin:32px;color:#0F172A;}
        .head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #4C1D95;padding-bottom:14px;margin-bottom:20px;}
        .brand{font-size:26px;font-weight:900;color:#2E1065;letter-spacing:0.06em;}
        .banner{padding:14px 18px;border-radius:12px;margin-bottom:16px;font-weight:800;font-size:15px;
          background:${evalResult.mustDeclare ? '#FEF2F2' : '#ECFDF5'};color:${evalResult.mustDeclare ? '#991B1B' : '#065F46'};
          border:1px solid ${evalResult.mustDeclare ? '#FECACA' : '#A7F3D0'};}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th{background:#2E1065;color:#fff;text-align:left;padding:9px 8px;}
        td{border-bottom:1px solid #E2E8F0;padding:8px;}
      </style></head><body>
      <div class="head">
        <div>
          <div class="brand">TRIBUTCALEND</div>
          <div style="font-size:12px;color:#6D28D9;font-weight:700;">Diagnóstico Inteligente de Exógena · AG ${taxYear}</div>
          <div style="font-size:12px;margin-top:4px;"><strong>Contribuyente:</strong> ${userName || 'No especificado'} · UVT ${formatCOP(meta.uvt)}</div>
        </div>
        <svg width="102" height="102" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#4C1D95" stroke-width="4" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
          <text x="60" y="50" text-anchor="middle" font-size="9" font-weight="900" fill="#2E1065">DIAGNÓSTICO</text>
          <text x="60" y="66" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
          <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">AG ${taxYear}</text>
        </svg>
      </div>
      <div class="banner">
        ${evalResult.mustDeclare
          ? `RESULTADO AG ${taxYear}: SÍ ESTÁS OBLIGADO A DECLARAR RENTA (superas ${evalResult.exceededCount} tope${evalResult.exceededCount > 1 ? 's' : ''}).`
          : `RESULTADO AG ${taxYear}: CON LOS DATOS REPORTADOS, NO SUPERAS TOPES PARA DECLARAR RENTA.`}
      </div>
      ${saldoNote}
      <table>
        <thead><tr><th>Concepto evaluado</th><th>Tu valor</th><th>Tope legal AG ${taxYear}</th><th>Estado</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="font-size:11px;color:#64748B;margin-top:18px;">Soportes en carpetas AG ${taxYear}: RUT (${curFolders.rutFile || 'pendiente'}) · Declaración (${curFolders.declFile || 'pendiente'}) · Exógena (${curFolders.exogenaFile || 'pendiente'}).</p>
      <script>window.onload=function(){window.print();};</script></body></html>
    `);
    win.document.close();
  };

  return (
    <div className="tc-star-glow">
      <section className="rounded-[22px] bg-white overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/60 px-3 py-1 text-[11px] font-black text-[#FDE68A] mb-2">
              <Sparkles className="w-3.5 h-3.5" /> PRODUCTO ESTRELLA · Consulta por año gravable
            </div>
            <h2 className="text-lg sm:text-2xl font-black">
              Diagnóstico Inteligente de Exógena DIAN
            </h2>
            <p className="text-xs text-violet-100 mt-1 max-w-2xl">
              Organiza tus 3 carpetas por año (<strong>RUT</strong>, <strong>Mis Declaraciones</strong> y <strong>Exógena</strong>), compara contra los topes oficiales y detecta si tienes <strong>saldo a favor</strong> para aprovecharlo ante la DIAN.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/25 px-4 py-2.5 text-right shrink-0">
            <div className="text-[10px] uppercase font-bold text-[#FDE68A]">
              {isPremium ? 'Tu tarifa Premium por año' : 'Tarifa estándar por año'}
            </div>
            <div className="text-2xl font-black">{formatCOP(priceCop)}</div>
            <div className="text-[10px] text-violet-200">
              {isPremium ? '50% OFF por ser Premium' : 'Premium paga solo $5.000'}
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Selector de año + enlace seguro DIAN */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[2026, 2025, 2024].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setTaxYear(yr)}
                  className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                    taxYear === yr
                      ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#7C3AED]'
                  }`}
                >
                  AG {yr} {YEARS_META[yr].exogenaAvailable ? '· Disponible' : '· Sin exógena aún'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowDianModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 hover:bg-violet-100 text-[#4C1D95] px-3.5 py-2 text-xs font-bold transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Conectar DIAN (asistido en la app)
            </button>
          </div>

          {/* Aviso cuando DIAN aun no ha publicado exogena (ej. AG 2026) */}
          {!meta.exogenaAvailable && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-black text-amber-900">
                    La DIAN aún no ha subido la información exógena del AG {taxYear}
                  </div>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Aunque los topes del AG {taxYear} (UVT {formatCOP(meta.uvt)}) ya están vigentes, no es posible validar este año todavía. Te sugerimos realizar la validación del <strong>AG 2025</strong>, cuya exógena ya está disponible.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTaxYear(2025)}
                className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 text-xs font-black cursor-pointer"
              >
                Ir a validar AG 2025
              </button>
            </div>
          )}

          {/* Barra de pruebas rapidas AG 2025 */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold text-slate-600 mr-1">Pruebas rápidas AG 2025:</span>
            <button type="button" onClick={() => loadScenario('obligado')} className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-bold cursor-pointer">
              Obligado
            </button>
            <button type="button" onClick={() => loadScenario('no_obligado')} className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[11px] font-bold cursor-pointer">
              No obligado
            </button>
            <button type="button" onClick={() => loadScenario('saldo_favor')} className="px-2.5 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[11px] font-bold cursor-pointer">
              Con saldo a favor
            </button>
          </div>

          {showDianModal && (
            <div className="rounded-2xl border-2 border-[#4C1D95] bg-[#F5F3FF] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-[#2E1065]">
                  Conexión asistida DIAN (sin salir del flujo de TributCalend)
                </h4>
                <button type="button" onClick={() => setShowDianModal(false)} className="text-xs font-bold text-[#4C1D95] hover:underline cursor-pointer">
                  Cerrar
                </button>
              </div>
              <ol className="text-xs text-slate-700 list-decimal pl-5 space-y-1">
                <li>Pulsa <strong>Abrir portal DIAN</strong> (se abre en ventana emergente sobre la app; tu clave nunca pasa por TributCalend).</li>
                <li>Descarga para el <strong>AG {taxYear}</strong>: <strong>RUT</strong>, <strong>Declaración anterior (PDF)</strong> y <strong>Información Exógena</strong>.</li>
                <li>Regresa a esta misma pantalla y súbelos en las 3 carpetas de abajo.</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.open('https://muisca.dian.gov.co/', 'dian_popup', 'width=980,height=720')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] text-white px-4 py-2 text-xs font-black cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Abrir portal DIAN (ventana sobre la app)
                </button>
                <button
                  type="button"
                  onClick={() => setShowDianModal(false)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Ya descargué mis archivos
                </button>
              </div>
            </div>
          )}

          {/* 3 carpetas obligatorias por ano gravable */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#2E1065] flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-[#6D28D9]" /> Tus 3 carpetas del Año Gravable {taxYear}
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { kind: 'rut' as const, title: '1. RUT', file: curFolders.rutFile, accept: '.pdf,.png,.jpg', icon: FileText, hint: 'Tu RUT vigente del año' },
                { kind: 'decl' as const, title: '2. Mis Declaraciones', file: curFolders.declFile, accept: '.pdf', icon: ShieldCheck, hint: 'Declaración del año anterior' },
                { kind: 'exogena' as const, title: '3. Exógena DIAN', file: curFolders.exogenaFile, accept: '.csv,.txt,.tsv,.xlsx', icon: FileSpreadsheet, hint: 'Archivo descargado de la DIAN' },
              ].map((f) => {
                const Icon = f.icon;
                return (
                  <label
                    key={f.kind}
                    className={`rounded-2xl border p-4 flex flex-col gap-2 cursor-pointer transition ${
                      f.file
                        ? 'border-emerald-300 bg-emerald-50/60'
                        : 'border-dashed border-violet-300 bg-violet-50/30 hover:bg-violet-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#2E1065] flex items-center gap-1.5">
                        <Icon className="w-4 h-4 text-[#6D28D9]" /> {f.title}
                      </span>
                      <Upload className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 truncate">
                      {f.file ? `✓ ${f.file}` : f.hint}
                    </div>
                    {f.kind === 'exogena' && curFolders.exogenaRows > 0 && (
                      <div className="text-[10px] font-bold text-emerald-700">
                        {curFolders.exogenaRows} registros detectados
                      </div>
                    )}
                    <input type="file" accept={f.accept} onChange={(e) => updateFolder(f.kind, e)} className="hidden" />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Valores a validar + Saldo a favor */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: 'Patrimonio bruto (COP)', val: patrimonio, set: setPatrimonio },
              { label: 'Ingresos brutos anuales (COP)', val: ingresos, set: setIngresos },
              { label: 'Consumos tarjeta de crédito (COP)', val: consumosTc, set: setConsumosTc },
              { label: 'Compras y consumos totales (COP)', val: comprasTotales, set: setComprasTotales },
              { label: 'Consignaciones / depósitos (COP)', val: consignaciones, set: setConsignaciones },
              { label: 'Saldo a favor año ant. / retenciones (COP)', val: saldoFavorAnterior, set: setSaldoFavorAnterior },
            ].map((f) => (
              <div key={f.label} className="rounded-xl border border-slate-200 p-3">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">{f.label}</label>
                <input
                  type="number"
                  min={0}
                  step={500000}
                  value={f.val}
                  onChange={(e) => f.set(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>

          {/* Paywall por ano vs Resultado */}
          {!isUnlocked ? (
            <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-violet-50 p-5 text-center space-y-3">
              <Lock className="w-8 h-8 text-[#4C1D95] mx-auto" />
              <h3 className="text-base font-black text-[#2E1065]">
                Diagnóstico AG {taxYear} listo para desbloquear
              </h3>
              <p className="text-xs text-slate-600 max-w-xl mx-auto">
                El cobro es por consulta y por año gravable: <strong>{formatCOP(priceCop)}</strong> ({isAndroid ? 'Google Play Billing' : 'Wompi'}). Verás exactamente si debes declarar, si tienes <strong>saldo a favor para recuperar</strong> y podrás imprimir tu <strong>PDF con sello TRIBUTCALEND</strong>.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={!meta.exogenaAvailable}
                  onClick={handlePayClick}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] disabled:opacity-40 text-white px-5 py-2.5 text-xs font-black shadow cursor-pointer"
                >
                  {isAndroid ? 'Pagar con Google Play' : 'Pagar con Wompi'} · {formatCOP(priceCop)} (AG {taxYear})
                </button>
                {allowAdminUnlock && (
                  <button
                    type="button"
                    onClick={() => setUnlockedYears((p) => ({ ...p, [taxYear]: true }))}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-white px-3.5 py-2.5 text-xs font-bold text-[#4C1D95] cursor-pointer"
                  >
                    Desbloquear (prueba Admin)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  evalResult.mustDeclare
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  {evalResult.mustDeclare ? (
                    <ShieldAlert className="w-7 h-7 text-rose-600 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-black">
                      {evalResult.mustDeclare
                        ? `Sí estás obligado a declarar AG ${taxYear} (superas ${evalResult.exceededCount} tope${evalResult.exceededCount > 1 ? 's' : ''})`
                        : `Con estos datos, NO superas topes para AG ${taxYear}`}
                    </div>
                    <div className="text-xs opacity-90">
                      UVT AG {taxYear}: {formatCOP(meta.uvt)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handlePrintReport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#1E0B4B] px-4 py-2 text-xs font-black cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Reporte PDF con sello
                </button>
              </div>

              {evalResult.hasSaldoFavor && (
                <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 text-xs text-indigo-900">
                  <strong>Sugerencia inteligente por Saldo a Favor ({formatCOP(saldoFavorAnterior)}):</strong> aunque no superes topes obligatorios, te recomendamos <strong>presentar la declaración</strong> para poder utilizar ese saldo a favor o solicitar su devolución ante la DIAN.
                </div>
              )}

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {evalResult.checks.map((c) => (
                  <div
                    key={c.key}
                    className={`rounded-xl border p-3 text-xs ${
                      c.exceeded ? 'border-rose-200 bg-rose-50/50' : 'border-emerald-200 bg-emerald-50/50'
                    }`}
                  >
                    <div className="font-extrabold text-[#0F172A]">{c.key}</div>
                    <div className="mt-1">Tu valor: <strong>{formatCOP(c.val)}</strong></div>
                    <div className="text-[11px] text-slate-500">Tope: {formatCOP(c.limitCop)}</div>
                    <div className={`mt-1 font-black inline-flex items-center gap-1 ${c.exceeded ? 'text-rose-700' : 'text-emerald-700'}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> {c.exceeded ? 'SUPERA TOPE' : 'NO SUPERA'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}