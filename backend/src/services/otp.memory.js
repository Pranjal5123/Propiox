/**
 * In-memory OTP and OAuth state (single Node process; use Redis in clustered production).
 */
const otpByPhone = new Map();
const verifyAttemptsByPhone = new Map();
const lastSendAt = new Map();
const oauthState = new Map();

const OTP_TTL_MS =
  Math.min(10080, Math.max(1, Number(process.env.FAST2SMS_OTP_EXPIRY) || 10)) * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const SEND_COOLDOWN_MS = Number(process.env.OTP_SEND_COOLDOWN_MS) || 60 * 1000;
const MAX_VERIFY_ATTEMPTS = Number(process.env.OTP_MAX_VERIFY_ATTEMPTS) || 5;

function pruneMap(map, ttlMs) {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt < now) {
      map.delete(key);
    }
  }
}

export function setOtp(phone10, code) {
  verifyAttemptsByPhone.delete(phone10);
  otpByPhone.set(phone10, {
    code: String(code).trim(),
    expiresAt: Date.now() + OTP_TTL_MS,
  });
}

export function verifyOtpCode(phone10, code) {
  pruneMap(otpByPhone, OTP_TTL_MS);
  const entry = otpByPhone.get(phone10);
  if (!entry || entry.expiresAt < Date.now()) {
    otpByPhone.delete(phone10);
    verifyAttemptsByPhone.delete(phone10);
    return false;
  }

  const attempts = verifyAttemptsByPhone.get(phone10) || 0;
  if (attempts >= MAX_VERIFY_ATTEMPTS) {
    otpByPhone.delete(phone10);
    verifyAttemptsByPhone.delete(phone10);
    return false;
  }

  if (entry.code !== String(code).trim()) {
    verifyAttemptsByPhone.set(phone10, attempts + 1);
    return false;
  }

  otpByPhone.delete(phone10);
  verifyAttemptsByPhone.delete(phone10);
  return true;
}

export function clearOtp(phone10) {
  otpByPhone.delete(phone10);
  verifyAttemptsByPhone.delete(phone10);
}

export function canSendOtp(phone10) {
  const last = lastSendAt.get(phone10);
  if (!last) return { ok: true };
  const wait = SEND_COOLDOWN_MS - (Date.now() - last);
  if (wait > 0) {
    return { ok: false, retryAfterSec: Math.ceil(wait / 1000) };
  }
  return { ok: true };
}

export function markOtpSent(phone10) {
  lastSendAt.set(phone10, Date.now());
}

export function setOAuthState(state, data) {
  oauthState.set(state, { ...data, expiresAt: Date.now() + OAUTH_STATE_TTL_MS });
}

export function consumeOAuthState(state) {
  for (const [k, v] of oauthState.entries()) {
    if (v.expiresAt < Date.now()) {
      oauthState.delete(k);
    }
  }
  const entry = oauthState.get(state);
  if (!entry || entry.expiresAt < Date.now()) {
    return null;
  }
  oauthState.delete(state);
  return entry;
}

export function getOtpTtlMinutes() {
  return OTP_TTL_MS / 60000;
}
