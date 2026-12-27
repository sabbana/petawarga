import type {
  AreaKind,
  BuildingClassification,
  BuildingState,
  HoldingRelation,
  MappingMethod,
  OperationalStatus,
  RecognitionStatus,
  SearchResultKind,
  WorkspaceRole,
  WorkspaceVisibility,
} from '@petawarga/contracts';

const BUILDING_STATE_LABELS: Record<BuildingState, string> = {
  CANDIDATE: 'Kandidat Otomatis',
  REGISTERED: 'Terdaftar',
  IGNORED: 'Diabaikan',
};

const CLASSIFICATION_LABELS: Record<BuildingClassification, string> = {
  UNKNOWN: 'Belum Diketahui',
  RESIDENTIAL: 'Rumah Tinggal',
  COMMERCIAL: 'Toko / Usaha',
  RELIGIOUS: 'Tempat Ibadah',
  PUBLIC_FACILITY: 'Fasilitas Umum',
  EDUCATION: 'Sekolah / Pendidikan',
  STORAGE: 'Gudang',
  OTHER: 'Lainnya',
};

const MAPPING_METHOD_LABELS: Record<MappingMethod, string> = {
  PROVIDER: 'Otomatis',
  MANUAL_POLYGON: 'Gambar Poligon',
  MANUAL_MARKER: 'Penanda Manual',
};

const HOLDING_RELATION_LABELS: Record<HoldingRelation, string> = {
  OWNER: 'Pemilik',
  TENANT: 'Penyewa',
  OTHER: 'Lainnya',
  UNKNOWN: 'Belum Diketahui',
};

const AREA_KIND_LABELS: Record<AreaKind, string> = {
  VILLAGE: 'Desa / Kelurahan',
  HAMLET: 'Dusun / Lingkungan',
  RW: 'RW',
  RT: 'RT',
  CUSTOM: 'Area Kustom',
};

const VISIBILITY_LABELS: Record<WorkspaceVisibility, string> = {
  PRIVATE: 'Pribadi',
  SHARED: 'Berbagi',
  COMMUNITY: 'Komunitas',
};

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  OWNER: 'Pemilik',
  ADMIN: 'Admin',
  EDITOR: 'Editor',
  VIEWER: 'Pengamat',
};

const RECOGNITION_LABELS: Record<RecognitionStatus, string> = {
  UNKNOWN: 'Belum Kenal',
  PARTIAL: 'Kenal Sebagian',
  KNOWN: 'Sudah Kenal',
};

const SEARCH_KIND_LABELS: Record<SearchResultKind, string> = {
  HOUSE: 'Rumah',
  BUILDING: 'Bangunan',
  HOUSEHOLD: 'Keluarga',
  MEMBER: 'Warga',
  NOTE: 'Catatan Anda',
};

export function formatBuildingState(value: BuildingState): string {
  return BUILDING_STATE_LABELS[value] ?? value;
}

export function formatClassification(value: BuildingClassification): string {
  return CLASSIFICATION_LABELS[value] ?? value;
}

export function formatMappingMethod(value: MappingMethod): string {
  return MAPPING_METHOD_LABELS[value] ?? value;
}

export function formatHoldingRelation(value: HoldingRelation): string {
  return HOLDING_RELATION_LABELS[value] ?? value;
}

export function formatAreaKind(value: AreaKind): string {
  return AREA_KIND_LABELS[value] ?? value;
}

export function formatWorkspaceVisibility(value: WorkspaceVisibility): string {
  return VISIBILITY_LABELS[value] ?? value;
}

export function formatRole(value: WorkspaceRole): string {
  return ROLE_LABELS[value] ?? value;
}

export function formatRecognition(value: RecognitionStatus): string {
  return RECOGNITION_LABELS[value] ?? value;
}

export function formatSearchKind(value: SearchResultKind): string {
  return SEARCH_KIND_LABELS[value] ?? value;
}

export function stateBadgeClass(state: BuildingState): string {
  if (state === 'REGISTERED') return 'bg-green-50 text-green-800 border-green-200';
  if (state === 'CANDIDATE') return 'bg-slate-100 text-slate-700 border-slate-300';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

export function recognitionBadgeClass(status: RecognitionStatus): string {
  if (status === 'KNOWN') return 'bg-green-100 text-green-900 border-green-200';
  if (status === 'PARTIAL') return 'bg-amber-100 text-amber-900 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

const OPERATIONAL_STATUS_LABELS: Record<OperationalStatus, string> = {
  UNKNOWN: 'Belum diketahui',
  ACTIVE: 'Aktif / Buka',
  TEMPORARILY_CLOSED: 'Tutup sementara',
  UNDER_RENOVATION: 'Renovasi',
  INACTIVE: 'Tidak aktif',
};

export const OPERATIONAL_STATUS_OPTIONS: ReadonlyArray<{
  value: OperationalStatus;
  label: string;
}> = [
  { value: 'UNKNOWN', label: 'Belum diketahui' },
  { value: 'ACTIVE', label: 'Aktif / Buka' },
  { value: 'TEMPORARILY_CLOSED', label: 'Tutup sementara' },
  { value: 'UNDER_RENOVATION', label: 'Renovasi' },
  { value: 'INACTIVE', label: 'Tidak aktif' },
];

export function formatOperationalStatus(value: OperationalStatus): string {
  return OPERATIONAL_STATUS_LABELS[value] ?? value;
}

export function getBuildingLabelPlaceholder(classification: BuildingClassification): string {
  switch (classification) {
    case 'RESIDENTIAL':
      return 'Contoh: Rumah Bp. Budi';
    case 'COMMERCIAL':
      return 'Contoh: Warung / Toko Sumber Rejeki';
    case 'RELIGIOUS':
      return 'Contoh: Masjid Al-Ikhlas';
    case 'PUBLIC_FACILITY':
      return 'Contoh: Balai Warga / Pos Kamling RT';
    case 'EDUCATION':
      return 'Contoh: SDN 01 / PAUD Melati';
    case 'STORAGE':
      return 'Contoh: Gudang Logistik / Inventaris';
    default:
      return 'Nama atau penanda bangunan';
  }
}

export interface BuildingProfileMeta {
  heading: string;
  subtypeLabel: string;
  subtypeOptions: string[];
  hoursLabel: string;
  hoursPlaceholder: string;
  contactLabel: string;
  contactPlaceholder: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
}

export function getBuildingProfileMeta(
  classification: BuildingClassification,
): BuildingProfileMeta {
  switch (classification) {
    case 'COMMERCIAL':
      return {
        heading: 'Profil Toko / Usaha',
        subtypeLabel: 'Jenis usaha',
        subtypeOptions: ['Warung', 'Toko kelontong', 'Kafe / kuliner', 'Bengkel', 'Apotek', 'Jasa', 'Lainnya'],
        hoursLabel: 'Jam operasional',
        hoursPlaceholder: 'Contoh: 07.00–21.00 WIB',
        contactLabel: 'Pemilik / pengelola (opsional)',
        contactPlaceholder: 'Contoh: Bu Siti (tanpa wajib nomor HP)',
        descriptionLabel: 'Keterangan singkat',
        descriptionPlaceholder: 'Produk/layanan utama atau patokan lokasi',
      };
    case 'RELIGIOUS':
      return {
        heading: 'Profil Tempat Ibadah',
        subtypeLabel: 'Jenis tempat ibadah',
        subtypeOptions: ['Masjid', 'Mushola', 'Gereja', 'Pura', 'Vihara', 'Klenteng', 'Lainnya'],
        hoursLabel: 'Jadwal / jam kegiatan',
        hoursPlaceholder: 'Contoh: Sholat 5 waktu / Minggu 08.00',
        contactLabel: 'Pengurus / takmir (opsional)',
        contactPlaceholder: 'Contoh: DKM / Majelis',
        descriptionLabel: 'Keterangan fasilitas',
        descriptionPlaceholder: 'Kapasitas, kegiatan warga, atau akses masuk',
      };
    case 'PUBLIC_FACILITY':
      return {
        heading: 'Profil Fasilitas Umum',
        subtypeLabel: 'Jenis fasilitas',
        subtypeOptions: ['Balai warga', 'Pos kamling', 'Posyandu', 'Puskesmas / klinik', 'Taman', 'Lapangan', 'TPS / bank sampah', 'Lainnya'],
        hoursLabel: 'Jam layanan',
        hoursPlaceholder: 'Contoh: Senin–Sabtu 08.00–15.00',
        contactLabel: 'Pengelola / PIC (opsional)',
        contactPlaceholder: 'Contoh: Pengurus RT / Kader Posyandu',
        descriptionLabel: 'Keterangan fasilitas',
        descriptionPlaceholder: 'Fungsi utama dan fasilitas yang tersedia',
      };
    case 'EDUCATION':
      return {
        heading: 'Profil Sekolah / Pendidikan',
        subtypeLabel: 'Jenjang / jenis',
        subtypeOptions: ['PAUD / TK', 'SD / MI', 'SMP / MTs', 'SMA / SMK / MA', 'TPA / bimbel', 'Kampus / kursus', 'Lainnya'],
        hoursLabel: 'Jam operasional',
        hoursPlaceholder: 'Contoh: Senin–Jumat 07.00–14.00',
        contactLabel: 'Pengelola / institusi (opsional)',
        contactPlaceholder: 'Contoh: Yayasan / TU sekolah',
        descriptionLabel: 'Keterangan singkat',
        descriptionPlaceholder: 'Program utama atau akses gerbang',
      };
    case 'STORAGE':
      return {
        heading: 'Profil Gudang',
        subtypeLabel: 'Jenis penyimpanan',
        subtypeOptions: ['Inventaris RT', 'Barang usaha', 'Logistik', 'Parkir / garasi bersama', 'Lainnya'],
        hoursLabel: 'Jam akses',
        hoursPlaceholder: 'Contoh: Sesuai jadwal / 08.00–17.00',
        contactLabel: 'Penanggung jawab (opsional)',
        contactPlaceholder: 'Contoh: Pengelola gudang',
        descriptionLabel: 'Keterangan singkat',
        descriptionPlaceholder: 'Catatan umum (hindari info keamanan sensitif)',
      };
    default:
      return {
        heading: 'Profil Bangunan',
        subtypeLabel: 'Subkategori (opsional)',
        subtypeOptions: [],
        hoursLabel: 'Jam operasional (opsional)',
        hoursPlaceholder: 'Contoh: 08.00–17.00',
        contactLabel: 'Pengelola / PIC (opsional)',
        contactPlaceholder: 'Nama pengurus atau pengelola',
        descriptionLabel: 'Keterangan singkat',
        descriptionPlaceholder: 'Ringkasan fungsi bangunan di lingkungan',
      };
  }
}
