'use client';

import {
  type AreaDto,
  type BuildingClassification,
  MARKER_IMPORT_MAX_BYTES,
  MARKER_TRANSFER_MAX_ITEMS,
  type MarkerDuplicateStrategy,
  type MarkerImportResultDto,
  type WorkspaceDto,
  type WorkspaceRole,
} from '@petawarga/contracts';
import {
  ArrowLeftRight,
  CheckCircle2,
  Copy,
  Download,
  FileUp,
  Info,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import {
  ApiClientError,
  copyMarkersToWorkspace,
  downloadMarkersGeoJson,
  importMarkersGeoJson,
  listAreas,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

interface MarkerTransferPanelProps {
  workspaceId: string;
  currentRole: WorkspaceRole;
  allWorkspaces: WorkspaceDto[];
}

const CLASSIFICATION_OPTIONS: Array<{
  value: BuildingClassification | '';
  id: string;
  en: string;
}> = [
  { value: '', id: 'Semua klasifikasi', en: 'All classifications' },
  { value: 'RESIDENTIAL', id: 'Rumah tinggal', en: 'Residential' },
  { value: 'COMMERCIAL', id: 'Toko / usaha', en: 'Commercial / Shop' },
  { value: 'RELIGIOUS', id: 'Tempat ibadah', en: 'Place of worship' },
  { value: 'PUBLIC_FACILITY', id: 'Fasilitas umum', en: 'Public facility' },
  { value: 'EDUCATION', id: 'Sekolah / pendidikan', en: 'Education' },
  { value: 'STORAGE', id: 'Gudang', en: 'Warehouse / Storage' },
  { value: 'OTHER', id: 'Lainnya', en: 'Other' },
  { value: 'UNKNOWN', id: 'Belum diklasifikasi', en: 'Unclassified' },
];

export default function MarkerTransferPanel({
  workspaceId,
  currentRole,
  allWorkspaces,
}: MarkerTransferPanelProps) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isOwner = currentRole === 'OWNER';
  const canImport = currentRole === 'OWNER' || currentRole === 'ADMIN' || currentRole === 'EDITOR';

  const editableTargets = useMemo(
    () =>
      allWorkspaces.filter(
        (w) =>
          w.id !== workspaceId &&
          (w.role === 'OWNER' || w.role === 'ADMIN' || w.role === 'EDITOR'),
      ),
    [allWorkspaces, workspaceId],
  );

  const [areas, setAreas] = useState<AreaDto[]>([]);
  const [targetAreas, setTargetAreas] = useState<AreaDto[]>([]);

  // Export & Copy options
  const [sourceAreaId, setSourceAreaId] = useState('');
  const [exportClassification, setExportClassification] = useState<BuildingClassification | ''>('');
  const [includeResidentialLabels, setIncludeResidentialLabels] = useState(false);
  const [includeNonResidentialLabels, setIncludeNonResidentialLabels] = useState(true);
  const [includeProfiles, setIncludeProfiles] = useState(true);
  const [exportBusy, setExportBusy] = useState(false);

  // Direct copy (same account)
  const [copyTargetId, setCopyTargetId] = useState('');
  const [copyTargetAreaId, setCopyTargetAreaId] = useState('');
  const [copyStrategy, setCopyStrategy] = useState<MarkerDuplicateStrategy>('SKIP_NEARBY');
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyResult, setCopyResult] = useState<MarkerImportResultDto | null>(null);

  // File import (cross-account or backup)
  const [importAreaId, setImportAreaId] = useState('');
  const [importStrategy, setImportStrategy] = useState<MarkerDuplicateStrategy>('SKIP_NEARBY');
  const [parsedFileName, setParsedFileName] = useState<string | null>(null);
  const [parsedFeatures, setParsedFeatures] = useState<unknown[] | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState<MarkerImportResultDto | null>(null);

  useEffect(() => {
    let active = true;
    void listAreas(workspaceId)
      .then((list) => {
        if (active) setAreas(list);
      })
      .catch(() => {
        // Non-blocking: area selector simply shows "No specific area".
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!copyTargetId && editableTargets.length > 0) {
      setCopyTargetId(editableTargets[0]!.id);
    }
  }, [copyTargetId, editableTargets]);

  useEffect(() => {
    if (!copyTargetId) {
      setTargetAreas([]);
      setCopyTargetAreaId('');
      return;
    }
    let active = true;
    void listAreas(copyTargetId)
      .then((list) => {
        if (!active) return;
        setTargetAreas(list);
        setCopyTargetAreaId('');
      })
      .catch(() => {
        if (active) setTargetAreas([]);
      });
    return () => {
      active = false;
    };
  }, [copyTargetId]);

  async function handleExportDownload(): Promise<void> {
    setExportBusy(true);
    try {
      const { blob, filename } = await downloadMarkersGeoJson(workspaceId, {
        areaId: sourceAreaId || undefined,
        classification: exportClassification || undefined,
        includeResidentialLabels,
        includeNonResidentialLabels,
        includeProfiles,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(
        isEn ? `Exported markers to ${filename}` : `Marker berhasil diekspor ke ${filename}`,
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to export markers.'
            : 'Gagal mengekspor marker.',
      );
    } finally {
      setExportBusy(false);
    }
  }

  async function handleCopy(dryRun: boolean): Promise<void> {
    if (!copyTargetId) return;
    setCopyBusy(true);
    try {
      const res = await copyMarkersToWorkspace(workspaceId, {
        targetWorkspaceId: copyTargetId,
        targetAreaId: copyTargetAreaId || null,
        sourceAreaId: sourceAreaId || null,
        classification: exportClassification || undefined,
        duplicateStrategy: copyStrategy,
        includeResidentialLabels,
        includeNonResidentialLabels,
        includeProfiles,
        dryRun,
      });
      setCopyResult(res);
      if (dryRun) {
        toast.info(
          isEn
            ? `Preview: ${res.importedCount} to copy, ${res.skippedDuplicates} duplicates skipped.`
            : `Pratinjau: ${res.importedCount} siap disalin, ${res.skippedDuplicates} duplikat dilewati.`,
        );
      } else {
        toast.success(
          isEn
            ? `Copied ${res.importedCount} marker(s) to the target workspace.`
            : `${res.importedCount} marker berhasil disalin ke ruang kerja tujuan.`,
        );
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to copy markers.'
            : 'Gagal menyalin marker.',
      );
    } finally {
      setCopyBusy(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    setImportResult(null);
    if (!file) {
      setParsedFileName(null);
      setParsedFeatures(null);
      return;
    }

    if (file.size > MARKER_IMPORT_MAX_BYTES) {
      toast.error(
        isEn
          ? 'File exceeds maximum 2 MB limit.'
          : 'Ukuran file melebihi batas maksimal 2 MB.',
      );
      event.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { type?: unknown; features?: unknown };
      if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
        toast.error(
          isEn
            ? 'Invalid file: must be a GeoJSON FeatureCollection.'
            : 'Format file tidak valid: harus berupa GeoJSON FeatureCollection.',
        );
        event.target.value = '';
        return;
      }
      if (parsed.features.length === 0) {
        toast.warning(
          isEn ? 'File contains 0 markers.' : 'File tidak berisi marker apa pun.',
        );
        event.target.value = '';
        return;
      }
      if (parsed.features.length > MARKER_TRANSFER_MAX_ITEMS) {
        toast.error(
          isEn
            ? `File has ${parsed.features.length} items (max ${MARKER_TRANSFER_MAX_ITEMS} per import).`
            : `File berisi ${parsed.features.length} item (maksimal ${MARKER_TRANSFER_MAX_ITEMS} per impor).`,
        );
        event.target.value = '';
        return;
      }

      setParsedFileName(file.name);
      setParsedFeatures(parsed.features);

      // Automatically run a safe read-only preview so the user sees counts before committing.
      setImportBusy(true);
      const preview = await importMarkersGeoJson(workspaceId, {
        targetAreaId: importAreaId || null,
        duplicateStrategy: importStrategy,
        dryRun: true,
        features: parsed.features,
      });
      setImportResult(preview);
    } catch (err) {
      setParsedFileName(null);
      setParsedFeatures(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Could not read GeoJSON file.'
            : 'File GeoJSON tidak dapat dibaca.',
      );
    } finally {
      setImportBusy(false);
    }
  }

  async function handleRunImport(dryRun: boolean): Promise<void> {
    if (!parsedFeatures) return;
    setImportBusy(true);
    try {
      const res = await importMarkersGeoJson(workspaceId, {
        targetAreaId: importAreaId || null,
        duplicateStrategy: importStrategy,
        dryRun,
        features: parsedFeatures,
      });
      setImportResult(res);
      if (dryRun) {
        toast.info(
          isEn
            ? `Preview updated: ${res.importedCount} valid, ${res.skippedDuplicates} duplicates.`
            : `Pratinjau diperbarui: ${res.importedCount} valid, ${res.skippedDuplicates} duplikat.`,
        );
      } else {
        toast.success(
          isEn
            ? `Imported ${res.importedCount} marker(s) successfully.`
            : `${res.importedCount} marker berhasil diimpor.`,
        );
        if (res.importedCount > 0) {
          setParsedFileName(null);
          setParsedFeatures(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to import markers.'
            : 'Gagal mengimpor marker.',
      );
    } finally {
      setImportBusy(false);
    }
  }

  function renderResultBox(result: MarkerImportResultDto) {
    return (
      <div className="space-y-2 rounded-[8px] border border-border bg-background p-3 text-[12px]">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={result.dryRun ? 'partial' : 'known'}>
            {result.dryRun
              ? isEn
                ? 'Preview'
                : 'Pratinjau'
              : isEn
                ? 'Completed'
                : 'Selesai'}
          </StatusBadge>
          <span className="text-foreground">
            {isEn ? 'Received' : 'Total'}: <strong>{result.totalReceived}</strong>
          </span>
          <span className="text-success">
            {result.dryRun
              ? isEn
                ? 'Will import'
                : 'Siap masuk'
              : isEn
                ? 'Imported'
                : 'Berhasil'}
            : <strong>{result.importedCount}</strong>
          </span>
          <span className="text-muted-foreground">
            {isEn ? 'Duplicates skipped' : 'Duplikat dilewati'}:{' '}
            <strong>{result.skippedDuplicates}</strong>
          </span>
          {result.invalidCount > 0 && (
            <span className="text-danger">
              {isEn ? 'Invalid' : 'Tidak valid'}: <strong>{result.invalidCount}</strong>
            </span>
          )}
        </div>
        {result.errors.length > 0 && (
          <ul className="max-h-32 space-y-1 overflow-y-auto border-t border-border pt-2 font-mono text-[11px] text-danger">
            {result.errors.map((err) => (
              <li key={`${err.index}-${err.reason}`}>
                #{err.index + 1}: {err.reason}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <section
      id="marker-transfer"
      className="scroll-mt-6 space-y-4 rounded-[10px] border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
            <ArrowLeftRight className="h-4 w-4 text-accent" aria-hidden="true" />
            {isEn ? 'Export & import markers' : 'Ekspor & impor marker'}
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {isEn
              ? 'Transfer registered building markers between workspaces — same account (direct copy) or different accounts (.geojson file).'
              : 'Pindahkan titik & poligon bangunan terdaftar antar ruang kerja — 1 akun (salin langsung) maupun beda akun (file .geojson).'}
          </p>
        </div>
        <StatusBadge tone="unknown">GeoJSON · ≤{MARKER_TRANSFER_MAX_ITEMS}</StatusBadge>
      </div>

      <div className="flex items-start gap-2 rounded-[8px] border border-border bg-background p-3 text-[12px] text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <span>
          {isEn
            ? 'Private notes, recognition status, home designation, households, family members, photos, and contact labels are NEVER exported.'
            : 'Catatan pribadi, status perkenalan, penanda rumah saya, data keluarga/KK, anggota keluarga, foto, dan kontak TIDAK PERNAH ikut diekspor.'}
        </span>
      </div>

      {isOwner && (
        <div className="space-y-3 rounded-[8px] border border-border bg-background/60 p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
            <Download className="h-4 w-4 text-accent" aria-hidden="true" />
            {isEn ? 'Export / Copy from this workspace' : 'Ekspor / Salin dari ruang kerja ini'}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-[12px] text-muted-foreground">
              <span>{isEn ? 'Filter area (optional)' : 'Filter area (opsional)'}</span>
              <select
                value={sourceAreaId}
                onChange={(e) => setSourceAreaId(e.target.value)}
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
              >
                <option value="">{isEn ? 'All areas' : 'Semua area'}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[12px] text-muted-foreground">
              <span>{isEn ? 'Filter classification' : 'Filter klasifikasi'}</span>
              <select
                value={exportClassification}
                onChange={(e) =>
                  setExportClassification(e.target.value as BuildingClassification | '')
                }
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
              >
                {CLASSIFICATION_OPTIONS.map((opt) => (
                  <option key={opt.value || 'ALL'} value={opt.value}>
                    {isEn ? opt.en : opt.id}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1.5 text-[12px] text-foreground">
            <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeNonResidentialLabels}
                onChange={(e) => setIncludeNonResidentialLabels(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>
                {isEn
                  ? 'Include non-residential labels (shops, mosques, schools, etc.)'
                  : 'Sertakan label non-hunian (toko, masjid, sekolah, dll.)'}
              </span>
            </label>
            <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeProfiles}
                onChange={(e) => setIncludeProfiles(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>
                {isEn
                  ? 'Include non-residential profile (hours, status, description — no contact)'
                  : 'Sertakan profil non-hunian (jam buka, status, deskripsi — tanpa kontak)'}
              </span>
            </label>
            <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeResidentialLabels}
                onChange={(e) => setIncludeResidentialLabels(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>
                {isEn
                  ? 'Include residential labels (off by default — avoid exporting resident names)'
                  : 'Sertakan label rumah tinggal (nonaktif bawaan — hindari nama warga)'}
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exportBusy}
              onClick={() => void handleExportDownload()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:min-h-[36px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exportBusy
                ? isEn
                  ? 'Exporting...'
                  : 'Mengekspor...'
                : isEn
                  ? 'Download .geojson'
                  : 'Unduh .geojson'}
            </button>
          </div>

          {editableTargets.length > 0 && (
            <div className="mt-3 space-y-2.5 border-t border-border pt-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                <Copy className="h-4 w-4 text-accent" aria-hidden="true" />
                {isEn
                  ? 'Quick copy to another workspace (same account)'
                  : 'Salin cepat ke ruang kerja lain (1 akun)'}
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <label className="space-y-1 text-[12px] text-muted-foreground">
                  <span>{isEn ? 'Target workspace' : 'Ruang kerja tujuan'}</span>
                  <select
                    value={copyTargetId}
                    onChange={(e) => {
                      setCopyTargetId(e.target.value);
                      setCopyResult(null);
                    }}
                    className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
                  >
                    {editableTargets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[12px] text-muted-foreground">
                  <span>{isEn ? 'Target area (optional)' : 'Area tujuan (opsional)'}</span>
                  <select
                    value={copyTargetAreaId}
                    onChange={(e) => setCopyTargetAreaId(e.target.value)}
                    className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
                  >
                    <option value="">{isEn ? 'No area' : 'Tanpa area'}</option>
                    {targetAreas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[12px] text-muted-foreground">
                  <span>{isEn ? 'Duplicates' : 'Penanganan duplikat'}</span>
                  <select
                    value={copyStrategy}
                    onChange={(e) => setCopyStrategy(e.target.value as MarkerDuplicateStrategy)}
                    className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
                  >
                    <option value="SKIP_NEARBY">
                      {isEn ? 'Skip nearby (≤ 3 m)' : 'Lewati yang dekat (≤ 3 m)'}
                    </option>
                    <option value="IMPORT_ALL">
                      {isEn ? 'Copy all' : 'Salin semua'}
                    </option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={copyBusy || !copyTargetId}
                  onClick={() => void handleCopy(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-surface px-3.5 text-[13px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50 sm:min-h-[36px]"
                >
                  <Info className="h-4 w-4 text-accent" aria-hidden="true" />
                  {isEn ? 'Preview copy' : 'Pratinjau salin'}
                </button>
                <button
                  type="button"
                  disabled={copyBusy || !copyTargetId}
                  onClick={() => void handleCopy(false)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:min-h-[36px]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {copyBusy
                    ? isEn
                      ? 'Copying...'
                      : 'Menyalin...'
                    : isEn
                      ? 'Copy markers now'
                      : 'Salin marker sekarang'}
                </button>
              </div>

              {copyResult && renderResultBox(copyResult)}
            </div>
          )}
        </div>
      )}

      {canImport ? (
        <div className="space-y-3 rounded-[8px] border border-border bg-background/60 p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
            <Upload className="h-4 w-4 text-accent" aria-hidden="true" />
            {isEn
              ? 'Import markers from .geojson file'
              : 'Impor marker dari file .geojson'}
          </div>
          <p className="text-[12px] text-muted-foreground">
            {isEn
              ? 'Works with files exported from this account, another PetaWarga account, or standard GeoJSON (max 2 MB / 500 markers).'
              : 'Cocok untuk file dari akun ini, akun PetaWarga lain, maupun GeoJSON standar (maks 2 MB / 500 marker).'}
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-[12px] text-muted-foreground">
              <span>{isEn ? 'Assign to area (optional)' : 'Masukkan ke area (opsional)'}</span>
              <select
                value={importAreaId}
                onChange={(e) => setImportAreaId(e.target.value)}
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
              >
                <option value="">{isEn ? 'No area' : 'Tanpa area'}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[12px] text-muted-foreground">
              <span>{isEn ? 'Duplicate handling' : 'Penanganan duplikat'}</span>
              <select
                value={importStrategy}
                onChange={(e) => setImportStrategy(e.target.value as MarkerDuplicateStrategy)}
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
              >
                <option value="SKIP_NEARBY">
                  {isEn ? 'Skip nearby (≤ 3 m)' : 'Lewati yang dekat (≤ 3 m)'}
                </option>
                <option value="IMPORT_ALL">
                  {isEn ? 'Import all' : 'Impor semua'}
                </option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".geojson,.json,application/geo+json,application/json"
              onChange={(e) => void handleFileSelect(e)}
              className="sr-only"
              id="marker-import-file"
            />
            <label
              htmlFor="marker-import-file"
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[8px] border border-border bg-surface px-3.5 text-[13px] font-medium text-foreground hover:bg-accent-surface sm:min-h-[36px]"
            >
              <FileUp className="h-4 w-4 text-accent" aria-hidden="true" />
              {parsedFileName ??
                (isEn ? 'Choose .geojson file' : 'Pilih file .geojson')}
            </label>

            {parsedFeatures && (
              <>
                <button
                  type="button"
                  disabled={importBusy}
                  onClick={() => void handleRunImport(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-surface px-3.5 text-[13px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50 sm:min-h-[36px]"
                >
                  {isEn ? 'Re-preview' : 'Pratinjau ulang'}
                </button>
                <button
                  type="button"
                  disabled={importBusy || (importResult?.importedCount ?? 0) === 0}
                  onClick={() => void handleRunImport(false)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:min-h-[36px]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {importBusy
                    ? isEn
                      ? 'Importing...'
                      : 'Mengimpor...'
                    : isEn
                      ? `Import ${importResult?.importedCount ?? parsedFeatures.length} marker(s)`
                      : `Impor ${importResult?.importedCount ?? parsedFeatures.length} marker`}
                </button>
              </>
            )}
          </div>

          {importResult && renderResultBox(importResult)}
        </div>
      ) : (
        <p className="text-[12px] text-muted-foreground">
          {isEn
            ? 'Your role (Viewer) is read-only. Only workspace owners can export, and editors/admins/owners can import.'
            : 'Peran Anda (Pengamat) hanya dapat membaca. Hanya pemilik yang dapat mengekspor, dan editor/admin/pemilik yang dapat mengimpor.'}
        </p>
      )}
    </section>
  );
}
