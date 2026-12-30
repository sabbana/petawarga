import { describe, expect, it, vi } from 'vitest';
import type { Transporter } from 'nodemailer';
import { validateEnv } from '../src/common/config/env';
import {
  buildPasswordResetTemplate,
  buildVerifyEmailTemplate,
  buildWorkspaceInviteTemplate,
  escapeHtml,
} from '../src/modules/mail/mail-templates';
import { SmtpMailProvider } from '../src/modules/mail/smtp-mail.provider';

describe('Mail templates & env validation (D35)', () => {
  it('escapes HTML safely in email templates', () => {
    expect(escapeHtml(`<script>"x"&'y'`)).toBe('&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;');
    const reset = buildPasswordResetTemplate('<b>Budi</b>', 'https://example.test/reset?token=abc');
    expect(reset.html).not.toContain('<b>Budi</b>');
    expect(reset.html).toContain('&lt;b&gt;Budi&lt;/b&gt;');
    expect(reset.html).toContain('30 menit');

    const verify = buildVerifyEmailTemplate('Siti', 'https://example.test/verify?token=xyz');
    expect(verify.html).toContain('24 jam');

    const invite = buildWorkspaceInviteTemplate(
      'RT <013>',
      'Pengamat',
      'https://example.test/invitations/accept?token=inv',
      '2027-01-01T00:00:00.000Z',
    );
    expect(invite.html).toContain('RT &lt;013&gt;');
  });

  it('requires RESEND_API_KEY when MAIL_PROVIDER=resend and defaults DATABASE_DIRECT_URL safely', () => {
    const base = { DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/db' };
    const cfg = validateEnv(base);
    expect(cfg.databaseDirectUrl).toBe(base.DATABASE_URL);
    expect(cfg.mailProvider).toBe('noop');

    expect(() => validateEnv({ ...base, MAIL_PROVIDER: 'resend' })).toThrow(/RESEND_API_KEY/);
    const resendCfg = validateEnv({
      ...base,
      DATABASE_DIRECT_URL: 'postgresql://user:pass@direct.neon.tech/db',
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_placeholder',
      MAIL_FROM: 'PetaWarga <no-reply@example.test>',
    });
    expect(resendCfg.databaseDirectUrl).toBe('postgresql://user:pass@direct.neon.tech/db');
    expect(resendCfg.mailProvider).toBe('resend');
    expect(resendCfg.mailFrom).toContain('no-reply@example.test');
  });

  it('supports MAIL_PROVIDER=brevo with Brevo SMTP defaults and sends via SmtpMailProvider without leaking credentials', async () => {
    const base = { DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/db' };
    expect(() => validateEnv({ ...base, MAIL_PROVIDER: 'brevo' })).toThrow(/SMTP_USER/);

    const brevoCfg = validateEnv({
      ...base,
      MAIL_PROVIDER: 'brevo',
      SMTP_USER: 'synthetic-login@smtp-brevo.com',
      SMTP_PASS: 'xsmtpsib-synthetic-never-echo',
      MAIL_FROM: 'PetaWarga <halo@example.test>',
    });
    expect(brevoCfg.mailProvider).toBe('smtp');
    expect(brevoCfg.smtpHost).toBe('smtp-relay.brevo.com');
    expect(brevoCfg.smtpPort).toBe(587);
    expect(brevoCfg.smtpSecure).toBe(false);

    const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-123@brevo>' });
    const provider = new SmtpMailProvider(
      {
        host: brevoCfg.smtpHost!,
        port: brevoCfg.smtpPort,
        secure: brevoCfg.smtpSecure,
        user: brevoCfg.smtpUser!,
        pass: brevoCfg.smtpPass!,
        from: brevoCfg.mailFrom,
      },
      { sendMail } as unknown as Transporter,
    );

    const res = await provider.send({
      to: 'owner@example.test',
      subject: 'Tes Brevo',
      html: '<p>Halo</p>',
      text: 'Halo',
    });
    expect(res).toEqual({ sent: true, providerMessageId: '<msg-123@brevo>' });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'PetaWarga <halo@example.test>',
        to: 'owner@example.test',
        subject: 'Tes Brevo',
      }),
    );
  });
});
