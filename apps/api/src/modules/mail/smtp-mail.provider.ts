import nodemailer, { type Transporter } from 'nodemailer';
import type { MailProvider, SendMailInput, SendMailResult } from './mail.port';

export interface SmtpMailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

/**
 * Standard SMTP email relay adapter (Brevo SMTP Key / smtp-relay.brevo.com:587 or any SMTP relay).
 * Uses bounded timeouts suitable for serverless runtimes and never echoes secrets or PII in errors.
 */
export class SmtpMailProvider implements MailProvider {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: SmtpMailConfig, transporter?: Transporter) {
    this.from = config.from;
    this.transporter =
      transporter ??
      nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.user,
          pass: config.pass,
        },
        connectionTimeout: 8_000,
        greetingTimeout: 8_000,
        socketTimeout: 10_000,
      });
  }

  async send(input: SendMailInput): Promise<SendMailResult> {
    try {
      const info = await this.transporter.sendMail({
        from: this.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      });
      return {
        sent: true,
        providerMessageId: typeof info.messageId === 'string' ? info.messageId : undefined,
      };
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'error';
      throw new Error(`SMTP delivery failed (${code})`);
    }
  }
}
