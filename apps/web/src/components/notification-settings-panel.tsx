'use client';

import type { WorkspaceNotificationSettingsDto, WorkspaceRole } from '@petawarga/contracts';
import { Bell, Mail, Send } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  getNotificationSettings,
  sendTestNotification,
  updateNotificationSettings,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { useToast } from './ui/toast';

interface NotificationSettingsPanelProps {
  workspaceId: string;
  role: WorkspaceRole;
}

export default function NotificationSettingsPanel({
  workspaceId,
  role,
}: NotificationSettingsPanelProps) {
  const { locale } = useI18n();
  const toast = useToast();
  const isEn = locale === 'en';
  const isOwner = role === 'OWNER';
  const isModerator = role === 'OWNER' || role === 'ADMIN';

  const [settings, setSettings] = useState<WorkspaceNotificationSettingsDto | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    if (!isModerator) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getNotificationSettings(workspaceId);
      setSettings(data);
      setEmailEnabled(data.emailOnIncidentReport);
      setTelegramEnabled(data.telegramEnabled);
      setTelegramChatId(data.telegramChatId ?? '');
    } catch {
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, [isModerator, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isModerator) {
    return null;
  }

  async function handleSave(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!isOwner) return;
    setSaving(true);
    try {
      const updated = await updateNotificationSettings(workspaceId, {
        emailOnIncidentReport: emailEnabled,
        telegramEnabled,
        telegramChatId: telegramChatId.trim() || null,
      });
      setSettings(updated);
      setEmailEnabled(updated.emailOnIncidentReport);
      setTelegramEnabled(updated.telegramEnabled);
      setTelegramChatId(updated.telegramChatId ?? '');
      toast.success(
        isEn ? 'Notification settings saved.' : 'Pengaturan notifikasi disimpan.',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save notification settings.'
            : 'Gagal menyimpan pengaturan notifikasi.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(): Promise<void> {
    if (!isOwner) return;
    setTesting(true);
    try {
      const res = await sendTestNotification(workspaceId);
      if (res.telegramSent || res.emailSent > 0) {
        const parts: string[] = [];
        if (res.telegramSent) parts.push('Telegram');
        if (res.emailSent > 0) parts.push(`Email (${res.emailSent})`);
        toast.success(
          isEn
            ? `Test alert sent via ${parts.join(' & ')}.`
            : `Tes notifikasi terkirim lewat ${parts.join(' & ')}.`,
        );
      } else {
        toast.warning(
          isEn
            ? 'No active server channel sent the test (check Telegram Bot Token / Email SMTP configuration and enabled toggles).'
            : 'Belum ada kanal aktif yang berhasil mengirim tes (cek pengaturan Telegram Bot Token / Email SMTP dan toggle di atas).',
        );
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to send test notification.'
            : 'Gagal mengirim tes notifikasi.',
      );
    } finally {
      setTesting(false);
    }
  }

  return (
    <section
      id="incident-notifications"
      className="space-y-4 rounded-[10px] border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
            <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
            {isEn
              ? 'Incident Report Alerts (Moderators)'
              : 'Notifikasi Laporan Masuk (Pengurus)'}
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {isEn
              ? 'Notify workspace Owners & Admins immediately whenever a citizen or member submits a new incident awaiting verification.'
              : 'Beri tahu Pemilik & Admin langsung setiap ada laporan warga anonim atau anggota baru yang menunggu verifikasi.'}
          </p>
        </div>
        {!isOwner && (
          <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {isEn ? 'Owner edits only' : 'Diubah oleh Pemilik'}
          </span>
        )}
      </div>

      {loading || !settings ? (
        <p className="text-[12px] text-muted-foreground">
          {isEn ? 'Loading notification settings...' : 'Memuat pengaturan notifikasi...'}
        </p>
      ) : (
        <form onSubmit={handleSave} className="space-y-3.5">
          {/* Email channel */}
          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[8px] border border-border bg-background p-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
              />
              <div className="min-w-0 text-[12.5px]">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Mail className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>{isEn ? 'Email alerts to Owners & Admins' : 'Notifikasi Email ke Pemilik & Admin'}</span>
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                  {isEn
                    ? 'Sends a summary + direct verification link to active Owner & Admin emails.'
                    : 'Mengirim ringkasan laporan + tombol langsung menuju peta moderasi ke email Pemilik & Admin.'}
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                settings.emailProviderConfigured
                  ? 'bg-accent-surface text-accent'
                  : 'border border-border bg-surface text-muted-foreground'
              }`}
            >
              {settings.emailProviderConfigured
                ? isEn
                  ? 'Email active'
                  : 'Email aktif'
                : isEn
                  ? 'Mail not set'
                  : 'Email belum diset'}
            </span>
          </label>

          {/* Telegram channel */}
          <div className="space-y-2.5 rounded-[8px] border border-border bg-background p-3">
            <div className="flex items-start justify-between gap-3">
              <label className="flex min-w-0 cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={telegramEnabled}
                  onChange={(e) => setTelegramEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
                />
                <div className="min-w-0 text-[12.5px]">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Send className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>{isEn ? 'Instant Telegram alerts' : 'Notifikasi Telegram Instan'}</span>
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                    {isEn
                      ? 'Send real-time alerts to your personal Telegram or RT admin group.'
                      : 'Kirim alert real-time ke chat pribadi atau grup Telegram pengurus RT.'}
                  </p>
                </div>
              </label>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  settings.telegramBotConfigured
                    ? 'bg-accent-surface text-accent'
                    : 'border border-border bg-surface text-muted-foreground'
                }`}
              >
                {settings.telegramBotConfigured
                  ? isEn
                    ? 'Bot active'
                    : 'Bot aktif'
                  : isEn
                    ? 'Bot token unset'
                    : 'Bot belum diset'}
              </span>
            </div>

            <div>
              <label
                htmlFor="notify-telegram-chat-id"
                className="block text-[11.5px] font-medium text-muted-foreground"
              >
                {isEn ? 'Telegram Chat ID (personal or group)' : 'Telegram Chat ID (pribadi atau grup)'}
              </label>
              <input
                id="notify-telegram-chat-id"
                type="text"
                disabled={!isOwner}
                maxLength={64}
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder={isEn ? 'e.g. 123456789 or -1001234567890' : 'Contoh: 123456789 atau -1001234567890'}
                className="mt-1 min-h-[38px] w-full rounded-[8px] border border-border bg-surface px-3 font-mono text-[12.5px] text-foreground disabled:opacity-60"
              />
            </div>
          </div>

          {isOwner && (
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[38px] items-center justify-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? isEn
                    ? 'Saving...'
                    : 'Menyimpan...'
                  : isEn
                    ? 'Save notification settings'
                    : 'Simpan pengaturan notifikasi'}
              </button>
              <button
                type="button"
                disabled={testing}
                onClick={() => {
                  void handleTest();
                }}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[8px] border border-border bg-background px-3.5 text-[13px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50"
              >
                <Bell className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>
                  {testing
                    ? isEn
                      ? 'Sending test...'
                      : 'Mengirim tes...'
                    : isEn
                      ? 'Send test alert'
                      : 'Kirim tes notifikasi'}
                </span>
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
