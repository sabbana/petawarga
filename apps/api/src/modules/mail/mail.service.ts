import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { MAIL_PROVIDER, type MailProvider } from './mail.port';
import {
  buildIncidentReportAlertTemplate,
  buildPasswordResetTemplate,
  buildVerifyEmailTemplate,
  buildWorkspaceInviteTemplate,
} from './mail-templates';

const ROLE_LABELS_ID: Record<string, string> = {
  ADMIN: 'Admin',
  EDITOR: 'Editor',
  VIEWER: 'Pengamat',
};

@Injectable()
export class MailService {
  constructor(
    @Inject(MAIL_PROVIDER) private readonly provider: MailProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async sendEmailVerification(input: {
    to: string;
    displayName: string;
    token: string;
  }): Promise<boolean> {
    const verifyUrl = `${this.config.appPublicUrl}/verify-email?token=${encodeURIComponent(input.token)}`;
    const template = buildVerifyEmailTemplate(input.displayName, verifyUrl);
    try {
      const result = await this.provider.send({ to: input.to, ...template });
      return result.sent;
    } catch {
      return false;
    }
  }

  async sendPasswordReset(input: {
    to: string;
    displayName: string;
    token: string;
  }): Promise<boolean> {
    const resetUrl = `${this.config.appPublicUrl}/reset-password?token=${encodeURIComponent(input.token)}`;
    const template = buildPasswordResetTemplate(input.displayName, resetUrl);
    try {
      const result = await this.provider.send({ to: input.to, ...template });
      return result.sent;
    } catch {
      return false;
    }
  }

  async sendWorkspaceInvitation(input: {
    to: string;
    workspaceName: string;
    role: string;
    token: string;
    expiresAtIso: string;
  }): Promise<boolean> {
    const acceptUrl = `${this.config.appPublicUrl}/invitations/accept?token=${encodeURIComponent(input.token)}`;
    const roleLabel = ROLE_LABELS_ID[input.role] ?? input.role;
    const template = buildWorkspaceInviteTemplate(
      input.workspaceName,
      roleLabel,
      acceptUrl,
      input.expiresAtIso,
    );
    try {
      const result = await this.provider.send({ to: input.to, ...template });
      return result.sent;
    } catch {
      return false;
    }
  }

  async sendIncidentReportAlert(input: {
    to: string;
    workspaceId: string;
    workspaceName: string;
    categoryLabel: string;
    severityLabel: string;
    title: string;
    waterDepthCm: number | null;
    reporterLabel: string | null;
    sourceLabel: string;
    isTest?: boolean;
  }): Promise<boolean> {
    const reviewUrl = `${this.config.appPublicUrl}/workspaces/${encodeURIComponent(input.workspaceId)}/map?layer=incidents`;
    const template = buildIncidentReportAlertTemplate({
      workspaceName: input.workspaceName,
      categoryLabel: input.categoryLabel,
      severityLabel: input.severityLabel,
      title: input.title,
      waterDepthCm: input.waterDepthCm,
      reporterLabel: input.reporterLabel,
      sourceLabel: input.sourceLabel,
      reviewUrl,
      isTest: input.isTest,
    });
    try {
      const result = await this.provider.send({ to: input.to, ...template });
      return result.sent;
    } catch {
      return false;
    }
  }
}
