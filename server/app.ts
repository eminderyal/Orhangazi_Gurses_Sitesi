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
  exportPortableBackup,
  getArchiveByYear,
  getComputedLedger,
  getUnitById,
  importPortableBackup,
  type IncomeType,
  initDatabase,
  insertExpense,
  insertPayment,
  type PortableBackupPayload,
  setAuthSettingsBatch,
  updateSiteConfigAndMaybeRollover,
} from './db.ts';
import { buildLedgerWorkbookBuffer } from './excelExport.ts';

function isValidBackupPayload(data: unknown): data is PortableBackupPayload {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Partial<PortableBackupPayload>;
  if (obj.version !== 1) return false;
  if (!obj.siteConfig || typeof obj.siteConfig !== 'object') return false;
  if (
    !Number.isInteger(obj.siteConfig.fiscalYear) ||
    obj.siteConfig.fiscalYear < 2020 ||
    obj.siteConfig.fiscalYear > 2099
  ) {
    return false;
  }
  if (
    typeof obj.siteConfig.januaryDue !== 'number' ||
    !Number.isFinite(obj.siteConfig.januaryDue) ||
    obj.siteConfig.januaryDue < 0
  ) {
    return false;
  }
  if (
    typeof obj.siteConfig.regularMonthDue !== 'number' ||
    !Number.isFinite(obj.siteConfig.regularMonthDue) ||
    obj.siteConfig.regularMonthDue < 0
  ) {
    return false;
  }
  if (typeof obj.siteConfig.periodNote !== 'string') return false;
  if (typeof obj.openingSiteBalance !== 'number' || !Number.isFinite(obj.openingSiteBalance)) {
    return false;
  }
  if (
    typeof obj.bankReconciliationDiff !== 'number' ||
    !Number.isFinite(obj.bankReconciliationDiff)
  ) {
    return false;
  }
  if (!Array.isArray(obj.units) || obj.units.length === 0) return false;
  if (!Array.isArray(obj.monthlyBase) || obj.monthlyBase.length !== 12) return false;
  if (!Array.isArray(obj.payments) || !Array.isArray(obj.expenses) || !Array.isArray(obj.archives)) {
    return false;
  }
  return true;
}

export function createApiApp(): express.Express {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', async (_req, res) => {
    try {
      res.json(await getAuthStatus());
    } catch (err) {
      console.error('Auth status error:', err);
      res.status(500).json({ error: 'Sunucu durum bilgisi alınamadı.' });
    }
  });

  app.post('/api/auth/setup', async (req, res) => {
    try {
      const body = req.body as { adminPasscode?: unknown; residentPasscode?: unknown };
      const adminPasscode = typeof body.adminPasscode === 'string' ? body.adminPasscode.trim() : '';
      const residentPasscode =
        typeof body.residentPasscode === 'string' ? body.residentPasscode.trim() : '';

      const result = await setupInitialPasscodes(adminPasscode, residentPasscode);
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
    } catch (err) {
      console.error('Auth setup error:', err);
      res.status(500).json({ error: 'Kurulum tamamlanamadı.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const clientIp = req.ip || 'unknown';
      const rate = checkLoginRateLimit(clientIp);
      if (!rate.allowed) {
        res.status(429).json({
          error: `Çok fazla hatalı deneme yaptınız. Lütfen ${rate.retryAfterSeconds ?? 60} saniye sonra tekrar deneyin.`,
        });
        return;
      }

      const status = await getAuthStatus();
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

      const valid = await verifyRolePasscode(role, passcode);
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
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Giriş sırasında sunucu hatası oluştu.' });
    }
  });

  app.get('/api/auth/session', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({
        role: req.auth?.role,
        expiresAt: (req.auth?.exp ?? 0) * 1000,
        authStatus: req.auth?.role === 'admin' ? await getAuthStatus() : undefined,
      });
    } catch (err) {
      console.error('Session error:', err);
      res.status(500).json({ error: 'Oturum bilgisi alınamadı.' });
    }
  });

  app.get('/api/ledger', requireAuth, async (_req, res) => {
    try {
      const ledger = await getComputedLedger();
      res.json(ledger);
    } catch (err) {
      console.error('Ledger fetch error:', err);
      res.status(500).json({ error: 'Mali veriler alınamadı.' });
    }
  });

  app.get('/api/archives/:year', requireAuth, async (req, res) => {
    try {
      const fiscalYear = Number(req.params.year);
      if (!Number.isInteger(fiscalYear) || fiscalYear < 2020 || fiscalYear > 2099) {
        res.status(400).json({ error: 'Geçersiz arşiv yılı.' });
        return;
      }
      const archive = await getArchiveByYear(fiscalYear);
      if (!archive) {
        res.status(404).json({ error: `${fiscalYear} yılı için arşiv kaydı bulunamadı.` });
        return;
      }
      res.json(archive);
    } catch (err) {
      console.error('Archive read error:', err);
      res.status(500).json({ error: 'Arşiv kaydı okunamadı.' });
    }
  });

  app.get('/api/archives/:year/xlsx', requireAdmin, async (req, res) => {
    try {
      const fiscalYear = Number(req.params.year);
      if (!Number.isInteger(fiscalYear) || fiscalYear < 2020 || fiscalYear > 2099) {
        res.status(400).json({ error: 'Geçersiz arşiv yılı.' });
        return;
      }
      const archive = await getArchiveByYear(fiscalYear);
      if (!archive) {
        res.status(404).json({ error: `${fiscalYear} yılı için arşiv kaydı bulunamadı.` });
        return;
      }
      const buffer = await buildLedgerWorkbookBuffer(archive.ledger);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Orhangazi_Gurses_Sitesi_${fiscalYear}_Arsiv_Rapor.xlsx"`,
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      console.error('Archive Excel export error:', err);
      res.status(500).json({ error: 'Arşiv Excel dosyası oluşturulamadı.' });
    }
  });

  app.post('/api/payments', requireAdmin, async (req, res) => {
    try {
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

      const monthIndex =
        typeof body.monthIndex === 'number' ? body.monthIndex : Number(body.monthIndex);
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
        const unit = requestedUnitId ? await getUnitById(requestedUnitId) : null;
        if (!unit) {
          res.status(400).json({ error: 'Aidat tahsilatı için geçerli bir daire seçmelisiniz.' });
          return;
        }
        unitId = unit.id;
      }

      const id = await insertPayment({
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
        ledger: await getComputedLedger(),
      });
    } catch (err) {
      console.error('Insert payment error:', err);
      res.status(500).json({ error: 'Tahsilat kaydedilemedi.' });
    }
  });

  app.delete('/api/payments/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Geçersiz kayıt numarası.' });
        return;
      }

      const deleted = await deletePaymentById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Silinecek tahsilat kaydı bulunamadı.' });
        return;
      }

      res.json({ ledger: await getComputedLedger() });
    } catch (err) {
      console.error('Delete payment error:', err);
      res.status(500).json({ error: 'Tahsilat silinemedi.' });
    }
  });

  app.post('/api/expenses', requireAdmin, async (req, res) => {
    try {
      const body = req.body as {
        monthIndex?: unknown;
        title?: unknown;
        amount?: unknown;
        entryDate?: unknown;
        note?: unknown;
      };

      const monthIndex =
        typeof body.monthIndex === 'number' ? body.monthIndex : Number(body.monthIndex);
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

      const id = await insertExpense({
        monthIndex,
        title,
        amount,
        entryDate,
        note,
      });

      res.status(201).json({
        id,
        ledger: await getComputedLedger(),
      });
    } catch (err) {
      console.error('Insert expense error:', err);
      res.status(500).json({ error: 'Harcama kaydedilemedi.' });
    }
  });

  app.delete('/api/expenses/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Geçersiz gider numarası.' });
        return;
      }

      const deleted = await deleteExpenseById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Silinecek harcama kaydı bulunamadı.' });
        return;
      }

      res.json({ ledger: await getComputedLedger() });
    } catch (err) {
      console.error('Delete expense error:', err);
      res.status(500).json({ error: 'Harcama silinemedi.' });
    }
  });

  app.post('/api/settings/passcodes', requireAdmin, async (req, res) => {
    try {
      const body = req.body as {
        currentAdminPasscode?: unknown;
        newResidentPasscode?: unknown;
        newAdminPasscode?: unknown;
      };

      const currentAdminPasscode =
        typeof body.currentAdminPasscode === 'string' ? body.currentAdminPasscode.trim() : '';
      if (!(await verifyRolePasscode('admin', currentAdminPasscode))) {
        res.status(401).json({ error: 'Mevcut yönetim şifresi doğrulanamadı.' });
        return;
      }

      const status = await getAuthStatus();
      const newResidentPasscode =
        typeof body.newResidentPasscode === 'string' ? body.newResidentPasscode.trim() : '';
      const newAdminPasscode =
        typeof body.newAdminPasscode === 'string' ? body.newAdminPasscode.trim() : '';

      if (!newResidentPasscode && !newAdminPasscode) {
        res.status(400).json({ error: 'Güncellenecek en az bir yeni şifre girmelisiniz.' });
        return;
      }

      const updates: Record<string, string> = {};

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
        if (
          (await verifyRolePasscode('admin', newResidentPasscode)) ||
          newResidentPasscode === newAdminPasscode
        ) {
          res.status(400).json({ error: 'Site sakini şifresi yönetim şifresiyle aynı olamaz.' });
          return;
        }
        updates.resident_hash = hashPasscode(newResidentPasscode);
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
        if (await verifyRolePasscode('resident', newAdminPasscode)) {
          res.status(400).json({ error: 'Yönetim şifresi site sakini şifresiyle aynı olamaz.' });
          return;
        }
        updates.admin_hash = hashPasscode(newAdminPasscode);
      }

      await setAuthSettingsBatch(updates);
      res.json({ ok: true, authStatus: await getAuthStatus() });
    } catch (err) {
      console.error('Update passcodes error:', err);
      res.status(500).json({ error: 'Şifreler güncellenemedi.' });
    }
  });

  app.put('/api/settings/site-config', requireAdmin, async (req, res) => {
    try {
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
        typeof body.regularMonthDue === 'number'
          ? body.regularMonthDue
          : Number(body.regularMonthDue);
      if (!Number.isFinite(regularMonthDue) || regularMonthDue < 0 || regularMonthDue > 100_000) {
        res.status(400).json({ error: 'Diğer aylar aidat tutarı geçerli bir sayı olmalıdır.' });
        return;
      }

      const periodNote = typeof body.periodNote === 'string' ? body.periodNote.trim().slice(0, 200) : '';
      const result = await updateSiteConfigAndMaybeRollover({
        fiscalYear,
        januaryDue,
        regularMonthDue,
        periodNote:
          periodNote ||
          `1 Ocak – 31 Aralık ${fiscalYear} · Aylık aidat tarifesi üzerinden hesaplanmıştır.`,
      });

      res.json({
        siteConfig: result.siteConfig,
        rolledOverFromYear: result.rolledOverFromYear,
        authStatus: await getAuthStatus(),
        ledger: result.ledger,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Mali yıl ayarları güncellenemedi.';
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/backup/export', requireAdmin, async (_req, res) => {
    try {
      const backup = await exportPortableBackup();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Orhangazi_Gurses_Sitesi_Yedek_${backup.siteConfig.fiscalYear}.json"`,
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(JSON.stringify(backup, null, 2));
    } catch (err) {
      console.error('Backup export error:', err);
      res.status(500).json({ error: 'Yedek dosyası oluşturulamadı.' });
    }
  });

  app.post('/api/backup/import', requireAdmin, async (req, res) => {
    try {
      if (!isValidBackupPayload(req.body)) {
        res.status(400).json({ error: 'Geçersiz veya bozuk yedek dosyası biçimi.' });
        return;
      }
      const ledger = await importPortableBackup(req.body);
      res.json({
        ledger,
        authStatus: await getAuthStatus(),
      });
    } catch (err) {
      console.error('Backup import error:', err);
      res.status(500).json({ error: 'Yedek dosyası içe aktarılamadı.' });
    }
  });

  app.get('/api/export/xlsx', requireAdmin, async (_req, res) => {
    try {
      const ledger = await getComputedLedger();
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
