import React, { useState } from 'react';
import { Building2, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { AuthStatus, SiteConfig, UserRole } from '../types';
import { formatCurrency } from '../utils/format';

interface LoginScreenProps {
  authStatus: AuthStatus;
  onAuthenticated: (token: string, role: UserRole) => void;
}

const FALLBACK_CONFIG: SiteConfig = {
  fiscalYear: 2026,
  januaryDue: 300,
  regularMonthDue: 400,
  annualDue: 4700,
  periodNote: '1 Ocak – 16 Aralık 2026 · Aralık aidat yükümlülüğü tam ay olarak hesaplanmıştır.',
};

export const LoginScreen: React.FC<LoginScreenProps> = ({ authStatus, onAuthenticated }) => {
  const siteConfig = authStatus.siteConfig ?? FALLBACK_CONFIG;

  const [selectedRole, setSelectedRole] = useState<UserRole>('resident');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);

  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupResidentPass, setSetupResidentPass] = useState('');
  const [showSetupPass, setShowSetupPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tariffSummary =
    siteConfig.januaryDue === siteConfig.regularMonthDue
      ? `Aylık ${formatCurrency(siteConfig.regularMonthDue)}`
      : `Ocak ${formatCurrency(siteConfig.januaryDue)} · Diğer ${formatCurrency(siteConfig.regularMonthDue)}`;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passcode.trim()) {
      setError('Lütfen giriş şifresini yazın.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: selectedRole, passcode }),
      });
      const data = (await res.json()) as { token?: string; role?: UserRole; error?: string };
      if (!res.ok || !data.token || !data.role) {
        setError(data.error || 'Giriş yapılamadı.');
        return;
      }
      onAuthenticated(data.token, data.role);
    } catch {
      setError('Sunucuya bağlanırken bir hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!authStatus.adminConfigured && setupAdminPass.trim().length < 6) {
      setError('Yönetim şifresi en az 6 karakter olmalıdır.');
      return;
    }
    if (!authStatus.residentConfigured && setupResidentPass.trim().length < 4) {
      setError('Site sakini ortak şifresi en az 4 karakter olmalıdır.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPasscode: setupAdminPass.trim(),
          residentPasscode: setupResidentPass.trim(),
        }),
      });
      const data = (await res.json()) as { token?: string; role?: UserRole; error?: string };
      if (!res.ok || !data.token || !data.role) {
        setError(data.error || 'Kurulum tamamlanamadı.');
        return;
      }
      onAuthenticated(data.token, data.role);
    } catch {
      setError('Sunucu ile bağlantı kurulamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="w-5 h-5 text-[#0F2D40] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-sm sm:text-base text-slate-900 tracking-tight truncate">
              Orhangazi Gürses Sitesi
            </span>
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            <span className="hidden sm:inline">{siteConfig.fiscalYear} Mali Şeffaflık Portalı</span>
            <span className="sm:hidden">{siteConfig.fiscalYear} Portal</span>
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="lg:col-span-5 bg-[#0F2D40] text-white p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs text-teal-200/90 font-medium tracking-wide">
                A, B, C, D, E Blokları · 58 Daire
              </p>
              <h1 className="mt-2.5 text-xl sm:text-2xl font-semibold leading-snug text-balance">
                {siteConfig.fiscalYear} Mali Durum ve Aidat Takip Portalı
              </h1>
              <p className="mt-3 text-sm text-slate-200 leading-relaxed">
                Site sakinleri ortak şifre ile giriş yaparak daire bazlı borç, alacak ve aylık gelir-gider dökümünü inceleyebilir. Site yönetimi tahsilat ve harcama kayıtlarını güncelleyip Excel raporu alabilir.
              </p>
              <p className="mt-3 text-xs text-teal-100/80 leading-relaxed">
                {siteConfig.periodNote}
              </p>
            </div>

            <div className="mt-6 sm:mt-8 pt-5 border-t border-white/15 space-y-2 text-xs text-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span>Dönem Kapsamı</span>
                <span className="font-mono text-white">{siteConfig.fiscalYear} Yılı</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Aidat Tarifesi</span>
                <span className="font-mono text-white text-right">{tariffSummary}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Yıllık Yükümlülük</span>
                <span className="font-mono text-white">{formatCurrency(siteConfig.annualDue)}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10">
            {authStatus.needsSetup ? (
              <div>
                <div className="flex items-center gap-2 text-[#0F2D40]">
                  <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <h2 className="text-lg sm:text-xl font-semibold">İlk Kurulum Şifrelerini Belirleyin</h2>
                </div>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Portal henüz yapılandırılmamış. İlk girişte yönetim paneli ve site sakinleri için iki ayrı erişim şifresi tanımlayın.
                </p>
                {authStatus.ephemeralRuntime && (
                  <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
                    Sunucusuz ortamda şifrelerin kalıcı olması için Vercel ayarlarından <span className="font-mono">ADMIN_PASSCODE</span> ve <span className="font-mono">RESIDENT_PASSCODE</span> ortam değişkenlerini eklemeniz önerilir.
                  </p>
                )}

                <form onSubmit={handleSetup} className="mt-5 space-y-4">
                  {!authStatus.adminConfigured && (
                    <div>
                      <label htmlFor="setup-admin-pass" className="block text-sm font-medium text-slate-700 mb-1.5">
                        Site Yönetimi Şifresi (en az 6 karakter)
                      </label>
                      <div className="relative">
                        <input
                          id="setup-admin-pass"
                          type={showSetupPass ? 'text' : 'password'}
                          value={setupAdminPass}
                          onChange={(e) => setSetupAdminPass(e.target.value)}
                          placeholder="Yönetim şifresi belirleyin"
                          className="w-full min-h-[44px] px-3.5 py-2.5 pr-11 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72] focus:border-[#007A72]"
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowSetupPass((v) => !v)}
                          className="absolute right-0 top-0 h-full min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700"
                          aria-label={showSetupPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                        >
                          {showSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {!authStatus.residentConfigured && (
                    <div>
                      <label htmlFor="setup-resident-pass" className="block text-sm font-medium text-slate-700 mb-1.5">
                        Site Sakini Ortak Şifresi (en az 4 karakter)
                      </label>
                      <input
                        id="setup-resident-pass"
                        type={showSetupPass ? 'text' : 'password'}
                        value={setupResidentPass}
                        onChange={(e) => setSetupResidentPass(e.target.value)}
                        placeholder="Tüm dairelerle paylaşılacak ortak şifre"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72] focus:border-[#007A72]"
                        autoComplete="new-password"
                        required
                      />
                    </div>
                  )}

                  {error && (
                    <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-[#0F2D40] hover:bg-[#163d56] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting ? 'Kurulum Kaydediliyor...' : 'Şifreleri Kaydet ve Yönetim Paneline Gir'}
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-slate-900">Portala Giriş Yap</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Erişim türünüzü seçip şifrenizi girin.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg" role="tablist" aria-label="Giriş Türü">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedRole === 'resident'}
                    onClick={() => {
                      setSelectedRole('resident');
                      setError(null);
                      setPasscode('');
                    }}
                    className={`min-h-[44px] py-2 px-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      selectedRole === 'resident'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Site Sakini Girişi
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedRole === 'admin'}
                    onClick={() => {
                      setSelectedRole('admin');
                      setError(null);
                      setPasscode('');
                    }}
                    className={`min-h-[44px] py-2 px-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      selectedRole === 'admin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Yönetim Paneli
                  </button>
                </div>

                <form onSubmit={handleLogin} className="mt-5 space-y-4">
                  <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-start sm:items-center gap-2 leading-relaxed">
                    {selectedRole === 'resident' ? (
                      <>
                        <KeyRound className="w-4 h-4 text-[#007A72] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                        <span>Site sakinleri için belirlenen ortak şifre ile tüm daire borç ve gelir-gider raporunu görüntüleyebilirsiniz.</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-[#0F2D40] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                        <span>Yönetim şifresi ile ödeme ve harcama girebilir, tarife düzenleyebilir ve .xlsx raporu indirebilirsiniz.</span>
                      </>
                    )}
                  </div>

                  <div>
                    <label htmlFor="login-passcode" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {selectedRole === 'resident' ? 'Site Sakini Ortak Şifresi' : 'Yönetim Şifresi'}
                    </label>
                    <div className="relative">
                      <input
                        id="login-passcode"
                        type={showPasscode ? 'text' : 'password'}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Şifrenizi girin"
                        className="w-full min-h-[44px] px-3.5 py-2.5 pr-11 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A72] focus:border-[#007A72]"
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((v) => !v)}
                        className="absolute right-0 top-0 h-full min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700"
                        aria-label={showPasscode ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      >
                        {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-[#0F2D40] hover:bg-[#163d56] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Doğrulanıyor...'
                      : selectedRole === 'resident'
                        ? 'Site Sakini Olarak Giriş Yap'
                        : 'Yönetim Paneline Giriş Yap'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="py-4 px-4 text-center text-xs text-slate-500">
        Orhangazi Gürses Sitesi Yönetimi · {siteConfig.fiscalYear} Mali Bilgilendirme Sistemi
      </footer>
    </div>
  );
};
