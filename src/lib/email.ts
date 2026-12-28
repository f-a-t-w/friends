import "server-only";

import type { User } from "@/db/schema";
import { createEmailToken } from "@/lib/email-tokens";
import { appOrigin } from "@/lib/origin";

type Email = {
  to: string;
  subject: string;
  /** Paragraphs of plain text, trusted: they go into the HTML as they are. */
  intro: string;
  action: string;
  url: string;
  outro: string;
};

/** Sends through Resend. Without an API key, development logs it instead. */
async function sendEmail({ to, subject, intro, action, url, outro }: Email) {
  const { RESEND_API_KEY, EMAIL_FROM, NODE_ENV } = process.env;
  const text = `${intro}\n\n${action}:\n${url}\n\n${outro}\n`;

  if (!RESEND_API_KEY && NODE_ENV !== "production") {
    console.info(`\n[email, not sent] To: ${to}\n${subject}\n\n${text}`);
    return;
  }
  if (!RESEND_API_KEY || !EMAIL_FROM) {
    throw new Error("RESEND_API_KEY or EMAIL_FROM is not set.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "User-Agent": "friends-app",
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [to],
      subject,
      text,
      html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.5;color:#23402c;max-width:480px">
<p>${intro}</p>
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#23402c;color:#ffffff;font-weight:600;text-decoration:none">${action}</a></p>
<p style="color:#5b6b60;font-size:14px">${outro}</p>
</div>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(
      `Resend refused the email: ${response.status} ${await response.text()}`,
    );
  }
}

type Recipient = Pick<User, "id" | "email" | "username">;

// Both name the account by username only. Anyone can sign up with someone
// else's address, and a display name would let them write part of the email.

export async function sendVerificationEmail(user: Recipient) {
  const origin = await appOrigin();
  const token = await createEmailToken("verify-email", user.id);
  await sendEmail({
    to: user.email,
    subject: "Confirm your email for friends",
    intro: `Confirm that this address belongs to your friends account, @${user.username}.`,
    action: "Confirm email",
    url: `${origin}/verify-email?token=${token}`,
    outro:
      "The link works for 24 hours. If you didn't create this account, ignore this email and don't confirm.",
  });
}

export async function sendPasswordResetEmail(user: Recipient) {
  const origin = await appOrigin();
  const token = await createEmailToken("reset-password", user.id);
  await sendEmail({
    to: user.email,
    subject: "Reset your friends password",
    intro: `Someone asked to reset the password of your friends account, @${user.username}.`,
    action: "Choose a new password",
    url: `${origin}/reset-password?token=${token}`,
    outro:
      "The link works for one hour. If this wasn't you, ignore this email: your password stays the same.",
  });
}
