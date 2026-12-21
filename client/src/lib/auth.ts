/**
 * Firebase Auth, loaded lazily (the SDK never ships on the home page unless a user is signed in).
 * Google sign-in uses a popup, with a redirect fallback for iPhone/installed-app cases where popups fail.
 * Email/password is the alternative sign-in method.
 */
import type { Auth, User as FbUser } from 'firebase/auth';
import { api, setTokenGetter } from './api';
import { isIOS, isStandalone } from './device';
import { useAuth, useBoot, useWish, type User } from '@/store';

let authP: Promise<{ auth: Auth; mod: typeof import('firebase/auth') }> | null = null;
const DEV_KEY = 'ts-dev-auth';

function devEmail(): string | null {
  try {
    return localStorage.getItem(DEV_KEY);
  } catch {
    return null;
  }
}

async function firebase() {
  const cfg = useBoot.getState().boot?.firebase;
  if (!cfg) throw new Error('Sign-in is not configured yet (add Firebase keys in the server .env).');
  authP ??= (async () => {
    const [{ initializeApp }, mod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    const app = initializeApp(cfg);
    const auth = mod.getAuth(app);
    await mod.setPersistence(auth, mod.browserLocalPersistence);
    return { auth, mod };
  })().catch((error) => {
    authP = null;
    throw error;
  });
  return authP;
}

export function prepareSignIn() {
  void firebase().catch(() => {}); // Allow a fresh attempt on click.
}

let profileRequest = 0;
async function loadMe() {
  const request = ++profileRequest;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const r = await api<{ user: User }>('/account/me', { signal: controller.signal });
    if (request !== profileRequest) return;
    useAuth.getState().set(r.user);
    void useWish.getState().merge();
  } catch {
    if (request === profileRequest) useAuth.getState().set(null);
  } finally {
    clearTimeout(timer);
  }
}

/** Call once at start-up. Only touches Firebase if the user has signed in before. */
export async function initAuth() {
  const boot = useBoot.getState().boot;
  if (boot?.devAuth && devEmail()) {
    setTokenGetter(async () => `dev:${devEmail()}`);
    await loadMe();
    useAuth.getState().setReady();
    return;
  }
  let signedInBefore = false;
  try {
    signedInBefore = localStorage.getItem('ts-signed-in') === '1';
  } catch {
    /* ignore */
  }
  if (!boot?.firebase || !signedInBefore) {
    useAuth.getState().setReady();
    return;
  }
  try {
    await attachFirebase();
  } catch {
    useAuth.getState().setReady();
  }
}

let observing = false;
let current: FbUser | null | undefined;
let syncing = Promise.resolve();

function syncUser(user: FbUser | null) {
  if (user === current) return syncing;
  current = user;
  try {
    localStorage.setItem('ts-signed-in', user ? '1' : '0');
  } catch { /* storage may be disabled */ }
  if (!user) {
    ++profileRequest;
    useAuth.getState().set(null);
  }
  syncing = user ? loadMe() : Promise.resolve();
  return syncing;
}

async function attachFirebase() {
  const { auth, mod } = await firebase();
  setTokenGetter(async () => auth.currentUser ? auth.currentUser.getIdToken() : null);
  if (!observing) {
    observing = true;
    mod.onAuthStateChanged(auth, (u) => void syncUser(u));
  }
  await auth.authStateReady();
  await syncUser(auth.currentUser);
  useAuth.getState().setReady();
}

async function redirectGoogle() {
  const { auth, mod } = await firebase();
  const provider = new mod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // The first redirect returns to a new document before afterSignIn can run.
  try {
    localStorage.setItem('ts-signed-in', '1');
  } catch {
    throw new Error('Enable browser storage or continue with email.');
  }
  await mod.signInWithRedirect(auth, provider);
}

export async function signInGoogle() {
  const { auth, mod } = await firebase();
  const provider = new mod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (isStandalone() && isIOS()) {
    // Popups are blocked inside the installed iPhone app.
    await redirectGoogle();
    return;
  }
  try {
    await mod.signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code.includes('popup-blocked') || code.includes('operation-not-supported') || code.includes('web-storage-unsupported')) {
      await redirectGoogle();
      return;
    }
    throw friendly(e);
  }
  await afterSignIn();
}

export async function signInEmail(email: string, password: string, create: boolean) {
  const { auth, mod } = await firebase();
  try {
    if (create) {
      const cred = await mod.createUserWithEmailAndPassword(auth, email, password);
      await mod.sendEmailVerification(cred.user).catch(() => {});
    } else await mod.signInWithEmailAndPassword(auth, email, password);
  } catch (e) {
    throw friendly(e);
  }
  await afterSignIn();
}

export async function resetPassword(email: string) {
  const { auth, mod } = await firebase();
  await mod.sendPasswordResetEmail(auth, email).catch((e) => {
    throw friendly(e);
  });
}

async function afterSignIn() {
  try {
    localStorage.setItem('ts-signed-in', '1');
  } catch {
    /* ignore */
  }
  await attachFirebase();
  if (!useAuth.getState().user) {
    current = undefined;
    throw new Error('Couldn’t load your account. Check your connection and try again.');
  }
}

/** Local development only — server must have DEV_AUTH_BYPASS=true and NODE_ENV≠production. */
export async function devSignIn(email: string) {
  localStorage.setItem(DEV_KEY, email.toLowerCase());
  setTokenGetter(async () => `dev:${email.toLowerCase()}`);
  await loadMe();
}

export async function signOut() {
  ++profileRequest;
  try {
    localStorage.removeItem(DEV_KEY);
    localStorage.setItem('ts-signed-in', '0');
  } catch {
    /* ignore */
  }
  if (authP) {
    const { auth, mod } = await authP;
    await mod.signOut(auth);
  }
  if (!authP) setTokenGetter(async () => null);
  useAuth.getState().set(null);
}

function friendly(e: unknown): Error {
  const code = (e as { code?: string }).code ?? '';
  const map: Record<string, string> = {
    'auth/operation-not-allowed': 'This sign-in method is disabled. Please contact the store.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/user-not-found': 'No account with this email — create one instead.',
    'auth/email-already-in-use': 'An account already exists with this email. Sign in instead.',
    'auth/weak-password': 'Use at least 6 characters for your password.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes.',
    'auth/popup-closed-by-user': 'The Google window was closed before signing in.',
    'auth/network-request-failed': 'Network problem — check your connection.',
  };
  return new Error(map[code] ?? (e as Error).message ?? 'Sign-in failed');
}
