import React, { useMemo, useState } from 'react';
import {
  Download,
  Fingerprint,
  KeyRound,
  Languages,
  Phone,
  Search,
  ShieldCheck,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PlatformDownloadsGrid } from './QuickModals';
import {
  AuthSession,
  ConnectionMode,
  Language,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { COUNTRY_DIAL_CODES } from '../data/countryCodes';
import { loadLocalAccounts, saveLocalAccount } from '../db/storage';
import { googleSignInWithDrive } from '../firebase/client';
import { generateId } from '../utils/formatters';

interface LoginScreenProps {
  lang: Language;
  onToggleLang: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

const BIOMETRIC_SESSION_KEY = 'mizan_soft_biometric_session_v1';
const BIOMETRIC_CRED_KEY = 'mizan_soft_biometric_cred_v1';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  lang,
  onToggleLang,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<ConnectionMode>(
    typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline'
  );
  const [methodTab, setMethodTab] = useState<'google' | 'phone' | 'admin'>('admin');

  // Phone state
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedDial, setSelectedDial] = useState('+967');
  const [phoneNumber, setPhoneNumber] = useState('');

  // Local Admin / Staff state
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(
    () => loadLocalAccounts().length === 0
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busyGoogle, setBusyGoogle] = useState(false);
  const [busyBiometric, setBusyBiometric] = useState(false);
  const [showDownloads, setShowDownloads] = useState(false);

  const savedBiometricSession = useMemo<AuthSession | null>(() => {
    try {
      const raw = localStorage.getItem(BIOMETRIC_SESSION_KEY);
      return raw ? (JSON.parse(raw) as AuthSession) : null;
    } catch {
      return null;
    }
  }, []);

  const completeLoginWithBiometricSave = async (session: AuthSession) => {
    try {
      localStorage.setItem(BIOMETRIC_SESSION_KEY, JSON.stringify(session));
      if (
        typeof window !== 'undefined' &&
        window.PublicKeyCredential &&
        !localStorage.getItem(BIOMETRIC_CRED_KEY)
      ) {
        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);
        const userId = new TextEncoder().encode(session.accountId);
        const cred = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: 'Mizan Soft' },
            user: {
              id: userId,
              name: session.displayName,
              displayName: session.displayName,
            },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            authenticatorSelection: {
              authenticatorAttachment: 'platform',
              userVerification: 'required',
            },
            timeout: 30000,
          },
        });
        if (cred) {
          localStorage.setItem(BIOMETRIC_CRED_KEY, cred.id);
        }
      }
    } catch {
      // Ignore if device has no hardware biometric sensor; session is still saved
    }
    onAuthenticated(session);
  };

  const handleBiometricLogin = async () => {
    setErrorMsg('');
    if (!savedBiometricSession) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى تسجيل الدخول مرة واحدة أولاً بكلمة المرور لتفعيل الدخول بالبصمة.'
          : 'Please sign in once with your password first to enroll biometric login.'
      );
      return;
    }

    setBusyBiometric(true);
    try {
      if (typeof window !== 'undefined' && window.PublicKeyCredential) {
        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);
        await navigator.credentials.get({
          publicKey: {
            challenge,
            userVerification: 'required',
            timeout: 30000,
          },
        });
      }
      onAuthenticated({
        ...savedBiometricSession,
        mode,
      });
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'لم يتم التحقق من البصمة أو تم الإلغاء. حاول مجدداً أو ادخل بكلمة المرور.'
          : 'Biometric verification cancelled or failed. Try again or use password.'
      );
    } finally {
      setBusyBiometric(false);
    }
  };

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRY_DIAL_CODES;
    return COUNTRY_DIAL_CODES.filter(
      (c) =>
        c.nameAr.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.dial.includes(q) ||
        c.iso.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    if (mode === 'offline') {
      setErrorMsg(
        lang === 'ar'
          ? 'الدخول عبر Google يتطلب تحويل المفتاح أعلاه إلى وضع بالإنترنت (Online).'
          : 'Google Sign-In requires switching the top mode toggle to Online.'
      );
      return;
    }
    setBusyGoogle(true);
    try {
      const { user } = await googleSignInWithDrive();
      await completeLoginWithBiometricSave({
        accountId: `google_${user.uid}`,
        displayName: user.displayName || user.email || 'Google User',
        role: 'Admin',
        method: 'google',
        mode: 'online',
        email: user.email || undefined,
      });
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'تعذر الاتصال بخدمة Google (أو تم إلغاء النافذة). يمكنك استخدام الدخول برقم الجوال أو الأدمن أوفلاين.'
          : 'Could not complete Google Sign-In. You can use Phone or Admin/Staff login offline.'
      );
    } finally {
      setBusyGoogle(false);
    }
  };

  const handlePhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const digits = phoneNumber.replace(/[^0-9]/g, '');
    if (digits.length < 6) {
      setErrorMsg(
        lang === 'ar' ? 'أدخل رقم جوال صحيح (6 أرقام على الأقل)' : 'Enter a valid phone number'
      );
      return;
    }
    const fullPhone = `${selectedDial}${digits}`;
    await completeLoginWithBiometricSave({
      accountId: `phone_${fullPhone.replace('+', '')}`,
      displayName: fullPhone,
      role: 'Admin',
      method: 'phone',
      mode,
      phone: fullPhone,
    });
  };

  const handleLocalAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg(
        lang === 'ar' ? 'يرجى إدخال اسم المستخدم وكلمة المرور' : 'Enter username and password'
      );
      return;
    }

    const accounts = loadLocalAccounts();
    if (isCreatingAdmin) {
      const exists = accounts.some(
        (a) => a.username.toLowerCase() === cleanUser.toLowerCase()
      );
      if (exists) {
        setErrorMsg(
          lang === 'ar' ? 'اسم المستخدم مسجل مسبقاً، اختر اسماً آخر' : 'Username already exists'
        );
        return;
      }
      const created = {
        id: generateId('usr'),
        username: cleanUser,
        password,
        role: 'Admin' as const,
        displayName: displayName.trim() || cleanUser,
        storageAccountId: `local_${cleanUser.toLowerCase()}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      saveLocalAccount(created);
      await completeLoginWithBiometricSave({
        accountId: created.storageAccountId,
        displayName: created.displayName,
        role: 'Admin',
        method: 'local_admin',
        mode,
      });
      return;
    }

    const matched = accounts.find(
      (a) =>
        a.username.toLowerCase() === cleanUser.toLowerCase() &&
        a.password === password
    );
    if (matched) {
      await completeLoginWithBiometricSave({
        accountId: matched.storageAccountId || `local_${matched.username.toLowerCase()}`,
        displayName: matched.displayName,
        role: matched.role,
        method: 'local_admin',
        mode,
      });
      return;
    }

    if (
      accounts.length === 0 &&
      cleanUser.toLowerCase() === 'admin' &&
      password === '1234'
    ) {
      await completeLoginWithBiometricSave({
        accountId: 'default',
        displayName: 'Admin',
        role: 'Admin',
        method: 'local_admin',
        mode,
      });
      return;
    }

    setErrorMsg(
      lang === 'ar'
        ? 'بيانات الدخول غير صحيحة. يمكنك إنشاء حساب مدير جديد.'
        : 'Invalid credentials. You may create a new Admin account.'
    );
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
      <div className="w-full max-w-lg rounded-3xl border border-[#C88A2E]/45 bg-white shadow-xl overflow-hidden dark:bg-[#1D1014]">
        {/* Top Royal Maroon Header with Offline/Online Switch & Language Switch */}
        <div className="bg-gradient-to-br from-[#5C1120] via-[#6B1325] to-[#4A0C18] p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Offline / Online Mode Switch */}
            <div className="flex rounded-xl bg-black/25 p-1">
              <button
                type="button"
                onClick={() => setMode('offline')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  mode === 'offline'
                    ? 'bg-[#E5A93C] text-[#4A0C18]'
                    : 'text-[#F7E3B5]/85 hover:text-white'
                }`}
              >
                <WifiOff className="h-3.5 w-3.5" />
                {t(lang, 'modeOfflineLabel')}
              </button>
              <button
                type="button"
                onClick={() => setMode('online')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  mode === 'online'
                    ? 'bg-[#E5A93C] text-[#4A0C18]'
                    : 'text-[#F7E3B5]/85 hover:text-white'
                }`}
              >
                <Wifi className="h-3.5 w-3.5" />
                {t(lang, 'modeOnlineLabel')}
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1.5 rounded-xl border border-[#E5A93C]/50 bg-[#7A1629] px-3 py-1.5 text-xs font-bold text-[#F7E3B5]"
            >
              <Languages className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'EN' : 'AR'}
            </button>
          </div>

          <div className="mt-5 flex items-center gap-3.5">
            <img
              src="./logo.png"
              alt="Mizan Soft"
              className="h-14 w-14 rounded-full border-2 border-[#E5A93C] bg-white object-cover shadow-md shrink-0"
            />
            <div>
              <h1 className="text-xl font-bold text-[#F7E3B5]">{t(lang, 'loginWelcomeTitle')}</h1>
              <p className="mt-0.5 text-xs text-white/80">{t(lang, 'loginSubtitle')}</p>
            </div>
          </div>
        </div>

        {/* 3 Login Method Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-[#C88A2E]/25 bg-[#FCFAF7] p-2 dark:bg-[#140B0E]">
          <button
            type="button"
            onClick={() => {
              setMethodTab('admin');
              setErrorMsg('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
              methodTab === 'admin'
                ? 'bg-[#5C1120] text-[#F7E3B5]'
                : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span className="truncate">{t(lang, 'loginAdminTab')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMethodTab('phone');
              setErrorMsg('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
              methodTab === 'phone'
                ? 'bg-[#5C1120] text-[#F7E3B5]'
                : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
            }`}
          >
            <Phone className="h-4 w-4 shrink-0" />
            <span className="truncate">{t(lang, 'loginPhoneTab')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMethodTab('google');
              setErrorMsg('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
              methodTab === 'google'
                ? 'bg-[#5C1120] text-[#F7E3B5]'
                : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
            }`}
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            <span className="truncate">{t(lang, 'loginGoogleTab')}</span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Method 1: Google / Gmail Sign-In */}
          {methodTab === 'google' && (
            <div className="space-y-4 py-2 text-center">
              <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                {lang === 'ar'
                  ? 'سجّل الدخول بحساب جوجل / جيميل لإنشاء مساحة عمل مستقلة وربط النسخ الاحتياطي على Google Drive تلقائياً.'
                  : 'Sign in with Google to create an isolated workspace and link automatic Google Drive backups.'}
              </p>

              <button
                type="button"
                disabled={busyGoogle}
                onClick={handleGoogleLogin}
                className="mx-auto flex w-full max-w-xs items-center justify-center gap-3 rounded-xl border border-neutral-300 bg-white px-5 py-3 text-sm font-bold text-neutral-800 shadow-xs hover:bg-neutral-50 disabled:opacity-50"
              >
                <svg className="h-5 w-5" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                <span>{t(lang, 'signInWithGoogle')}</span>
              </button>
            </div>
          )}

          {/* Method 2: Phone Number with Searchable World Dial Codes */}
          {methodTab === 'phone' && (
            <form onSubmit={handlePhoneLogin} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'phoneCountryLabel')}
                </label>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute top-2.5 start-3 h-3.5 w-3.5 text-neutral-400" />
                  <input
                    type="text"
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    placeholder={
                      lang === 'ar' ? 'ابحث باسم الدولة أو المفتاح (+967)...' : 'Search country or +code...'
                    }
                    className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] py-2 ps-8 pe-3 text-xs dark:bg-[#140B0E]"
                  />
                </div>
                <select
                  value={selectedDial}
                  onChange={(e) => setSelectedDial(e.target.value)}
                  className="w-full rounded-xl border border-[#C88A2E]/40 bg-[#FCFAF7] px-3 py-2.5 text-sm font-semibold dark:bg-[#140B0E]"
                >
                  {filteredCountries.map((c) => (
                    <option key={`${c.iso}-${c.dial}`} value={c.dial}>
                      {lang === 'ar' ? `${c.nameAr} (${c.dial})` : `${c.nameEn} (${c.dial})`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'phoneNumberLabel')}
                </label>
                <div className="flex gap-2" dir="ltr">
                  <div className="flex items-center rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 text-sm font-bold text-[#5C1120] dark:bg-[#140B0E] dark:text-[#F7E3B5]">
                    {selectedDial}
                  </div>
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="770000000"
                    className="font-tabular flex-1 rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#5C1120] py-3 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
              >
                {t(lang, 'enterPhoneBtn')}
              </button>
            </form>
          )}

          {/* Method 3: Admin / Staff Login & Create New Admin */}
          {methodTab === 'admin' && (
            <form onSubmit={handleLocalAdminSubmit} className="space-y-3.5">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {isCreatingAdmin ? t(lang, 'createAdminBtn') : t(lang, 'signInBtn')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingAdmin(!isCreatingAdmin);
                    setErrorMsg('');
                  }}
                  className="flex items-center gap-1 text-xs font-bold text-[#C88A2E] hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {isCreatingAdmin ? t(lang, 'signInBtn') : t(lang, 'createAdminBtn')}
                </button>
              </div>

              {isCreatingAdmin && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    {lang === 'ar' ? 'الاسم الظاهر' : 'Display Name'}
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={lang === 'ar' ? 'مثال: المدير العام' : 'e.g. General Manager'}
                    className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'usernameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'passwordLabel')}
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#5C1120] py-3 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
              >
                {isCreatingAdmin ? t(lang, 'createAdminBtn') : t(lang, 'signInBtn')}
              </button>
            </form>
          )}

          {/* Biometric Fingerprint / Face Unlock Button */}
          <div className="pt-1">
            <button
              type="button"
              disabled={busyBiometric}
              onClick={handleBiometricLogin}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5A93C] bg-gradient-to-r from-[#5C1120] to-[#7A1629] px-4 py-3 text-xs font-bold text-[#F7E3B5] shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              <Fingerprint className="h-4 w-4 text-[#E5A93C]" />
              <span>
                {savedBiometricSession
                  ? lang === 'ar'
                    ? `الدخول السريع بالبصمة (${savedBiometricSession.displayName})`
                    : `Quick Biometric Login (${savedBiometricSession.displayName})`
                  : lang === 'ar'
                  ? 'الدخول بالبصمة (سجّل الدخول أولاً لتفعيلها)'
                  : 'Biometric Login (Sign in once to activate)'}
              </span>
            </button>
          </div>

          {/* Multi-Platform Downloads Hub Shortcut on Login Screen */}
          <div className="mt-4 border-t border-[#C88A2E]/25 pt-4">
            <button
              type="button"
              onClick={() => setShowDownloads((v) => !v)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#C88A2E]/45 bg-[#FCFAF7] px-4 py-2.5 text-xs font-bold text-[#5C1120] hover:bg-[#F7E3B5]/35 dark:bg-[#140B0E] dark:text-[#F7E3B5]"
            >
              <Download className="h-4 w-4 text-[#C88A2E]" />
              {t(lang, 'downloadsHubTitle')}
            </button>
            {showDownloads && (
              <div className="mt-3">
                <PlatformDownloadsGrid lang={lang} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
