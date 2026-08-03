import crypto from 'crypto';
import { normalizeIndianPhone } from './phone.util.js';
import { sendOtpSms, mapFast2SmsError, getFast2SmsConfigStatus } from './fast2sms.js';
import {
  setOtp,
  verifyOtpCode,
  canSendOtp,
  markOtpSent,
  clearOtp,
  getOtpTtlMinutes,
} from './otp.memory.js';

function randomOtp6() {
  const length = Math.min(10, Math.max(4, Number(process.env.FAST2SMS_OTP_LENGTH) || 6));
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return String(crypto.randomInt(min, max + 1));
}

export function getOtpPublicConfig() {
  const sms = getFast2SmsConfigStatus();
  return {
    smsConfigured: sms.configured,
    smsRoute: sms.activeRoute,
    smsRouteMode: sms.routeMode,
    dltTemplateConfigured: Boolean(sms.dltTemplateId),
    otpExpiresMinutes: getOtpTtlMinutes(),
    resendCooldownSec: Math.ceil((Number(process.env.OTP_SEND_COOLDOWN_MS) || 60000) / 1000),
  };
}

/**
 * @returns {{ success: boolean, message?: string, retryAfterSec?: number, expiresInMinutes?: number }}
 */
export async function sendOtpForPhone(rawPhone) {
  const norm = normalizeIndianPhone(rawPhone);
  if (!norm.ok) {
    return { success: false, message: norm.error };
  }
  const { phone10 } = norm;

  const cooldown = canSendOtp(phone10);
  if (!cooldown.ok) {
    return {
      success: false,
      message: `Please wait ${cooldown.retryAfterSec}s before requesting another OTP`,
      retryAfterSec: cooldown.retryAfterSec,
    };
  }

  if (!getFast2SmsConfigStatus().configured) {
    return {
      success: false,
      message:
        'SMS is not configured (FAST2SMS_API_KEY). Add your Fast2SMS API key to backend/.env.',
    };
  }

  const code = randomOtp6();

  try {
    await sendOtpSms(phone10, code);
  } catch (error) {
    console.error('[OTP] Fast2SMS send failed:', error.message, error.detail || '');
    clearOtp(phone10);
    return {
      success: false,
      message: mapFast2SmsError(error),
    };
  }

  setOtp(phone10, code);
  markOtpSent(phone10);

  return {
    success: true,
    message: 'OTP sent to your mobile number',
    expiresInMinutes: getOtpTtlMinutes(),
  };
}

export function validateOtp(phone10, otpInput) {
  return verifyOtpCode(phone10, otpInput);
}
