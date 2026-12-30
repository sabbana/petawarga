'use client';

import type {
  AreaDto,
  IncidentShareLinkDto,
  IncidentShareTtlHours,
} from '@petawarga/contracts';
import {
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  createIncidentShare,
  listIncidentShares,
  revokeIncidentShare,
  updateIncidentShare,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { buildPublicIncidentSharePath } from '@/lib/incident-labels';
import {
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  buildXShareUrl,
} from '@/lib/public-share';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

interface IncidentSharePanelProps {
  workspaceId: string;
  workspaceName: string;
  areas: AreaDto[];
  primaryIncidentTitle?: string | null;
  onClose: () => void;
}

export default function IncidentSharePanel({
  workspaceId,
  workspaceName,
  areas,
  primaryIncidentTitle,
  onClose,
}: IncidentSharePanelProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [shares, setShares] = useState<IncidentShareLinkDto[]>([]);
  const [ttlHours, setTtlHours] = useState<IncidentShareTtlHours>(168);
  const [areaId, setAreaId] = useState('');
  const [allowPublicSubmissions, setAllowPublicSubmissions] = useState(false);
  const [latestUrl, setLatestUrl] = useState<string | null>(null);
  const [createConfirmOpen, setCreateConfirmOpen] = useState(false);
  const [shareToRevoke, setShareToRevoke] = useState<IncidentShareLinkDto | null>(null);
  const [busy, setBusy] = useState(false);

  const loadShares = useCallback(async (): Promise<void> => {
    try {
      setShares(await listIncidentShares(workspaceId));
    } catch {
      setShares([]);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadShares();
  }, [loadShares]);

  const activeShares = shares.filter(
    (s) => s.revokedAt === null && new Date(s.expiresAt).getTime() > Date.now(),
  );

  const shareMessage = primaryIncidentTitle
    ? isEn
      ? `⚠️ ${primaryIncidentTitle} — Active incident map for ${workspaceName} (PetaWarga)`
      : `⚠️ ${primaryIncidentTitle} — Peta kejadian aktif ${workspaceName} (PetaWarga)`
    : isEn
      ? `Active incident & hazard map for ${workspaceName} — PetaWarga`
      : `Peta kejadian & kondisi darurat aktif ${workspaceName} — PetaWarga`;

  async function handleCreate(): Promise<void> {
    setBusy(true);
    try {
      const created = await createIncidentShare(workspaceId, {
        areaId: areaId || null,
        ttlHours,
        allowPublicSubmissions,
      });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}${buildPublicIncidentSharePath(created.shareToken)}`;
      setLatestUrl(url);
      setCreateConfirmOpen(false);
      toast.success(
        isEn
          ? 'Public incident map link created. Copy or share it now.'
          : 'Tautan peta kejadian publik berhasil dibuat. Salin atau bagikan sekarang.',
      );
      await loadShares();
    } catch (err) {
      setCreateConfirmOpen(false);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to create incident map link.'
            : 'Gagal membuat tautan peta kejadian.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(): Promise<void> {
    if (!latestUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(latestUrl);
      toast.success(isEn ? 'Link copied.' : 'Tautan disalin.');
    } catch {
      toast.warning(isEn ? 'Copy the link manually.' : 'Salin tautan secara manual.');
    }
  }

  async function handleToggleSubmissions(item: IncidentShareLinkDto): Promise<void> {
    setBusy(true);
    try {
      const updated = await updateIncidentShare(workspaceId, item.id, {
        allowPublicSubmissions: !item.allowPublicSubmissions,
      });
      setShares((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      toast.success(
        updated.allowPublicSubmissions
          ? isEn
            ? 'Citizen reports enabled on this link (admin review required).'
            : 'Laporan warga diaktifkan pada link ini (wajib diverifikasi pengurus).'
          : isEn
            ? 'Citizen reports turned off (link is now read-only).'
            : 'Laporan warga dimatikan (link kembali baca saja).',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to update share link settings.'
            : 'Gagal mengubah pengaturan tautan.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(): Promise<void> {
    if (!shareToRevoke) return;
    setBusy(true);
    try {
      await revokeIncidentShare(workspaceId, shareToRevoke.id);
      setShareToRevoke(null);
      setLatestUrl(null);
      toast.success(isEn ? 'Incident map link revoked.' : 'Tautan peta kejadian dicabut.');
      await loadShares();
    } catch (err) {
      setShareToRevoke(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to revoke link.'
            : 'Gagal mencabut tautan.',
      );
    } finally {
      setBusy(false);
    }
  }

  function formatTtlLabel(hours: number): string {
    if (hours === 24) return isEn ? '24 hours' : '24 jam';
    if (hours === 168) return isEn ? '7 days' : '7 hari';
    return isEn ? '30 days' : '30 hari';
  }

  return (
    <section
      aria-label={isEn ? 'Share Public Incident Map' : 'Bagikan Peta Kejadian Publik'}
      className="space-y-3 rounded-[10px] border border-border bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-foreground">
            <Share2 className="h-4 w-4 text-accent" aria-hidden="true" />
            {isEn ? 'Share Public Incident Map' : 'Bagikan Peta Kejadian Publik'}
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {isEn
              ? 'Read-only map link showing active verified incidents only.'
              : 'Tautan baca saja yang menampilkan kejadian aktif & terverifikasi.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isEn ? 'Close panel' : 'Tutup panel'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border bg-background text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-[8px] border border-accent/25 bg-accent-surface/60 p-2.5 text-[11px] text-foreground">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
        <span>
          {isEn
            ? 'Strict anonymity: houses, families, private notes, reporter names, and internal IDs are never shared. Photos appear only if explicitly opted in.'
            : 'Anonim ketat: data rumah, keluarga, catatan pribadi, nama pelapor, dan ID internal tidak pernah dibagikan. Foto hanya tampil jika diizinkan eksplisit.'}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label
            htmlFor="incident-share-area"
            className="block text-[11px] font-medium text-muted-foreground"
          >
            {isEn ? 'Scope' : 'Cakupan'}
          </label>
          <select
            id="incident-share-area"
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
            className="mt-1 min-h-[38px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground"
          >
            <option value="">{isEn ? 'All workspace areas' : 'Seluruh workspace'}</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="incident-share-ttl"
            className="block text-[11px] font-medium text-muted-foreground"
          >
            {isEn ? 'Link expiration' : 'Masa berlaku tautan'}
          </label>
          <select
            id="incident-share-ttl"
            value={ttlHours}
            onChange={(e) => setTtlHours(Number(e.target.value) as IncidentShareTtlHours)}
            className="mt-1 min-h-[38px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground"
          >
            <option value={24}>{isEn ? '24 hours' : '24 jam'}</option>
            <option value={168}>{isEn ? '7 days' : '7 hari'}</option>
            <option value={720}>{isEn ? '30 days' : '30 hari'}</option>
          </select>
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-[8px] border border-border bg-background p-2.5 text-[12px]">
        <input
          type="checkbox"
          checked={allowPublicSubmissions}
          onChange={(e) => setAllowPublicSubmissions(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
        />
        <span className="min-w-0">
          <span className="block font-semibold text-foreground">
            {isEn
              ? 'Allow citizens to send reports via this link'
              : 'Izinkan warga kirim laporan lewat link ini'}
          </span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">
            {isEn
              ? 'No login needed. Every report waits in your verification queue before going public.'
              : 'Tanpa login. Semua laporan masuk antrean verifikasi pengurus dulu sebelum tampil publik.'}
          </span>
        </span>
      </label>

      <button
        type="button"
        disabled={busy}
        onClick={() => setCreateConfirmOpen(true)}
        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[8px] bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
      >
        <Link2 className="h-4 w-4" aria-hidden="true" />
        <span>{isEn ? 'Create public incident link' : 'Buat tautan peta kejadian'}</span>
      </button>

      {latestUrl && (
        <div className="space-y-2 rounded-[8px] border border-accent/40 bg-accent-surface/50 p-2.5">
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
              aria-label={isEn ? 'Generated incident share link' : 'Tautan peta kejadian'}
              className="min-h-[34px] min-w-0 flex-1 rounded-[6px] border border-border bg-surface px-2 font-mono text-[11px] text-foreground"
            />
            <button
              type="button"
              onClick={() => {
                void handleCopy();
              }}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[11px] font-medium text-foreground hover:bg-background"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {isEn ? 'Copy' : 'Salin'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <a
              href={latestUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              {isEn ? 'Open map' : 'Buka peta'}
            </a>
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
        <div className="space-y-1.5 border-t border-border pt-2.5">
          <p className="text-[11px] font-semibold text-muted-foreground">
            {isEn ? `Active links (${activeShares.length})` : `Tautan aktif (${activeShares.length})`}
          </p>
          <ul className="space-y-1.5">
            {activeShares.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-2.5 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {item.areaName
                      ? item.areaName
                      : isEn
                        ? 'All areas'
                        : 'Seluruh workspace'}{' '}
                    · {formatTtlLabel(item.ttlHours)}
                  </p>
                  <p className="truncate text-muted-foreground">
                    {isEn ? 'Expires' : 'Berlaku s/d'}{' '}
                    {new Date(item.expiresAt).toLocaleString(isEn ? 'en-US' : 'id-ID')}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-accent">
                    {item.allowPublicSubmissions
                      ? isEn
                        ? 'Citizen reports: ON (moderated)'
                        : 'Lapor warga: Aktif (dimoderasi)'
                      : isEn
                        ? 'Read-only link'
                        : 'Link baca saja'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleToggleSubmissions(item);
                    }}
                    className={`inline-flex min-h-[32px] items-center rounded-[6px] border px-2 text-[11px] font-medium ${
                      item.allowPublicSubmissions
                        ? 'border-accent bg-accent-surface text-accent'
                        : 'border-border bg-surface text-foreground hover:bg-accent-surface'
                    }`}
                  >
                    {item.allowPublicSubmissions
                      ? isEn
                        ? 'Disable reports'
                        : 'Matikan lapor'
                      : isEn
                        ? 'Allow reports'
                        : 'Izinkan lapor'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setShareToRevoke(item)}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-[6px] border border-destructive/30 px-2 text-destructive hover:bg-destructive-surface"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isEn ? 'Revoke' : 'Cabut'}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmationDialog
        open={createConfirmOpen}
        tone="info"
        icon={Share2}
        title={isEn ? 'Create public incident map link?' : 'Buat tautan peta kejadian publik?'}
        description={
          isEn
            ? `Anyone with this link can view active verified incidents for ${formatTtlLabel(ttlHours)}.`
            : `Siapa pun dengan tautan ini dapat melihat kejadian aktif yang sudah diverifikasi selama ${formatTtlLabel(ttlHours)}.`
        }
        callout={
          isEn
            ? 'Residential data, private notes, and reporter identities are strictly excluded.'
            : 'Data hunian, catatan pribadi, dan identitas pelapor tidak pernah disertakan.'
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
        title={isEn ? 'Revoke incident map link?' : 'Cabut tautan peta kejadian?'}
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
    </section>
  );
}
