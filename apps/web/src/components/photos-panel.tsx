'use client';

import {
  type HousePhotoDto,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_BUILDING,
} from '@petawarga/contracts';
import { Eye, EyeOff, ImagePlus, Trash2 } from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  deleteHousePhoto,
  getHousePhotoContentUrl,
  listBuildingPhotos,
  listHousePhotos,
  setPhotoVisibility,
  uploadBuildingPhoto,
  uploadHousePhoto,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

interface PhotosPanelProps {
  workspaceId: string;
  buildingId?: string;
  houseId?: string | null;
  /** True only for OWNER viewing an eligible non-residential building (D42). */
  allowPublicToggle?: boolean;
}

export default function PhotosPanel({
  workspaceId,
  buildingId,
  houseId,
  allowPublicToggle = false,
}: PhotosPanelProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [photos, setPhotos] = useState<HousePhotoDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null);

  const loadPhotos = useCallback(async (): Promise<void> => {
    try {
      if (buildingId) {
        setPhotos(await listBuildingPhotos(workspaceId, buildingId));
      } else if (houseId) {
        setPhotos(await listHousePhotos(workspaceId, houseId));
      }
    } catch {
      // Non-blocking for detail sheet.
    }
  }, [buildingId, houseId, workspaceId]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  const remainingSlots = Math.max(0, MAX_PHOTOS_PER_BUILDING - photos.length);
  const publicCount = photos.filter((p) => p.publicVisible).length;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selected.length === 0) return;

    if (remainingSlots <= 0) {
      toast.warning(
        isEn
          ? `Maximum ${MAX_PHOTOS_PER_BUILDING} photos reached. Delete one first.`
          : `Maksimal ${MAX_PHOTOS_PER_BUILDING} foto sudah tercapai. Hapus foto lama dulu.`,
      );
      return;
    }

    const filesToUpload = selected.slice(0, remainingSlots);
    if (selected.length > remainingSlots) {
      toast.info(
        isEn
          ? `Only ${remainingSlots} slot(s) remaining; uploading the first ${remainingSlots} photo(s).`
          : `Sisa slot ${remainingSlots} foto; mengunggah ${remainingSlots} foto pertama.`,
      );
    }

    setBusy(true);
    let uploadedCount = 0;
    let skippedOversize = 0;
    let failedCount = 0;

    try {
      for (let i = 0; i < filesToUpload.length; i += 1) {
        const file = filesToUpload[i];
        if (!file) continue;
        if (file.size > MAX_PHOTO_BYTES) {
          skippedOversize += 1;
          continue;
        }
        setUploadProgress(
          filesToUpload.length > 1
            ? isEn
              ? `Uploading ${i + 1}/${filesToUpload.length}...`
              : `Mengunggah ${i + 1}/${filesToUpload.length}...`
            : isEn
              ? 'Uploading...'
              : 'Mengunggah...',
        );
        try {
          const created = buildingId
            ? await uploadBuildingPhoto(workspaceId, buildingId, file)
            : houseId
              ? await uploadHousePhoto(workspaceId, houseId, file)
              : null;
          if (created) {
            uploadedCount += 1;
            setPhotos((prev) => [created, ...prev]);
          }
        } catch (err) {
          failedCount += 1;
          if (filesToUpload.length === 1) {
            toast.error(
              err instanceof ApiClientError
                ? err.message
                : isEn
                  ? 'Failed to upload photo.'
                  : 'Gagal mengunggah foto.',
            );
          }
        }
      }

      if (uploadedCount > 0) {
        toast.success(
          isEn
            ? `${uploadedCount} photo(s) uploaded (WebP, EXIF/GPS stripped).`
            : `${uploadedCount} foto diunggah (WebP, metadata EXIF/GPS dihapus otomatis).`,
        );
      }
      if (skippedOversize > 0) {
        toast.warning(
          isEn
            ? `${skippedOversize} photo(s) skipped (max 4 MB per photo).`
            : `${skippedOversize} foto dilewati karena melebihi 4 MB.`,
        );
      }
      if (failedCount > 0 && filesToUpload.length > 1) {
        toast.error(
          isEn
            ? `${failedCount} photo(s) failed to upload.`
            : `${failedCount} foto gagal diunggah.`,
        );
      }
    } finally {
      setUploadProgress(null);
      setBusy(false);
    }
  }

  async function handleTogglePublic(photo: HousePhotoDto): Promise<void> {
    setBusy(true);
    try {
      const updated = await setPhotoVisibility(workspaceId, photo.id, !photo.publicVisible);
      setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      toast.success(
        updated.publicVisible
          ? isEn
            ? 'Photo enabled for the public share gallery.'
            : 'Foto ditampilkan di galeri tautan publik.'
          : isEn
            ? 'Photo hidden from public links (private).'
            : 'Foto dikembalikan ke privat.',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to update photo visibility.'
            : 'Gagal mengubah visibilitas foto.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(photoId: string): Promise<void> {
    setBusy(true);
    try {
      await deleteHousePhoto(workspaceId, photoId);
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      setPhotoToDelete(null);
      toast.success(isEn ? 'Photo deleted.' : 'Foto dihapus.');
    } catch (err) {
      setPhotoToDelete(null);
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

  return (
    <div className="mt-4 space-y-2.5 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            {houseId
              ? isEn
                ? 'House Photos (Private, EXIF/GPS Stripped)'
                : 'Foto Rumah (Privat, Tanpa EXIF/GPS)'
              : isEn
                ? 'Building Photos (EXIF/GPS Stripped)'
                : 'Foto Bangunan / Galeri (Tanpa EXIF/GPS)'}
          </h3>
          <p className="mt-0.5 text-[12px] text-muted-foreground tabular-nums">
            {photos.length}/{MAX_PHOTOS_PER_BUILDING} {isEn ? 'photos' : 'foto'}
            {allowPublicToggle && (
              <>
                {' · '}
                <span className={publicCount > 0 ? 'font-medium text-accent' : ''}>
                  {publicCount} {isEn ? 'in public gallery' : 'tampil di galeri publik'}
                </span>
              </>
            )}
          </p>
        </div>
        <label
          className={`pw-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-[12px] font-semibold text-foreground sm:min-h-[36px] ${
            busy || remainingSlots === 0
              ? 'cursor-not-allowed opacity-50'
              : 'cursor-pointer hover:bg-accent-surface'
          }`}
        >
          <ImagePlus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span>
            {uploadProgress
              ? uploadProgress
              : isEn
                ? 'Upload Photos'
                : 'Unggah Foto'}
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || remainingSlots === 0}
            onChange={(e) => {
              void handleFileChange(e);
            }}
            className="sr-only"
          />
        </label>
      </div>

      {allowPublicToggle && photos.length > 0 && (
        <p className="text-[12px] text-muted-foreground">
          {isEn
            ? 'Photos start private. Tap "Public" on any photo to include it in the public share link gallery.'
            : 'Semua foto mulai dalam status privat. Ketuk "Publik" pada foto yang ingin ditampilkan di galeri tautan publik.'}
        </p>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="overflow-hidden rounded-[10px] border border-border bg-background/60"
            >
              <div className="relative">
                <img
                  src={getHousePhotoContentUrl(workspaceId, photo.id)}
                  alt={isEn ? 'Building photo' : 'Foto bangunan'}
                  className="h-24 w-full object-cover"
                />
                {allowPublicToggle && photo.publicVisible && (
                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-primary/90 px-2 py-0.5 text-[10.5px] font-semibold text-primary-foreground shadow-sm">
                    <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                    {isEn ? 'Public' : 'Publik'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-1.5 text-[11px] text-muted-foreground">
                {allowPublicToggle ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleTogglePublic(photo);
                    }}
                    className={`pw-pressable inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border px-2 font-medium ${
                      photo.publicVisible
                        ? 'border-accent/40 bg-accent-surface text-accent'
                        : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {photo.publicVisible ? (
                      <>
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>{isEn ? 'Public' : 'Publik'}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>{isEn ? 'Private' : 'Privat'}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <span className="tabular-nums">
                    {photo.width}×{photo.height}
                  </span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={isEn ? 'Delete photo' : 'Hapus foto'}
                  onClick={() => setPhotoToDelete(photo.id)}
                  className="pw-pressable inline-flex min-h-[28px] items-center gap-0.5 rounded-[6px] px-1.5 font-medium text-destructive hover:bg-destructive-surface"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>{isEn ? 'Delete' : 'Hapus'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={photoToDelete !== null}
        tone="danger"
        title={
          houseId
            ? isEn
              ? 'Delete house photo?'
              : 'Hapus foto rumah?'
            : isEn
              ? 'Delete building photo?'
              : 'Hapus foto bangunan?'
        }
        description={
          houseId
            ? isEn
              ? 'This photo will be removed from this house’s private storage.'
              : 'Foto ini akan dihapus dari penyimpanan pribadi rumah ini.'
            : isEn
              ? 'This photo will be removed from this building’s storage and any public gallery.'
              : 'Foto ini akan dihapus dari penyimpanan bangunan ini beserta galeri publik.'
        }
        callout={
          isEn ? 'This action cannot be undone.' : 'Tindakan ini tidak dapat dibatalkan.'
        }
        confirmLabel={isEn ? 'Delete photo' : 'Hapus foto'}
        pendingLabel={isEn ? 'Deleting...' : 'Menghapus...'}
        isPending={busy}
        onCancel={() => setPhotoToDelete(null)}
        onConfirm={() => {
          if (photoToDelete) return handleDelete(photoToDelete);
        }}
      />
    </div>
  );
}
