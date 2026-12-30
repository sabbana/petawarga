'use client';

import {
  INCIDENT_MAX_PHOTOS,
  INCIDENT_SEVERITIES,
  type IncidentPhotoDto,
  type IncidentReportDto,
  type IncidentSeverity,
} from '@petawarga/contracts';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  Eye,
  EyeOff,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  deleteIncidentPhoto,
  getIncidentPhotoContentUrl,
  listIncidentPhotos,
  rejectIncident,
  resolveIncident,
  setIncidentPhotoVisibility,
  updateIncident,
  uploadIncidentPhoto,
  verifyIncident,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import {
  formatIncidentCategory,
  formatIncidentGeometryKind,
  formatIncidentSeverity,
  formatIncidentStatus,
  formatIncidentTtlRemaining,
  INCIDENT_SEVERITY_COLORS,
} from '@/lib/incident-labels';
import { buildGoogleMapsUrl } from '@/lib/public-share';
import { useToast } from './ui/toast';

interface IncidentDetailSheetProps {
  workspaceId: string;
  incident: IncidentReportDto;
  isModerator: boolean;
  canEditDetails: boolean;
  canDeletePhoto: boolean;
  onUpdated: (updated: IncidentReportDto, message: string) => void;
  onClose: () => void;
}

export default function IncidentDetailSheet({
  workspaceId,
  incident,
  isModerator,
  canEditDetails,
  canDeletePhoto,
  onUpdated,
  onClose,
}: IncidentDetailSheetProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';

  const [title, setTitle] = useState(incident.title);
  const [description, setDescription] = useState(incident.description ?? '');
  const [severity, setSeverity] = useState<IncidentSeverity>(incident.severity);
  const [waterDepthCm, setWaterDepthCm] = useState(
    incident.waterDepthCm !== null ? String(incident.waterDepthCm) : '',
  );
  const [photos, setPhotos] = useState<IncidentPhotoDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadPhotos = useCallback(async (): Promise<void> => {
    try {
      setPhotos(await listIncidentPhotos(workspaceId, incident.id));
    } catch {
      setPhotos([]);
    }
  }, [incident.id, workspaceId]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setBusy(true);
    try {
      const parsedDepth =
        incident.category === 'FLOOD' && waterDepthCm.trim() !== ''
          ? Number(waterDepthCm.trim())
          : null;
      const updated = await updateIncident(workspaceId, incident.id, incident.version, {
        title: title.trim(),
        description: description.trim() || null,
        severity,
        waterDepthCm: parsedDepth,
      });
      onUpdated(updated, isEn ? 'Incident updated.' : 'Laporan kejadian diperbarui.');
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to update incident.'
            : 'Gagal memperbarui laporan kejadian.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(
    kind: 'verify' | 'reject' | 'resolve' | 'in_progress' | 'extend24' | 'extend72',
  ): Promise<void> {
    setBusy(true);
    try {
      let updated: IncidentReportDto;
      let msg: string;
      if (kind === 'verify') {
        updated = await verifyIncident(workspaceId, incident.id, incident.version);
        msg = isEn
          ? 'Incident verified and visible on active public links.'
          : 'Kejadian diverifikasi dan tampil di tautan publik aktif.';
      } else if (kind === 'reject') {
        updated = await rejectIncident(workspaceId, incident.id, incident.version);
        msg = isEn ? 'Incident report rejected.' : 'Laporan kejadian ditolak.';
      } else if (kind === 'resolve') {
        updated = await resolveIncident(workspaceId, incident.id, incident.version);
        msg = isEn
          ? 'Incident marked resolved and moved to history.'
          : 'Kejadian ditandai selesai dan dipindahkan ke riwayat.';
      } else if (kind === 'in_progress') {
        updated = await updateIncident(workspaceId, incident.id, incident.version, {
          status: 'IN_PROGRESS',
        });
        msg = isEn ? 'Marked as in progress.' : 'Ditandai sedang ditangani.';
      } else {
        const hours = kind === 'extend24' ? 24 : 72;
        updated = await updateIncident(workspaceId, incident.id, incident.version, {
          extendHours: hours,
        });
        msg = isEn
          ? `Extended active window by ${hours} hours.`
          : `Masa tayang diperpanjang ${hours} jam.`;
      }
      onUpdated(updated, msg);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Action failed.'
            : 'Aksi gagal diproses.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      await uploadIncidentPhoto(workspaceId, incident.id, file);
      toast.success(
        isEn
          ? 'Evidence photo uploaded (private by default, EXIF stripped).'
          : 'Foto bukti diunggah (privat secara default, EXIF dihapus).',
      );
      await loadPhotos();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to upload photo.'
            : 'Gagal mengunggah foto.',
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleTogglePhotoPublic(photo: IncidentPhotoDto): Promise<void> {
    setBusy(true);
    try {
      const updated = await setIncidentPhotoVisibility(
        workspaceId,
        photo.id,
        !photo.publicVisible,
      );
      setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      toast.success(
        updated.publicVisible
          ? isEn
            ? 'Photo enabled on public incident link.'
            : 'Foto diizinkan tampil di tautan publik.'
          : isEn
            ? 'Photo hidden from public incident link.'
            : 'Foto disembunyikan dari tautan publik.',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to change photo visibility.'
            : 'Gagal mengubah visibilitas foto.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePhoto(photoId: string): Promise<void> {
    setBusy(true);
    try {
      await deleteIncidentPhoto(workspaceId, photoId);
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      toast.success(isEn ? 'Photo deleted.' : 'Foto dihapus.');
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to delete photo.'
            : 'Gagal menghapus foto.',
      );
    } finally {
      setBusy(false);
    }
  }

  const sevColor = INCIDENT_SEVERITY_COLORS[incident.severity];
  const isClosed =
    incident.status === 'RESOLVED' || incident.status === 'REJECTED' || incident.isExpired;

  return (
    <section
      aria-label={isEn ? 'Incident detail' : 'Detail kejadian'}
      className="space-y-4 rounded-[10px] border border-border bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: sevColor }}
            >
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {formatIncidentSeverity(incident.severity, locale)}
            </span>
            <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
              {formatIncidentCategory(incident.category, locale)}
            </span>
            <span className="inline-flex items-center rounded-full border border-accent/30 bg-accent-surface px-2 py-0.5 text-[11px] font-medium text-accent">
              {formatIncidentStatus(incident.status, locale)}
            </span>
            {incident.submittedViaPublicLink && (
              <span className="inline-flex items-center rounded-full border border-warning/40 bg-warning-surface px-2 py-0.5 text-[11px] font-semibold text-warning-text">
                {isEn ? 'Citizen report (public link)' : 'Laporan warga (link publik)'}
              </span>
            )}
          </div>
          <h2 className="text-[16px] leading-snug font-semibold text-foreground">
            {incident.title}
          </h2>
          <p className="text-[12px] text-muted-foreground">
            {formatIncidentGeometryKind(incident.geometry.type, locale)}
            {incident.areaName ? ` · ${incident.areaName}` : ''}
          </p>
          {incident.submittedViaPublicLink && incident.reporterLabel && (
            <p className="text-[12px] text-muted-foreground">
              {isEn ? 'Reporter (admins only): ' : 'Pelapor (khusus pengurus): '}
              <span className="font-medium text-foreground">{incident.reporterLabel}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isEn ? 'Close' : 'Tutup'}
          className="pw-pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-border bg-background text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:h-9 sm:w-9"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Meta strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-[8px] border border-border bg-background p-2.5 text-[12px]">
        <span className="inline-flex items-center gap-1 text-foreground">
          <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          {formatIncidentTtlRemaining(incident.expiresAt, locale)}
        </span>
        {incident.waterDepthCm !== null && (
          <span className="inline-flex items-center gap-1 font-medium text-info tabular-nums">
            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
            ±{incident.waterDepthCm} cm
          </span>
        )}
        <a
          href={buildGoogleMapsUrl(incident.center)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex items-center gap-1 font-medium text-accent hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Google Maps
        </a>
      </div>

      {/* Moderation / Lifecycle actions for OWNER & ADMIN */}
      {isModerator && (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-[12px] font-semibold text-muted-foreground">
            {isEn ? 'Verification & Status Actions' : 'Aksi Verifikasi & Status'}
          </p>
          <div className="flex flex-wrap gap-2">
            {incident.status === 'REPORTED' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void handleAction('verify');
                  }}
                  className="pw-pressable inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-primary px-3 text-[12.5px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 disabled:opacity-50 sm:min-h-[38px]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEn ? 'Verify (Public)' : 'Verifikasi (Publik)'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void handleAction('reject');
                  }}
                  className="pw-pressable inline-flex min-h-[42px] items-center justify-center gap-1 rounded-[8px] border border-destructive/40 px-3 text-[12.5px] font-semibold text-destructive hover:bg-destructive-surface disabled:opacity-50 sm:min-h-[38px]"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEn ? 'Reject' : 'Tolak'}
                </button>
              </>
            )}

            {(incident.status === 'VERIFIED' || incident.status === 'IN_PROGRESS') &&
              !incident.isExpired && (
                <>
                  {incident.status === 'VERIFIED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void handleAction('in_progress');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50"
                    >
                      {isEn ? 'Mark In Progress' : 'Sedang Ditangani'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleAction('extend24');
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] border border-border bg-background px-2.5 text-[12px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50"
                  >
                    +24 {isEn ? 'hrs' : 'jam'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleAction('resolve');
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] bg-primary px-3 text-[12px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {isEn ? 'Mark Resolved' : 'Tandai Selesai'}
                  </button>
                </>
              )}

            {isClosed && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void handleAction('extend72');
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] border border-accent bg-accent-surface px-3 text-[12px] font-semibold text-accent disabled:opacity-50"
              >
                {isEn ? 'Extend +72h' : 'Perpanjang +72 jam'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Edit details form */}
      {canEditDetails && (
        <form onSubmit={handleSaveEdit} className="space-y-2.5 border-t border-border pt-3">
          <div>
            <label
              htmlFor="incident-edit-title"
              className="block text-[11px] font-medium text-muted-foreground"
            >
              {isEn ? 'Incident title' : 'Judul kejadian'}
            </label>
            <input
              id="incident-edit-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label
                htmlFor="incident-edit-severity"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                {isEn ? 'Severity' : 'Tingkat keparahan'}
              </label>
              <select
                id="incident-edit-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                className="mt-1 min-h-[38px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
              >
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {formatIncidentSeverity(s, locale)}
                  </option>
                ))}
              </select>
            </div>
            {incident.category === 'FLOOD' && (
              <div>
                <label
                  htmlFor="incident-edit-depth"
                  className="block text-[11px] font-medium text-muted-foreground"
                >
                  {isEn ? 'Water depth (cm)' : 'Tinggi air (cm)'}
                </label>
                <input
                  id="incident-edit-depth"
                  type="number"
                  min={1}
                  max={1000}
                  value={waterDepthCm}
                  onChange={(e) => setWaterDepthCm(e.target.value)}
                  placeholder="40"
                  className="mt-1 min-h-[38px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
                />
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="incident-edit-desc"
              className="block text-[11px] font-medium text-muted-foreground"
            >
              {isEn ? 'Condition notes (max 400 chars)' : 'Keterangan kondisi (maks 400 karakter)'}
            </label>
            <textarea
              id="incident-edit-desc"
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isEn
                  ? 'E.g. Alternate route via east alley, avoid cars.'
                  : 'Contoh: Jalur alternatif lewat gang timur, kendaraan roda 4 tidak bisa melintas.'
              }
              className="mt-1 w-full rounded-[8px] border border-border bg-background p-2.5 text-[13px] text-foreground"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[38px] w-full rounded-[8px] border border-border bg-background px-3 text-[12px] font-semibold text-foreground hover:bg-accent-surface disabled:opacity-50"
          >
            {isEn ? 'Save details' : 'Simpan perubahan'}
          </button>
        </form>
      )}

      {/* Evidence photos with EXIF-strip & opt-in public visibility */}
      <div className="space-y-2.5 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
            <Camera className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            {isEn
              ? `Evidence Photos (${photos.length}/${INCIDENT_MAX_PHOTOS})`
              : `Foto Bukti (${photos.length}/${INCIDENT_MAX_PHOTOS})`}
          </h3>
          {photos.length < INCIDENT_MAX_PHOTOS && (
            <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-[6px] border border-border bg-background px-2.5 text-[11px] font-medium text-foreground hover:bg-accent-surface">
              <Camera className="h-3 w-3" aria-hidden="true" />
              <span>{uploading ? '...' : isEn ? 'Upload' : 'Unggah'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={(e) => {
                  void handlePhotoUpload(e);
                }}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span>
            {isEn
              ? 'EXIF/GPS stripped automatically. Private by default until Owner/Admin enables public visibility.'
              : 'EXIF/GPS dihapus otomatis. Privat secara default hingga Pemilik/Admin mengaktifkan tampilan publik.'}
          </span>
        </p>

        {photos.length > 0 && (
          <ul className="space-y-2">
            {photos.map((photo) => (
              <li
                key={photo.id}
                className="flex items-center gap-2.5 rounded-[8px] border border-border bg-background p-2"
              >
                <img
                  src={getIncidentPhotoContentUrl(workspaceId, photo.id)}
                  alt={incident.title}
                  className="h-14 w-14 shrink-0 rounded-[6px] border border-border object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-semibold text-foreground">
                    {photo.publicVisible
                      ? isEn
                        ? 'Public (Opt-in)'
                        : 'Publik (Diizinkan)'
                      : isEn
                        ? 'Private (Internal only)'
                        : 'Privat (Internal saja)'}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {isModerator && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void handleTogglePhotoPublic(photo);
                        }}
                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium ${
                          photo.publicVisible
                            ? 'border-accent bg-accent-surface text-accent'
                            : 'border-border bg-surface text-foreground hover:bg-accent-surface'
                        }`}
                      >
                        {photo.publicVisible ? (
                          <>
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                            {isEn ? 'Hide' : 'Sembunyikan'}
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            {isEn ? 'Show publicly' : 'Tampil publik'}
                          </>
                        )}
                      </button>
                    )}
                    {canDeletePhoto && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={isEn ? 'Delete photo' : 'Hapus foto'}
                        onClick={() => {
                          void handleDeletePhoto(photo.id);
                        }}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border border-destructive/30 px-2 text-[11px] text-destructive hover:bg-destructive-surface"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
