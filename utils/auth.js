import { api } from '@/constants/api';

export async function loginWithEmail(email, password) {
  return api('/users/login', {
    method: 'POST',
    body: { email: String(email || '').trim().toLowerCase(), password },
  });
}

/** Phone number or email. Sends a 6-digit reset code by SMS (and email). */
export async function requestPasswordReset(identifier) {
  const value = String(identifier || '').trim();
  return api('/users/forgot-password', {
    method: 'POST',
    body: { identifier: value.includes('@') ? value.toLowerCase() : value },
  });
}

export async function resetPassword(token, password) {
  return api('/users/reset-password', {
    method: 'POST',
    body: { token, password },
  });
}

export function isStrongPassword(password) {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(String(password || ''));
}
