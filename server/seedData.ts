export interface SeedUnit {
  id: string;
  block: string;
  residentName: string;
  openingBalance: number;
  annualDue: number;
  basePaid: number;
  isExempt: boolean;
}

export interface SeedMonth {
  monthIndex: number;
  monthName: string;
  baseAidat: number;
  baseRent: number;
  baseOther: number;
  details: Array<[string, number]>;
}

export const SEED_VERSION = '2026-12-16';
export const OPENING_SITE_BALANCE = 13448.88;
export const BANK_RECONCILIATION_DIFF = 0;

export const SEED_UNITS: SeedUnit[] = [
  { id: 'A-1', block: 'A', residentName: 'Semih Gülerce', openingBalance: 900.0, annualDue: 4700, basePaid: 0, isExempt: false },
  { id: 'A-2', block: 'A', residentName: 'Nihat Oktay', openingBalance: 350.0, annualDue: 4700, basePaid: 2650.0, isExempt: false },
  { id: 'A-3', block: 'A', residentName: 'Erdinç Bölükbaş', openingBalance: 0, annualDue: 4700, basePaid: 4300.0, isExempt: false },
  { id: 'A-4', block: 'A', residentName: 'Mehmet Aksoy', openingBalance: 0, annualDue: 4700, basePaid: 4300.0, isExempt: false },
  { id: 'A-5', block: 'A', residentName: 'Selahattin Ocak', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'A-6', block: 'A', residentName: 'Abdürrahim Bölükbaş', openingBalance: 0, annualDue: 4700, basePaid: 4800.0, isExempt: false },
  { id: 'A-7', block: 'A', residentName: 'Güvenç Bölükbaş', openingBalance: 0, annualDue: 4700, basePaid: 4400.0, isExempt: false },
  { id: 'A-8', block: 'A', residentName: 'Suat Dirhemci', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'A-9', block: 'A', residentName: 'Ahmet Kav', openingBalance: 300.0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'A-10', block: 'A', residentName: 'Tuncay Teksoy', openingBalance: 850.0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'A-11', block: 'A', residentName: 'Necdet Erden', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'A-12', block: 'A', residentName: 'Emrah Kale', openingBalance: 600.0, annualDue: 4700, basePaid: 3300.0, isExempt: false },

  { id: 'B-1', block: 'B', residentName: 'İsmail Bilgin', openingBalance: 600.0, annualDue: 4700, basePaid: 0, isExempt: false },
  { id: 'B-2', block: 'B', residentName: 'Turgay Gülerce', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'B-3', block: 'B', residentName: 'Mustafa Yıldız', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'B-4', block: 'B', residentName: 'Hüseyin Akıllı', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'B-5', block: 'B', residentName: 'Semih Çelikel', openingBalance: 1600.0, annualDue: 4700, basePaid: 1850.0, isExempt: false },
  { id: 'B-6', block: 'B', residentName: 'Ali Er', openingBalance: 0, annualDue: 4700, basePaid: 4250.0, isExempt: false },
  { id: 'B-7', block: 'B', residentName: 'Oğuzhan Baykan', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'B-8', block: 'B', residentName: 'Süleyman Uzunköprü', openingBalance: -300.0, annualDue: 4700, basePaid: 4800.0, isExempt: false },
  { id: 'B-9', block: 'B', residentName: 'Ceyhun Merey', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'B-10', block: 'B', residentName: 'Şehnaz Yavaşer', openingBalance: -600.0, annualDue: 4700, basePaid: 4600.0, isExempt: false },
  { id: 'B-11', block: 'B', residentName: 'Süleyman Uzunköprü', openingBalance: -300.0, annualDue: 4700, basePaid: 4800.0, isExempt: false },
  { id: 'B-12', block: 'B', residentName: 'Çetin Yılmaz', openingBalance: 0, annualDue: 4700, basePaid: 0, isExempt: false },

  { id: 'C-1', block: 'C', residentName: 'Enes Nas', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'C-2', block: 'C', residentName: 'Salih Akıncı', openingBalance: 0, annualDue: 4700, basePaid: 4747.0, isExempt: false },
  { id: 'C-3', block: 'C', residentName: 'Gürkan İlhan', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'C-4', block: 'C', residentName: 'Elif Geyve', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'C-5', block: 'C', residentName: 'Abndülkadir Çakır', openingBalance: 0, annualDue: 4700, basePaid: 0, isExempt: false },
  { id: 'C-6', block: 'C', residentName: 'İsmail Rumeli', openingBalance: 0, annualDue: 4700, basePaid: 4710.0, isExempt: false },
  { id: 'C-7', block: 'C', residentName: 'Erdinç Ak', openingBalance: 0, annualDue: 4700, basePaid: 4300.0, isExempt: false },
  { id: 'C-8', block: 'C', residentName: 'Zeynel Abidin Elum', openingBalance: 0, annualDue: 4700, basePaid: 4300.0, isExempt: false },
  { id: 'C-9', block: 'C', residentName: 'Savaş Bağcıoğlu', openingBalance: 0, annualDue: 4700, basePaid: 3100.0, isExempt: false },
  { id: 'C-10', block: 'C', residentName: 'Turgay Özten', openingBalance: 0, annualDue: 4700, basePaid: 4400.0, isExempt: false },
  { id: 'C-11', block: 'C', residentName: 'Bahattin Çetin', openingBalance: 0, annualDue: 4700, basePaid: 3600.0, isExempt: false },
  { id: 'C-12', block: 'C', residentName: 'Serkan Uzunhasan', openingBalance: 600.0, annualDue: 4700, basePaid: 4400.0, isExempt: false },

  { id: 'D-1', block: 'D', residentName: 'Turgut Vural', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'D-2', block: 'D', residentName: 'Oğuz Özel', openingBalance: 0, annualDue: 4700, basePaid: 4300.0, isExempt: false },
  { id: 'D-3', block: 'D', residentName: 'Emre Çalık', openingBalance: -50.0, annualDue: 4700, basePaid: 4300.0, isExempt: false },
  { id: 'D-4', block: 'D', residentName: 'Şahmettin Demir', openingBalance: 1200.0, annualDue: 4700, basePaid: 3900.0, isExempt: false },
  { id: 'D-5', block: 'D', residentName: 'Nihat Açar', openingBalance: 0, annualDue: 4700, basePaid: 4100.0, isExempt: false },
  { id: 'D-6', block: 'D', residentName: 'İbrahim Emin Deryal', openingBalance: 0, annualDue: 0, basePaid: 0, isExempt: true },

  { id: 'E-1', block: 'E', residentName: 'Aynur Keleş', openingBalance: 300.0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-2', block: 'E', residentName: 'Nuray Özdemir', openingBalance: 1900.0, annualDue: 4700, basePaid: 3000.0, isExempt: false },
  { id: 'E-3', block: 'E', residentName: 'Celal Akyıldız', openingBalance: 1500.0, annualDue: 4700, basePaid: 2600.0, isExempt: false },
  { id: 'E-4', block: 'E', residentName: 'Hasan Bayraktar', openingBalance: 900.0, annualDue: 4700, basePaid: 5900.0, isExempt: false },
  { id: 'E-5', block: 'E', residentName: 'Mehmet Belin', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-6', block: 'E', residentName: 'Gökdeniz Ocak', openingBalance: 600.0, annualDue: 4700, basePaid: 4100.0, isExempt: false },
  { id: 'E-7', block: 'E', residentName: 'Cengiz Demiral', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-8', block: 'E', residentName: 'Halil İbrahim Kaşıkçı', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-9', block: 'E', residentName: 'Hasan Sefa Çakır', openingBalance: 600.0, annualDue: 4700, basePaid: 5300.0, isExempt: false },
  { id: 'E-10', block: 'E', residentName: 'Bayram Duman', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-11', block: 'E', residentName: 'Yakup Özdemir', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-12', block: 'E', residentName: 'Recep Koca', openingBalance: 600.0, annualDue: 4700, basePaid: 4400.0, isExempt: false },
  { id: 'E-13', block: 'E', residentName: 'İlyas Kalaycı', openingBalance: 0, annualDue: 4700, basePaid: 4700.0, isExempt: false },
  { id: 'E-14', block: 'E', residentName: 'Asuman Gözay', openingBalance: 0, annualDue: 4700, basePaid: 4800.0, isExempt: false },
  { id: 'E-15', block: 'E', residentName: 'Muhammet Akgün', openingBalance: 0, annualDue: 4700, basePaid: 3200.0, isExempt: false },
  { id: 'E-16', block: 'E', residentName: 'Şenol (Elektrikçi)', openingBalance: 0, annualDue: 4700, basePaid: 3500.0, isExempt: false },
];

export const SEED_MONTHS: SeedMonth[] = [
  {
    monthIndex: 0,
    monthName: 'Ocak',
    baseAidat: 16350.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 1236],
      ['İnternet Faturası', 1045.0],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Ampul', 250.0],
    ],
  },
  {
    monthIndex: 1,
    monthName: 'Şubat',
    baseAidat: 15700.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2196],
      ['İnternet Faturası', 773.5],
      ['Asansör Bakım Hizmeti', 7964.19],
      ['Temizlik Hizmeti', 12016.76],
      ['B Blok tesisat', 3008.37],
      ['Açıklaması olmayan gider', 8.37],
    ],
  },
  {
    monthIndex: 2,
    monthName: 'Mart',
    baseAidat: 18150.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 1657],
      ['İnternet Faturası', 755.5],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Logar Temizliği', 2008.37],
      ['Logar Temizliği', 2608.37],
    ],
  },
  {
    monthIndex: 3,
    monthName: 'Nisan',
    baseAidat: 14350.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 1453],
      ['İnternet Faturası', 755.0],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Asansör Etiket Masrafları', 8107.89],
    ],
  },
  {
    monthIndex: 4,
    monthName: 'Mayıs',
    baseAidat: 20100.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2261],
      ['İnternet Faturası', 745.0],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Ot Biçme ve İlaçlama', 5008.37],
    ],
  },
  {
    monthIndex: 5,
    monthName: 'Haziran',
    baseAidat: 19900.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2104],
      ['İnternet Faturası', 985.0],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
    ],
  },
  {
    monthIndex: 6,
    monthName: 'Temmuz',
    baseAidat: 16100.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2108],
      ['İnternet Faturası', 1083.75],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Ot Biçme', 6008.37],
    ],
  },
  {
    monthIndex: 7,
    monthName: 'Ağustos',
    baseAidat: 15600.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 1650],
      ['İnternet Faturası', 1083.5],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
    ],
  },
  {
    monthIndex: 8,
    monthName: 'Eylül',
    baseAidat: 19510.0,
    baseRent: 8500.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2217],
      ['İnternet Faturası', 1083.5],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Asansör Muayene', 12165.76],
    ],
  },
  {
    monthIndex: 9,
    monthName: 'Ekim',
    baseAidat: 14300.0,
    baseRent: 11000.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2216],
      ['İnternet Faturası', 1069.0],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['Tesisat', 4000.0],
      ['Çatı Onarım Malzeme', 3200.0],
    ],
  },
  {
    monthIndex: 10,
    monthName: 'Kasım',
    baseAidat: 36147.0,
    baseRent: 11000.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2152],
      ['İnternet Faturası', 1103.25],
      ['Asansör Bakım Hizmeti', 16608.38],
      ['Temizlik Hizmeti', 12016.76],
    ],
  },
  {
    monthIndex: 11,
    monthName: 'Aralık',
    baseAidat: 23500.0,
    baseRent: 11000.0,
    baseOther: 0,
    details: [
      ['Elektrik Faturaları', 2134],
      ['İnternet Faturası', 1069.0],
      ['Asansör Bakım Hizmeti', 7004.19],
      ['Temizlik Hizmeti', 12016.76],
      ['B Blok pano tamiri', 16000.0],
    ],
  },
];
