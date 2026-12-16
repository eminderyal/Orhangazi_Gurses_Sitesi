import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  PlusCircle,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AuthStatus, ComputedLedger, IncomeType, SiteConfig } from '../types';
import { formatCurrency, getIncomeTypeLabel } from '../utils/format';
import { UnitMonthlyPaymentsMatrix } from './UnitMonthlyPaymentsMatrix';

interface AdminSectionProps {
  ledger: ComputedLedger;
  authStatus?: AuthStatus;
  preselectedUnitId?: string | null;
  onAddPayment: (payload: {
    incomeType: IncomeType;
    unitId: string | null;
    amount: number;
    monthIndex: number;
    entryDate: string;
    method: string;
    note: string;
  }) => Promise<void>;
  onAddExpense: (payload: {
    monthIndex: number;
    title: string;
    amount: number;
    entryDate: string;
    note: string;
  }) => Promise<void>;
  onDeletePayment: (id: number) => Promise<void>;
  onDeleteExpense: (id: number) => Promise<void>;
  onDownloadExcel: () => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
  onUpdatePasscodes: (payload: {
    currentAdminPasscode: string;
    newResidentPasscode?: string;
    newAdminPasscode?: string;
  }) => Promise<AuthStatus>;
  onUpdateSiteConfig: (payload: {
    fiscalYear: number;
    januaryDue: number;
    regularMonthDue: number;
    periodNote: string;
  }) => Promise<{ siteConfig: SiteConfig; rolledOverFromYear: number | null }>;
  downloadingExcel: boolean;
}

const EXPENSE_PRESETS = [
  'Elektrik Faturaları',
  'İnternet Faturası',
  'Asansör Bakım Hizmeti',
  'Temizlik Hizmeti',
  'Tesisat / Onarım',
  'Bahçe Bakımı',
];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const AdminSection: React.FC<AdminSectionProps> = ({
  ledger,
  authStatus: initialAuthStatus,
  preselectedUnitId,
  onAddPayment,
  onAddExpense,
  onDeletePayment,
  onDeleteExpense,
  onDownloadExcel,
  onExportBackup,
  onImportBackup,
  onUpdatePasscodes,
  onUpdateSiteConfig,
  downloadingExcel,
}) => {
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [incomeType, setIncomeType] = useState<IncomeType>('aidat');
  const [unitId, setUnitId] = useState<string>(preselectedUnitId || 'A-1');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMonth, setPayMonth] = useState<number>(11);
  const [payDate, setPayDate] = useState<string>(todayIso());
  const [payMethod, setPayMethod] = useState<string>('Havale / EFT');
  const [payNote, setPayNote] = useState<string>('');
  const [payBusy, setPayBusy] = useState(false);
  const [payFeedback, setPayFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [expMonth, setExpMonth] = useState<number>(11);
  const [expTitle, setExpTitle] = useState<string>('');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expDate, setExpDate] = useState<string>(todayIso());
  const [expNote, setExpNote] = useState<string>('');
  const [expBusy, setExpBusy] = useState(false);
  const [expFeedback, setExpFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [cfgFiscalYear, setCfgFiscalYear] = useState<string>(String(ledger.siteConfig.fiscalYear));
  const [cfgJanuaryDue, setCfgJanuaryDue] = useState<string>(String(ledger.siteConfig.januaryDue));
  const [cfgRegularDue, setCfgRegularDue] = useState<string>(String(ledger.siteConfig.regularMonthDue));
  const [cfgPeriodNote, setCfgPeriodNote] = useState<string>(ledger.siteConfig.periodNote);
  const [cfgBusy, setCfgBusy] = useState(false);
  const [cfgFeedback, setCfgFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [authStatus, setAuthStatus] = useState<AuthStatus | undefined>(initialAuthStatus);
  const [currentAdminPass, setCurrentAdminPass] = useState('');
  const [newResidentPass, setNewResidentPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passFeedback, setPassFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedUnitId) {
      setIncomeType('aidat');
      setUnitId(preselectedUnitId);
      setPayFeedback(null);
    }
  }, [preselectedUnitId]);

  useEffect(() => {
    if (initialAuthStatus) {
      setAuthStatus(initialAuthStatus);
    }
  }, [initialAuthStatus]);

  useEffect(() => {
    setCfgFiscalYear(String(ledger.siteConfig.fiscalYear));
    setCfgJanuaryDue(String(ledger.siteConfig.januaryDue));
    setCfgRegularDue(String(ledger.siteConfig.regularMonthDue));
    setCfgPeriodNote(ledger.siteConfig.periodNote);
  }, [ledger.siteConfig]);

  const selectedUnit = useMemo(
    () => ledger.units.find((u) => u.id === unitId) ?? null,
    [ledger.units, unitId],
  );

  const selectableUnits = useMemo(
    () => ledger.units.filter((u) => !u.isExempt),
    [ledger.units],
  );

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayFeedback(null);
    const parsedAmount = Number(payAmount.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setPayFeedback({ type: 'err', text: 'Lütfen 0’dan büyük geçerli bir tutar girin.' });
      return;
    }

    setPayBusy(true);
    try {
      await onAddPayment({
        incomeType,
        unitId: incomeType === 'aidat' ? unitId : null,
        amount: parsedAmount,
        monthIndex: payMonth,
        entryDate: payDate,
        method: payMethod,
        note: payNote.trim(),
      });
      setPayAmount('');
      setPayNote('');
      setPayFeedback({
        type: 'ok',
        text:
          incomeType === 'aidat'
            ? `${unitId} dairesi için ${formatCurrency(parsedAmount)} tahsilat kaydedildi.`
            : `${getIncomeTypeLabel(incomeType)} olarak ${formatCurrency(parsedAmount)} kaydedildi.`,
      });
    } catch (err) {
      setPayFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Tahsilat kaydedilemedi.',
      });
    } finally {
      setPayBusy(false);
    }
  };

  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpFeedback(null);
    const parsedAmount = Number(expAmount.replace(',', '.'));
    if (!expTitle.trim() || expTitle.trim().length < 2) {
      setExpFeedback({ type: 'err', text: 'Lütfen harcama kalemini yazın.' });
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setExpFeedback({ type: 'err', text: 'Lütfen 0’dan büyük geçerli bir tutar girin.' });
      return;
    }

    setExpBusy(true);
    try {
      await onAddExpense({
        monthIndex: expMonth,
        title: expTitle.trim(),
        amount: parsedAmount,
        entryDate: expDate,
        note: expNote.trim(),
      });
      setExpTitle('');
      setExpAmount('');
      setExpNote('');
      setExpFeedback({
        type: 'ok',
        text: `${ledger.months[expMonth]?.monthName ?? ''} ayı için ${formatCurrency(parsedAmount)} gider kaydedildi.`,
      });
    } catch (err) {
      setExpFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Harcama kaydedilemedi.',
      });
    } finally {
      setExpBusy(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassFeedback(null);
    if (!currentAdminPass.trim()) {
      setPassFeedback({ type: 'err', text: 'Doğrulama için mevcut yönetim şifrenizi yazın.' });
      return;
    }
    if (!newResidentPass.trim() && !newAdminPass.trim()) {
      setPassFeedback({ type: 'err', text: 'Güncellemek istediğiniz yeni şifreyi girin.' });
      return;
    }

    setPassBusy(true);
    try {
      const updated = await onUpdatePasscodes({
        currentAdminPasscode: currentAdminPass.trim(),
        newResidentPasscode: newResidentPass.trim() || undefined,
        newAdminPasscode: newAdminPass.trim() || undefined,
      });
      setAuthStatus(updated);
      setCurrentAdminPass('');
      setNewResidentPass('');
      setNewAdminPass('');
      setPassFeedback({ type: 'ok', text: 'Erişim şifreleri başarıyla güncellendi.' });
    } catch (err) {
      setPassFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Şifre güncellenemedi.',
      });
    } finally {
      setPassBusy(false);
    }
  };

  const handleSiteConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfgFeedback(null);

    const fiscalYear = Math.trunc(Number(cfgFiscalYear));
    const januaryDue = Number(cfgJanuaryDue.replace(',', '.'));
    const regularMonthDue = Number(cfgRegularDue.replace(',', '.'));
    const periodNote = cfgPeriodNote.trim();

    if (!Number.isInteger(fiscalYear) || fiscalYear < 2020 || fiscalYear > 2099) {
      setCfgFeedback({ type: 'err', text: 'Mali yıl 2020 ile 2099 arasında tam sayı olmalıdır.' });
      return;
    }
    if (!Number.isFinite(januaryDue) || januaryDue < 0 || !Number.isFinite(regularMonthDue) || regularMonthDue < 0) {
      setCfgFeedback({ type: 'err', text: 'Aidat tutarları 0 veya daha büyük geçerli sayılar olmalıdır.' });
      return;
    }
    if (periodNote.length < 3) {
      setCfgFeedback({ type: 'err', text: 'Lütfen karşılama sayfasında görünecek dönem notunu yazın.' });
      return;
    }

    setCfgBusy(true);
    try {
      const result = await onUpdateSiteConfig({
        fiscalYear,
        januaryDue,
        regularMonthDue,
        periodNote,
      });
      setCfgFeedback({
        type: 'ok',
        text:
          result.rolledOverFromYear !== null
            ? `${result.rolledOverFromYear} yılı tüm kayıtlarıyla Arşiv sekmesine aktarıldı ve sistem ${result.siteConfig.fiscalYear} mali yılına geçirildi.`
            : `${result.siteConfig.fiscalYear} mali yılı ve yıllık ${formatCurrency(result.siteConfig.annualDue)} aidat tarifesi kaydedildi; karşılama sayfası otomatik güncellendi.`,
      });
    } catch (err) {
      setCfgFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Mali yıl ve tarife ayarları kaydedilemedi.',
      });
    } finally {
      setCfgBusy(false);
    }
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupFeedback(null);
    setBackupBusy(true);
    try {
      await onImportBackup(file);
      setBackupFeedback({
        type: 'ok',
        text: 'Yedek dosyası başarıyla geri yüklendi; aktif yıl ve arşiv kayıtları güncellendi.',
      });
    } catch (err) {
      setBackupFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Yedek dosyası içe aktarılamadı.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const previewJanDue = Number(cfgJanuaryDue.replace(',', '.'));
  const previewRegDue = Number(cfgRegularDue.replace(',', '.'));
  const previewAnnualDue =
    Number.isFinite(previewJanDue) && previewJanDue >= 0 && Number.isFinite(previewRegDue) && previewRegDue >= 0
      ? previewJanDue + previewRegDue * 11
      : ledger.siteConfig.annualDue;

  const parsedTargetYear = Math.trunc(Number(cfgFiscalYear));
  const isYearRollover =
    Number.isInteger(parsedTargetYear) && parsedTargetYear > ledger.siteConfig.fiscalYear;

  const activeMonthDue =
    payMonth === 0 ? ledger.siteConfig.januaryDue : ledger.siteConfig.regularMonthDue;

  return (
    <div className="space-y-5 sm:space-y-6">
      {authStatus?.ephemeralRuntime && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 text-xs text-amber-950 space-y-2 leading-relaxed">
          <div className="font-semibold text-sm text-amber-900">
            Vercel Kalıcı Veritabanı Kurulumu (Önerilen)
          </div>
          <p>
            Şu anda Vercel geçici dosya sistemi (<span className="font-mono">/tmp</span>) kullanılıyor. Eklediğiniz tahsilat, harcama, yeni mali yıl ve arşiv kayıtlarının sunucu yeniden başlasa bile kalıcı saklanması için Vercel panelinde 2 adımlık bağlantıyı yapabilirsiniz:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-amber-900">
            <li>
              Vercel projenizde <span className="font-semibold">Storage → Browse Marketplace → Upstash for Redis</span> veritabanı oluşturup projenize bağlayın (<span className="font-mono">KV_REST_API_URL</span> ve <span className="font-mono">KV_REST_API_TOKEN</span> otomatik tanımlanır).
            </li>
            <li>
              <span className="font-semibold">Settings → Environment Variables</span> bölümüne <span className="font-mono">ADMIN_PASSCODE</span>, <span className="font-mono">RESIDENT_PASSCODE</span> ve <span className="font-mono">SESSION_SECRET</span> ekleyip <span className="font-semibold">Redeploy</span> yapın.
            </li>
          </ol>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Excel (.xlsx) Raporu ve Tam Yedekleme
            </h2>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-2xl">
              Tüm daire bakiyelerini, aylık ödeme çizelgesini, gelir-gider tablolarını ve tahsilat hareketlerini 6 çalışma sayfası halinde Excel olarak indirin veya tüm veritabanının (.json) yedeğini alın.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDownloadExcel}
              disabled={downloadingExcel}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#007A72] hover:bg-[#00645d] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>{downloadingExcel ? 'Excel Hazırlanıyor...' : 'Raporu .xlsx İndir'}</span>
            </button>

            <button
              type="button"
              onClick={onExportBackup}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tam Yedek (.json)</span>
            </button>

            <label className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{backupBusy ? 'Yükleniyor...' : 'Yedek Yükle (.json)'}</span>
              <input
                type="file"
                accept="application/json,.json"
                disabled={backupBusy}
                onChange={handleBackupFileChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {backupFeedback && (
          <div
            role="status"
            className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
              backupFeedback.type === 'ok'
                ? 'bg-teal-50 border border-teal-200 text-teal-800'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}
          >
            {backupFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
            <span>{backupFeedback.text}</span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
          <div className="flex items-center gap-2 text-[#0F2D40] mb-4">
            <PlusCircle className="w-5 h-5" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-semibold">Ödeme / Tahsilat Ekle</h2>
          </div>

          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Gelir türü">
              {(
                [
                  ['aidat', 'Aidat'],
                  ['rent', 'Kira Geliri'],
                  ['other', 'Diğer Gelir'],
                ] as Array<[IncomeType, string]>
              ).map(([typeKey, label]) => (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => setIncomeType(typeKey)}
                  className={`min-h-[40px] py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    incomeType === typeKey
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {incomeType === 'aidat' && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="pay-unit" className="text-sm font-medium text-slate-700">
                    Daire ve Sakin
                  </label>
                  {selectedUnit && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        selectedUnit.debt > 0 ? 'text-red-700 font-semibold' : 'text-teal-700 font-medium'
                      }`}
                    >
                      Kalan: {formatCurrency(selectedUnit.debt)}
                    </span>
                  )}
                </div>
                <select
                  id="pay-unit"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                >
                  {selectableUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.id} — {u.residentName} ({u.debt > 0 ? `Borç: ${formatCurrency(u.debt)}` : u.debt < 0 ? `Fazla: ${formatCurrency(-u.debt)}` : 'Borçsuz'})
                    </option>
                  ))}
                </select>

                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(activeMonthDue))}
                    className="min-h-[38px] px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer font-mono tabular-nums"
                  >
                    {formatCurrency(activeMonthDue)} (Aylık Aidat)
                  </button>
                  {selectedUnit && selectedUnit.debt > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayAmount(String(selectedUnit.debt))}
                      className="min-h-[38px] px-3 py-1.5 text-xs text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md cursor-pointer font-mono tabular-nums"
                    >
                      Kalan Borcu Doldur ({formatCurrency(selectedUnit.debt)})
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pay-amount" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tutar (₺)
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Örn. 400"
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                  required
                />
              </div>

              <div>
                <label htmlFor="pay-month" className="block text-sm font-medium text-slate-700 mb-1.5">
                  İşleneceği Ay
                </label>
                <select
                  id="pay-month"
                  value={payMonth}
                  onChange={(e) => setPayMonth(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                >
                  {ledger.months.map((m) => (
                    <option key={m.monthIndex} value={m.monthIndex}>
                      {m.monthName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pay-date" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Ödeme Tarihi
                </label>
                <input
                  id="pay-date"
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                  required
                />
              </div>

              <div>
                <label htmlFor="pay-method" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Ödeme Yöntemi
                </label>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                >
                  <option value="Havale / EFT">Havale / EFT</option>
                  <option value="Nakit">Nakit</option>
                  <option value="Kredi Kartı">Kredi Kartı</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pay-note" className="block text-sm font-medium text-slate-700 mb-1.5">
                Açıklama (isteğe bağlı)
              </label>
              <input
                id="pay-note"
                type="text"
                maxLength={200}
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Örn. Aralık ayı aidat ödemesi"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              />
            </div>

            {payFeedback && (
              <div
                role="status"
                className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                  payFeedback.type === 'ok'
                    ? 'bg-teal-50 border border-teal-200 text-teal-800'
                    : 'bg-red-50 border border-red-200 text-red-700'
                }`}
              >
                {payFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
                <span>{payFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={payBusy}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[#0F2D40] hover:bg-[#163d56] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              {payBusy ? 'Kaydediliyor...' : 'Tahsilatı Kaydet'}
            </button>
          </form>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
          <div className="flex items-center gap-2 text-[#0F2D40] mb-4">
            <Receipt className="w-5 h-5" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-semibold">Harcama / Gider Ekle</h2>
          </div>

          <form onSubmit={handleExpenseSubmit} className="space-y-4">
            <div>
              <label htmlFor="exp-title" className="block text-sm font-medium text-slate-700 mb-1.5">
                Harcama Kalemi
              </label>
              <input
                id="exp-title"
                type="text"
                maxLength={120}
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Örn. Elektrik Faturaları veya Asansör Onarım"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                required
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXPENSE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setExpTitle(preset)}
                    className="min-h-[36px] px-2.5 py-1 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-amount" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tutar (₺)
                </label>
                <input
                  id="exp-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="Örn. 1850.50"
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                  required
                />
              </div>

              <div>
                <label htmlFor="exp-month" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Harcama Ayı
                </label>
                <select
                  id="exp-month"
                  value={expMonth}
                  onChange={(e) => setExpMonth(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                >
                  {ledger.months.map((m) => (
                    <option key={m.monthIndex} value={m.monthIndex}>
                      {m.monthName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="exp-date" className="block text-sm font-medium text-slate-700 mb-1.5">
                Fatura / Harcama Tarihi
              </label>
              <input
                id="exp-date"
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                required
              />
            </div>

            <div>
              <label htmlFor="exp-note" className="block text-sm font-medium text-slate-700 mb-1.5">
                Açıklama / Belge No (isteğe bağlı)
              </label>
              <input
                id="exp-note"
                type="text"
                maxLength={200}
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder="Örn. Fatura no veya firma bilgisi"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              />
            </div>

            {expFeedback && (
              <div
                role="status"
                className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                  expFeedback.type === 'ok'
                    ? 'bg-teal-50 border border-teal-200 text-teal-800'
                    : 'bg-red-50 border border-red-200 text-red-700'
                }`}
              >
                {expFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
                <span>{expFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={expBusy}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[#0F2D40] hover:bg-[#163d56] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              {expBusy ? 'Kaydediliyor...' : 'Harcamayı Kaydet'}
            </button>
          </form>
        </section>
      </div>

      <UnitMonthlyPaymentsMatrix
        ledger={ledger}
        onQuickAddMonthlyPayment={onAddPayment}
      />

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">Son İşlenen Yönetim Kayıtları</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Eklenen tahsilat ve harcamaları buradan inceleyip hatalı olanları silebilirsiniz.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {ledger.payments.length} tahsilat · {ledger.expenses.length} harcama
          </span>
        </div>

        {ledger.payments.length === 0 && ledger.expenses.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg px-4">
            Henüz yönetim panelinden yeni tahsilat veya gider kaydı eklenmedi. Yukarıdaki formları kullanarak ilk kaydınızı oluşturabilirsiniz.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Tahsilatlar</h3>
              {ledger.payments.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 border border-dashed border-slate-200 rounded-lg text-center">
                  Yeni tahsilat kaydı yok.
                </p>
              ) : (
                <>
                  <div className="sm:hidden space-y-2">
                    {ledger.payments.map((p) => (
                      <div key={p.id} className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {p.unitId ? `${p.unitId} (${p.residentName})` : getIncomeTypeLabel(p.incomeType)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">{p.entryDate}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono tabular-nums font-semibold text-teal-700">
                            {formatCurrency(p.amount)}
                          </span>
                          <button
                            type="button"
                            disabled={deletingKey === `p-${p.id}`}
                            onClick={async () => {
                              setDeletingKey(`p-${p.id}`);
                              try {
                                await onDeletePayment(p.id);
                              } finally {
                                setDeletingKey(null);
                              }
                            }}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-700 hover:bg-red-50 rounded-md cursor-pointer disabled:opacity-50"
                            aria-label="Tahsilatı sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-2.5 text-left">Tarih</th>
                          <th className="py-2 px-2.5 text-left">Hedef</th>
                          <th className="py-2 px-2.5 text-right">Tutar</th>
                          <th className="py-2 px-2.5 text-right">Sil</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ledger.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-2.5 font-mono text-slate-600">{p.entryDate}</td>
                            <td className="py-2 px-2.5 text-slate-800">
                              {p.unitId ? `${p.unitId} (${p.residentName})` : getIncomeTypeLabel(p.incomeType)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-teal-700">
                              {formatCurrency(p.amount)}
                            </td>
                            <td className="py-2 px-2.5 text-right">
                              <button
                                type="button"
                                disabled={deletingKey === `p-${p.id}`}
                                onClick={async () => {
                                  setDeletingKey(`p-${p.id}`);
                                  try {
                                    await onDeletePayment(p.id);
                                  } finally {
                                    setDeletingKey(null);
                                  }
                                }}
                                className="text-red-700 hover:text-red-800 cursor-pointer disabled:opacity-50"
                                aria-label="Tahsilatı sil"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Harcamalar</h3>
              {ledger.expenses.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 border border-dashed border-slate-200 rounded-lg text-center">
                  Yeni harcama kaydı yok.
                </p>
              ) : (
                <>
                  <div className="sm:hidden space-y-2">
                    {ledger.expenses.map((ex) => (
                      <div key={ex.id} className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {ex.monthName} · {ex.title}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">{ex.entryDate}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                            {formatCurrency(ex.amount)}
                          </span>
                          <button
                            type="button"
                            disabled={deletingKey === `e-${ex.id}`}
                            onClick={async () => {
                              setDeletingKey(`e-${ex.id}`);
                              try {
                                await onDeleteExpense(ex.id);
                              } finally {
                                setDeletingKey(null);
                              }
                            }}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-700 hover:bg-red-50 rounded-md cursor-pointer disabled:opacity-50"
                            aria-label="Harcamayı sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-2.5 text-left">Tarih</th>
                          <th className="py-2 px-2.5 text-left">Kalem</th>
                          <th className="py-2 px-2.5 text-right">Tutar</th>
                          <th className="py-2 px-2.5 text-right">Sil</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ledger.expenses.map((ex) => (
                          <tr key={ex.id}>
                            <td className="py-2 px-2.5 font-mono text-slate-600">{ex.entryDate}</td>
                            <td className="py-2 px-2.5 text-slate-800 max-w-[200px] truncate">
                              {ex.monthName} · {ex.title}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatCurrency(ex.amount)}
                            </td>
                            <td className="py-2 px-2.5 text-right">
                              <button
                                type="button"
                                disabled={deletingKey === `e-${ex.id}`}
                                onClick={async () => {
                                  setDeletingKey(`e-${ex.id}`);
                                  try {
                                    await onDeleteExpense(ex.id);
                                  } finally {
                                    setDeletingKey(null);
                                  }
                                }}
                                className="text-red-700 hover:text-red-800 cursor-pointer disabled:opacity-50"
                                aria-label="Harcamayı sil"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-[#0F2D40]">
            <Calendar className="w-5 h-5" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-semibold">Mali Yıl ve Aidat Tarifesi</h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
            Hesaplanan Yıllık Aidat: {formatCurrency(previewAnnualDue)}
          </span>
        </div>
        <p className="text-xs text-slate-500 mb-4 leading-relaxed">
          Burada güncellediğiniz mali yıl, aylık aidat tutarları ve dönem açıklaması hem daire borç hesaplamalarını hem de portal karşılama (giriş) sayfasındaki bilgileri otomatik olarak günceller.
        </p>

        <form onSubmit={handleSiteConfigSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-fiscal-year" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mali Yıl
              </label>
              <input
                id="cfg-fiscal-year"
                type="number"
                min={ledger.siteConfig.fiscalYear}
                max={2099}
                step={1}
                inputMode="numeric"
                value={cfgFiscalYear}
                onChange={(e) => {
                  const val = e.target.value;
                  setCfgFiscalYear(val);
                  const nextYr = Math.trunc(Number(val));
                  if (Number.isInteger(nextYr) && nextYr > ledger.siteConfig.fiscalYear) {
                    setCfgPeriodNote(
                      `1 Ocak – 31 Aralık ${nextYr} · Aylık aidat tarifesi üzerinden hesaplanmıştır.`,
                    );
                  } else if (nextYr === ledger.siteConfig.fiscalYear) {
                    setCfgPeriodNote(ledger.siteConfig.periodNote);
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                required
              />
            </div>

            <div>
              <label htmlFor="cfg-jan-due" className="block text-xs font-medium text-slate-700 mb-1.5">
                Ocak Ayı Aidatı (₺)
              </label>
              <input
                id="cfg-jan-due"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={cfgJanuaryDue}
                onChange={(e) => setCfgJanuaryDue(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                required
              />
            </div>

            <div>
              <label htmlFor="cfg-reg-due" className="block text-xs font-medium text-slate-700 mb-1.5">
                Şubat–Aralık Aylık Aidat (₺)
              </label>
              <input
                id="cfg-reg-due"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={cfgRegularDue}
                onChange={(e) => setCfgRegularDue(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-period-note" className="block text-xs font-medium text-slate-700 mb-1.5">
              Karşılama Sayfası Dönem Notu
            </label>
            <input
              id="cfg-period-note"
              type="text"
              maxLength={200}
              value={cfgPeriodNote}
              onChange={(e) => setCfgPeriodNote(e.target.value)}
              placeholder="Örn. 1 Ocak – 31 Aralık 2027 · Aylık aidat tarifesi"
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              required
            />
          </div>

          {isYearRollover && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
              <span className="font-semibold">
                Yeni Mali Yıl Geçişi ({ledger.siteConfig.fiscalYear} → {parsedTargetYear}):
              </span>{' '}
              Kaydettiğinizde {ledger.siteConfig.fiscalYear} yılının tüm ödeme, harcama ve daire kayıtları ayrı bir <span className="font-semibold">{ledger.siteConfig.fiscalYear} Arşivi</span> sekmesine kaydedilir. Mevcut kasa bakiyesi ({formatCurrency(ledger.summary.cashLedgerBalance)}) ve dairelerin kalan borç/fazla ödemeleri {parsedTargetYear} yılına devredilerek yeni dönem başlatılır.
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              {cfgFeedback && (
                <div
                  role="status"
                  className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
                    cfgFeedback.type === 'ok'
                      ? 'bg-teal-50 border border-teal-200 text-teal-800'
                      : 'bg-red-50 border border-red-200 text-red-700'
                  }`}
                >
                  {cfgFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  <span>{cfgFeedback.text}</span>
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={cfgBusy}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-[#007A72] hover:bg-[#00645d] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {cfgBusy
                ? 'Kaydediliyor...'
                : isYearRollover
                  ? `${ledger.siteConfig.fiscalYear} Yılını Arşivle ve ${parsedTargetYear} Yılına Geç`
                  : 'Yıl ve Tarifeyi Güncelle'}
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex items-center gap-2 text-[#0F2D40] mb-2">
          <KeyRound className="w-5 h-5" aria-hidden="true" />
          <h2 className="text-base sm:text-lg font-semibold">Portal Erişim Şifrelerini Güncelle</h2>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Site sakinlerinin ortak giriş şifresini veya yönetim paneli şifresini buradan değiştirebilirsiniz.
        </p>

        <form onSubmit={handlePasscodeSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label htmlFor="cur-admin-pass" className="block text-xs font-medium text-slate-700 mb-1.5">
              Mevcut Yönetim Şifresi (Zorunlu)
            </label>
            <input
              id="cur-admin-pass"
              type="password"
              value={currentAdminPass}
              onChange={(e) => setCurrentAdminPass(e.target.value)}
              placeholder="Mevcut yönetim şifreniz"
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              autoComplete="current-password"
              required
            />
          </div>

          <div>
            <label htmlFor="new-resident-pass" className="block text-xs font-medium text-slate-700 mb-1.5">
              Yeni Site Sakini Ortak Şifresi
            </label>
            <input
              id="new-resident-pass"
              type="password"
              disabled={authStatus?.residentEnvManaged}
              value={newResidentPass}
              onChange={(e) => setNewResidentPass(e.target.value)}
              placeholder={
                authStatus?.residentEnvManaged
                  ? 'RESIDENT_PASSCODE ile yönetiliyor'
                  : 'Değiştirmek için yazın (min 4 karakter)'
              }
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              autoComplete="new-password"
            />
          </div>

          <div>
            <label htmlFor="new-admin-pass" className="block text-xs font-medium text-slate-700 mb-1.5">
              Yeni Yönetim Şifresi (isteğe bağlı)
            </label>
            <input
              id="new-admin-pass"
              type="password"
              disabled={authStatus?.adminEnvManaged}
              value={newAdminPass}
              onChange={(e) => setNewAdminPass(e.target.value)}
              placeholder={
                authStatus?.adminEnvManaged
                  ? 'ADMIN_PASSCODE ile yönetiliyor'
                  : 'Değiştirmek için yazın (min 6 karakter)'
              }
              className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#007A72]"
              autoComplete="new-password"
            />
          </div>

          <div className="md:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              {passFeedback && (
                <div
                  role="status"
                  className={`p-2.5 rounded-lg text-xs ${
                    passFeedback.type === 'ok'
                      ? 'bg-teal-50 border border-teal-200 text-teal-800'
                      : 'bg-red-50 border border-red-200 text-red-700'
                  }`}
                >
                  {passFeedback.text}
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={passBusy}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-[#0F2D40] hover:bg-[#163d56] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {passBusy ? 'Güncelleniyor...' : 'Şifreleri Güncelle'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
