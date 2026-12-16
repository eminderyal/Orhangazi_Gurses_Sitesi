import React, { useState } from 'react';
import type { ComputedLedger } from '../types';
import { formatCurrency } from '../utils/format';

interface OverviewSectionProps {
  ledger: ComputedLedger;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({ ledger }) => {
  const [activeMonthIndex, setActiveMonthIndex] = useState<number | null>(null);

  const maxMonthlyVal = Math.max(
    1,
    ...ledger.months.flatMap((m) => [m.totalIncome, m.totalExpense]),
  );

  const kpis = [
    {
      label: 'Toplam Gelir',
      value: formatCurrency(ledger.summary.totalIncome),
      sub: 'Aidat + Kira + Diğer',
      tone: 'text-teal-800',
    },
    {
      label: 'Toplam Gider',
      value: formatCurrency(ledger.summary.totalExpense),
      sub: 'Onaylı harcamalar',
      tone: 'text-slate-900',
    },
    {
      label: 'Hesaplanan Bakiye',
      value: formatCurrency(ledger.summary.bankBalance),
      sub: `Defter: ${formatCurrency(ledger.summary.cashLedgerBalance)}`,
      tone: 'text-[#0F2D40]',
    },
    {
      label: 'Tahsil Edilecek',
      value: formatCurrency(ledger.summary.totalReceivableDebt),
      sub: `${ledger.units.filter((u) => u.debt > 0).length} borçlu daire`,
      tone: 'text-red-700',
    },
    {
      label: 'Fazla Ödeme',
      value: formatCurrency(ledger.summary.totalOverpaymentCredit),
      sub: `${ledger.units.filter((u) => u.debt < 0).length} alacaklı daire`,
      tone: 'text-teal-700',
    },
  ];

  // Desktop SVG chart geometry
  const chartWidth = 840;
  const chartHeight = 250;
  const padLeft = 64;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const groupW = innerW / ledger.months.length;
  const barW = Math.min(20, (groupW - 14) / 2);

  const activeMonth =
    activeMonthIndex !== null
      ? ledger.months.find((m) => m.monthIndex === activeMonthIndex) ?? null
      : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* 5-card KPI grid: 2 cols on mobile (5th full-width), 5 cols on xl desktop */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
        {kpis.map((kpi, idx) => (
          <div
            key={kpi.label}
            className={`bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between min-w-0 ${
              idx === kpis.length - 1 ? 'col-span-2 xl:col-span-1' : ''
            }`}
          >
            <div className="text-xs font-medium text-slate-500 truncate">{kpi.label}</div>
            <div className={`mt-1.5 sm:mt-2 text-base sm:text-xl font-semibold font-mono tabular-nums break-words ${kpi.tone}`}>
              {kpi.value}
            </div>
            <div className="mt-1 text-[11px] sm:text-xs text-slate-500 truncate">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Monthly Income vs Expense Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Aylık Gelir ve Gider Karşılaştırması
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              1 Ocak açılış bakiyesi: {formatCurrency(ledger.openingBalance)} · {ledger.siteConfig.periodNote}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#007A72] inline-block" aria-hidden="true" />
              Gelir
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#C87D44] inline-block" aria-hidden="true" />
              Gider
            </span>
          </div>
        </div>

        {/* Desktop grouped bar chart */}
        <div className="hidden sm:block">
          <div className="min-h-[26px] mb-2 text-xs text-slate-700 font-mono tabular-nums">
            {activeMonth ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-sans font-semibold text-slate-900">{activeMonth.monthName}</span>
                <span>Gelir: {formatCurrency(activeMonth.totalIncome)}</span>
                <span>Gider: {formatCurrency(activeMonth.totalExpense)}</span>
                <span className={activeMonth.netMovement >= 0 ? 'text-teal-700' : 'text-red-700'}>
                  Net: {formatCurrency(activeMonth.netMovement)}
                </span>
                <span>Bakiye: {formatCurrency(activeMonth.balance)}</span>
              </div>
            ) : (
              <span className="font-sans text-slate-500">
                Aylık detayları görmek için grafik sütunlarının üzerine gelin veya dokunun.
              </span>
            )}
          </div>

          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-auto"
            role="img"
            aria-label="Aylık gelir ve gider sütun grafiği"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padTop + innerH * (1 - ratio);
              const val = Math.round(maxMonthlyVal * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={chartWidth - padRight}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748B"
                    className="font-mono"
                  >
                    {val.toLocaleString('tr-TR')}
                  </text>
                </g>
              );
            })}

            {ledger.months.map((m, idx) => {
              const xCenter = padLeft + idx * groupW + groupW / 2;
              const incH = (m.totalIncome / maxMonthlyVal) * innerH;
              const expH = (m.totalExpense / maxMonthlyVal) * innerH;
              const isSelected = activeMonthIndex === m.monthIndex;

              return (
                <g
                  key={m.monthIndex}
                  onMouseEnter={() => setActiveMonthIndex(m.monthIndex)}
                  onMouseLeave={() => setActiveMonthIndex(null)}
                  onClick={() =>
                    setActiveMonthIndex((cur) => (cur === m.monthIndex ? null : m.monthIndex))
                  }
                  className="cursor-pointer"
                >
                  <rect
                    x={padLeft + idx * groupW}
                    y={padTop}
                    width={groupW}
                    height={innerH}
                    fill={isSelected ? '#F1F5F9' : 'transparent'}
                    rx="4"
                  />
                  <rect
                    x={xCenter - barW - 2}
                    y={padTop + innerH - incH}
                    width={barW}
                    height={Math.max(1, incH)}
                    fill="#007A72"
                    rx="2"
                  />
                  <rect
                    x={xCenter + 2}
                    y={padTop + innerH - expH}
                    width={barW}
                    height={Math.max(1, expH)}
                    fill="#C87D44"
                    rx="2"
                  />
                  <text
                    x={xCenter}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fill={isSelected ? '#0F2D40' : '#475569'}
                    fontWeight={isSelected ? '600' : '400'}
                  >
                    {m.monthName.slice(0, 3)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Mobile native horizontal bar list (zero horizontal scroll) */}
        <div className="sm:hidden space-y-2.5">
          {ledger.months.map((m) => {
            const incPct = Math.max(2, Math.round((m.totalIncome / maxMonthlyVal) * 100));
            const expPct = Math.max(2, Math.round((m.totalExpense / maxMonthlyVal) * 100));
            const expanded = activeMonthIndex === m.monthIndex;
            return (
              <button
                key={m.monthIndex}
                type="button"
                onClick={() =>
                  setActiveMonthIndex((cur) => (cur === m.monthIndex ? null : m.monthIndex))
                }
                className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                  expanded ? 'border-slate-300 bg-slate-50' : 'border-slate-100 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-900">{m.monthName}</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    Bakiye: {formatCurrency(m.balance)}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-9 text-[11px] text-slate-500 shrink-0">Gelir</span>
                    <svg viewBox="0 0 100 8" className="flex-1 h-2" preserveAspectRatio="none">
                      <rect x="0" y="0" width="100" height="8" rx="3" fill="#F1F5F9" />
                      <rect x="0" y="0" width={incPct} height="8" rx="3" fill="#007A72" />
                    </svg>
                    <span className="w-24 text-right text-[11px] font-mono tabular-nums text-teal-800 shrink-0">
                      {formatCurrency(m.totalIncome)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-9 text-[11px] text-slate-500 shrink-0">Gider</span>
                    <svg viewBox="0 0 100 8" className="flex-1 h-2" preserveAspectRatio="none">
                      <rect x="0" y="0" width="100" height="8" rx="3" fill="#F1F5F9" />
                      <rect x="0" y="0" width={expPct} height="8" rx="3" fill="#C87D44" />
                    </svg>
                    <span className="w-24 text-right text-[11px] font-mono tabular-nums text-slate-800 shrink-0">
                      {formatCurrency(m.totalExpense)}
                    </span>
                  </div>
                </div>
                {expanded && (
                  <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-sans text-slate-600">Net Aylık Hareket</span>
                    <span className={m.netMovement >= 0 ? 'text-teal-700 font-semibold' : 'text-red-700 font-semibold'}>
                      {m.netMovement >= 0 ? '+' : ''}
                      {formatCurrency(m.netMovement)}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Monthly Balance Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <h2 className="text-base sm:text-lg font-semibold text-slate-900 mb-4">Aylık Bakiye Tablosu</h2>

        {/* Mobile stacked cards */}
        <div className="md:hidden space-y-2.5">
          {ledger.months.map((m) => (
            <div key={m.monthIndex} className="border border-slate-200 rounded-lg p-3.5 bg-white">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="font-semibold text-sm text-slate-900">{m.monthName}</span>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#0F2D40]">
                  {formatCurrency(m.balance)}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Aidat</span>
                  <span className="font-mono tabular-nums text-slate-800">{formatCurrency(m.aidat)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Kira</span>
                  <span className="font-mono tabular-nums text-slate-800">{formatCurrency(m.rent)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Top. Gelir</span>
                  <span className="font-mono tabular-nums font-medium text-teal-800">
                    {formatCurrency(m.totalIncome)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Top. Gider</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {formatCurrency(m.totalExpense)}
                  </span>
                </div>
                <div className="col-span-2 flex justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="text-slate-500">Net Hareket</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      m.netMovement >= 0 ? 'text-teal-700' : 'text-red-700'
                    }`}
                  >
                    {m.netMovement >= 0 ? '+' : ''}
                    {formatCurrency(m.netMovement)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop ledger table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm border-collapse whitespace-nowrap">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 text-left">Ay</th>
                <th className="py-2.5 px-3 text-right">Aidat</th>
                <th className="py-2.5 px-3 text-right">Kira</th>
                <th className="py-2.5 px-3 text-right">Diğer</th>
                <th className="py-2.5 px-3 text-right">Toplam Gelir</th>
                <th className="py-2.5 px-3 text-right">Toplam Gider</th>
                <th className="py-2.5 px-3 text-right">Net Hareket</th>
                <th className="py-2.5 px-3 text-right">Kalan Bakiye</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {ledger.months.map((m) => (
                <tr key={m.monthIndex} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3 text-left font-sans font-medium text-slate-900">
                    {m.monthName}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{formatCurrency(m.aidat)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{formatCurrency(m.rent)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{formatCurrency(m.other)}</td>
                  <td className="py-2.5 px-3 text-right font-medium text-teal-800">
                    {formatCurrency(m.totalIncome)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-800">
                    {formatCurrency(m.totalExpense)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-medium ${
                      m.netMovement >= 0 ? 'text-teal-700' : 'text-red-700'
                    }`}
                  >
                    {m.netMovement >= 0 ? '+' : ''}
                    {formatCurrency(m.netMovement)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                    {formatCurrency(m.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-mono tabular-nums font-semibold text-slate-900">
                <td className="py-2.5 px-3 text-left font-sans">Toplam</td>
                <td className="py-2.5 px-3 text-right">{formatCurrency(ledger.summary.totalAidatIncome)}</td>
                <td className="py-2.5 px-3 text-right">{formatCurrency(ledger.summary.totalRentIncome)}</td>
                <td className="py-2.5 px-3 text-right">{formatCurrency(ledger.summary.totalOtherIncome)}</td>
                <td className="py-2.5 px-3 text-right text-teal-800">
                  {formatCurrency(ledger.summary.totalIncome)}
                </td>
                <td className="py-2.5 px-3 text-right">{formatCurrency(ledger.summary.totalExpense)}</td>
                <td className="py-2.5 px-3 text-right">
                  {formatCurrency(ledger.summary.totalIncome - ledger.summary.totalExpense)}
                </td>
                <td className="py-2.5 px-3 text-right">{formatCurrency(ledger.summary.cashLedgerBalance)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};
