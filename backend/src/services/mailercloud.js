import crypto from 'crypto';

const MAILERCLOUD_EMAIL_URL = 'https://email-api.mailercloud.com/email';

function getConfig() {
  const apiKey = process.env.MAILERCLOUD_API_KEY;
  const from = process.env.MAILERCLOUD_FROM_EMAIL || process.env.FROM_EMAIL;
  const fromName = process.env.MAILERCLOUD_FROM_NAME || 'Real Estate CRM';

  if (!apiKey) {
    throw new Error('MAILERCLOUD_API_KEY is not configured');
  }
  if (!from) {
    throw new Error('MAILERCLOUD_FROM_EMAIL or FROM_EMAIL is not configured');
  }

  return { apiKey, from, fromName };
}

/**
 * Send a transactional email via MailerCloud Email API.
 * @see https://help.mailercloud.com/en/articles/155-mailercloud-email-api-help-guide
 */
export async function sendTransactionalEmail({ to, toName, subject, text, html }) {
  const { apiKey, from, fromName } = getConfig();
  const messageId = `otp-${Date.now()}-${crypto.randomUUID()}`;

  const payload = {
    email: {
      from,
      fromName,
      subject,
      text,
      html,
      recipients: {
        to: [{ name: toName || to, email: to }],
      },
    },
    metadata: {
      campaignType: 'TRANSACTIONAL',
      timestamp: new Date().toISOString(),
      messageId,
    },
    version: '1.0',
  };

  const response = await fetch(MAILERCLOUD_EMAIL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: apiKey,
    },
    body: JSON.stringify(payload),
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Invalid response from MailerCloud');
  }

  if (!response.ok || data.status !== 'SUCCESS') {
    const message = data.message || `MailerCloud error (${data.statusCode || response.status})`;
    throw new Error(message);
  }

  return data;
}

export function buildOtpEmailContent({ name, otp, expiryMinutes = 5 }) {
  const greeting = name ? `Hi ${name},` : 'Hi,';
  const subject = `Your login verification code: ${otp}`;

  const text = [
    greeting,
    '',
    `Your verification code is: ${otp}`,
    '',
    `This code expires in ${expiryMinutes} minutes.`,
    'If you did not request this code, please ignore this email.',
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 480px; margin: 0 auto; padding: 24px;">
  <p>${greeting}</p>
  <p>Your verification code is:</p>
  <p style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1677ff; margin: 24px 0;">${otp}</p>
  <p>This code expires in <strong>${expiryMinutes} minutes</strong>.</p>
  <p style="color: #666; font-size: 14px;">If you did not request this code, please ignore this email.</p>
</body>
</html>`;

  return { subject, text, html };
}

export async function sendOtpEmail({ to, name, otp, expiryMinutes = 5 }) {
  const { subject, text, html } = buildOtpEmailContent({ name, otp, expiryMinutes });
  return sendTransactionalEmail({ to, toName: name, subject, text, html });
}
