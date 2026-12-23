import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function createManagedAuthAccount(email: string, password: string): Promise<string> {
  const secondaryApp = initializeApp(firebaseConfig, `aqur-user-creator-${Date.now()}`);
  try {
    const secondaryAuth = getAuth(secondaryApp);
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), password);
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function sendUserPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function sendCurrentUserVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('NO_ACTIVE_USER');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCurrentUserToken(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  await user.reload();
  await user.getIdToken(true);
  return Boolean(auth.currentUser?.emailVerified);
}

export type PasswordUpdateResult = 'updated' | 'linked';

export async function changeOrLinkCurrentUserPassword(
  currentPassword: string,
  newPassword: string,
): Promise<PasswordUpdateResult> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('NO_ACTIVE_USER');
  }

  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  if (hasPasswordProvider) {
    if (currentPassword) {
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
    }
    await updatePassword(user, newPassword);
    return 'updated';
  }

  // Signed in via Google only: link Email/Password credential so username/password login works too
  const cred = EmailAuthProvider.credential(user.email, newPassword);
  try {
    await linkWithCredential(user, cred);
    return 'linked';
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('requires-recent-login')) {
      await reauthenticateWithPopup(user, googleProvider);
      await linkWithCredential(user, cred);
      return 'linked';
    }
    throw err;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Konfigurasi Firebase belum terhubung (klien sedang offline).');
      return false;
    }
    return true;
  }
}
