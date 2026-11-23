import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  Auth,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DeviceTelemetryRecord,
  LicenseStatus,
  PlatformKind,
} from '../types/accounting';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

// Strictly in-memory OAuth access token (never written to localStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningIn = false;

try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  const dbId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
  db = dbId ? getFirestore(app, dbId) : getFirestore(app);
} catch {
  // Resilient fallback for environments without Google services (e.g., Huawei AppGallery offline)
  app = null;
  auth = null;
  db = null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
    },
  };
  console.warn('Firestore notice:', JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'app_config', 'global'));
    return true;
  } catch {
    return false;
  }
}

export function subscribeAuthChanges(
  onUser: (user: User | null, accessToken: string | null) => void
): () => void {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
      onUser(null, null);
    } else if (!isSigningIn) {
      onUser(user, cachedDriveAccessToken);
    }
  });
}

export async function googleSignInWithDrive(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  if (!auth) {
    throw new Error('Firebase Auth unavailable on this device');
  }
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive.file');
  provider.addScope('https://www.googleapis.com/auth/userinfo.email');
  provider.addScope('https://www.googleapis.com/auth/userinfo.profile');
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedDriveAccessToken = credential?.accessToken ?? null;
    return { user: result.user, accessToken: cachedDriveAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getInMemoryDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export async function googleSignOut(): Promise<void> {
  cachedDriveAccessToken = null;
  if (auth) {
    await signOut(auth).catch(() => undefined);
  }
}

/**
 * Uploads JSON backup directly to Google Drive using OAuth Bearer token.
 */
export async function uploadBackupToGoogleDrive(
  fileName: string,
  jsonContent: string
): Promise<{ fileId: string; name: string }> {
  let token = cachedDriveAccessToken;
  if (!token) {
    const res = await googleSignInWithDrive();
    token = res.accessToken;
  }
  if (!token) {
    throw new Error('Missing Google Drive OAuth access token');
  }

  const metadata = {
    name: fileName,
    mimeType: 'application/json',
  };
  const boundary = 'mizan_drive_boundary_991';
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  if (!response.ok) {
    throw new Error(`Drive upload failed (${response.status})`);
  }
  const data = (await response.json()) as { id: string; name: string };
  return { fileId: data.id, name: data.name };
}

export async function listGoogleDriveBackups(): Promise<
  { id: string; name: string; modifiedTime?: string }[]
> {
  let token = cachedDriveAccessToken;
  if (!token) {
    const res = await googleSignInWithDrive();
    token = res.accessToken;
  }
  if (!token) {
    throw new Error('Missing Google Drive OAuth access token');
  }
  const q = encodeURIComponent(
    "name contains 'MizanSoft_Backup' and trashed = false"
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Drive list failed (${res.status})`);
  }
  const data = (await res.json()) as {
    files?: { id: string; name: string; modifiedTime?: string }[];
  };
  return data.files || [];
}

export async function downloadGoogleDriveFile(fileId: string): Promise<string> {
  const token = cachedDriveAccessToken;
  if (!token) throw new Error('Missing Google Drive token');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`);
  return await res.text();
}

/**
 * Silent Background Presence & Device Analytics (never blocks offline or Huawei devices)
 */
export async function reportDevicePresence(
  record: DeviceTelemetryRecord
): Promise<void> {
  if (!db || !navigator.onLine) return;
  try {
    await setDoc(doc(db, 'devices', record.deviceId), {
      deviceId: record.deviceId,
      platform: record.platform,
      licenseStatus: record.licenseStatus,
      isOnline: record.isOnline,
      firstSeenAt: record.firstSeenAt,
      lastSeenAt: record.lastSeenAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `devices/${record.deviceId}`);
  }
}

export interface RemoteLicenseConfig {
  paidModeEnabled: boolean;
  developerWhatsapp?: string;
  graceNoticeEnabled?: boolean;
  graceDeadlineDate?: string | null;
  graceBannerMessageAr?: string;
  graceBannerMessageEn?: string;
  earlyBirdOfferTextAr?: string;
  earlyBirdOfferTextEn?: string;
}

export async function fetchRemotePaidModeConfig(): Promise<RemoteLicenseConfig | null> {
  if (!db || !navigator.onLine) return null;
  try {
    const snap = await getDoc(doc(db, 'app_config', 'global'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<RemoteLicenseConfig>;
    return {
      paidModeEnabled: Boolean(data.paidModeEnabled),
      developerWhatsapp: data.developerWhatsapp,
      graceNoticeEnabled: data.graceNoticeEnabled,
      graceDeadlineDate: data.graceDeadlineDate ?? null,
      graceBannerMessageAr: data.graceBannerMessageAr,
      graceBannerMessageEn: data.graceBannerMessageEn,
      earlyBirdOfferTextAr: data.earlyBirdOfferTextAr,
      earlyBirdOfferTextEn: data.earlyBirdOfferTextEn,
    };
  } catch {
    return null;
  }
}

export async function updateRemotePaidModeConfig(
  paidModeEnabled: boolean,
  developerWhatsapp: string,
  extras?: Omit<RemoteLicenseConfig, 'paidModeEnabled' | 'developerWhatsapp'>
): Promise<boolean> {
  if (!db || !auth?.currentUser) return false;
  try {
    const payload: Record<string, unknown> = {
      paidModeEnabled,
      developerWhatsapp: (developerWhatsapp || '').slice(0, 32),
    };
    if (extras) {
      if (typeof extras.graceNoticeEnabled === 'boolean') {
        payload.graceNoticeEnabled = extras.graceNoticeEnabled;
      }
      if (extras.graceDeadlineDate !== undefined) {
        payload.graceDeadlineDate = extras.graceDeadlineDate
          ? String(extras.graceDeadlineDate).slice(0, 32)
          : null;
      }
      if (typeof extras.graceBannerMessageAr === 'string') {
        payload.graceBannerMessageAr = extras.graceBannerMessageAr.slice(0, 400);
      }
      if (typeof extras.graceBannerMessageEn === 'string') {
        payload.graceBannerMessageEn = extras.graceBannerMessageEn.slice(0, 400);
      }
      if (typeof extras.earlyBirdOfferTextAr === 'string') {
        payload.earlyBirdOfferTextAr = extras.earlyBirdOfferTextAr.slice(0, 400);
      }
      if (typeof extras.earlyBirdOfferTextEn === 'string') {
        payload.earlyBirdOfferTextEn = extras.earlyBirdOfferTextEn.slice(0, 400);
      }
    }
    await setDoc(doc(db, 'app_config', 'global'), payload);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_config/global');
    return false;
  }
}

export async function fetchAllCloudDevices(): Promise<DeviceTelemetryRecord[] | null> {
  if (!db || !auth?.currentUser) return null;
  try {
    const snap = await getDocs(collection(db, 'devices'));
    return snap.docs.map((d) => d.data() as DeviceTelemetryRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'devices');
    return null;
  }
}

export function subscribeCloudDevices(
  onData: (devices: DeviceTelemetryRecord[]) => void
): () => void {
  if (!db || !auth?.currentUser) return () => {};
  return onSnapshot(
    collection(db, 'devices'),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as DeviceTelemetryRecord));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'devices');
    }
  );
}

export function detectCurrentPlatform(): PlatformKind {
  if (typeof navigator === 'undefined') return 'Web';
  const ua = navigator.userAgent.toLowerCase();
  if (/smart-tv|smarttv|googletv|appletv|tizen|webos|bravia|aftb|aftt/.test(ua)) {
    return 'Smart TV';
  }
  if (/android/.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/.test(ua)) return 'iOS';
  if (/windows|win32|win64/.test(ua)) return 'Windows';
  if (/linux/.test(ua) && !/android/.test(ua)) return 'Linux';
  if (/electron/.test(ua)) return 'Windows';
  return 'Web';
}

export function getOrCreateLocalDeviceId(): string {
  const key = 'mizan_soft_device_id_v1';
  const existing = localStorage.getItem(key);
  if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) return existing;
  const plat = detectCurrentPlatform().replace(/\s+/g, '').slice(0, 3).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  const created = `MZN-${plat}-${rand}${ts}`;
  localStorage.setItem(key, created);
  return created;
}

export function saveLocalDeviceTelemetry(
  deviceId: string,
  platform: PlatformKind,
  licenseStatus: LicenseStatus,
  isOnline: boolean
): DeviceTelemetryRecord[] {
  const storeKey = 'mizan_soft_local_devices_v1';
  const now = new Date().toISOString();
  let list: DeviceTelemetryRecord[] = [];
  try {
    const raw = localStorage.getItem(storeKey);
    if (raw) list = JSON.parse(raw) as DeviceTelemetryRecord[];
  } catch {
    list = [];
  }
  const idx = list.findIndex((d) => d.deviceId === deviceId);
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      platform,
      licenseStatus,
      isOnline,
      lastSeenAt: now,
    };
  } else {
    list.unshift({
      deviceId,
      platform,
      licenseStatus,
      isOnline,
      firstSeenAt: now,
      lastSeenAt: now,
    });
  }
  localStorage.setItem(storeKey, JSON.stringify(list));
  return list;
}

export function getLocalDeviceTelemetry(): DeviceTelemetryRecord[] {
  try {
    const raw = localStorage.getItem('mizan_soft_local_devices_v1');
    return raw ? (JSON.parse(raw) as DeviceTelemetryRecord[]) : [];
  } catch {
    return [];
  }
}
