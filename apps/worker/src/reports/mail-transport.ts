import { FileMailTransport, MailError, MailTransport, ResendTransport, SmtpTransport } from '@nestjs/mail';
import type { MailMessage } from '@nestjs/mail';
import type { MailTransportResult, MailTransportSendOptions } from '@nestjs/mail';
import { resolve } from 'node:path';

export function isReportMailConfigured(environment: NodeJS.ProcessEnv = process.env): boolean {
  const transport = (environment.MAIL_TRANSPORT ?? (environment.NODE_ENV === 'production' ? '' : 'file')).trim().toLowerCase();
  const from = environment.MAIL_FROM?.trim();
  if (transport === 'file') return environment.NODE_ENV !== 'production';
  if (transport === 'smtp') return Boolean(from && environment.SMTP_URL?.trim());
  if (transport === 'resend') return Boolean(from && environment.RESEND_API_KEY?.trim());
  return false;
}

export function createReportMailTransport(environment: NodeJS.ProcessEnv, workspaceRoot: string): MailTransport {
  const transport = (environment.MAIL_TRANSPORT ?? (environment.NODE_ENV === 'production' ? '' : 'file')).trim().toLowerCase();
  if (!isReportMailConfigured(environment)) return new DisabledMailTransport();

  if (transport === 'file') {
    const directory = resolve(workspaceRoot, environment.MAIL_DIRECTORY?.trim() || '.local-mail');
    return new FileMailTransport({ directory });
  }
  if (transport === 'smtp') return new SmtpTransport({ url: environment.SMTP_URL!, pool: true });
  if (transport === 'resend') return new ResendTransport({ apiKey: environment.RESEND_API_KEY! });
  return new DisabledMailTransport();
}

class DisabledMailTransport extends MailTransport {
  async send(_message: MailMessage, _options: MailTransportSendOptions): Promise<MailTransportResult> {
    throw new MailError('Report email delivery is not configured.', { permanent: true });
  }
}
