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

const BUILDING_STATE_LABELS_EN: Record<BuildingState, string> = {
  CANDIDATE: 'Auto Candidate',
  REGISTERED: 'Registered',
  IGNORED: 'Ignored',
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

const CLASSIFICATION_LABELS_EN: Record<BuildingClassification, string> = {
  UNKNOWN: 'Unknown',
  RESIDENTIAL: 'Residential',
  COMMERCIAL: 'Shop / Business',
  RELIGIOUS: 'Place of Worship',
  PUBLIC_FACILITY: 'Public Facility',
  EDUCATION: 'School / Education',
  STORAGE: 'Storage',
  OTHER: 'Other',
};

const MAPPING_METHOD_LABELS: Record<MappingMethod, string> = {
  PROVIDER: 'Otomatis',
  MANUAL_POLYGON: 'Gambar Poligon',
  MANUAL_MARKER: 'Penanda Manual',
};

const MAPPING_METHOD_LABELS_EN: Record<MappingMethod, string> = {
  PROVIDER: 'Auto',
  MANUAL_POLYGON: 'Polygon Draw',
  MANUAL_MARKER: 'Manual Marker',
};

const HOLDING_RELATION_LABELS: Record<HoldingRelation, string> = {
  OWNER: 'Pemilik',
  TENANT: 'Penyewa',
  OTHER: 'Lainnya',
  UNKNOWN: 'Belum Diketahui',
};

const HOLDING_RELATION_LABELS_EN: Record<HoldingRelation, string> = {
  OWNER: 'Owner',
  TENANT: 'Tenant',
  OTHER: 'Other',
  UNKNOWN: 'Unknown',
};

const AREA_KIND_LABELS: Record<AreaKind, string> = {
  VILLAGE: 'Desa / Kelurahan',
  HAMLET: 'Dusun / Lingkungan',
  RW: 'RW',
  RT: 'RT',
  CUSTOM: 'Area Kustom',
};

const AREA_KIND_LABELS_EN: Record<AreaKind, string> = {
  VILLAGE: 'Village / Sub-district',
  HAMLET: 'Hamlet / Neighborhood',
  RW: 'RW',
  RT: 'RT',
  CUSTOM: 'Custom Area',
};

const VISIBILITY_LABELS: Record<WorkspaceVisibility, string> = {
  PRIVATE: 'Pribadi',
  SHARED: 'Berbagi',
  COMMUNITY: 'Komunitas',
};

const VISIBILITY_LABELS_EN: Record<WorkspaceVisibility, string> = {
  PRIVATE: 'Private',
  SHARED: 'Shared',
  COMMUNITY: 'Community',
};

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  OWNER: 'Pemilik',
  ADMIN: 'Admin',
  EDITOR: 'Editor',
  VIEWER: 'Pengamat',
};

const ROLE_LABELS_EN: Record<WorkspaceRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  EDITOR: 'Editor',
  VIEWER: 'Viewer',
};

const RECOGNITION_LABELS: Record<RecognitionStatus, string> = {
  UNKNOWN: 'Belum Kenal',
  PARTIAL: 'Kenal Sebagian',
  KNOWN: 'Sudah Kenal',
};

const RECOGNITION_LABELS_EN: Record<RecognitionStatus, string> = {
  UNKNOWN: 'Unknown',
  PARTIAL: 'Partially Known',
  KNOWN: 'Known',
};

const SEARCH_KIND_LABELS: Record<SearchResultKind, string> = {
  HOUSE: 'Rumah',
  BUILDING: 'Bangunan',
  HOUSEHOLD: 'Keluarga',
  MEMBER: 'Warga',
  NOTE: 'Catatan Anda',
};

const SEARCH_KIND_LABELS_EN: Record<SearchResultKind, string> = {
  HOUSE: 'House',
  BUILDING: 'Building',
  HOUSEHOLD: 'Household',
  MEMBER: 'Person',
  NOTE: 'Your Note',
};

export function formatBuildingState(
  value: BuildingState,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? BUILDING_STATE_LABELS_EN : BUILDING_STATE_LABELS)[value] ?? value;
}

export function formatClassification(
  value: BuildingClassification,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? CLASSIFICATION_LABELS_EN : CLASSIFICATION_LABELS)[value] ?? value;
}

export function formatMappingMethod(
  value: MappingMethod,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? MAPPING_METHOD_LABELS_EN : MAPPING_METHOD_LABELS)[value] ?? value;
}

export function formatHoldingRelation(
  value: HoldingRelation,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? HOLDING_RELATION_LABELS_EN : HOLDING_RELATION_LABELS)[value] ?? value;
}

export function formatAreaKind(value: AreaKind, locale: 'id' | 'en' = 'id'): string {
  return (locale === 'en' ? AREA_KIND_LABELS_EN : AREA_KIND_LABELS)[value] ?? value;
}

export function formatWorkspaceVisibility(
  value: WorkspaceVisibility,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? VISIBILITY_LABELS_EN : VISIBILITY_LABELS)[value] ?? value;
}

export function formatRole(value: WorkspaceRole, locale: 'id' | 'en' = 'id'): string {
  return (locale === 'en' ? ROLE_LABELS_EN : ROLE_LABELS)[value] ?? value;
}

export function formatRecognition(
  value: RecognitionStatus,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? RECOGNITION_LABELS_EN : RECOGNITION_LABELS)[value] ?? value;
}

export function formatSearchKind(
  value: SearchResultKind,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? SEARCH_KIND_LABELS_EN : SEARCH_KIND_LABELS)[value] ?? value;
}

export function stateBadgeClass(state: BuildingState): string {
  if (state === 'REGISTERED') return 'bg-success-surface text-success border-success/30';
  if (state === 'CANDIDATE') return 'bg-surface-muted text-muted-foreground border-border';
  return 'bg-warning-surface text-warning-text border-warning/30';
}

export function recognitionBadgeClass(status: RecognitionStatus): string {
  if (status === 'KNOWN') return 'bg-success-surface text-success border-success/30';
  if (status === 'PARTIAL') return 'bg-warning-surface text-warning-text border-warning/30';
  return 'bg-surface-muted text-muted-foreground border-border';
}

const OPERATIONAL_STATUS_LABELS: Record<OperationalStatus, string> = {
  UNKNOWN: 'Belum diketahui',
  ACTIVE: 'Aktif / Buka',
  TEMPORARILY_CLOSED: 'Tutup sementara',
  UNDER_RENOVATION: 'Renovasi',
  INACTIVE: 'Tidak aktif',
};

const OPERATIONAL_STATUS_LABELS_EN: Record<OperationalStatus, string> = {
  UNKNOWN: 'Unknown',
  ACTIVE: 'Active / Open',
  TEMPORARILY_CLOSED: 'Temporarily closed',
  UNDER_RENOVATION: 'Under renovation',
  INACTIVE: 'Inactive',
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

export function getOperationalStatusOptions(
  locale: 'id' | 'en' = 'id',
): ReadonlyArray<{ value: OperationalStatus; label: string }> {
  const labels = locale === 'en' ? OPERATIONAL_STATUS_LABELS_EN : OPERATIONAL_STATUS_LABELS;
  return [
    { value: 'UNKNOWN', label: labels.UNKNOWN },
    { value: 'ACTIVE', label: labels.ACTIVE },
    { value: 'TEMPORARILY_CLOSED', label: labels.TEMPORARILY_CLOSED },
    { value: 'UNDER_RENOVATION', label: labels.UNDER_RENOVATION },
    { value: 'INACTIVE', label: labels.INACTIVE },
  ];
}

export function formatOperationalStatus(
  value: OperationalStatus,
  locale: 'id' | 'en' = 'id',
): string {
  return (locale === 'en' ? OPERATIONAL_STATUS_LABELS_EN : OPERATIONAL_STATUS_LABELS)[value] ?? value;
}

export function getBuildingLabelPlaceholder(
  classification: BuildingClassification,
  locale: 'id' | 'en' = 'id',
): string {
  if (locale === 'en') {
    switch (classification) {
      case 'RESIDENTIAL':
        return 'e.g. Mr. Budi’s House';
      case 'COMMERCIAL':
        return 'e.g. Sumber Rejeki Shop';
      case 'RELIGIOUS':
        return 'e.g. Al-Ikhlas Mosque';
      case 'PUBLIC_FACILITY':
        return 'e.g. Community Hall / Guard Post';
      case 'EDUCATION':
        return 'e.g. SDN 01 / Melati Preschool';
      case 'STORAGE':
        return 'e.g. Logistics / Inventory Warehouse';
      default:
        return 'Building name or marker';
    }
  }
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
  locale: 'id' | 'en' = 'id',
): BuildingProfileMeta {
  if (locale === 'en') {
    switch (classification) {
      case 'COMMERCIAL':
        return {
          heading: 'Shop / Business Profile',
          subtypeLabel: 'Business type',
          subtypeOptions: ['Stall', 'Grocery store', 'Cafe / food', 'Workshop', 'Pharmacy', 'Service', 'Other'],
          hoursLabel: 'Operating hours',
          hoursPlaceholder: 'e.g. 07:00–21:00',
          contactLabel: 'Owner / manager (optional)',
          contactPlaceholder: 'e.g. Mrs. Siti (phone number not required)',
          descriptionLabel: 'Short description',
          descriptionPlaceholder: 'Main products/services or landmark notes',
        };
      case 'RELIGIOUS':
        return {
          heading: 'Place of Worship Profile',
          subtypeLabel: 'Worship place type',
          subtypeOptions: ['Mosque', 'Prayer hall', 'Church', 'Hindu temple', 'Buddhist temple', 'Confucian temple', 'Other'],
          hoursLabel: 'Schedule / activity hours',
          hoursPlaceholder: 'e.g. Daily prayers / Sunday 08:00',
          contactLabel: 'Caretaker / committee (optional)',
          contactPlaceholder: 'e.g. Mosque committee',
          descriptionLabel: 'Facility description',
          descriptionPlaceholder: 'Capacity, community activities, or entrance notes',
        };
      case 'PUBLIC_FACILITY':
        return {
          heading: 'Public Facility Profile',
          subtypeLabel: 'Facility type',
          subtypeOptions: ['Community hall', 'Guard post', 'Health post', 'Clinic', 'Park', 'Sports field', 'Waste bank', 'Other'],
          hoursLabel: 'Service hours',
          hoursPlaceholder: 'e.g. Mon–Sat 08:00–15:00',
          contactLabel: 'Manager / PIC (optional)',
          contactPlaceholder: 'e.g. RT committee / health cadre',
          descriptionLabel: 'Facility description',
          descriptionPlaceholder: 'Main function and available facilities',
        };
      case 'EDUCATION':
        return {
          heading: 'School / Education Profile',
          subtypeLabel: 'Level / type',
          subtypeOptions: ['Preschool / KG', 'Elementary', 'Junior high', 'High school', 'Tutoring', 'Campus / course', 'Other'],
          hoursLabel: 'Operating hours',
          hoursPlaceholder: 'e.g. Mon–Fri 07:00–14:00',
          contactLabel: 'Manager / institution (optional)',
          contactPlaceholder: 'e.g. Foundation / school office',
          descriptionLabel: 'Short description',
          descriptionPlaceholder: 'Main program or gate access',
        };
      case 'STORAGE':
        return {
          heading: 'Storage Profile',
          subtypeLabel: 'Storage type',
          subtypeOptions: ['RT inventory', 'Business stock', 'Logistics', 'Shared parking / garage', 'Other'],
          hoursLabel: 'Access hours',
          hoursPlaceholder: 'e.g. By schedule / 08:00–17:00',
          contactLabel: 'Person in charge (optional)',
          contactPlaceholder: 'e.g. Warehouse caretaker',
          descriptionLabel: 'Short description',
          descriptionPlaceholder: 'General notes (avoid sensitive security details)',
        };
      default:
        return {
          heading: 'Building Profile',
          subtypeLabel: 'Subcategory (optional)',
          subtypeOptions: [],
          hoursLabel: 'Operating hours (optional)',
          hoursPlaceholder: 'e.g. 08:00–17:00',
          contactLabel: 'Manager / PIC (optional)',
          contactPlaceholder: 'Caretaker or manager name',
          descriptionLabel: 'Short description',
          descriptionPlaceholder: 'Summary of the building role in the neighborhood',
        };
    }
  }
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
