'use client';

import { type HousePhotoDto, MAX_PHOTO_BYTES } from '@petawarga/contracts';
import { type ChangeEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  deleteHousePhoto,
  getHousePhotoContentUrl,
  listBuildingPhotos,
  listHousePhotos,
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
}

export default function PhotosPanel({ workspaceId, buildingId, houseId }: PhotosPanelProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [photos, setPhotos] = useState<HousePhotoDto[]>([]);
  const [busy, setBusy] = useState(false);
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

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_PHOTO_BYTES) {
      toast.warning(isEn ? 'Maximum photo size is 4 MB.' : 'Ukuran foto maksimal 4 MB.');
      return;
    }

    setBusy(true);
    try {
      const created = buildingId
        ? await uploadBuildingPhoto(workspaceId, buildingId, file)
        : houseId
          ? await uploadHousePhoto(workspaceId, houseId, file)
          : null;
      if (created) {
        setPhotos((prev) => [created, ...prev]);
        toast.success(
          isEn
            ? 'Photo uploaded (EXIF/GPS metadata automatically stripped).'
            : 'Foto diunggah (metadata EXIF/GPS otomatis dibersihkan).',
        );
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to upload photo.'
            : 'Gagal mengunggah foto.',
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
    <div className="mt-4 space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          {houseId
            ? isEn
              ? 'House Photos (Private, EXIF/GPS Stripped)'
              : 'Foto Rumah (Privat, Tanpa EXIF/GPS)'
            : isEn
              ? 'Building Photos (Private, EXIF/GPS Stripped)'
              : 'Foto Bangunan (Privat, Tanpa EXIF/GPS)'}
        </h3>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[8px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-accent-surface sm:min-h-[36px]">
          <span>
            {busy ? (isEn ? 'Uploading...' : 'Mengunggah...') : isEn ? 'Upload Photo' : 'Unggah Foto'}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              void handleFileChange(e);
            }}
            className="sr-only"
          />
        </label>
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {photos.map((photo) => (
            <div key={photo.id} className="overflow-hidden rounded-lg border border-border bg-background/60">
              <img
                src={getHousePhotoContentUrl(workspaceId, photo.id)}
                alt={isEn ? 'Private photo' : 'Foto rumah privat'}
                className="h-24 w-full object-cover"
              />
              <div className="flex items-center justify-between px-2 py-1 text-[11px] text-muted-foreground">
                <span>
                  {photo.width}×{photo.height}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPhotoToDelete(photo.id)}
                  className="font-medium text-destructive hover:underline"
                >
                  {isEn ? 'Delete' : 'Hapus'}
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
              ? 'This photo will be removed from this building’s private storage.'
              : 'Foto ini akan dihapus dari penyimpanan pribadi bangunan ini.'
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
