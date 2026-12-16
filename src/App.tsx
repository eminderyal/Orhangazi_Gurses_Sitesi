import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowDownToLine,
  BarChart3,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  LogOut,
  Menu,
  Printer,
  Receipt,
  Settings2,
  Wallet,
  X,
} from 'lucide-react';
import { AdminSection } from './components/AdminSection';
import { ArchiveSection } from './components/ArchiveSection';
import { DebtsSection } from './components/DebtsSection';
import { IncomeExpenseSection } from './components/IncomeExpenseSection';
import { LoginScreen } from './components/LoginScreen';
import { OverviewSection } from './components/OverviewSection';
import type { AuthStatus, ComputedLedger, IncomeType, SiteConfig, UserRole } from './types';

type TabId = 'overview' | 'debts' | 'income' | 'expense' | 'archive' | 'admin';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Session token & role live strictly in JS memory
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [adminAuthDetails, setAdminAuthDetails] = useState<AuthStatus | undefined>(undefined);

  const [ledger, setLedger] = useState<ComputedLedger | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [preselectedUnitId, setPreselectedUnitId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  const fetchAuthStatus = useCallback(async () => {
    setStatusError(null);
    try {
      const res = await fetch('/api/auth/status');
      if (!res.ok) throw new Error('Durum bilgisi alınamadı');
      const data = (await res.json()) as AuthStatus;
      setAuthStatus(data);
    } catch {
      setStatusError('Sunucu bağlantısı kurulamadı. Lütfen sayfayı yenileyin.');
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  const activeFiscalYear =
    ledger?.siteConfig.fiscalYear ?? authStatus?.siteConfig?.fiscalYear ?? 2026;
  const activePeriodNote =
    ledger?.siteConfig.periodNote ??
    authStatus?.siteConfig?.periodNote ??
    'Ocak–16 Aralık dönemi tam kayıt';

  useEffect(() => {
    document.title = `Orhangazi Gürses Sitesi — ${activeFiscalYear} Mali Yönetim Portalı`;
  }, [activeFiscalYear]);

  const handleLogout = useCallback(() => {
    setToken(null);
    setRole(null);
    setLedger(null);
    setAdminAuthDetails(undefined);
    setActiveTab('overview');
    setMobileMenuOpen(false);
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  const loadLedger = useCallback(
    async (activeToken: string, activeRole: UserRole) => {
      setLoadingLedger(true);
      setLedgerError(null);
      try {
        const [ledgerRes, sessionRes] = await Promise.all([
          fetch('/api/ledger', {
            headers: { Authorization: `Bearer ${activeToken}` },
          }),
          activeRole === 'admin'
            ? fetch('/api/auth/session', {
                headers: { Authorization: `Bearer ${activeToken}` },
              })
            : Promise.resolve(null),
        ]);

        if (ledgerRes.status === 401) {
          handleLogout();
          return;
        }
        if (!ledgerRes.ok) {
          throw new Error('Mali veriler yüklenemedi.');
        }

        const ledgerData = (await ledgerRes.json()) as ComputedLedger;
        setLedger(ledgerData);

        if (sessionRes && sessionRes.ok) {
          const sessionJson = (await sessionRes.json()) as { authStatus?: AuthStatus };
          if (sessionJson.authStatus) {
            setAdminAuthDetails(sessionJson.authStatus);
          }
        }
      } catch (err) {
        setLedgerError(err instanceof Error ? err.message : 'Veriler alınırken hata oluştu.');
      } finally {
        setLoadingLedger(false);
      }
    },
    [handleLogout],
  );

  const handleAuthenticated = (newToken: string, newRole: UserRole) => {
    setToken(newToken);
    setRole(newRole);
    setActiveTab(newRole === 'admin' ? 'admin' : 'overview');
    loadLedger(newToken, newRole);
  };

  const handleAddPayment = async (payload: {
    incomeType: IncomeType;
    unitId: string | null;
    amount: number;
    monthIndex: number;
    entryDate: string;
    method: string;
    note: string;
  }) => {
    if (!token) return;
    const res = await fetch('/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      handleLogout();
      throw new Error('Oturum süresi doldu.');
    }
    const data = (await res.json()) as { ledger?: ComputedLedger; error?: string };
    if (!res.ok || !data.ledger) {
      throw new Error(data.error || 'Tahsilat eklenemedi.');
    }
    setLedger(data.ledger);
  };

  const handleAddExpense = async (payload: {
    monthIndex: number;
    title: string;
    amount: number;
    entryDate: string;
    note: string;
  }) => {
    if (!token) return;
    const res = await fetch('/api/expenses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      handleLogout();
      throw new Error('Oturum süresi doldu.');
    }
    const data = (await res.json()) as { ledger?: ComputedLedger; error?: string };
    if (!res.ok || !data.ledger) {
      throw new Error(data.error || 'Harcama eklenemedi.');
    }
    setLedger(data.ledger);
  };

  const handleDeletePayment = async (id: number) => {
    if (!token) return;
    const res = await fetch(`/api/payments/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      handleLogout();
      return;
    }
    const data = (await res.json()) as { ledger?: ComputedLedger; error?: string };
    if (res.ok && data.ledger) {
      setLedger(data.ledger);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    if (!token) return;
    const res = await fetch(`/api/expenses/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      handleLogout();
      return;
    }
    const data = (await res.json()) as { ledger?: ComputedLedger; error?: string };
    if (res.ok && data.ledger) {
      setLedger(data.ledger);
    }
  };

  const handleDownloadExcel = async () => {
    if (!token || role !== 'admin') return;
    setDownloadingExcel(true);
    try {
      const res = await fetch('/api/export/xlsx', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) {
        throw new Error('Excel indirilemedi.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Orhangazi_Gurses_Sitesi_${activeFiscalYear}_Mali_Rapor.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleUpdatePasscodes = async (payload: {
    currentAdminPasscode: string;
    newResidentPasscode?: string;
    newAdminPasscode?: string;
  }) => {
    if (!token) throw new Error('Oturum bulunamadı.');
    const res = await fetch('/api/settings/passcodes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401 && res.headers.get('content-type')?.includes('application/json')) {
      const errData = (await res.json()) as { error?: string };
      throw new Error(errData.error || 'Yetkilendirme hatası.');
    }
    const data = (await res.json()) as { authStatus?: AuthStatus; error?: string };
    if (!res.ok || !data.authStatus) {
      throw new Error(data.error || 'Şifreler güncellenemedi.');
    }
    setAdminAuthDetails(data.authStatus);
    return data.authStatus;
  };

  const handleUpdateSiteConfig = async (payload: {
    fiscalYear: number;
    januaryDue: number;
    regularMonthDue: number;
    periodNote: string;
  }) => {
    if (!token) throw new Error('Oturum bulunamadı.');
    const res = await fetch('/api/settings/site-config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      handleLogout();
      throw new Error('Oturum süresi doldu.');
    }
    const data = (await res.json()) as {
      siteConfig?: SiteConfig;
      rolledOverFromYear?: number | null;
      authStatus?: AuthStatus;
      ledger?: ComputedLedger;
      error?: string;
    };
    if (!res.ok || !data.siteConfig || !data.ledger) {
      throw new Error(data.error || 'Mali yıl ve aidat tarifesi güncellenemedi.');
    }
    setLedger(data.ledger);
    if (data.authStatus) {
      setAuthStatus(data.authStatus);
      setAdminAuthDetails(data.authStatus);
    }
    return {
      siteConfig: data.siteConfig,
      rolledOverFromYear: data.rolledOverFromYear ?? null,
    };
  };

  const handleExportBackup = async () => {
    if (!token || role !== 'admin') return;
    const res = await fetch('/api/backup/export', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      handleLogout();
      return;
    }
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Orhangazi_Gurses_Sitesi_Yedek_${activeFiscalYear}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    if (!token || role !== 'admin') throw new Error('Yetki bulunamadı.');
    const rawText = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('Seçilen dosya geçerli bir JSON yedek dosyası değil.');
    }
    const res = await fetch('/api/backup/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(parsed),
    });
    if (res.status === 401) {
      handleLogout();
      throw new Error('Oturum süresi doldu.');
    }
    const data = (await res.json()) as {
      ledger?: ComputedLedger;
      authStatus?: AuthStatus;
      error?: string;
    };
    if (!res.ok || !data.ledger) {
      throw new Error(data.error || 'Yedek dosyası içe aktarılamadı.');
    }
    setLedger(data.ledger);
    if (data.authStatus) {
      setAuthStatus(data.authStatus);
      setAdminAuthDetails(data.authStatus);
    }
  };

  if (statusError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md w-full text-center space-y-4">
          <p className="text-sm text-red-700">{statusError}</p>
          <button
            type="button"
            onClick={fetchAuthStatus}
            className="min-h-[44px] px-5 py-2.5 bg-[#0F2D40] text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            Tekrar Dene
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Portal hazırlanıyor...</div>
      </div>
    );
  }

  if (!token || !role) {
    return <LoginScreen authStatus={authStatus} onAuthenticated={handleAuthenticated} />;
  }

  const navItems: Array<{ id: TabId; label: string; shortLabel: string; icon: React.ReactNode }> = [
    {
      id: 'overview',
      label: 'Genel Görünüm',
      shortLabel: 'Özet',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'debts',
      label: 'Aidat ve Borçlar',
      shortLabel: 'Borçlar',
      icon: <ClipboardList className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'income',
      label: 'Gelirler',
      shortLabel: 'Gelirler',
      icon: <Wallet className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'expense',
      label: 'Giderler',
      shortLabel: 'Giderler',
      icon: <Receipt className="w-4 h-4 shrink-0" />,
    },
    ...((ledger?.archives.length ?? 0) > 0
      ? [
          {
            id: 'archive' as TabId,
            label:
              ledger!.archives.length === 1
                ? `${ledger!.archives[0].fiscalYear} Arşivi`
                : `Arşiv (${ledger!.archives.length})`,
            shortLabel:
              ledger!.archives.length === 1
                ? `${ledger!.archives[0].fiscalYear} Arşivi`
                : 'Arşiv',
            icon: <Archive className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    ...(role === 'admin'
      ? [
          {
            id: 'admin' as TabId,
            label: 'Yönetim İşlemleri',
            shortLabel: 'Yönetim',
            icon: <Settings2 className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
  ];

  const activeTitle = navItems.find((n) => n.id === activeTab)?.label ?? 'Genel Görünüm';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 min-h-screen sticky top-0 h-screen justify-between">
        <div>
          <div className="px-5 py-5 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-5 h-5 text-[#0F2D40] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-sm text-slate-900 tracking-tight whitespace-nowrap">
                Orhangazi Gürses Sitesi
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {activeFiscalYear} Mali Portal · {role === 'admin' ? 'Site Yönetimi' : 'Site Sakini'}
            </p>
          </div>

          <nav className="p-3 space-y-1" aria-label="Ana menü">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F2D40] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-slate-200 space-y-2">
          {role === 'admin' && (
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#007A72] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{downloadingExcel ? 'Hazırlanıyor...' : 'Excel (.xlsx) İndir'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Çıkış Yap</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-50 w-72 max-w-[85vw] bg-white h-full flex flex-col justify-between p-4 border-r border-slate-200">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <div className="font-semibold text-sm text-slate-900">Orhangazi Gürses Sitesi</div>
                  <div className="text-xs text-slate-500">
                    {role === 'admin' ? 'Site Yönetimi' : 'Site Sakini'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                  aria-label="Menüyü kapat"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-3 space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                      activeTab === item.id
                        ? 'bg-[#0F2D40] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div className="pt-4 border-t border-slate-200 space-y-2">
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleDownloadExcel();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-white bg-[#007A72] rounded-lg"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  <span>Excel (.xlsx) İndir</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>Çıkış Yap</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-lg"
              aria-label="Menüyü aç"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                Orhangazi Gürses Sitesi
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{activeTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Yazdır / PDF</span>
            </button>
            {role === 'admin' ? (
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel}
                className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2D40] hover:bg-[#163d56] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{downloadingExcel ? 'Hazırlanıyor...' : '.xlsx İndir'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="lg:hidden min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Çıkış</span>
              </button>
            )}
          </div>
        </header>

        {/* Non-sticky mobile quick navigation strip (1-tap access, preserves <15% sticky height cap) */}
        <nav
          aria-label="Hızlı bölüm geçişi"
          className="no-print lg:hidden bg-white border-b border-slate-200 px-3 py-2"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[44px] flex-1 min-w-[74px] flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F2D40] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <main className="print-full flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {loadingLedger && !ledger ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : ledgerError ? (
            <div className="bg-white border border-red-200 rounded-xl p-6 text-center space-y-3">
              <p className="text-sm text-red-700">{ledgerError}</p>
              <button
                type="button"
                onClick={() => loadLedger(token, role)}
                className="min-h-[44px] px-4 py-2 bg-[#0F2D40] text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Yeniden Yükle
              </button>
            </div>
          ) : ledger ? (
            <>
              {activeTab === 'overview' && <OverviewSection ledger={ledger} />}
              {activeTab === 'debts' && (
                <DebtsSection
                  ledger={ledger}
                  role={role}
                  onQuickPayUnit={(selectedId) => {
                    setPreselectedUnitId(selectedId);
                    setActiveTab('admin');
                  }}
                />
              )}
              {activeTab === 'income' && (
                <IncomeExpenseSection
                  ledger={ledger}
                  role={role}
                  mode="income"
                  onDeletePayment={handleDeletePayment}
                />
              )}
              {activeTab === 'expense' && (
                <IncomeExpenseSection
                  ledger={ledger}
                  role={role}
                  mode="expense"
                  onDeleteExpense={handleDeleteExpense}
                />
              )}
              {activeTab === 'archive' && (
                <ArchiveSection
                  archives={ledger.archives}
                  role={role}
                  token={token}
                  onUnauthorized={handleLogout}
                />
              )}
              {activeTab === 'admin' && role === 'admin' && (
                <AdminSection
                  ledger={ledger}
                  authStatus={adminAuthDetails}
                  preselectedUnitId={preselectedUnitId}
                  onAddPayment={handleAddPayment}
                  onAddExpense={handleAddExpense}
                  onDeletePayment={handleDeletePayment}
                  onDeleteExpense={handleDeleteExpense}
                  onDownloadExcel={handleDownloadExcel}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onUpdatePasscodes={handleUpdatePasscodes}
                  onUpdateSiteConfig={handleUpdateSiteConfig}
                  downloadingExcel={downloadingExcel}
                />
              )}
            </>
          ) : null}
        </main>

        <footer className="no-print px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>{activePeriodNote} ve güncel panel girişlerine dayanır.</span>
          <span>Orhangazi Gürses Sitesi Yönetimi · {activeFiscalYear}</span>
        </footer>
      </div>
    </div>
  );
}
