import React, { useState } from 'react';
import type { ComputedLedger } from '../types';
import { formatCurrency } from '../utils/format';

interface OverviewSectionProps {
  ledger: ComputedLedger;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({ ledger }) => {
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null);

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
      sub: 'Onaylı aylık harcamalar',
      tone: 'text-slate-900',
    },
    {
      label: 'Güncel Banka Bakiyesi',
      value: formatCurrency(ledger.summary.bankBalance),
      sub: `Defter: ${formatCurrency(ledger.summary.cashLedgerBalance)}`,
      tone: 'text-[#0F2D40]',
    },
    {
      label: 'Tahsil Edilecek Aidat',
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

  // SVG chart dimensions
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

  const hoveredMonth =
    hoveredMonthIndex !== null
      ? ledger.months.find((m) => m.monthIndex === hoveredMonthIndex) ?? null
      : null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`mt-2 text-xl font-semibold font-mono tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">{kpi.sub}</div>
          </div>
        ))}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Aylık Gelir ve Gider Karşılaştırması</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              1 Ocak 2026 açılış bakiyesi: {formatCurrency(ledger.openingBalance)} · Aralık aidat yükümlülüğü tam ay hesaplanmıştır
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs text-slate-600">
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

        <div className="min-h-[28px] mb-2 text-xs text-slate-700 font-mono tabular-nums">
          {hoveredMonth ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-sans font-semibold text-slate-900">{hoveredMonth.monthName}</span>
              <span>Gelir: {formatCurrency(hoveredMonth.totalIncome)}</span>
              <span>Gider: {formatCurrency(hoveredMonth.totalExpense)}</span>
              <span className={hoveredMonth.netMovement >= 0 ? 'text-teal-700' : 'text-red-700'}>
                Net: {formatCurrency(hoveredMonth.netMovement)}
              </span>
              <span>Bakiye: {formatCurrency(hoveredMonth.balance)}</span>
            </div>
          ) : (
            <span className="font-sans text-slate-500">
              Aylık detayları görmek için grafik sütunlarının üzerine gelin.
            </span>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full min-w-[600px] h-auto"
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
              const isHovered = hoveredMonthIndex === m.monthIndex;

              return (
                <g
                  key={m.monthIndex}
                  onMouseEnter={() => setHoveredMonthIndex(m.monthIndex)}
                  onMouseLeave={() => setHoveredMonthIndex(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={padLeft + idx * groupW}
                    y={padTop}
                    width={groupW}
                    height={innerH}
                    fill={isHovered ? '#F1F5F9' : 'transparent'}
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
                    fill={isHovered ? '#0F2D40' : '#475569'}
                    fontWeight={isHovered ? '600' : '400'}
                  >
                    {m.monthName.slice(0, 3)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Aylık Bakiye Tablosu</h2>
        <div className="overflow-x-auto">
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
