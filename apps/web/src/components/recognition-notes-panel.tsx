'use client';

import type { HouseNoteDto, RecognitionStatus } from '@petawarga/contracts';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  createMyNote,
  deleteMyNote,
  getMyRecognition,
  listMyNotes,
  saveMyRecognition,
} from '@/lib/api-client';

interface RecognitionNotesPanelProps {
  workspaceId: string;
  houseId: string;
  onRecognitionSaved?: () => void;
}

export default function RecognitionNotesPanel({
  workspaceId,
  houseId,
  onRecognitionSaved,
}: RecognitionNotesPanelProps) {
  const [status, setStatus] = useState<RecognitionStatus>('UNKNOWN');
  const [isHome, setIsHome] = useState(false);
  const [notes, setNotes] = useState<HouseNoteDto[]>([]);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async (): Promise<void> => {
    try {
      const [rec, items] = await Promise.all([
        getMyRecognition(workspaceId, houseId),
        listMyNotes(workspaceId, houseId),
      ]);
      setStatus(rec.status);
      setIsHome(rec.isHome);
      setNotes(items);
    } catch {
      // Non-blocking; explicit mutations report errors.
    }
  }, [houseId, workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveRecognition(): Promise<void> {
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
      const created = await createMyNote(workspaceId, houseId, trimmed);
      setNotes((prev) => [created, ...prev]);
      setNoteText('');
      setNotice('Catatan pribadi disimpan.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan catatan pribadi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteNote(noteId: string): Promise<void> {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Hapus catatan pribadi ini secara permanen?')
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deleteMyNote(workspaceId, noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      setNotice('Catatan pribadi dihapus permanen.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menghapus catatan pribadi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          Perkenalan Pribadi (Hanya Anda)
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            aria-label="Status perkenalan pribadi"
            value={status}
            onChange={(e) => setStatus(e.target.value as RecognitionStatus)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
          >
            <option value="UNKNOWN">Belum Kenal</option>
            <option value="PARTIAL">Kenal Sebagian</option>
            <option value="KNOWN">Sudah Kenal</option>
          </select>
          <label className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isHome}
              onChange={(e) => setIsHome(e.target.checked)}
              className="h-4 w-4 accent-green-700"
            />
            Rumah saya
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleSaveRecognition();
            }}
            className="min-h-[40px] rounded-lg border border-green-700 bg-green-50 px-3 text-xs font-medium text-green-800 hover:bg-green-100 disabled:opacity-50"
          >
            Simpan
          </button>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          Catatan Pribadi (Privat)
        </h3>
        <form onSubmit={handleCreateNote} className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            aria-label="Tulis catatan pribadi"
            placeholder="Catatan pribadi (hindari NIK/KK)..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            maxLength={2000}
            className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-3 text-xs text-slate-900"
          />
          <button
            type="submit"
            disabled={busy || !noteText.trim()}
            className="min-h-[40px] rounded-lg bg-slate-900 px-3 text-xs font-medium text-white disabled:opacity-50"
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
                  onClick={() => {
                    void handleDeleteNote(note.id);
                  }}
                  className="shrink-0 rounded border border-red-200 bg-white px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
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
    </div>
  );
}
