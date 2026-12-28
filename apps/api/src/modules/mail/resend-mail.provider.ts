import { Resend } from 'resend';
import type { MailProvider, SendMailInput, SendMailResult } from './mail.port';

/**
 * Resend email relay adapter (D35). Throws no secrets or recipient PII in error messages.
 */
export class ResendMailProvider implements MailProvider {
  private readonly resend: Resend;

  constructor(
    apiKey: string,
    private readonly from: string,
    client?: Resend,
  ) {
    this.resend = client ?? new Resend(apiKey);
  }

  async send(input: SendMailInput): Promise<SendMailResult> {
    const { data, error } = await this.resend.emails.send({
      from: this.from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    if (error) {
      throw new Error(`Resend delivery failed: ${error.name ?? 'error'}`);
    }
    return { sent: true, providerMessageId: data?.id };
  }
}
