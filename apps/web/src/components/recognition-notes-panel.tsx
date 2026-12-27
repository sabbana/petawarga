'use client';

import type { HouseNoteDto, RecognitionStatus } from '@petawarga/contracts';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  createBuildingNote,
  createMyNote,
  deleteMyNote,
  getMyRecognition,
  listBuildingNotes,
  listMyNotes,
  saveMyRecognition,
} from '@/lib/api-client';
import { ConfirmationDialog } from './ui/confirmation-dialog';

interface RecognitionNotesPanelProps {
  workspaceId: string;
  buildingId?: string;
  houseId?: string | null;
  onRecognitionSaved?: () => void;
}

export default function RecognitionNotesPanel({
  workspaceId,
  buildingId,
  houseId,
  onRecognitionSaved,
}: RecognitionNotesPanelProps) {
  const [status, setStatus] = useState<RecognitionStatus>('UNKNOWN');
  const [isHome, setIsHome] = useState(false);
  const [notes, setNotes] = useState<HouseNoteDto[]>([]);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async (): Promise<void> => {
    try {
      const notesPromise = buildingId
        ? listBuildingNotes(workspaceId, buildingId)
        : houseId
          ? listMyNotes(workspaceId, houseId)
          : Promise.resolve([]);
      if (houseId) {
        const [rec, items] = await Promise.all([
          getMyRecognition(workspaceId, houseId),
          notesPromise,
        ]);
        setStatus(rec.status);
        setIsHome(rec.isHome);
        setNotes(items);
      } else {
        setNotes(await notesPromise);
      }
    } catch {
      // Non-blocking; explicit mutations report errors.
    }
  }, [buildingId, houseId, workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveRecognition(): Promise<void> {
    if (!houseId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveMyRecognition(workspaceId, houseId, { status, isHome });
      setStatus(saved.status);
      setIsHome(saved.isHome);
      setNotice('Status perkenalan pribadi disimpan.');
      onRecognitionSaved?.();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan status perkenalan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateNote(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = buildingId
        ? await createBuildingNote(workspaceId, buildingId, trimmed)
        : houseId
          ? await createMyNote(workspaceId, houseId, trimmed)
          : null;
      if (created) {
        setNotes((prev) => [created, ...prev]);
        setNoteText('');
        setNotice('Catatan pribadi disimpan.');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan catatan pribadi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteNote(noteId: string): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deleteMyNote(workspaceId, noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      setNoteToDelete(null);
      setNotice('Catatan pribadi dihapus permanen.');
    } catch (err) {
      setNoteToDelete(null);
      setError(err instanceof ApiClientError ? err.message : 'Gagal menghapus catatan pribadi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
      {houseId && (
        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Perkenalan Pribadi (Hanya Anda)
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              aria-label="Status perkenalan pribadi"
              value={status}
              onChange={(e) => setStatus(e.target.value as RecognitionStatus)}
              className="min-h-[44px] min-w-0 flex-1 rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
            >
              <option value="UNKNOWN">Belum Kenal</option>
              <option value="PARTIAL">Kenal Sebagian</option>
              <option value="KNOWN">Sudah Kenal</option>
            </select>
            <label className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground sm:min-h-[36px]">
              <input
                type="checkbox"
                checked={isHome}
                onChange={(e) => setIsHome(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Rumah saya
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void handleSaveRecognition();
              }}
              className="min-h-[44px] w-full rounded-[8px] border border-accent bg-accent-surface px-3 text-[13px] font-medium text-accent hover:opacity-90 disabled:opacity-50 sm:min-h-[36px]"
            >
              Simpan Perkenalan
            </button>
          </div>
        </div>
      )}

      <div>
        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          Catatan Pribadi (Privat)
        </h3>
        <form onSubmit={handleCreateNote} className="mt-2 flex gap-2">
          <input
            type="text"
            aria-label="Tulis catatan pribadi"
            placeholder="Catatan pribadi (hindari NIK/KK)..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            maxLength={2000}
            className="min-h-[44px] min-w-0 flex-1 rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
          />
          <button
            type="submit"
            disabled={busy || !noteText.trim()}
            className="min-h-[44px] shrink-0 rounded-[8px] bg-primary px-3 text-[13px] font-semibold text-primary-foreground disabled:opacity-50 sm:min-h-[36px]"
          >
            Tambah
          </button>
        </form>

        {notes.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {notes.map((note) => (
              <li
                key={note.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800"
              >
                <span className="whitespace-pre-wrap break-words">{note.body}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setNoteToDelete(note.id)}
                  className="shrink-0 rounded border border-destructive/30 bg-surface px-2 py-0.5 text-[11px] font-medium text-destructive hover:bg-destructive-surface"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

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
        open={noteToDelete !== null}
        tone="danger"
        title="Hapus catatan pribadi?"
        description="Catatan ini akan dihapus dari daftar catatan pribadi Anda."
        callout="Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus catatan"
        pendingLabel="Menghapus..."
        isPending={busy}
        onCancel={() => setNoteToDelete(null)}
        onConfirm={() => {
          if (noteToDelete) return handleDeleteNote(noteToDelete);
        }}
      />
    </div>
  );
}
