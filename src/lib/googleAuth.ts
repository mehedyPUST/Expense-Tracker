import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from './firebase';

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const ADMIN_EMAIL = 'mehedy.labonno@gmail.com';

const provider = new GoogleAuthProvider();
provider.addScope(DRIVE_APPDATA_SCOPE);
provider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory cache for Google Drive OAuth access token (never localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let driveTokenExpiresAt = 0;

function saveDriveToken(token: string | undefined) {
  if (token) {
    cachedDriveAccessToken = token;
    driveTokenExpiresAt = Date.now() + 50 * 60 * 1000;
  }
}

export function isVerifiedAdmin(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  return Boolean(user.emailVerified && user.email.toLowerCase() === ADMIN_EMAIL);
}

export function initGoogleAuth(
  onAuthSuccess: (user: User) => void,
  onAuthFailure: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onAuthSuccess(user);
    } else {
      cachedDriveAccessToken = null;
      driveTokenExpiresAt = 0;
      onAuthFailure();
    }
  });
}

export async function signInWithGoogle(): Promise<{ user: User; driveAccessToken: string | null }> {
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  saveDriveToken(credential?.accessToken);
  return { user: result.user, driveAccessToken: cachedDriveAccessToken };
}

export function getCachedDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken || Date.now() >= driveTokenExpiresAt) {
    return null;
  }
  return cachedDriveAccessToken;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(getCachedDriveAccessToken());
}

export async function connectGoogleDrive(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const driveProvider = new GoogleAuthProvider();
  driveProvider.addScope(DRIVE_APPDATA_SCOPE);
  driveProvider.setCustomParameters({
    login_hint: user.email ?? '',
  });
  const result = await reauthenticateWithPopup(user, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Drive permission.');
  }
  saveDriveToken(credential.accessToken);
  return credential.accessToken;
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export async function signOutGoogle(): Promise<void> {
  cachedDriveAccessToken = null;
  driveTokenExpiresAt = 0;
  await auth.signOut();
}

export type { User as GoogleUser };
