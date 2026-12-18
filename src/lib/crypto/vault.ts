import crypto from 'node:crypto';

if (typeof window !== 'undefined') {
  throw new Error('Crypto vault hanya boleh dijalankan di lingkungan server.');
}

function getEncryptionKey(): Buffer {
  const hexKey = process.env.TOKEN_ENCRYPTION_KEY?.trim();
  if (hexKey && /^[a-fA-F0-9]{64}$/.test(hexKey)) {
    return Buffer.from(hexKey, 'hex');
  }
  const fallbackSeed =
    process.env.OAUTH_STATE_SECRET ||
    process.env.FIREBASE_ADMIN_PRIVATE_KEY ||
    'farmo-hub-dev-ephemeral-key';
  return crypto.createHash('sha256').update(fallbackSeed).digest();
}

function getStateSecret(): string {
  return (
    process.env.OAUTH_STATE_SECRET?.trim() ||
    process.env.TOKEN_ENCRYPTION_KEY?.trim() ||
    'farmo-hub-dev-oauth-state-secret'
  );
}

export function encryptSecret(plaintext: string): {
  ciphertext: string;
  iv: string;
  authTag: string;
} {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

export function decryptSecret(payload: {
  ciphertext: string;
  iv: string;
  authTag: string;
}): string {
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export interface SignedOAuthState {
  tenantId: string;
  uid: string;
  nonce: string;
  exp: number;
}

export function signOAuthState(payload: Omit<SignedOAuthState, 'nonce' | 'exp'>): string {
  const full: SignedOAuthState = {
    ...payload,
    nonce: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + 10 * 60 * 1000, // 10 menit
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStateSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(stateToken: string): SignedOAuthState | null {
  const parts = stateToken.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getStateSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedOAuthState;
    if (!parsed.tenantId || !parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function computeSha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}
