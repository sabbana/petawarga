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
import { ConfirmationDialog } from './ui/confirmation-dialog';

interface PhotosPanelProps {
  workspaceId: string;
  buildingId?: string;
  houseId?: string | null;
}

export default function PhotosPanel({ workspaceId, buildingId, houseId }: PhotosPanelProps) {
  const [photos, setPhotos] = useState<HousePhotoDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      setError('Ukuran foto maksimal 5 MB.');
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = buildingId
        ? await uploadBuildingPhoto(workspaceId, buildingId, file)
        : houseId
          ? await uploadHousePhoto(workspaceId, houseId, file)
          : null;
      if (created) {
        setPhotos((prev) => [created, ...prev]);
        setNotice('Foto diunggah (metadata EXIF/GPS otomatis dibersihkan).');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(photoId: string): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deleteHousePhoto(workspaceId, photoId);
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      setPhotoToDelete(null);
      setNotice('Foto dihapus.');
    } catch (err) {
      setPhotoToDelete(null);
      setError(err instanceof ApiClientError ? err.message : 'Gagal menghapus foto.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          {houseId ? 'Foto Rumah' : 'Foto Bangunan'} (Privat, Tanpa EXIF/GPS)
        </h3>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[8px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-accent-surface sm:min-h-[36px]">
          <span>{busy ? 'Mengunggah...' : 'Unggah Foto'}</span>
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
            <div key={photo.id} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              <img
                src={getHousePhotoContentUrl(workspaceId, photo.id)}
                alt="Foto rumah privat"
                className="h-24 w-full object-cover"
              />
              <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-600">
                <span>
                  {photo.width}×{photo.height}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPhotoToDelete(photo.id)}
                  className="font-medium text-destructive hover:underline"
                >
                  Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <p role="status" className="text-xs text-green-700">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}

      <ConfirmationDialog
        open={photoToDelete !== null}
        tone="danger"
        title={houseId ? 'Hapus foto rumah?' : 'Hapus foto bangunan?'}
        description={
          houseId
            ? 'Foto ini akan dihapus dari penyimpanan pribadi rumah ini.'
            : 'Foto ini akan dihapus dari penyimpanan pribadi bangunan ini.'
        }
        callout="Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus foto"
        pendingLabel="Menghapus..."
        isPending={busy}
        onCancel={() => setPhotoToDelete(null)}
        onConfirm={() => {
          if (photoToDelete) return handleDelete(photoToDelete);
        }}
      />
    </div>
  );
}
