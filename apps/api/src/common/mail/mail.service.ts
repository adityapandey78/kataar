import { Inject, Injectable } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV, type Env } from '@/config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** Who gets an answer to it. Left out: nobody reads one. */
  replyTo?: string;
}

/**
 * Until the mail server has greeted us. Emails are sent one after another, so one that cannot be reached must not hold up all of them.
 * Once it has a mail it may take its time, ten minutes as nodemailer allows by itself: whoever gives up then sends the same mail again.
 */
const CONNECT_TIMEOUT_MS = 10_000;

@Injectable()
export class MailService {
  private readonly transport: Transporter;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.transport = createTransport({ url: env.SMTP_URL, connectionTimeout: CONNECT_TIMEOUT_MS });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.env.MAIL_FROM, ...message });
  }
}
