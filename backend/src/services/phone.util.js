/**
 * Normalize Indian mobile numbers to 10 digits (no country prefix stored in DB).
 * Accepts 10-digit or 91xxxxxxxxxx.
 */
export function normalizeIndianPhone(input) {
  if (!input || typeof input !== 'string') {
    return { ok: false, error: 'Phone is required' };
  }
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10) {
    return { ok: false, error: 'Enter a valid 10-digit mobile number' };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { ok: false, error: 'Enter a valid Indian mobile number' };
  }
  return { ok: true, phone10: digits };
}

/** Fast2SMS expects numbers with country code without + */
export function toFast2SmsNumber(phone10) {
  return `91${phone10}`;
}
