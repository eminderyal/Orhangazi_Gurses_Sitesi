import type { ComputedUnit, IncomeType, UnitStatus } from '../types';

export function formatCurrency(amount: number): string {
  return (
    Number(amount).toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' ₺'
  );
}

export function getUnitStatusLabel(status: UnitStatus): string {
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

export function getUnitStatusClass(status: UnitStatus): string {
  switch (status) {
    case 'debt':
      return 'text-red-700 font-semibold';
    case 'credit':
      return 'text-teal-700 font-semibold';
    case 'exempt':
      return 'text-slate-500';
    default:
      return 'text-slate-800 font-medium';
  }
}

export function getIncomeTypeLabel(type: IncomeType): string {
  switch (type) {
    case 'aidat':
      return 'Aidat Tahsilatı';
    case 'rent':
      return 'Kira Geliri';
    default:
      return 'Diğer Gelir';
  }
}

export function downloadUnitsCsv(units: ComputedUnit[]): void {
  const header = 'Daire;Ad Soyad;Devreden;Yıllık Aidat;Ödenen;Kalan;Durum';
  const rows = units.map((u) =>
    [
      u.id,
      u.residentName,
      u.openingBalance.toFixed(2).replace('.', ','),
      u.annualDue.toFixed(2).replace('.', ','),
      u.totalPaid.toFixed(2).replace('.', ','),
      (u.isExempt ? 0 : u.debt).toFixed(2).replace('.', ','),
      getUnitStatusLabel(u.status),
    ].join(';'),
  );
  const csvContent = '\ufeff' + [header, ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'orhangazi_gurses_2026_aidat_listesi.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
