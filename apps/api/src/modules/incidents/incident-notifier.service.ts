import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  IncidentCategory,
  IncidentSeverity,
  TestNotificationResultDto,
  WorkspaceNotificationSettingsDto,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { ApiHttpException } from '../../common/errors/api-error';
import { MailService } from '../mail/mail.service';
import { escapeHtml } from '../mail/mail-templates';

export const TELEGRAM_NOTIFIER = Symbol('TELEGRAM_NOTIFIER');

const TELEGRAM_CHAT_ID_PATTERN = /^-?\d{5,20}$/;
const TELEGRAM_TIMEOUT_MS = 4_000;

const CATEGORY_LABELS_ID: Record<IncidentCategory, string> = {
  FLOOD: 'Banjir / Genangan',
  BRIDGE_COLLAPSE: 'Jembatan Ambruk',
  LANDSLIDE: 'Longsor',
  FALLEN_TREE: 'Pohon Tumbang',
  FIRE: 'Kebakaran',
  ROAD_BLOCKED: 'Jalan Putus',
  OTHER: 'Kejadian Lainnya',
};

const SEVERITY_LABELS_ID: Record<IncidentSeverity, string> = {
  LOW: 'Rendah',
  MEDIUM: 'Sedang',
  HIGH: 'Tinggi',
  CRITICAL: 'Darurat',
};

export interface TelegramNotifier {
  sendMessage(input: { botToken: string; chatId: string; htmlText: string }): Promise<boolean>;
}

@Injectable()
export class HttpTelegramNotifier implements TelegramNotifier {
  async sendMessage(input: {
    botToken: string;
    chatId: string;
    htmlText: string;
  }): Promise<boolean> {
    try {
      const res = await fetch(`https://api.telegram.org/bot${input.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: input.chatId,
          text: input.htmlText,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}

interface SettingsRow {
  email_on_incident_report: boolean;
  telegram_enabled: boolean;
  telegram_chat_id: string | null;
}

@Injectable()
export class IncidentNotifierService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(TELEGRAM_NOTIFIER) private readonly telegram: TelegramNotifier,
  ) {}

  private isEmailConfigured(): boolean {
    if (this.config.mailProvider === 'resend' && Boolean(this.config.resendApiKey)) {
      return true;
    }
    if (
      this.config.mailProvider === 'smtp' &&
      Boolean(this.config.smtpHost && this.config.smtpUser && this.config.smtpPass)
    ) {
      return true;
    }
    return false;
  }

  private isTelegramConfigured(): boolean {
    return Boolean(this.config.telegramBotToken);
  }

  private async loadRawSettings(workspaceId: string): Promise<SettingsRow> {
    const rows = await this.dataSource.query<SettingsRow[]>(
      `
        SELECT email_on_incident_report, telegram_enabled, telegram_chat_id
        FROM workspace_notification_settings
        WHERE workspace_id = $1
        LIMIT 1
      `,
      [workspaceId],
    );
    return (
      rows[0] ?? {
        email_on_incident_report: true,
        telegram_enabled: false,
        telegram_chat_id: null,
      }
    );
  }

  async getSettings(workspaceId: string): Promise<WorkspaceNotificationSettingsDto> {
    const row = await this.loadRawSettings(workspaceId);
    return {
      emailOnIncidentReport: Boolean(row.email_on_incident_report),
      telegramEnabled: Boolean(row.telegram_enabled),
      telegramChatId: row.telegram_chat_id,
      emailProviderConfigured: this.isEmailConfigured(),
      telegramBotConfigured: this.isTelegramConfigured(),
    };
  }

  async updateSettings(
    workspaceId: string,
    actorUserId: string,
    input: {
      emailOnIncidentReport?: boolean;
      telegramEnabled?: boolean;
      telegramChatId?: string | null;
    },
    traceId: string,
  ): Promise<WorkspaceNotificationSettingsDto> {
    const current = await this.loadRawSettings(workspaceId);
    const nextEmail =
      input.emailOnIncidentReport !== undefined
        ? input.emailOnIncidentReport
        : current.email_on_incident_report;
    const nextTelegramEnabled =
      input.telegramEnabled !== undefined ? input.telegramEnabled : current.telegram_enabled;

    let nextChatId = current.telegram_chat_id;
    if (input.telegramChatId !== undefined) {
      const cleaned = input.telegramChatId === null ? '' : input.telegramChatId.trim();
      if (cleaned === '') {
        nextChatId = null;
      } else {
        if (!TELEGRAM_CHAT_ID_PATTERN.test(cleaned)) {
          throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-TELEGRAM-CHAT-ID', {
            id: 'Format Telegram Chat ID tidak valid (gunakan angka, mis. 123456789 atau -1001234567890)',
            en: 'Invalid Telegram Chat ID format (expected numeric ID such as 123456789 or -1001234567890)',
          });
        }
        nextChatId = cleaned;
      }
    }

    if (nextTelegramEnabled && !nextChatId) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-TELEGRAM-CHAT-ID-REQUIRED', {
        id: 'Isi Telegram Chat ID terlebih dahulu sebelum mengaktifkan notifikasi Telegram',
        en: 'Enter a Telegram Chat ID before enabling Telegram notifications',
      });
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `
          INSERT INTO workspace_notification_settings (
            workspace_id, email_on_incident_report, telegram_enabled, telegram_chat_id, updated_at
          )
          VALUES ($1, $2, $3, $4, now())
          ON CONFLICT (workspace_id) DO UPDATE SET
            email_on_incident_report = EXCLUDED.email_on_incident_report,
            telegram_enabled = EXCLUDED.telegram_enabled,
            telegram_chat_id = EXCLUDED.telegram_chat_id,
            updated_at = now()
        `,
        [workspaceId, nextEmail, nextTelegramEnabled, nextChatId],
      );

      await manager.query(
        `
          INSERT INTO audit_events (id, workspace_id, actor_user_id, action, object_id, trace_id, outcome)
          VALUES ($1, $2, $3, 'workspace.notification_settings_updated', $2, $4, 'ok')
        `,
        [randomUUID(), workspaceId, actorUserId, traceId],
      );
    });

    return {
      emailOnIncidentReport: nextEmail,
      telegramEnabled: nextTelegramEnabled,
      telegramChatId: nextChatId,
      emailProviderConfigured: this.isEmailConfigured(),
      telegramBotConfigured: this.isTelegramConfigured(),
    };
  }

  private buildTelegramHtml(input: {
    workspaceId: string;
    workspaceName: string;
    categoryLabel: string;
    severityLabel: string;
    title: string;
    waterDepthCm: number | null;
    reporterLabel: string | null;
    sourceLabel: string;
    isTest?: boolean;
  }): string {
    const reviewUrl = `${this.config.appPublicUrl}/workspaces/${encodeURIComponent(input.workspaceId)}/map?layer=incidents`;
    const prefix = input.isTest ? '🧪 <b>[TES NOTIFIKASI]</b> ' : '⚠️ ';
    const depth = input.waterDepthCm !== null ? ` (±${input.waterDepthCm} cm)` : '';
    const lines = [
      `${prefix}<b>Laporan Baru Menunggu Cek</b>`,
      `Workspace: <b>${escapeHtml(input.workspaceName)}</b>`,
      ``,
      `📌 <b>${escapeHtml(input.title)}${escapeHtml(depth)}</b>`,
      `🏷️ ${escapeHtml(input.categoryLabel)} · Keparahan: ${escapeHtml(input.severityLabel)}`,
      `📨 Sumber: ${escapeHtml(input.sourceLabel)}`,
    ];
    if (input.reporterLabel) {
      lines.push(`👤 Pelapor (khusus pengurus): ${escapeHtml(input.reporterLabel)}`);
    }
    lines.push('', `👉 <a href="${escapeHtml(reviewUrl)}">Tinjau &amp; Verifikasi di Peta</a>`);
    return lines.join('\n');
  }

  /**
   * Dispatches best-effort notifications to workspace OWNER & ADMIN moderators (Email + Telegram).
   * Never throws so submitting an incident never fails due to third-party notification outage.
   */
  async notifyModeratorsOnPendingIncident(input: {
    workspaceId: string;
    category: IncidentCategory;
    severity: IncidentSeverity;
    title: string;
    waterDepthCm: number | null;
    reporterLabel: string | null;
    viaPublicLink: boolean;
    isTest?: boolean;
  }): Promise<TestNotificationResultDto> {
    try {
      const [settings, wsRows] = await Promise.all([
        this.loadRawSettings(input.workspaceId),
        this.dataSource.query<Array<{ name: string }>>(
          `SELECT name FROM workspaces WHERE id = $1 AND archived_at IS NULL LIMIT 1`,
          [input.workspaceId],
        ),
      ]);
      const workspaceName = wsRows[0]?.name;
      if (!workspaceName) {
        return { emailSent: 0, telegramSent: false };
      }

      const categoryLabel = CATEGORY_LABELS_ID[input.category] ?? input.category;
      const severityLabel = SEVERITY_LABELS_ID[input.severity] ?? input.severity;
      const sourceLabel = input.viaPublicLink
        ? 'Laporan warga via link publik'
        : 'Laporan anggota workspace';

      let emailSent = 0;
      let telegramSent = false;

      const jobs: Array<Promise<void>> = [];

      if (settings.email_on_incident_report) {
        jobs.push(
          (async () => {
            const recipients = await this.dataSource.query<Array<{ email_normalized: string }>>(
              `
                SELECT DISTINCT u.email_normalized
                FROM workspace_members m
                INNER JOIN users u ON u.id = m.user_id AND u.status = 'ACTIVE'
                WHERE m.workspace_id = $1
                  AND m.status = 'ACTIVE'
                  AND m.role IN ('OWNER', 'ADMIN')
                LIMIT 10
              `,
              [input.workspaceId],
            );
            const results = await Promise.allSettled(
              recipients.map((r) =>
                this.mailService.sendIncidentReportAlert({
                  to: r.email_normalized,
                  workspaceId: input.workspaceId,
                  workspaceName,
                  categoryLabel,
                  severityLabel,
                  title: input.title,
                  waterDepthCm: input.waterDepthCm,
                  reporterLabel: input.reporterLabel,
                  sourceLabel,
                  isTest: input.isTest,
                }),
              ),
            );
            for (const r of results) {
              if (r.status === 'fulfilled' && r.value) {
                emailSent += 1;
              }
            }
          })(),
        );
      }

      if (settings.telegram_enabled && settings.telegram_chat_id && this.config.telegramBotToken) {
        const chatId = settings.telegram_chat_id;
        const botToken = this.config.telegramBotToken;
        jobs.push(
          (async () => {
            telegramSent = await this.telegram.sendMessage({
              botToken,
              chatId,
              htmlText: this.buildTelegramHtml({
                workspaceId: input.workspaceId,
                workspaceName,
                categoryLabel,
                severityLabel,
                title: input.title,
                waterDepthCm: input.waterDepthCm,
                reporterLabel: input.reporterLabel,
                sourceLabel,
                isTest: input.isTest,
              }),
            });
          })(),
        );
      }

      await Promise.allSettled(jobs);
      return { emailSent, telegramSent };
    } catch {
      return { emailSent: 0, telegramSent: false };
    }
  }

  async sendTestNotification(workspaceId: string): Promise<TestNotificationResultDto> {
    return this.notifyModeratorsOnPendingIncident({
      workspaceId,
      category: 'FLOOD',
      severity: 'MEDIUM',
      title: 'Tes Notifikasi Laporan PetaWarga',
      waterDepthCm: 35,
      reporterLabel: 'Simulasi Warga',
      viaPublicLink: true,
      isTest: true,
    });
  }
}
