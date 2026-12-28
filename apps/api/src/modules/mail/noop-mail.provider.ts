import type { MailProvider, SendMailInput, SendMailResult } from './mail.port';

/**
 * Safe dev/test mail provider that never sends real network emails or logs sensitive tokens/addresses.
 */
export class NoopMailProvider implements MailProvider {
  async send(_input: SendMailInput): Promise<SendMailResult> {
    return { sent: false };
  }
}
