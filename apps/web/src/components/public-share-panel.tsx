'use client';

import type {
  BuildingClassification,
  PublicShareLinkDto,
  PublicShareTtlDays,
} from '@petawarga/contracts';
import {
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  createPublicShare,
  listPublicShares,
  revokePublicShare,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { formatClassification } from '@/lib/labels';
import {
  buildPublicSharePath,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  buildXShareUrl,
} from '@/lib/public-share';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

interface PublicSharePanelProps {
  workspaceId: string;
  buildingId: string;
  classification: BuildingClassification;
  label: string | null;
}

export default function PublicSharePanel({
  workspaceId,
  buildingId,
  classification,
  label,
}: PublicSharePanelProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [shares, setShares] = useState<PublicShareLinkDto[]>([]);
  const [ttlDays, setTtlDays] = useState<PublicShareTtlDays>(30);
  const [latestUrl, setLatestUrl] = useState<string | null>(null);
  const [createConfirmOpen, setCreateConfirmOpen] = useState(false);
  const [shareToRevoke, setShareToRevoke] = useState<PublicShareLinkDto | null>(null);
  const [busy, setBusy] = useState(false);

  const loadShares = useCallback(async (): Promise<void> => {
    try {
      const items = await listPublicShares(workspaceId, buildingId);
      setShares(items);
    } catch {
      setShares([]);
    }
  }, [buildingId, workspaceId]);

  useEffect(() => {
    void loadShares();
  }, [loadShares]);

  const activeShares = shares.filter(
    (item) => item.revokedAt === null && new Date(item.expiresAt).getTime() > Date.now(),
  );
  const shareTitle = label ?? formatClassification(classification, locale);
  const shareMessage = isEn
    ? `${shareTitle} (${formatClassification(classification, locale)}) — PetaWarga`
    : `${shareTitle} (${formatClassification(classification, locale)}) — PetaWarga`;

  async function handleCreate(): Promise<void> {
    setBusy(true);
    try {
      const created = await createPublicShare(workspaceId, buildingId, ttlDays);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}${buildPublicSharePath(created.shareToken)}`;
      setLatestUrl(url);
      setCreateConfirmOpen(false);
      toast.success(
        isEn
          ? 'Public share link created. Copy or share it now.'
          : 'Tautan publik berhasil dibuat. Salin atau bagikan sekarang.',
      );
      await loadShares();
    } catch (err) {
      setCreateConfirmOpen(false);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to create public share link.'
            : 'Gagal membuat tautan publik.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(): Promise<void> {
    if (!latestUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(latestUrl);
      toast.success(isEn ? 'Public link copied.' : 'Tautan publik disalin.');
    } catch {
      toast.warning(isEn ? 'Copy the link manually.' : 'Salin tautan secara manual.');
    }
  }

  async function handleNativeShare(): Promise<void> {
    if (!latestUrl || typeof navigator === 'undefined' || !navigator.share) return;
    try {
      await navigator.share({ title: shareTitle, text: shareMessage, url: latestUrl });
    } catch {
      // User dismissed share sheet.
    }
  }

  async function handleRevoke(): Promise<void> {
    if (!shareToRevoke) return;
    setBusy(true);
    try {
      await revokePublicShare(workspaceId, shareToRevoke.id);
      setShareToRevoke(null);
      setLatestUrl(null);
      toast.success(isEn ? 'Public share link revoked.' : 'Tautan publik dicabut.');
      await loadShares();
    } catch (err) {
      setShareToRevoke(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to revoke public link.'
            : 'Gagal mencabut tautan publik.',
      );
    } finally {
      setBusy(false);
    }
  }

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="mt-4 space-y-2.5 border-t border-border pt-3">
      <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
        <Share2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        {isEn ? 'Share Public Link (Non-residential)' : 'Bagikan Tautan Publik (Non-hunian)'}
      </h3>
      <p className="text-[12px] text-muted-foreground">
        {isEn
          ? 'Shares label, type, shop/facility description, hours, map location, and photos marked "Public". Private notes, private photos, and manager contact stay hidden.'
          : 'Menampilkan label, jenis, deskripsi & jam operasional, lokasi peta, serta foto yang ditandai "Publik". Catatan pribadi, foto privat, dan kontak pengelola tetap tersembunyi.'}
      </p>

      <div className="flex items-center gap-2">
        <select
          aria-label={isEn ? 'Link expiration' : 'Masa berlaku tautan'}
          value={ttlDays}
          onChange={(e) => setTtlDays(Number(e.target.value) as PublicShareTtlDays)}
          className="min-h-[38px] rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground"
        >
          <option value={7}>{isEn ? 'Expires in 7 days' : 'Berlaku 7 hari'}</option>
          <option value={30}>{isEn ? 'Expires in 30 days' : 'Berlaku 30 hari'}</option>
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={() => setCreateConfirmOpen(true)}
          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-accent bg-accent-surface px-3 text-[12px] font-semibold text-accent hover:opacity-90 disabled:opacity-50"
        >
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isEn ? 'Create public link' : 'Buat tautan publik'}</span>
        </button>
      </div>

      {latestUrl && (
        <div className="space-y-2 rounded-[8px] border border-accent/40 bg-accent-surface/60 p-2.5">
          <p className="text-[11px] font-semibold text-accent">
            {isEn
              ? 'One-time link ready (shown only once):'
              : 'Tautan siap dibagikan (hanya ditampilkan sekali):'}
          </p>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              readOnly
              value={latestUrl}
              aria-label={isEn ? 'Generated public share link' : 'Tautan publik yang dibuat'}
              className="min-h-[34px] min-w-0 flex-1 rounded-[6px] border border-border bg-surface px-2 font-mono text-[11px] text-foreground"
            />
            <button
              type="button"
              onClick={() => {
                void handleCopy();
              }}
              aria-label={isEn ? 'Copy link' : 'Salin tautan'}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[11px] font-medium text-foreground hover:bg-background"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {isEn ? 'Copy' : 'Salin'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {canNativeShare && (
              <button
                type="button"
                onClick={() => {
                  void handleNativeShare();
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground"
              >
                <Share2 className="h-3 w-3" aria-hidden="true" />
                {isEn ? 'Share' : 'Bagikan'}
              </button>
            )}
            <a
              href={buildWhatsAppShareUrl(shareMessage, latestUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[11px] font-medium text-foreground hover:bg-background"
            >
              <MessageCircle className="h-3 w-3 text-accent" aria-hidden="true" />
              WhatsApp
            </a>
            <a
              href={buildTelegramShareUrl(shareMessage, latestUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[11px] font-medium text-foreground hover:bg-background"
            >
              <Send className="h-3 w-3 text-accent" aria-hidden="true" />
              Telegram
            </a>
            <a
              href={buildXShareUrl(shareMessage, latestUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[11px] font-medium text-foreground hover:bg-background"
            >
              <ExternalLink className="h-3 w-3 text-accent" aria-hidden="true" />
              X
            </a>
          </div>
        </div>
      )}

      {activeShares.length > 0 && (
        <ul className="space-y-1.5">
          {activeShares.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-2.5 py-2 text-[11px]"
            >
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {isEn ? `Active (${item.ttlDays}d)` : `Aktif (${item.ttlDays} hari)`}
                </p>
                <p className="truncate text-muted-foreground">
                  {isEn ? 'Until' : 'Hingga'}{' '}
                  {new Date(item.expiresAt).toLocaleDateString(isEn ? 'en-US' : 'id-ID')}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label={isEn ? 'Revoke public link' : 'Cabut tautan publik'}
                onClick={() => setShareToRevoke(item)}
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-[6px] border border-destructive/30 px-2 text-destructive hover:bg-destructive-surface"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEn ? 'Revoke' : 'Cabut'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmationDialog
        open={createConfirmOpen}
        tone="info"
        icon={Share2}
        title={isEn ? 'Create public share link?' : 'Buat tautan publik?'}
        description={
          isEn
            ? `Anyone with this link can view ${shareTitle}'s location and general profile for ${ttlDays} days.`
            : `Siapa pun dengan tautan ini dapat melihat lokasi dan profil umum ${shareTitle} selama ${ttlDays} hari.`
        }
        callout={
          isEn
            ? 'Private notes, private photos, manager contact, and residential data are never included.'
            : 'Catatan pribadi, foto privat, kontak pengelola, dan data hunian tidak pernah disertakan.'
        }
        confirmLabel={isEn ? 'Create link' : 'Buat tautan'}
        pendingLabel={isEn ? 'Creating...' : 'Membuat...'}
        isPending={busy}
        onCancel={() => setCreateConfirmOpen(false)}
        onConfirm={handleCreate}
      />

      <ConfirmationDialog
        open={shareToRevoke !== null}
        tone="warning"
        title={isEn ? 'Revoke public link?' : 'Cabut tautan publik?'}
        description={
          isEn
            ? 'This link will immediately stop working for anyone who opens it.'
            : 'Tautan ini akan langsung tidak dapat dibuka lagi oleh siapa pun.'
        }
        confirmLabel={isEn ? 'Revoke link' : 'Cabut tautan'}
        pendingLabel={isEn ? 'Revoking...' : 'Mencabut...'}
        isPending={busy}
        onCancel={() => setShareToRevoke(null)}
        onConfirm={handleRevoke}
      />
    </div>
  );
}
