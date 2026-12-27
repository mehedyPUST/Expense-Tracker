import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name: string;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;

  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) {
    cachedProjectId = fromEnv;
    return fromEnv;
  }

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && typeof parsed.projectId === 'string') {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // ignore missing config
  }

  throw new Error('Firebase project ID is not configured on the server');
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return 3600;
  return Math.max(60, Math.min(86400, val));
}

async function fetchGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch Google signing certificates');
  }
  const certs = (await res.json()) as Record<string, string>;
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const decoded = Buffer.from(segment, 'base64url').toString('utf8');
  const parsed = JSON.parse(decoded) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid token segment');
  }
  return parsed as Record<string, unknown>;
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<VerifiedFirebaseUser> {
  if (!token || typeof token !== 'string' || token.length > 8192) {
    throw new Error('Missing or malformed authentication token');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token signing algorithm');
  }

  let certs = await fetchGoogleCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await fetchGoogleCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Token signing key not recognized');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(cert, signatureB64, 'base64url');
  if (!signatureOk) {
    throw new Error('Token signature verification failed');
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.iss !== expectedIssuer) {
    throw new Error('Token issuer mismatch');
  }
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Token issued-at timestamp is invalid');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 60) {
    throw new Error('Token auth time is invalid');
  }
  if (typeof payload.sub !== 'string' || !SAFE_UID_RE.test(payload.sub)) {
    throw new Error('Invalid user subject identifier');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.slice(0, 200) : '',
    name: typeof payload.name === 'string' ? payload.name.slice(0, 120) : '',
  };
}
