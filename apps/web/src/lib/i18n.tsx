'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  type AppLocale,
  LOCALE_STORAGE_KEY,
  parseLocale,
} from '@/lib/preferences';

const DICTIONARIES = {
  id: {
    // Nav & shell
    navWorkspaceAria: 'Navigasi ruang kerja',
    navMainAria: 'Menu utama',
    navGroupExplore: 'Eksplorasi',
    navGroupWorkspace: 'Ruang Kerja',
    navMap: 'Peta',
    navHouses: 'Rumah',
    navPeople: 'Warga',
    navInsights: 'Progres',
    navAreas: 'Area & Batas',
    navSettings: 'Pengaturan',
    navAllWorkspaces: 'Semua ruang kerja',
    navPrivacyData: 'Privasi & Data',
    switchWorkspaceTitle: 'Ganti ruang kerja',
    // Visibility & roles
    visPrivate: 'Pribadi',
    visShared: 'Berbagi',
    visCommunity: 'Komunitas',
    roleOwner: 'Pemilik',
    roleAdmin: 'Admin',
    roleEditor: 'Editor',
    roleViewer: 'Pengamat',
    // Public header / landing / auth
    howItWorks: 'Cara kerja',
    loginBtn: 'Masuk',
    homeBtn: 'Beranda',
    workspacesBtn: 'Ruang kerja',
    landingEyebrow: 'Kenali lingkunganmu',
    landingTitleLine1: 'Kenal tetangga,',
    landingTitleLine2: 'dekatkan warga.',
    landingBody:
      'Mulai dari satu rumah. Petakan lingkungan, kenali keluarga tetangga, dan bangun kedekatan di tempat tinggalmu.',
    landingCtaPrimary: 'Mulai memetakan',
    landingCtaSecondary: 'Jelajahi denah',
    landingPrivacyPrefix: 'Peta pribadi, data hanya untukmu.',
    landingPrivacyLink: 'Privasi',
    featMapTitle: 'Petakan rumah',
    featMapBody: 'Temukan bangunan dan tandai rumah di lingkungan RT-mu.',
    featFamilyTitle: 'Kenali keluarga',
    featFamilyBody: 'Ingat nama tetangga dan anggota keluarga secara bertahap.',
    featCareTitle: 'Tumbuhkan kerukunan',
    featCareBody: 'Bangun hubungan yang lebih akrab, dengan privasi tetap terjaga.',
    // Settings & Appearance
    settingsTitle: 'Pengaturan',
    settingsSubtitle: 'Ruang kerja, tampilan, bahasa, mode berbagi, dan riwayat keamanan.',
    settingsLoading: 'Memuat pengaturan...',
    settingsLoadErrorTitle: 'Gagal memuat',
    yourRolePrefix: 'Peran Anda:',
    appearanceTitle: 'Tampilan & bahasa',
    appearanceSubtitle: 'Sesuaikan tema warna, mode tampilan, dan bahasa antarmuka aplikasi.',
    languageLabel: 'Bahasa aplikasi',
    langId: 'Bahasa Indonesia',
    langEn: 'English',
    displayModeLabel: 'Mode tampilan',
    modeSystem: 'Sistem',
    modeLight: 'Terang',
    modeDark: 'Gelap',
    colorThemeLabel: 'Tema aplikasi',
    swatchPrimary: 'Utama',
    swatchAccent: 'Aksen',
    swatchBackground: 'Latar',
    swatchForeground: 'Teks',
    // Settings sections
    visibilityTitle: 'Visibilitas ruang kerja',
    visibilityNote:
      'Catatan pribadi, status perkenalan, dan lokasi rumah Anda selalu privat dan tidak pernah dibagikan kepada siapa pun, termasuk pemilik ruang kerja.',
    privateTitle: 'Pribadi',
    privateDesc: 'Hanya pemilik yang dapat mengakses ruang kerja ini.',
    sharedTitle: 'Berbagi (Undangan)',
    sharedDesc: 'Undang anggota terbatas lewat tautan sekali pakai yang kedaluwarsa.',
    communityTitle: 'Komunitas tertutup',
    communityDesc: 'Tersedia pada tahap berikutnya.',
    badgeActive: 'Aktif',
    badgeDisabled: 'Nonaktif',
    badgeOwnerOnly: 'Khusus pemilik',
    btnBackToPrivate: 'Kembalikan ke Pribadi',
    btnEnableShared: 'Aktifkan Berbagi',
    sharingPolicyTitle: 'Kebijakan berbagi per kategori',
    sharingDefaultDeny: 'Tertutup (bawaan)',
    sharingSaveBtn: 'Simpan kebijakan berbagi',
    sharingGrantsTitle: 'Persetujuan berbagi per data',
    inviteTitle: 'Undang anggota',
    membersTitle: 'Anggota',
    auditTitle: 'Riwayat aktivitas keamanan',
    manageAreasLink: 'Kelola area & batas',
    privacyNoticeLink: 'Pemberitahuan privasi',
    // Workspaces
    workspacesTitle: 'Ruang kerja',
    workspacesSubtitle: 'Kelola peta lingkungan dan ruang kerja Anda.',
    createWorkspaceBtn: 'Buat ruang kerja',
    yourWorkspaces: 'Ruang kerja Anda',
    openMapBtn: 'Buka peta',
    manageAreasShort: 'Kelola area',
    summaryBtn: 'Ringkasan',
    logoutBtn: 'Keluar',
    // Houses / People / Insights / Areas / Map titles
    housesTitle: 'Rumah terdaftar',
    housesSubtitle: 'Daftar bangunan hunian aktif. Status hunian terpisah dari progres perkenalan Anda.',
    peopleTitle: 'Warga',
    peopleSubtitle: 'Anggota keluarga aktif yang sudah Anda catat. Tidak memerlukan NIK, KK, atau nomor telepon.',
    insightsTitle: 'Ringkasan Lingkungan',
    insightsSubtitle: 'Kandidat dan rumah yang diarsipkan tidak dihitung dalam persentase perkenalan.',
    areasTitle: 'Hierarki & Batas Area',
    areasSubtitle: 'Kelompokkan rumah per Desa, Dusun, RW, atau RT. Batas peta bersifat opsional.',
    mapTitle: 'Peta Lingkungan',
    addHouseBtn: 'Tambah rumah',
    viewMap: 'Peta',
    viewList: 'Daftar',
    searchPlaceholder: 'Cari rumah, warga, atau catatan...',
    searchBtn: 'Cari',
    allAreas: 'Semua area',
    // Login & Register
    loginTitle: 'Masuk ke PetaWarga',
    loginSubtitle: 'Lanjutkan perjalanan mengenal tetanggamu.',
    registerTitle: 'Daftar PetaWarga',
    registerSubtitle: 'Siapkan akun untuk memetakan lingkungan Anda secara privat.',
  },
  en: {
    // Nav & shell
    navWorkspaceAria: 'Workspace navigation',
    navMainAria: 'Main menu',
    navGroupExplore: 'Explore',
    navGroupWorkspace: 'Workspace',
    navMap: 'Map',
    navHouses: 'Houses',
    navPeople: 'People',
    navInsights: 'Progress',
    navAreas: 'Areas & Bounds',
    navSettings: 'Settings',
    navAllWorkspaces: 'All workspaces',
    navPrivacyData: 'Privacy & Data',
    switchWorkspaceTitle: 'Switch workspace',
    // Visibility & roles
    visPrivate: 'Private',
    visShared: 'Shared',
    visCommunity: 'Community',
    roleOwner: 'Owner',
    roleAdmin: 'Admin',
    roleEditor: 'Editor',
    roleViewer: 'Viewer',
    // Public header / landing / auth
    howItWorks: 'How it works',
    loginBtn: 'Sign in',
    homeBtn: 'Home',
    workspacesBtn: 'Workspaces',
    landingEyebrow: 'Know your neighborhood',
    landingTitleLine1: 'Know your neighbors,',
    landingTitleLine2: 'bring people closer.',
    landingBody:
      'Start with one house. Map your neighborhood, learn the families next door, and build warmth where you live.',
    landingCtaPrimary: 'Start mapping',
    landingCtaSecondary: 'Explore plan',
    landingPrivacyPrefix: 'Private map, your data stays yours.',
    landingPrivacyLink: 'Privacy',
    featMapTitle: 'Map houses',
    featMapBody: 'Discover footprints and pin houses around your neighborhood.',
    featFamilyTitle: 'Know families',
    featFamilyBody: 'Remember neighbor names and households gradually.',
    featCareTitle: 'Build harmony',
    featCareBody: 'Grow closer connections while keeping privacy intact.',
    // Settings & Appearance
    settingsTitle: 'Settings',
    settingsSubtitle: 'Workspace, appearance, language, sharing mode, and security log.',
    settingsLoading: 'Loading settings...',
    settingsLoadErrorTitle: 'Failed to load',
    yourRolePrefix: 'Your role:',
    appearanceTitle: 'Appearance & language',
    appearanceSubtitle: 'Customize color theme, display mode, and interface language.',
    languageLabel: 'Application language',
    langId: 'Bahasa Indonesia',
    langEn: 'English',
    displayModeLabel: 'Display mode',
    modeSystem: 'System',
    modeLight: 'Light',
    modeDark: 'Dark',
    colorThemeLabel: 'Application theme',
    swatchPrimary: 'Primary',
    swatchAccent: 'Accent',
    swatchBackground: 'Background',
    swatchForeground: 'Foreground',
    // Settings sections
    visibilityTitle: 'Workspace visibility',
    visibilityNote:
      'Private notes, recognition status, and your own home marker are always private and never shared with anyone, including workspace owners.',
    privateTitle: 'Private',
    privateDesc: 'Only the owner can access this workspace.',
    sharedTitle: 'Shared (Invite-only)',
    sharedDesc: 'Invite limited members using expiring single-use links.',
    communityTitle: 'Closed community',
    communityDesc: 'Available in a later phase.',
    badgeActive: 'Active',
    badgeDisabled: 'Disabled',
    badgeOwnerOnly: 'Owner only',
    btnBackToPrivate: 'Switch back to Private',
    btnEnableShared: 'Enable Sharing',
    sharingPolicyTitle: 'Category sharing policy',
    sharingDefaultDeny: 'Default deny',
    sharingSaveBtn: 'Save sharing policy',
    sharingGrantsTitle: 'Per-record sharing consents',
    inviteTitle: 'Invite members',
    membersTitle: 'Members',
    auditTitle: 'Security activity log',
    manageAreasLink: 'Manage areas & bounds',
    privacyNoticeLink: 'Privacy notice',
    // Workspaces
    workspacesTitle: 'Workspaces',
    workspacesSubtitle: 'Manage your neighborhood maps and workspaces.',
    createWorkspaceBtn: 'Create workspace',
    yourWorkspaces: 'Your workspaces',
    openMapBtn: 'Open map',
    manageAreasShort: 'Manage areas',
    summaryBtn: 'Summary',
    logoutBtn: 'Sign out',
    // Houses / People / Insights / Areas / Map titles
    housesTitle: 'Registered houses',
    housesSubtitle: 'Active residential buildings. Occupancy status is separate from your recognition progress.',
    peopleTitle: 'People',
    peopleSubtitle: 'Active family members you have recorded. No national ID or phone number required.',
    insightsTitle: 'Neighborhood Summary',
    insightsSubtitle: 'Candidates and archived houses are excluded from recognition percentages.',
    areasTitle: 'Area Hierarchy & Bounds',
    areasSubtitle: 'Group houses by Village, Hamlet, RW, or RT. Map boundaries are optional.',
    mapTitle: 'Neighborhood Map',
    addHouseBtn: 'Add house',
    viewMap: 'Map',
    viewList: 'List',
    searchPlaceholder: 'Search houses, people, or notes...',
    searchBtn: 'Search',
    allAreas: 'All areas',
    // Login & Register
    loginTitle: 'Sign in to PetaWarga',
    loginSubtitle: 'Continue getting to know your neighbors.',
    registerTitle: 'Create PetaWarga account',
    registerSubtitle: 'Set up an account to map your neighborhood privately.',
  },
} as const;

export type TranslationKey = keyof (typeof DICTIONARIES)['id'];

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'id',
  setLocale: () => undefined,
  t: (key) => DICTIONARIES.id[key],
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>('id');

  useEffect(() => {
    try {
      const saved = parseLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
      setLocaleState(saved);
      document.documentElement.lang = saved;
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
  }, []);

  const setLocale = useCallback((next: AppLocale): void => {
    setLocaleState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => DICTIONARIES[locale][key] ?? DICTIONARIES.id[key],
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
