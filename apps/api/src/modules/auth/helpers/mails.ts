import type { MailMessage } from '@/common/types/mail.js';

export const signInCodeMail = (to: string, code: string): MailMessage => ({
  to,
  subject: 'Your Kataar sign-in code',
  text: `Your sign-in code is ${code}. It works once, for 10 minutes.\nIf you did not ask for it, ignore this email. Do not give the code to anyone, also not to us.`,
});

/** The token follows a #, which browsers never send to a server, so it stays out of logs and Referer headers. */
export const resetPasswordMail = (webUrl: string, to: string, token: string): MailMessage => ({
  to,
  subject: 'Choose a new Kataar password',
  text: `Choose a new password:\n${webUrl}/reset-password#token=${token}\n\nThe link works once, for an hour. If you did not ask for it, ignore this email.`,
});

export const passwordChangedMail = (webUrl: string, to: string): MailMessage => ({
  to,
  subject: 'Your Kataar password was changed',
  text: `Your password was changed just now. If that was you, there is nothing to do.\nIf it was not you, choose a new one now:\n${webUrl}/forgot-password`,
});

export const invitationMail = (
  webUrl: string,
  {
    id,
    email,
    role,
    organization,
    inviter,
  }: {
    id: string;
    email: string;
    role: string;
    organization: { name: string };
    inviter: { user: { name: string; email: string } };
  },
): MailMessage => ({
  to: email,
  subject: `Join ${organization.name} on Kataar`,
  text: [
    `${inviter.user.name || inviter.user.email} asked you to join ${organization.name} as ${role.replaceAll('_', ' ')}.`,
    `See the invitation:\n${webUrl}/invitations/${id}`,
    `It works for 2 days, and only for this email address.\nIf you do not know ${organization.name}, ignore this email.`,
  ].join('\n\n'),
});
