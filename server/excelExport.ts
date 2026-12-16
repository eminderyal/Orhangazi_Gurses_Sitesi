import ExcelJS from 'exceljs';
import type { ComputedLedger } from './db.ts';

const CURRENCY_FMT = '#,##0.00 "₺"';
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F2D40' },
};
const SUBHEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEDF3F7' },
};
const TOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF1F5F9' },
};

function styleHeaderRow(row: ExcelJS.Row): void {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
}

function styleTotalRow(row: ExcelJS.Row): void {
  row.height = 22;
  row.eachCell((cell) => {
    cell.fill = TOTAL_FILL;
    cell.font = { bold: true, color: { argb: 'FF0F2D40' }, size: 11 };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'double', color: { argb: 'FF0F2D40' } },
    };
  });
}

function statusLabel(status: string): string {
  switch (status) {
    case 'debt':
      return 'Borçlu';
    case 'credit':
      return 'Fazla Ödeme';
    case 'exempt':
      return 'Muaf';
    default:
      return 'Borçsuz';
  }
}

function incomeTypeLabel(type: string): string {
  switch (type) {
    case 'aidat':
      return 'Aidat';
    case 'rent':
      return 'Kira Geliri';
    default:
      return 'Diğer Gelir';
  }
}

export async function buildLedgerWorkbookBuffer(ledger: ComputedLedger): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Orhangazi Gürses Sitesi Yönetimi';
  workbook.created = new Date();
  const year = ledger.siteConfig.fiscalYear;

  // 1. Genel Özet
  const summarySheet = workbook.addWorksheet('Genel Özet');
  summarySheet.columns = [
    { key: 'label', width: 34 },
    { key: 'value', width: 22 },
    { key: 'note', width: 42 },
  ];

  const titleRow = summarySheet.addRow([`Orhangazi Gürses Sitesi — ${year} Mali Rapor Özeti`]);
  titleRow.font = { bold: true, size: 14, color: { argb: 'FF0F2D40' } };
  summarySheet.mergeCells('A1:C1');
  summarySheet.addRow([
    `Rapor Tarihi: ${new Date().toLocaleDateString('tr-TR')} · Aidat Tarifesi: Ocak ${ledger.siteConfig.januaryDue} ₺, Diğer Aylar ${ledger.siteConfig.regularMonthDue} ₺ (Yıllık ${ledger.siteConfig.annualDue} ₺)`,
  ]);
  summarySheet.addRow([]);

  const kpiHeader = summarySheet.addRow(['Mali Gösterge', 'Tutar (₺)', 'Açıklama']);
  styleHeaderRow(kpiHeader);
  kpiHeader.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };

  const kpiRows: Array<[string, number, string]> = [
    [`Açılış Bakiyesi (1 Ocak ${year})`, ledger.openingBalance, 'Önceki dönemden devreden site kasası'],
    ['Toplam Gelir (Aidat + Kira + Diğer)', ledger.summary.totalIncome, `${year} yılı tüm tahsilat ve gelirler`],
    ['Toplam Gider', ledger.summary.totalExpense, `${year} yılı tüm onaylı harcamalar`],
    ['Hesaplanan Kasa Bakiyesi', ledger.summary.bankBalance, 'Açılış + Net dönem hareketi'],
    ['Tahsil Edilecek Toplam Aidat', ledger.summary.totalReceivableDebt, 'Borçlu dairelerin toplam kalan borcu'],
    ['Toplam Fazla Ödeme Bakiyesi', ledger.summary.totalOverpaymentCredit, 'Alacaklı dairelerin fazla ödeme toplamı'],
  ];

  kpiRows.forEach(([label, val, note]) => {
    const r = summarySheet.addRow([label, val, note]);
    r.getCell(2).numFmt = CURRENCY_FMT;
    r.getCell(2).alignment = { horizontal: 'right' };
  });

  summarySheet.addRow([]);
  const blockSectionRow = summarySheet.addRow(['Blok Bazlı Aidat ve Alacak Özeti']);
  blockSectionRow.font = { bold: true, size: 12, color: { argb: 'FF0F2D40' } };

  const blockHeader = summarySheet.addRow(['Blok', 'Daire Sayısı', 'Borçlu Daire', 'Toplam Alacak (₺)', 'Fazla Ödeme (₺)', 'Toplam Ödenen (₺)']);
  summarySheet.columns = [
    { key: 'c1', width: 34 },
    { key: 'c2', width: 20 },
    { key: 'c3', width: 22 },
    { key: 'c4', width: 22 },
    { key: 'c5', width: 22 },
    { key: 'c6', width: 22 },
  ];
  styleHeaderRow(blockHeader);
  [2, 3, 4, 5, 6].forEach((idx) => {
    blockHeader.getCell(idx).alignment = { vertical: 'middle', horizontal: 'right' };
  });

  ledger.blocks.forEach((b) => {
    const r = summarySheet.addRow([
      `${b.block} Blok`,
      b.unitCount,
      b.debtorCount,
      b.totalDebt,
      b.totalCredit,
      b.totalPaid,
    ]);
    [4, 5, 6].forEach((idx) => {
      r.getCell(idx).numFmt = CURRENCY_FMT;
      r.getCell(idx).alignment = { horizontal: 'right' };
    });
    [2, 3].forEach((idx) => {
      r.getCell(idx).alignment = { horizontal: 'right' };
    });
  });

  // 2. Daire Aidat ve Borçlar
  const unitsSheet = workbook.addWorksheet('Daire Aidat ve Borçlar');
  unitsSheet.columns = [
    { width: 12 },
    { width: 10 },
    { width: 28 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 16 },
  ];
  const uHead = unitsSheet.addRow([
    'Daire',
    'Blok',
    'Ad Soyad',
    'Devreden (₺)',
    'Yıllık Aidat (₺)',
    '16 Aralık Baz',
    'Panel Tahsilat',
    'Toplam Ödenen',
    'Kalan Borç / Fazla',
    'Durum',
  ]);
  styleHeaderRow(uHead);
  [4, 5, 6, 7, 8, 9].forEach((idx) => {
    uHead.getCell(idx).alignment = { vertical: 'middle', horizontal: 'right' };
  });

  ledger.units.forEach((u) => {
    const r = unitsSheet.addRow([
      u.id,
      u.block,
      u.residentName,
      u.openingBalance,
      u.annualDue,
      u.basePaid,
      u.manualPaid,
      u.totalPaid,
      u.isExempt ? 0 : u.debt,
      statusLabel(u.status),
    ]);
    [4, 5, 6, 7, 8, 9].forEach((idx) => {
      r.getCell(idx).numFmt = CURRENCY_FMT;
      r.getCell(idx).alignment = { horizontal: 'right' };
    });
  });

  const uTotal = unitsSheet.addRow([
    'TOPLAM',
    '',
    `${ledger.units.length} Daire`,
    ledger.units.reduce((s, u) => s + u.openingBalance, 0),
    ledger.units.reduce((s, u) => s + u.annualDue, 0),
    ledger.units.reduce((s, u) => s + u.basePaid, 0),
    ledger.units.reduce((s, u) => s + u.manualPaid, 0),
    ledger.units.reduce((s, u) => s + u.totalPaid, 0),
    ledger.units.reduce((s, u) => s + (u.isExempt ? 0 : u.debt), 0),
    '',
  ]);
  styleTotalRow(uTotal);
  [4, 5, 6, 7, 8, 9].forEach((idx) => {
    uTotal.getCell(idx).numFmt = CURRENCY_FMT;
    uTotal.getCell(idx).alignment = { horizontal: 'right' };
  });

  // 3. Daire Aylık Ödemeler (Matrix)
  const matrixSheet = workbook.addWorksheet('Daire Aylık Ödemeler');
  matrixSheet.columns = [
    { width: 10 },
    { width: 26 },
    { width: 16 },
    ...Array.from({ length: 12 }, () => ({ width: 13 })),
    { width: 16 },
    { width: 16 },
  ];
  const monthNames = ledger.months.map((m) => m.monthName);
  const mxHead = matrixSheet.addRow([
    'Daire',
    'Ad Soyad',
    year === 2026 ? '16 Aralık Baz' : 'Başlangıç Baz',
    ...monthNames,
    'Toplam Ödenen',
    'Kalan Borç',
  ]);
  styleHeaderRow(mxHead);
  for (let i = 3; i <= 17; i++) {
    mxHead.getCell(i).alignment = { vertical: 'middle', horizontal: 'right' };
  }

  ledger.units.forEach((u) => {
    const r = matrixSheet.addRow([
      u.id,
      u.residentName,
      u.basePaid,
      ...u.monthlyPayments,
      u.totalPaid,
      u.isExempt ? 0 : u.debt,
    ]);
    for (let i = 3; i <= 17; i++) {
      r.getCell(i).numFmt = CURRENCY_FMT;
      r.getCell(i).alignment = { horizontal: 'right' };
    }
  });

  const mxMonthTotals = Array.from({ length: 12 }, (_, idx) =>
    ledger.units.reduce((s, u) => s + (u.monthlyPayments[idx] ?? 0), 0),
  );
  const mxTotal = matrixSheet.addRow([
    'TOPLAM',
    `${ledger.units.length} Daire`,
    ledger.units.reduce((s, u) => s + u.basePaid, 0),
    ...mxMonthTotals,
    ledger.units.reduce((s, u) => s + u.totalPaid, 0),
    ledger.units.reduce((s, u) => s + (u.isExempt ? 0 : u.debt), 0),
  ]);
  styleTotalRow(mxTotal);
  for (let i = 3; i <= 17; i++) {
    mxTotal.getCell(i).numFmt = CURRENCY_FMT;
    mxTotal.getCell(i).alignment = { horizontal: 'right' };
  }

  // 4. Aylık Gelir-Gider
  const monthsSheet = workbook.addWorksheet('Aylık Gelir-Gider');
  monthsSheet.columns = [
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];
  const mHead = monthsSheet.addRow([
    'Ay',
    'Aidat Geliri (₺)',
    'Kira Geliri (₺)',
    'Diğer Gelir (₺)',
    'Toplam Gelir (₺)',
    'Toplam Gider (₺)',
    'Net Hareket (₺)',
    'Kalan Bakiye (₺)',
  ]);
  styleHeaderRow(mHead);
  [2, 3, 4, 5, 6, 7, 8].forEach((idx) => {
    mHead.getCell(idx).alignment = { vertical: 'middle', horizontal: 'right' };
  });

  ledger.months.forEach((m) => {
    const r = monthsSheet.addRow([
      m.monthName,
      m.aidat,
      m.rent,
      m.other,
      m.totalIncome,
      m.totalExpense,
      m.netMovement,
      m.balance,
    ]);
    [2, 3, 4, 5, 6, 7, 8].forEach((idx) => {
      r.getCell(idx).numFmt = CURRENCY_FMT;
      r.getCell(idx).alignment = { horizontal: 'right' };
    });
  });

  const mTotal = monthsSheet.addRow([
    'TOPLAM',
    ledger.summary.totalAidatIncome,
    ledger.summary.totalRentIncome,
    ledger.summary.totalOtherIncome,
    ledger.summary.totalIncome,
    ledger.summary.totalExpense,
    ledger.summary.totalIncome - ledger.summary.totalExpense,
    ledger.summary.cashLedgerBalance,
  ]);
  styleTotalRow(mTotal);
  [2, 3, 4, 5, 6, 7, 8].forEach((idx) => {
    mTotal.getCell(idx).numFmt = CURRENCY_FMT;
    mTotal.getCell(idx).alignment = { horizontal: 'right' };
  });

  // 5. Gider Dökümü
  const expensesSheet = workbook.addWorksheet('Gider Dökümü');
  expensesSheet.columns = [
    { width: 14 },
    { width: 18 },
    { width: 14 },
    { width: 34 },
    { width: 18 },
    { width: 34 },
  ];
  const eHead = expensesSheet.addRow(['Ay', 'Kayıt Kaynağı', 'Tarih', 'Harcama Kalemi', 'Tutar (₺)', 'Açıklama']);
  styleHeaderRow(eHead);
  eHead.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };

  let expenseTotal = 0;
  ledger.months.forEach((m) => {
    m.details.forEach((item) => {
      expenseTotal += item.amount;
      const r = expensesSheet.addRow([
        m.monthName,
        item.isBase ? 'Başlangıç Raporu' : 'Yönetim Girişi',
        item.entryDate ?? '-',
        item.title,
        item.amount,
        item.note ?? '',
      ]);
      r.getCell(5).numFmt = CURRENCY_FMT;
      r.getCell(5).alignment = { horizontal: 'right' };
    });
  });
  const eTotal = expensesSheet.addRow(['TOPLAM', '', '', '', expenseTotal, '']);
  styleTotalRow(eTotal);
  eTotal.getCell(5).numFmt = CURRENCY_FMT;
  eTotal.getCell(5).alignment = { horizontal: 'right' };

  // 6. Tahsilat Hareketleri
  const paymentsSheet = workbook.addWorksheet('Tahsilat Hareketleri');
  paymentsSheet.columns = [
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 12 },
    { width: 26 },
    { width: 18 },
    { width: 18 },
    { width: 32 },
  ];
  const pHead = paymentsSheet.addRow([
    'Kayıt No',
    'Tarih',
    'Ay',
    'Gelir Türü',
    'Daire',
    'Ad Soyad',
    'Tutar (₺)',
    'Ödeme Yöntemi',
    'Açıklama',
  ]);
  styleHeaderRow(pHead);
  pHead.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };

  if (ledger.payments.length === 0) {
    const emptyRow = paymentsSheet.addRow([
      '-',
      '-',
      '-',
      '-',
      '-',
      'Henüz yeni tahsilat hareketi girilmedi (16 Aralık başlangıç verileri aktif).',
      0,
      '-',
      '',
    ]);
    emptyRow.getCell(1).fill = SUBHEADER_FILL;
  } else {
    ledger.payments.forEach((p) => {
      const r = paymentsSheet.addRow([
        p.id,
        p.entryDate,
        p.monthName,
        incomeTypeLabel(p.incomeType),
        p.unitId ?? '-',
        p.residentName ?? '-',
        p.amount,
        p.method,
        p.note,
      ]);
      r.getCell(7).numFmt = CURRENCY_FMT;
      r.getCell(7).alignment = { horizontal: 'right' };
    });
    const pTotal = paymentsSheet.addRow([
      'TOPLAM',
      '',
      '',
      '',
      '',
      `${ledger.payments.length} İşlem`,
      ledger.payments.reduce((s, p) => s + p.amount, 0),
      '',
      '',
    ]);
    styleTotalRow(pTotal);
    pTotal.getCell(7).numFmt = CURRENCY_FMT;
    pTotal.getCell(7).alignment = { horizontal: 'right' };
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
