import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { ComputedLedger, UserRole } from '../types';
import {
  downloadUnitsCsv,
  formatCurrency,
  getUnitStatusClass,
  getUnitStatusLabel,
} from '../utils/format';

interface DebtsSectionProps {
  ledger: ComputedLedger;
  role: UserRole;
  onQuickPayUnit?: (unitId: string) => void;
}

export const DebtsSection: React.FC<DebtsSectionProps> = ({
  ledger,
  role,
  onQuickPayUnit,
}) => {
  const [nameSearch, setNameSearch] = useState('');
  const [blockFilter, setBlockFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'id' | 'desc' | 'paid_desc'>('id');

  const filteredUnits = useMemo(() => {
    const q = nameSearch.trim().toLocaleLowerCase('tr');
    const list = ledger.units.filter((u) => {
      if (q) {
        const hay = `${u.id} ${u.residentName}`.toLocaleLowerCase('tr');
        if (!hay.includes(q)) return false;
      }
      if (blockFilter !== 'all' && u.block !== blockFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      return true;
    });

    if (sortBy === 'desc') {
      return [...list].sort((a, b) => b.debt - a.debt);
    }
    if (sortBy === 'paid_desc') {
      return [...list].sort((a, b) => b.totalPaid - a.totalPaid);
    }
    return list;
  }, [ledger.units, nameSearch, blockFilter, statusFilter, sortBy]);

  const filteredDebtTotal = useMemo(
    () => filteredUnits.reduce((sum, u) => sum + Math.max(0, u.debt), 0),
    [filteredUnits],
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">Blok Bazında Özet</h2>
          <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
            Ocak {formatCurrency(ledger.siteConfig.januaryDue)}, diğer aylar{' '}
            {formatCurrency(ledger.siteConfig.regularMonthDue)} (yıllık{' '}
            {formatCurrency(ledger.siteConfig.annualDue)}). D-6 muaf. Negatif devreden bakiye önceki dönem fazla ödemesidir.
          </p>
        </div>

        {/* Mobile block summary cards */}
        <div className="md:hidden mt-4 grid grid-cols-1 gap-2.5">
          {ledger.blocks.map((b) => (
            <div key={b.block} className="border border-slate-200 rounded-lg p-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="font-semibold text-sm text-slate-900">
                  {b.block} Blok · {b.unitCount} daire
                </span>
                <span className="text-xs text-slate-600">{b.debtorCount} borçlu</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">Ödenen</div>
                  <div className="font-mono tabular-nums text-slate-800 mt-0.5">
                    {formatCurrency(b.totalPaid)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Alacak</div>
                  <div className="font-mono tabular-nums font-semibold text-red-700 mt-0.5">
                    {formatCurrency(b.totalDebt)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-slate-500">Fazla</div>
                  <div className="font-mono tabular-nums text-teal-700 mt-0.5">
                    {formatCurrency(b.totalCredit)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop block table */}
        <div className="hidden md:block mt-4 overflow-x-auto">
          <table className="w-full text-sm border-collapse whitespace-nowrap">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 text-left">Blok</th>
                <th className="py-2.5 px-3 text-right">Daire Sayısı</th>
                <th className="py-2.5 px-3 text-right">Borçlu Daire</th>
                <th className="py-2.5 px-3 text-right">Toplam Ödenen</th>
                <th className="py-2.5 px-3 text-right">Toplam Alacak</th>
                <th className="py-2.5 px-3 text-right">Fazla Ödeme</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {ledger.blocks.map((b) => (
                <tr key={b.block} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3 text-left font-sans font-semibold text-slate-900">
                    {b.block} Blok
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{b.unitCount}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{b.debtorCount}</td>
                  <td className="py-2.5 px-3 text-right text-slate-800">{formatCurrency(b.totalPaid)}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-red-700">
                    {formatCurrency(b.totalDebt)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-teal-700">
                    {formatCurrency(b.totalCredit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Daire Bazında Aidat ve Borç Listesi
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {filteredUnits.length} daire · Seçili gruptan tahsil edilecek:{' '}
              <span className="font-mono tabular-nums font-semibold text-red-700">
                {formatCurrency(filteredDebtTotal)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadUnitsCsv(filteredUnits)}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Listeyi CSV İndir</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="sm:col-span-2 lg:col-span-5 relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Ad soyad veya daire ara"
              value={nameSearch}
              onChange={(e) => setNameSearch(e.target.value)}
              placeholder="Ad soyad veya daire no ara (ör. B-5, Ahmet)"
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
            />
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Blok"
              value={blockFilter}
              onChange={(e) => setBlockFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
            >
              <option value="all">Tüm bloklar</option>
              {['A', 'B', 'C', 'D', 'E'].map((b) => (
                <option key={b} value={b}>
                  {b} Blok
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Ödeme durumu"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
            >
              <option value="all">Tüm durumlar</option>
              <option value="debt">Borçlu</option>
              <option value="zero">Borçsuz</option>
              <option value="credit">Fazla ödeme</option>
              <option value="exempt">Muaf</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <select
              aria-label="Sıralama"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'id' | 'desc' | 'paid_desc')}
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
            >
              <option value="id">Daire sırası</option>
              <option value="desc">En yüksek borç</option>
              <option value="paid_desc">En yüksek ödeme</option>
            </select>
          </div>
        </div>

        {/* Mobile apartment cards (zero horizontal scroll) */}
        <div className="md:hidden mt-4 space-y-2.5">
          {filteredUnits.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Arama ölçütlerine uygun daire bulunamadı.
            </div>
          ) : (
            filteredUnits.map((u) => (
              <div key={u.id} className="border border-slate-200 rounded-lg p-3.5 bg-white">
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono font-semibold text-sm text-slate-900 shrink-0">
                        {u.id}
                      </span>
                      <span className="text-sm font-medium text-slate-800 break-words">
                        {u.residentName}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xs shrink-0 ${getUnitStatusClass(u.status)}`}>
                    {getUnitStatusLabel(u.status)}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Devreden</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {formatCurrency(u.openingBalance)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Aidat</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {formatCurrency(u.annualDue)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Ödenen</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrency(u.totalPaid)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Kalan</span>
                    <span className={`font-mono tabular-nums ${getUnitStatusClass(u.status)}`}>
                      {u.isExempt ? '0,00 ₺' : formatCurrency(u.debt)}
                    </span>
                  </div>
                </div>

                {role === 'admin' && !u.isExempt && (
                  <button
                    type="button"
                    onClick={() => onQuickPayUnit?.(u.id)}
                    className="mt-3 w-full min-h-[44px] py-2 px-3 text-xs font-medium text-[#007A72] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {u.id} İçin Tahsilat Gir
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop apartment table */}
        <div className="hidden md:block mt-4 overflow-x-auto">
          {filteredUnits.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Arama ölçütlerine uygun daire bulunamadı.
            </div>
          ) : (
            <table className="w-full text-sm border-collapse whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 text-left">Daire</th>
                  <th className="py-2.5 px-3 text-left">Ad Soyad</th>
                  <th className="py-2.5 px-3 text-right">Devreden</th>
                  <th className="py-2.5 px-3 text-right">Yıllık Aidat</th>
                  <th className="py-2.5 px-3 text-right">Ödenen</th>
                  <th className="py-2.5 px-3 text-right">Kalan Borç / Fazla</th>
                  <th className="py-2.5 px-3 text-left">Durum</th>
                  {role === 'admin' && <th className="py-2.5 px-3 text-right">Hızlı İşlem</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{u.id}</td>
                    <td className="py-2.5 px-3 text-slate-800 whitespace-normal min-w-[160px]">
                      {u.residentName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatCurrency(u.openingBalance)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatCurrency(u.annualDue)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {formatCurrency(u.totalPaid)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${getUnitStatusClass(
                        u.status,
                      )}`}
                    >
                      {u.isExempt ? '0,00 ₺' : formatCurrency(u.debt)}
                    </td>
                    <td className={`py-2.5 px-3 text-xs ${getUnitStatusClass(u.status)}`}>
                      {getUnitStatusLabel(u.status)}
                    </td>
                    {role === 'admin' && (
                      <td className="py-2.5 px-3 text-right">
                        {!u.isExempt ? (
                          <button
                            type="button"
                            onClick={() => onQuickPayUnit?.(u.id)}
                            className="text-xs font-medium text-[#007A72] hover:text-[#0F2D40] cursor-pointer whitespace-nowrap"
                          >
                            Tahsilat Gir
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
    </div>
  );
};
