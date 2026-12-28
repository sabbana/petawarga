import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { MAIL_PROVIDER, type MailProvider } from './mail.port';
import { MailService } from './mail.service';
import { NoopMailProvider } from './noop-mail.provider';
import { ResendMailProvider } from './resend-mail.provider';

@Global()
@Module({
  providers: [
    {
      provide: MAIL_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): MailProvider => {
        if (config.mailProvider === 'resend' && config.resendApiKey) {
          return new ResendMailProvider(config.resendApiKey, config.mailFrom);
        }
        return new NoopMailProvider();
      },
    },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
