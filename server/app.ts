import express from 'express';
import {
  type AuthenticatedRequest,
  checkLoginRateLimit,
  clearFailedLogins,
  getAuthStatus,
  hashPasscode,
  recordFailedLogin,
  requireAdmin,
  requireAuth,
  setupInitialPasscodes,
  signSessionToken,
  type UserRole,
  verifyRolePasscode,
} from './auth.ts';
import {
  deleteExpenseById,
  deletePaymentById,
  getComputedLedger,
  getUnitById,
  type IncomeType,
  initDatabase,
  insertExpense,
  insertPayment,
  setAuthSetting,
  updateSiteConfig,
} from './db.ts';
import { buildLedgerWorkbookBuffer } from './excelExport.ts';

export function createApiApp(): express.Express {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json(getAuthStatus());
  });

  app.post('/api/auth/setup', (req, res) => {
    const body = req.body as { adminPasscode?: unknown; residentPasscode?: unknown };
    const adminPasscode = typeof body.adminPasscode === 'string' ? body.adminPasscode.trim() : '';
    const residentPasscode = typeof body.residentPasscode === 'string' ? body.residentPasscode.trim() : '';

    const result = setupInitialPasscodes(adminPasscode, residentPasscode);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const session = signSessionToken('admin');
    res.status(201).json({
      role: 'admin',
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    const rate = checkLoginRateLimit(clientIp);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Çok fazla hatalı deneme yaptınız. Lütfen ${rate.retryAfterSeconds ?? 60} saniye sonra tekrar deneyin.`,
      });
      return;
    }

    const status = getAuthStatus();
    if (status.needsSetup) {
      res.status(409).json({ error: 'Önce ilk kurulum şifrelerini belirlemeniz gerekiyor.' });
      return;
    }

    const body = req.body as { role?: unknown; passcode?: unknown };
    const role: UserRole | null =
      body.role === 'admin' ? 'admin' : body.role === 'resident' ? 'resident' : null;
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

    if (!role || !passcode) {
      res.status(400).json({ error: 'Lütfen giriş türü ve şifre bilgisini eksiksiz girin.' });
      return;
    }

    const valid = verifyRolePasscode(role, passcode);
    if (!valid) {
      recordFailedLogin(clientIp);
      res.status(401).json({ error: 'Girilen şifre hatalı. Lütfen kontrol edip tekrar deneyin.' });
      return;
    }

    clearFailedLogins(clientIp);
    const session = signSessionToken(role);
    res.json({
      role,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.get('/api/auth/session', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      role: req.auth?.role,
      expiresAt: (req.auth?.exp ?? 0) * 1000,
      authStatus: req.auth?.role === 'admin' ? getAuthStatus() : undefined,
    });
  });

  app.get('/api/ledger', requireAuth, (_req, res) => {
    const ledger = getComputedLedger();
    res.json(ledger);
  });

  app.post('/api/payments', requireAdmin, (req, res) => {
    const body = req.body as {
      incomeType?: unknown;
      unitId?: unknown;
      amount?: unknown;
      monthIndex?: unknown;
      entryDate?: unknown;
      method?: unknown;
      note?: unknown;
    };

    const incomeType: IncomeType | null =
      body.incomeType === 'aidat' || body.incomeType === 'rent' || body.incomeType === 'other'
        ? body.incomeType
        : null;
    if (!incomeType) {
      res.status(400).json({ error: 'Geçersiz gelir türü.' });
      return;
    }

    const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      res.status(400).json({ error: 'Tutar 0’dan büyük ve geçerli bir sayı olmalıdır.' });
      return;
    }

    const monthIndex = typeof body.monthIndex === 'number' ? body.monthIndex : Number(body.monthIndex);
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
      res.status(400).json({ error: 'Lütfen geçerli bir ay seçin.' });
      return;
    }

    const entryDate = typeof body.entryDate === 'string' ? body.entryDate.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      res.status(400).json({ error: 'Tarih YYYY-AA-GG formatında olmalıdır.' });
      return;
    }

    const allowedMethods = ['Havale / EFT', 'Nakit', 'Kredi Kartı'];
    const method =
      typeof body.method === 'string' && allowedMethods.includes(body.method.trim())
        ? body.method.trim()
        : 'Havale / EFT';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    let unitId: string | null = null;
    if (incomeType === 'aidat') {
      const requestedUnitId = typeof body.unitId === 'string' ? body.unitId.trim() : '';
      const unit = requestedUnitId ? getUnitById(requestedUnitId) : null;
      if (!unit) {
        res.status(400).json({ error: 'Aidat tahsilatı için geçerli bir daire seçmelisiniz.' });
        return;
      }
      unitId = unit.id;
    }

    const id = insertPayment({
      unitId,
      incomeType,
      amount,
      monthIndex,
      entryDate,
      method,
      note,
    });

    res.status(201).json({
      id,
      ledger: getComputedLedger(),
    });
  });

  app.delete('/api/payments/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Geçersiz kayıt numarası.' });
      return;
    }

    const deleted = deletePaymentById(id);
    if (!deleted) {
      res.status(404).json({ error: 'Silinecek tahsilat kaydı bulunamadı.' });
      return;
    }

    res.json({ ledger: getComputedLedger() });
  });

  app.post('/api/expenses', requireAdmin, (req, res) => {
    const body = req.body as {
      monthIndex?: unknown;
      title?: unknown;
      amount?: unknown;
      entryDate?: unknown;
      note?: unknown;
    };

    const monthIndex = typeof body.monthIndex === 'number' ? body.monthIndex : Number(body.monthIndex);
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
      res.status(400).json({ error: 'Lütfen geçerli bir ay seçin.' });
      return;
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    if (title.length < 2) {
      res.status(400).json({ error: 'Harcama kalemi adı en az 2 karakter olmalıdır.' });
      return;
    }

    const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      res.status(400).json({ error: 'Tutar 0’dan büyük ve geçerli bir sayı olmalıdır.' });
      return;
    }

    const entryDate = typeof body.entryDate === 'string' ? body.entryDate.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      res.status(400).json({ error: 'Tarih YYYY-AA-GG formatında olmalıdır.' });
      return;
    }

    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    const id = insertExpense({
      monthIndex,
      title,
      amount,
      entryDate,
      note,
    });

    res.status(201).json({
      id,
      ledger: getComputedLedger(),
    });
  });

  app.delete('/api/expenses/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Geçersiz gider numarası.' });
      return;
    }

    const deleted = deleteExpenseById(id);
    if (!deleted) {
      res.status(404).json({ error: 'Silinecek harcama kaydı bulunamadı.' });
      return;
    }

    res.json({ ledger: getComputedLedger() });
  });

  app.post('/api/settings/passcodes', requireAdmin, (req, res) => {
    const body = req.body as {
      currentAdminPasscode?: unknown;
      newResidentPasscode?: unknown;
      newAdminPasscode?: unknown;
    };

    const currentAdminPasscode =
      typeof body.currentAdminPasscode === 'string' ? body.currentAdminPasscode.trim() : '';
    if (!verifyRolePasscode('admin', currentAdminPasscode)) {
      res.status(401).json({ error: 'Mevcut yönetim şifresi doğrulanamadı.' });
      return;
    }

    const status = getAuthStatus();
    const newResidentPasscode =
      typeof body.newResidentPasscode === 'string' ? body.newResidentPasscode.trim() : '';
    const newAdminPasscode =
      typeof body.newAdminPasscode === 'string' ? body.newAdminPasscode.trim() : '';

    if (!newResidentPasscode && !newAdminPasscode) {
      res.status(400).json({ error: 'Güncellenecek en az bir yeni şifre girmelisiniz.' });
      return;
    }

    if (newResidentPasscode) {
      if (status.residentEnvManaged) {
        res.status(400).json({
          error: 'Site sakini şifresi ortam değişkeni (RESIDENT_PASSCODE) üzerinden yönetiliyor.',
        });
        return;
      }
      if (newResidentPasscode.length < 4) {
        res.status(400).json({ error: 'Site sakini şifresi en az 4 karakter olmalıdır.' });
        return;
      }
      if (verifyRolePasscode('admin', newResidentPasscode) || newResidentPasscode === newAdminPasscode) {
        res.status(400).json({ error: 'Site sakini şifresi yönetim şifresiyle aynı olamaz.' });
        return;
      }
      setAuthSetting('resident_hash', hashPasscode(newResidentPasscode));
    }

    if (newAdminPasscode) {
      if (status.adminEnvManaged) {
        res.status(400).json({
          error: 'Yönetim şifresi ortam değişkeni (ADMIN_PASSCODE) üzerinden yönetiliyor.',
        });
        return;
      }
      if (newAdminPasscode.length < 6) {
        res.status(400).json({ error: 'Yönetim şifresi en az 6 karakter olmalıdır.' });
        return;
      }
      if (verifyRolePasscode('resident', newAdminPasscode)) {
        res.status(400).json({ error: 'Yönetim şifresi site sakini şifresiyle aynı olamaz.' });
        return;
      }
      setAuthSetting('admin_hash', hashPasscode(newAdminPasscode));
    }

    res.json({ ok: true, authStatus: getAuthStatus() });
  });

  app.put('/api/settings/site-config', requireAdmin, (req, res) => {
    const body = req.body as {
      fiscalYear?: unknown;
      januaryDue?: unknown;
      regularMonthDue?: unknown;
      periodNote?: unknown;
    };

    const fiscalYear =
      typeof body.fiscalYear === 'number' ? body.fiscalYear : Number(body.fiscalYear);
    if (!Number.isInteger(fiscalYear) || fiscalYear < 2020 || fiscalYear > 2099) {
      res.status(400).json({ error: 'Mali yıl 2020 ile 2099 arasında geçerli bir yıl olmalıdır.' });
      return;
    }

    const januaryDue =
      typeof body.januaryDue === 'number' ? body.januaryDue : Number(body.januaryDue);
    if (!Number.isFinite(januaryDue) || januaryDue < 0 || januaryDue > 100_000) {
      res.status(400).json({ error: 'Ocak aidat tutarı geçerli bir sayı olmalıdır.' });
      return;
    }

    const regularMonthDue =
      typeof body.regularMonthDue === 'number' ? body.regularMonthDue : Number(body.regularMonthDue);
    if (!Number.isFinite(regularMonthDue) || regularMonthDue < 0 || regularMonthDue > 100_000) {
      res.status(400).json({ error: 'Diğer aylar aidat tutarı geçerli bir sayı olmalıdır.' });
      return;
    }

    const periodNote = typeof body.periodNote === 'string' ? body.periodNote.trim().slice(0, 200) : '';
    const siteConfig = updateSiteConfig({
      fiscalYear,
      januaryDue,
      regularMonthDue,
      periodNote:
        periodNote ||
        `1 Ocak – 31 Aralık ${fiscalYear} · Aylık aidat tarifesi üzerinden hesaplanmıştır.`,
    });

    res.json({
      siteConfig,
      authStatus: getAuthStatus(),
      ledger: getComputedLedger(),
    });
  });

  app.get('/api/export/xlsx', requireAdmin, async (_req, res) => {
    try {
      const ledger = getComputedLedger();
      const buffer = await buildLedgerWorkbookBuffer(ledger);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Orhangazi_Gurses_Sitesi_${ledger.siteConfig.fiscalYear}_Mali_Rapor.xlsx"`,
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      console.error('Excel export failed:', err);
      res.status(500).json({ error: 'Excel dosyası oluşturulurken bir hata meydana geldi.' });
    }
  });

  return app;
}
