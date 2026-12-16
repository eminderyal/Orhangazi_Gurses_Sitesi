import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import type { ComputedLedger, ComputedUnit, IncomeType } from '../types';
import { formatCurrency } from '../utils/format';

interface UnitMonthlyPaymentsMatrixProps {
  ledger: ComputedLedger;
  readOnly?: boolean;
  onQuickAddMonthlyPayment?: (payload: {
    incomeType: IncomeType;
    unitId: string | null;
    amount: number;
    monthIndex: number;
    entryDate: string;
    method: string;
    note: string;
  }) => Promise<void>;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const UnitMonthlyPaymentsMatrix: React.FC<UnitMonthlyPaymentsMatrixProps> = ({
  ledger,
  readOnly = false,
  onQuickAddMonthlyPayment,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [blockFilter, setBlockFilter] = useState('all');

  const [editingCell, setEditingCell] = useState<{
    unit: ComputedUnit;
    monthIndex: number;
  } | null>(null);
  const [quickAmount, setQuickAmount] = useState('');
  const [quickMethod, setQuickMethod] = useState('Havale / EFT');
  const [quickNote, setQuickNote] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickFeedback, setQuickFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr');
    return ledger.units.filter((u) => {
      if (blockFilter !== 'all' && u.block !== blockFilter) return false;
      if (q) {
        const hay = `${u.id} ${u.residentName}`.toLocaleLowerCase('tr');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ledger.units, searchQuery, blockFilter]);

  const columnTotals = useMemo(() => {
    const monthly = Array.from({ length: 12 }, (_, mIdx) =>
      filteredUnits.reduce((sum, u) => sum + (u.monthlyPayments[mIdx] ?? 0), 0),
    );
    const baseTotal = filteredUnits.reduce((sum, u) => sum + u.basePaid, 0);
    const totalPaid = filteredUnits.reduce((sum, u) => sum + u.totalPaid, 0);
    const totalDebt = filteredUnits.reduce((sum, u) => sum + (u.isExempt ? 0 : Math.max(0, u.debt)), 0);
    return { monthly, baseTotal, totalPaid, totalDebt };
  }, [filteredUnits]);

  const openQuickEntry = (unit: ComputedUnit, monthIndex: number) => {
    if (readOnly || !onQuickAddMonthlyPayment || unit.isExempt) return;
    const defaultDue =
      monthIndex === 0 ? ledger.siteConfig.januaryDue : ledger.siteConfig.regularMonthDue;
    setEditingCell({ unit, monthIndex });
    setQuickAmount(String(defaultDue));
    setQuickNote('');
    setQuickFeedback(null);
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || readOnly || !onQuickAddMonthlyPayment) return;
    setQuickFeedback(null);

    const parsed = Number(quickAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setQuickFeedback({ type: 'err', text: 'Lütfen 0’dan büyük geçerli bir tutar girin.' });
      return;
    }

    setQuickBusy(true);
    try {
      await onQuickAddMonthlyPayment({
        incomeType: 'aidat',
        unitId: editingCell.unit.id,
        amount: parsed,
        monthIndex: editingCell.monthIndex,
        entryDate: todayIso(),
        method: quickMethod,
        note: quickNote.trim(),
      });
      const monthName = ledger.months[editingCell.monthIndex]?.monthName ?? '';
      setQuickFeedback({
        type: 'ok',
        text: `${editingCell.unit.id} (${monthName}) için ${formatCurrency(parsed)} ödeme eklendi.`,
      });
      setEditingCell(null);
    } catch (err) {
      setQuickFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ödeme kaydedilemedi.',
      });
    } finally {
      setQuickBusy(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Daire Bazında Aylık Ödeme Çizelgesi ({ledger.siteConfig.fiscalYear})
          </h2>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed max-w-3xl">
            {readOnly
              ? `${ledger.siteConfig.fiscalYear} yılına ait arşivlenmiş daire bazlı aylık tahsilat kayıtları (salt okunur).`
              : 'Tüm dairelerin ay bazlı tahsilatlarını gösterir. Rapor devir/başlangıç ödemeleri “Baz” sütununda yer alır; panelden girilen ödemeler ilgili ay hücresine işlenir. Hızlı ödeme eklemek için herhangi bir ay hücresine tıklayın.'}
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
          {filteredUnits.length} daire
        </span>
      </div>

      {/* Filters */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-8 relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Aylık ödeme tablosunda daire veya isim ara"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Daire no veya ad soyad ara (ör. A-5, Ahmet)"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            aria-label="Blok filtresi"
            value={blockFilter}
            onChange={(e) => setBlockFilter(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
          >
            <option value="all">Tüm bloklar (A–E)</option>
            {['A', 'B', 'C', 'D', 'E'].map((b) => (
              <option key={b} value={b}>
                {b} Blok
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick feedback */}
      {quickFeedback && (
        <div
          role="status"
          className={`mt-3 p-3 rounded-lg text-xs flex items-center gap-2 ${
            quickFeedback.type === 'ok'
              ? 'bg-teal-50 border border-teal-200 text-teal-800'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          {quickFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>{quickFeedback.text}</span>
        </div>
      )}

      {/* Inline Quick Payment Bar when a month cell is clicked */}
      {editingCell && (
        <form
          onSubmit={handleQuickSubmit}
          className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-300 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#0F2D40]">
              {editingCell.unit.id} · {editingCell.unit.residentName} —{' '}
              {ledger.months[editingCell.monthIndex]?.monthName} Ayı Ödeme Girişi
            </div>
            <button
              type="button"
              onClick={() => setEditingCell(null)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
              aria-label="Hızlı girişi kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label htmlFor="matrix-quick-amt" className="block text-xs font-medium text-slate-700 mb-1">
                Tutar (₺)
              </label>
              <input
                id="matrix-quick-amt"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="matrix-quick-method" className="block text-xs font-medium text-slate-700 mb-1">
                Yöntem
              </label>
              <select
                id="matrix-quick-method"
                value={quickMethod}
                onChange={(e) => setQuickMethod(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              >
                <option value="Havale / EFT">Havale / EFT</option>
                <option value="Nakit">Nakit</option>
                <option value="Kredi Kartı">Kredi Kartı</option>
              </select>
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="matrix-quick-note" className="block text-xs font-medium text-slate-700 mb-1">
                Açıklama (isteğe bağlı)
              </label>
              <input
                id="matrix-quick-note"
                type="text"
                maxLength={200}
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Örn. Ay aidatı"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={quickBusy}
                className="w-full min-h-[44px] px-4 py-2 bg-[#007A72] hover:bg-[#00645d] disabled:opacity-60 text-white text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap"
              >
                {quickBusy ? 'Kaydediliyor...' : 'Ekle'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Mobile View: Card with 12-Month Grid */}
      <div className="md:hidden mt-4 space-y-3">
        {filteredUnits.map((u) => (
          <div key={u.id} className="border border-slate-200 rounded-lg p-3.5 bg-white">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  <span className="font-mono">{u.id}</span> · {u.residentName}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  Baz: {formatCurrency(u.basePaid)} · Toplam: {formatCurrency(u.totalPaid)}
                </div>
              </div>
              <span
                className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                  u.isExempt
                    ? 'text-slate-500'
                    : u.debt > 0
                      ? 'text-red-700'
                      : 'text-teal-700'
                }`}
              >
                {u.isExempt ? 'Muaf' : `Kalan: ${formatCurrency(u.debt)}`}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {ledger.months.map((m, idx) => {
                const paid = u.monthlyPayments[idx] ?? 0;
                return (
                  <button
                    key={m.monthIndex}
                    type="button"
                    disabled={u.isExempt}
                    onClick={() => openQuickEntry(u, idx)}
                    className={`min-h-[44px] p-1.5 rounded-md border text-left transition-colors ${
                      u.isExempt
                        ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-default'
                        : paid > 0
                          ? 'border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 cursor-pointer'
                          : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <div className="text-[10px] text-slate-500">{m.monthName.slice(0, 3)}</div>
                    <div
                      className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                        paid > 0 ? 'font-semibold text-teal-800' : 'text-slate-400'
                      }`}
                    >
                      {paid > 0 ? paid.toLocaleString('tr-TR') + ' ₺' : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop View: 12-Month Matrix Table */}
      <div className="hidden md:block mt-4 overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse whitespace-nowrap">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <th className="py-2.5 px-2.5 text-left sticky left-0 bg-slate-50 z-10">Daire</th>
              <th className="py-2.5 px-2.5 text-left">Ad Soyad</th>
              <th className="py-2.5 px-2.5 text-right">16 Ara Baz</th>
              {ledger.months.map((m) => (
                <th key={m.monthIndex} className="py-2.5 px-2 text-right">
                  {m.monthName.slice(0, 3)}
                </th>
              ))}
              <th className="py-2.5 px-2.5 text-right">Toplam</th>
              <th className="py-2.5 px-2.5 text-right">Kalan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {filteredUnits.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/80">
                <td className="py-2 px-2.5 font-semibold text-slate-900 sticky left-0 bg-white">
                  {u.id}
                </td>
                <td className="py-2 px-2.5 font-sans text-slate-800 max-w-[170px] truncate">
                  {u.residentName}
                </td>
                <td className="py-2 px-2.5 text-right text-slate-600">
                  {u.basePaid > 0 ? u.basePaid.toLocaleString('tr-TR') : '0'}
                </td>
                {u.monthlyPayments.map((paid, mIdx) => (
                  <td key={mIdx} className="py-1 px-1 text-right">
                    {u.isExempt ? (
                      <span className="text-slate-300">—</span>
                    ) : readOnly ? (
                      <span
                        className={`inline-block w-full py-1 px-1.5 rounded text-right ${
                          paid > 0 ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {paid > 0 ? paid.toLocaleString('tr-TR') : '·'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openQuickEntry(u, mIdx)}
                        title={`${u.id} · ${ledger.months[mIdx]?.monthName ?? ''} ayı ödemesi ekle`}
                        className={`w-full py-1 px-1.5 rounded text-right transition-colors cursor-pointer ${
                          paid > 0
                            ? 'bg-teal-50 text-teal-800 font-semibold hover:bg-teal-100'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                        }`}
                      >
                        {paid > 0 ? paid.toLocaleString('tr-TR') : '·'}
                      </button>
                    )}
                  </td>
                ))}
                <td className="py-2 px-2.5 text-right font-semibold text-slate-900">
                  {formatCurrency(u.totalPaid)}
                </td>
                <td
                  className={`py-2 px-2.5 text-right font-semibold ${
                    u.isExempt
                      ? 'text-slate-400'
                      : u.debt > 0
                        ? 'text-red-700'
                        : u.debt < 0
                          ? 'text-teal-700'
                          : 'text-slate-700'
                  }`}
                >
                  {u.isExempt ? 'Muaf' : formatCurrency(u.debt)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50 font-mono tabular-nums font-semibold text-slate-900">
              <td className="py-2.5 px-2.5 text-left font-sans sticky left-0 bg-slate-50">TOPLAM</td>
              <td className="py-2.5 px-2.5 text-left font-sans">{filteredUnits.length} daire</td>
              <td className="py-2.5 px-2.5 text-right">
                {columnTotals.baseTotal.toLocaleString('tr-TR')}
              </td>
              {columnTotals.monthly.map((mSum, idx) => (
                <td key={idx} className="py-2.5 px-2 text-right text-teal-800">
                  {mSum > 0 ? mSum.toLocaleString('tr-TR') : '0'}
                </td>
              ))}
              <td className="py-2.5 px-2.5 text-right">{formatCurrency(columnTotals.totalPaid)}</td>
              <td className="py-2.5 px-2.5 text-right text-red-700">
                {formatCurrency(columnTotals.totalDebt)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
};
