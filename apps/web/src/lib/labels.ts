import type {
  AreaKind,
  BuildingClassification,
  BuildingState,
  HoldingRelation,
  MappingMethod,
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
