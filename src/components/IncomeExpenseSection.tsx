import React, { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import type { ComputedLedger, UserRole } from '../types';
import { formatCurrency, getIncomeTypeLabel } from '../utils/format';

interface IncomeExpenseSectionProps {
  ledger: ComputedLedger;
  role: UserRole;
  mode: 'income' | 'expense';
  onDeletePayment?: (id: number) => Promise<void>;
  onDeleteExpense?: (id: number) => Promise<void>;
}

export const IncomeExpenseSection: React.FC<IncomeExpenseSectionProps> = ({
  ledger,
  role,
  mode,
  onDeletePayment,
  onDeleteExpense,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr');
    return ledger.months
      .filter((m) => selectedMonth === 'all' || String(m.monthIndex) === selectedMonth)
      .flatMap((m) =>
        m.details
          .filter((item) => {
            if (!q) return true;
            const hay = `${item.title} ${item.note ?? ''} ${m.monthName}`.toLocaleLowerCase('tr');
            return hay.includes(q);
          })
          .map((item, idx) => ({
            key: item.id !== null ? `manual-${item.id}` : `base-${m.monthIndex}-${idx}`,
            monthName: m.monthName,
            ...item,
          })),
      );
  }, [ledger.months, selectedMonth, searchQuery]);

  const filteredExpenseTotal = useMemo(
    () => filteredExpenses.reduce((sum, item) => sum + item.amount, 0),
    [filteredExpenses],
  );

  const handleRemovePayment = async (id: number) => {
    if (!onDeletePayment) return;
    setDeletingId(`p-${id}`);
    try {
      await onDeletePayment(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemoveExpense = async (id: number) => {
    if (!onDeleteExpense) return;
    setDeletingId(`e-${id}`);
    try {
      await onDeleteExpense(id);
    } finally {
      setDeletingId(null);
    }
  };

  if (mode === 'income') {
    const incomeSummaryRows = [
      { label: 'Aidat Tahsilatları', amount: ledger.summary.totalAidatIncome },
      { label: 'Kira Gelirleri', amount: ledger.summary.totalRentIncome },
      { label: 'Diğer / Atanmamış Gelirler', amount: ledger.summary.totalOtherIncome },
    ];

    return (
      <div className="space-y-5 sm:space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            {ledger.siteConfig.fiscalYear} Gelir Dökümü
          </h2>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed">
            Aidat tahsilatı geçmiş dönem borçlarına yönelik ödemeleri de içerir. Başlangıç raporundaki {formatCurrency(ledger.siteConfig.regularMonthDue)} tutarındaki düzenli ödemeler henüz daireye atanmamış gelir kaleminde izlenmektedir.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 text-left">Gelir Türü</th>
                  <th className="py-2.5 px-3 text-right">Yıllık Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incomeSummaryRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 text-left text-slate-800">{row.label}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td className="py-2.5 px-3 text-left">Toplam Gelir</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-800">
                    {formatCurrency(ledger.summary.totalIncome)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Yönetim Tarafından İşlenen Tahsilat ve Ek Gelirler
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {ledger.siteConfig.fiscalYear === 2026
                  ? '16 Aralık sonrası sisteme girilen tüm tahsilat ve gelir hareketleri'
                  : `${ledger.siteConfig.fiscalYear} mali yılı içinde sisteme girilen tüm tahsilat ve gelir hareketleri`}
              </p>
            </div>
            <span className="text-xs text-slate-600 font-mono tabular-nums">
              {ledger.payments.length} kayıt
            </span>
          </div>

          {ledger.payments.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg px-4">
              {ledger.siteConfig.fiscalYear === 2026
                ? 'Henüz yeni tahsilat hareketi girilmedi. Mevcut tablo 16 Aralık başlangıç kayıtlarını göstermektedir.'
                : `${ledger.siteConfig.fiscalYear} mali yılı için henüz yeni tahsilat hareketi girilmedi.`}
            </div>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="md:hidden space-y-2.5">
                {ledger.payments.map((p) => (
                  <div key={p.id} className="border border-slate-200 rounded-lg p-3.5 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 break-words">
                          {p.unitId ? `${p.unitId} · ${p.residentName ?? ''}` : 'Genel Site Geliri'}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {getIncomeTypeLabel(p.incomeType)} · {p.monthName} · {p.entryDate}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-semibold text-teal-700 shrink-0">
                        {formatCurrency(p.amount)}
                      </span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="truncate">
                        {p.method}
                        {p.note ? ` · ${p.note}` : ''}
                      </span>
                      {role === 'admin' && (
                        <button
                          type="button"
                          disabled={deletingId === `p-${p.id}`}
                          onClick={() => handleRemovePayment(p.id)}
                          className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sil</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-3 text-left">Tarih</th>
                      <th className="py-2.5 px-3 text-left">Ay</th>
                      <th className="py-2.5 px-3 text-left">Tür</th>
                      <th className="py-2.5 px-3 text-left">Daire / Sakin</th>
                      <th className="py-2.5 px-3 text-left">Yöntem</th>
                      <th className="py-2.5 px-3 text-left">Açıklama</th>
                      <th className="py-2.5 px-3 text-right">Tutar</th>
                      {role === 'admin' && <th className="py-2.5 px-3 text-right">İşlem</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600">{p.entryDate}</td>
                        <td className="py-2.5 px-3 text-slate-700">{p.monthName}</td>
                        <td className="py-2.5 px-3 text-slate-800">{getIncomeTypeLabel(p.incomeType)}</td>
                        <td className="py-2.5 px-3 text-slate-900 font-medium">
                          {p.unitId ? `${p.unitId} · ${p.residentName ?? ''}` : 'Genel Site Geliri'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{p.method}</td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">{p.note || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-teal-700">
                          {formatCurrency(p.amount)}
                        </td>
                        {role === 'admin' && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={deletingId === `p-${p.id}`}
                              onClick={() => handleRemovePayment(p.id)}
                              className="inline-flex items-center gap-1 text-xs text-red-700 hover:text-red-800 disabled:opacity-50 cursor-pointer"
                              title="Tahsilatı sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Sil</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            {ledger.siteConfig.fiscalYear} Gider Dökümü
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {filteredExpenses.length} kalem · Toplam:{' '}
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {formatCurrency(filteredExpenseTotal)}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-4">
          <select
            aria-label="Harcama ayı"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
          >
            <option value="all">Tüm aylar</option>
            {ledger.months.map((m) => (
              <option key={m.monthIndex} value={String(m.monthIndex)}>
                {m.monthName}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-8 relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Gider kalemi ara"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Gider kalemi ara (ör. Asansör, Elektrik)"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
          />
        </div>
      </div>

      {/* Mobile expense cards */}
      <div className="md:hidden mt-4 space-y-2.5">
        {filteredExpenses.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
            Seçili filtreye uygun gider kalemi bulunamadı.
          </div>
        ) : (
          filteredExpenses.map((item) => (
            <div key={item.key} className="border border-slate-200 rounded-lg p-3.5 bg-white">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 break-words">{item.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {item.monthName} ·{' '}
                    {item.isBase ? 'Başlangıç Raporu' : `Yönetim · ${item.entryDate ?? ''}`}
                  </div>
                  {item.note && <div className="text-xs text-slate-600 mt-1 break-words">{item.note}</div>}
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 shrink-0">
                  {formatCurrency(item.amount)}
                </span>
              </div>
              {role === 'admin' && !item.isBase && item.id !== null && (
                <div className="mt-2 pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    disabled={deletingId === `e-${item.id}`}
                    onClick={() => handleRemoveExpense(item.id!)}
                    className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Gideri Sil</span>
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Desktop expense table */}
      <div className="hidden md:block mt-4 overflow-x-auto">
        {filteredExpenses.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
            Seçili filtreye uygun gider kalemi bulunamadı.
          </div>
        ) : (
          <table className="w-full text-sm border-collapse whitespace-nowrap">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 text-left">Ay</th>
                <th className="py-2.5 px-3 text-left">Gider Kalemi</th>
                <th className="py-2.5 px-3 text-left">Kaynak / Tarih</th>
                <th className="py-2.5 px-3 text-right">Tutar</th>
                {role === 'admin' && <th className="py-2.5 px-3 text-right">İşlem</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenses.map((item) => (
                <tr key={item.key} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3 text-slate-700">{item.monthName}</td>
                  <td className="py-2.5 px-3 text-slate-900 font-medium">
                    <div>{item.title}</div>
                    {item.note && <div className="text-xs font-normal text-slate-500">{item.note}</div>}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-500">
                    {item.isBase ? 'Başlangıç Raporu' : `Yönetim Girişi · ${item.entryDate ?? ''}`}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatCurrency(item.amount)}
                  </td>
                  {role === 'admin' && (
                    <td className="py-2.5 px-3 text-right">
                      {!item.isBase && item.id !== null ? (
                        <button
                          type="button"
                          disabled={deletingId === `e-${item.id}`}
                          onClick={() => handleRemoveExpense(item.id!)}
                          className="inline-flex items-center gap-1 text-xs text-red-700 hover:text-red-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sil</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
