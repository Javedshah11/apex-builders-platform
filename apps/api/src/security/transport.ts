import { Injectable } from '@nestjs/common';
export interface RecoveryMessage {
  to: string;
  subject: string;
  link: string;
  expiresAt: Date;
}
export interface MailTransport {
  submit(message: RecoveryMessage): Promise<'SUBMITTED' | 'UNCONFIGURED'>;
}
export const MAIL_TRANSPORT = Symbol('APEX_MAIL_TRANSPORT');
// Explicitly no console transport: links/codes never enter application logs.
@Injectable()
export class DisabledMailTransport implements MailTransport {
  submit(_message: RecoveryMessage): Promise<'UNCONFIGURED'> {
    return Promise.resolve('UNCONFIGURED');
  }
}
