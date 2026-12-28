export const MAIL_PROVIDER = Symbol('MAIL_PROVIDER');

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendMailResult {
  sent: boolean;
  providerMessageId?: string;
}

export interface MailProvider {
  send(input: SendMailInput): Promise<SendMailResult>;
}
