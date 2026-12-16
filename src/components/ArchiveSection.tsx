import React, { useEffect, useState } from 'react';
import { Archive, FileSpreadsheet } from 'lucide-react';
import type { ArchivedFiscalYear, ArchiveMeta, UserRole } from '../types';
import { formatCurrency } from '../utils/format';
import { DebtsSection } from './DebtsSection';
import { IncomeExpenseSection } from './IncomeExpenseSection';
import { OverviewSection } from './OverviewSection';
import { UnitMonthlyPaymentsMatrix } from './UnitMonthlyPaymentsMatrix';

interface ArchiveSectionProps {
  archives: ArchiveMeta[];
  role: UserRole;
  token: string;
  onUnauthorized: () => void;
}

type ArchiveSubTab = 'overview' | 'debts' | 'matrix' | 'income' | 'expense';

export const ArchiveSection: React.FC<ArchiveSectionProps> = ({
  archives,
  role,
  token,
  onUnauthorized,
}) => {
  const [selectedYear, setSelectedYear] = useState<number | null>(
    archives[0]?.fiscalYear ?? null,
  );
  const [subTab, setSubTab] = useState<ArchiveSubTab>('overview');
  const [archiveData, setArchiveData] = useState<ArchivedFiscalYear | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (archives.length > 0 && (selectedYear === null || !archives.some((a) => a.fiscalYear === selectedYear))) {
      setSelectedYear(archives[0].fiscalYear);
    }
  }, [archives, selectedYear]);

  useEffect(() => {
    if (selectedYear === null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/archives/${selectedYear}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (res.status === 401) {
          onUnauthorized();
          return null;
        }
        if (!res.ok) {
          throw new Error(`${selectedYear} yılı arşivi yüklenemedi.`);
        }
        return (await res.json()) as ArchivedFiscalYear;
      })
      .then((data) => {
        if (!cancelled && data) {
          setArchiveData(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Arşiv yüklenirken hata oluştu.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedYear, token, onUnauthorized]);

  const handleDownloadArchiveExcel = async () => {
    if (selectedYear === null || role !== 'admin') return;
    setDownloading(true);
    try {
      const res = await fetch(`/api/archives/${selectedYear}/xlsx`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Orhangazi_Gurses_Sitesi_${selectedYear}_Arsiv_Rapor.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  if (archives.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2">
        <Archive className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900">Henüz Arşivlenmiş Mali Yıl Yok</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
          Yönetim İşlemleri bölümünden yeni bir mali yıla geçildiğinde, önceki yılın tüm gelir, gider ve daire borç kayıtları otomatik olarak burada arşivlenir.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#0F2D40]">
              <Archive className="w-5 h-5" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-semibold">
                Geçmiş Mali Yıl Arşivi ({selectedYear})
              </h2>
            </div>
            {archiveData && (
              <p className="mt-1 text-xs text-slate-500">
                Arşivlenme tarihi:{' '}
                {new Date(archiveData.archivedAt).toLocaleDateString('tr-TR', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}{' '}
                · Dönem sonu kasa: {formatCurrency(archiveData.ledger.summary.cashLedgerBalance)} · Salt okunur
              </p>
            )}
          </div>

          {role === 'admin' && selectedYear !== null && (
            <button
              type="button"
              onClick={handleDownloadArchiveExcel}
              disabled={downloading}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#007A72] hover:bg-[#00645d] disabled:opacity-60 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>
                {downloading ? 'Hazırlanıyor...' : `${selectedYear} Arşivini .xlsx İndir`}
              </span>
            </button>
          )}
        </div>

        {/* Archived year selector */}
        <div className="flex flex-wrap items-center gap-2">
          {archives.map((a) => {
            const active = a.fiscalYear === selectedYear;
            return (
              <button
                key={a.fiscalYear}
                type="button"
                onClick={() => setSelectedYear(a.fiscalYear)}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F2D40] text-white border-[#0F2D40]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {a.fiscalYear} Mali Yılı Arşivi
              </button>
            );
          })}
        </div>

        {/* Sub-view switcher for the selected archived year */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100">
          {(
            [
              ['overview', 'Genel Özet'],
              ['debts', 'Daire Borçları'],
              ['matrix', 'Aylık Ödeme Çizelgesi'],
              ['income', 'Gelirler'],
              ['expense', 'Giderler'],
            ] as Array<[ArchiveSubTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                subTab === id
                  ? 'bg-[#007A72] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-xl p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : archiveData ? (
        <>
          {subTab === 'overview' && <OverviewSection ledger={archiveData.ledger} />}
          {subTab === 'debts' && <DebtsSection ledger={archiveData.ledger} role="resident" />}
          {subTab === 'matrix' && (
            <UnitMonthlyPaymentsMatrix ledger={archiveData.ledger} readOnly />
          )}
          {subTab === 'income' && (
            <IncomeExpenseSection ledger={archiveData.ledger} role="resident" mode="income" />
          )}
          {subTab === 'expense' && (
            <IncomeExpenseSection ledger={archiveData.ledger} role="resident" mode="expense" />
          )}
        </>
      ) : null}
    </div>
  );
};
