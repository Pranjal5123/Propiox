import { normalizeIndianPhone } from './phone.util.js';

function getApiKey() {
  return process.env.FAST2SMS_API_KEY?.trim() || '';
}

function getRouteMode() {
  return (process.env.FAST2SMS_ROUTE || 'auto').trim().toLowerCase();
}

function resolveActiveRoute() {
  const mode = getRouteMode();
  const otpId = process.env.FAST2SMS_OTP_ID?.trim();

  if (mode === 'dlt') return 'dlt';
  if (mode === 'quick') return 'quick';
  if (mode === 'otp') return 'bulkV2-otp';
  // auto: DLT when template ID is configured, otherwise Quick SMS (no DLT/KYC needed)
  if (otpId) return 'dlt';
  return 'quick';
}

function parseFast2SmsResponse(data, res) {
  if (!data || typeof data !== 'object') {
    return { ok: false, message: `Unexpected Fast2SMS response (HTTP ${res.status})` };
  }
  if (data.return === true) {
    return { ok: true, data };
  }
  const message =
    data.message ||
    data.msg ||
    (Array.isArray(data.errors) ? data.errors.join(', ') : null) ||
    `HTTP ${res.status}`;
  return { ok: false, message, data };
}

/** Turn provider errors into actionable messages for the client. */
export function mapFast2SmsError(error) {
  const raw = String(error?.message || error || '');
  const lower = raw.toLowerCase();

  if (lower.includes('fast2sms_api_key') || lower.includes('not configured')) {
    return 'SMS service is not configured. Contact your administrator.';
  }
  if (lower.includes('invalid authorization') || lower.includes('authorization key')) {
    return 'SMS API key is invalid. Check FAST2SMS_API_KEY in backend .env.';
  }
  if (lower.includes('insufficient') || lower.includes('balance')) {
    return 'SMS could not be sent — insufficient Fast2SMS wallet balance.';
  }
  if (
    lower.includes('complete website verification') ||
    lower.includes('otp message menu')
  ) {
    return 'Fast2SMS OTP route needs website verification. Use FAST2SMS_ROUTE=quick in .env, or complete OTP Message KYC and set FAST2SMS_OTP_ID.';
  }
  if (lower.includes('invalid otp id') || lower.includes('otp_id')) {
    return 'FAST2SMS_OTP_ID is invalid. Copy the correct OTP Template ID from Fast2SMS → OTP Message, or use FAST2SMS_ROUTE=quick.';
  }
  if (lower.includes('invalid mobile') || lower.includes('mobile number')) {
    return 'Invalid mobile number for SMS delivery.';
  }
  if (lower.includes('dnd list')) {
    return 'This mobile number is on the Fast2SMS DND block list.';
  }
  if (lower.includes('please wait') && lower.includes('otp')) {
    return raw.replace(/^Fast2SMS[^:]*:\s*/i, '') || 'Please wait before requesting another OTP.';
  }

  return raw.replace(/^Fast2SMS[^:]*:\s*/i, '') || 'Could not send OTP. Please try again.';
}

function buildQuickSmsMessage(otpCode) {
  const template =
    process.env.FAST2SMS_QUICK_SMS_MESSAGE?.trim() ||
    '{otp} is your login OTP. Valid for {minutes} minutes. Do not share with anyone.';
  const minutes = Math.min(
    10080,
    Math.max(1, Number(process.env.FAST2SMS_OTP_EXPIRY) || 2)
  );
  return template
    .replace(/\{otp\}/g, String(otpCode))
    .replace(/\{minutes\}/g, String(minutes));
}

/**
 * DLT OTP — POST /dev/otp/send
 * Template: OTP ID + Sender ID registered in Fast2SMS OTP Message panel.
 * When OTP Position is VAR1, pass the code in the "otp" field (Fast2SMS fills {#var#}).
 */
async function sendOtpDlt(phone10, otpCode) {
  const apiKey = getApiKey();
  const otpId = process.env.FAST2SMS_OTP_ID?.trim();

  if (!otpId) {
    throw new Error('FAST2SMS_OTP_ID is required when FAST2SMS_ROUTE=dlt.');
  }

  const otpExpiry = Math.min(
    10080,
    Math.max(1, Number(process.env.FAST2SMS_OTP_EXPIRY) || 2)
  );
  const otpLength = Math.min(
    10,
    Math.max(4, Number(process.env.FAST2SMS_OTP_LENGTH) || 6)
  );
  const code = String(otpCode).trim().slice(0, 10);

  if (code.length !== otpLength) {
    throw new Error(`OTP length mismatch: expected ${otpLength} digits`);
  }

  const body = {
    mobile: phone10,
    otp_id: otpId,
    otp_expiry: otpExpiry,
    otp_length: otpLength,
    otp: code,
  };

  const senderId = process.env.FAST2SMS_SENDER_ID?.trim();
  if (senderId) {
    body.sender_id = senderId;
  }

  // Extra {#var#} placeholders only (not VAR1 OTP — that uses "otp" above)
  const extraVars = process.env.FAST2SMS_VARIABLES_VALUES?.trim();
  if (extraVars) {
    body.variables_values = extraVars;
  }

  const res = await fetch('https://www.fast2sms.com/dev/otp/send', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  const parsed = parseFast2SmsResponse(data, res);

  if (!parsed.ok) {
    const err = new Error(`Fast2SMS DLT OTP failed: ${parsed.message}`);
    err.detail = parsed.data;
    throw err;
  }

  return parsed.data;
}

/**
 * Quick SMS route "q" — works without DLT / OTP Message website verification.
 * Open template; includes OTP in message body. (~₹5/SMS on Fast2SMS.)
 */
async function sendOtpQuickSms(phone10, otpCode) {
  const apiKey = getApiKey();
  const message = buildQuickSmsMessage(otpCode);

  const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      route: 'q',
      message,
      numbers: phone10,
      flash: 0,
    }),
  });

  const data = await res.json().catch(() => ({}));
  const parsed = parseFast2SmsResponse(data, res);

  if (!parsed.ok) {
    const err = new Error(`Fast2SMS Quick SMS failed: ${parsed.message}`);
    err.detail = parsed.data;
    throw err;
  }

  return parsed.data;
}

/**
 * Legacy bulkV2 OTP route — requires Fast2SMS OTP Message website verification.
 */
async function sendOtpBulkV2(phone10, otpCode) {
  const apiKey = getApiKey();

  const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      route: 'otp',
      variables_values: String(otpCode),
      numbers: phone10,
      flash: 0,
    }),
  });

  const data = await res.json().catch(() => ({}));
  const parsed = parseFast2SmsResponse(data, res);

  if (!parsed.ok) {
    const err = new Error(`Fast2SMS failed: ${parsed.message}`);
    err.detail = parsed.data;
    throw err;
  }

  return parsed.data;
}

/**
 * Send OTP via Fast2SMS.
 * - auto (default): DLT if FAST2SMS_OTP_ID set, else Quick SMS route "q"
 * - dlt: /dev/otp/send (needs OTP template ID + KYC)
 * - quick: bulkV2 route q (no DLT; OTP embedded in message text)
 * - otp: legacy bulkV2 otp route (needs OTP Message website verification)
 */
export async function sendOtpSms(rawPhone10, otpCode) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('FAST2SMS_API_KEY is not configured');
  }

  const norm = normalizeIndianPhone(rawPhone10);
  if (!norm.ok) {
    throw new Error(norm.error);
  }
  const { phone10 } = norm;

  const active = resolveActiveRoute();

  switch (active) {
    case 'dlt':
      return sendOtpDlt(phone10, otpCode);
    case 'quick':
      return sendOtpQuickSms(phone10, otpCode);
    case 'bulkV2-otp':
      return sendOtpBulkV2(phone10, otpCode);
    default:
      return sendOtpQuickSms(phone10, otpCode);
  }
}

export function getFast2SmsConfigStatus() {
  const apiKey = getApiKey();
  const otpId = process.env.FAST2SMS_OTP_ID?.trim();
  const senderId = process.env.FAST2SMS_SENDER_ID?.trim();
  const activeRoute = resolveActiveRoute();
  return {
    configured: Boolean(apiKey),
    routeMode: getRouteMode(),
    activeRoute,
    dltTemplateId: otpId || null,
    senderId: senderId || null,
    otpLength: Math.min(10, Math.max(4, Number(process.env.FAST2SMS_OTP_LENGTH) || 6)),
    otpExpiryMinutes: Math.min(
      10080,
      Math.max(1, Number(process.env.FAST2SMS_OTP_EXPIRY) || 2)
    ),
    usesQuickSms: activeRoute === 'quick',
  };
}
