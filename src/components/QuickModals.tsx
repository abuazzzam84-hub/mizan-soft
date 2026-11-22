import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Monitor,
  Plus,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import {
  Language,
  Party,
  PartyCategory,
  VaultChannel,
  VaultChannelType,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { zeroBalances } from '../db/storage';
import { generateId } from '../utils/formatters';

export const DIRECT_DOWNLOAD_URLS = {
  androidApk:
    'https://github.com/abuazzzam84-hub/mizan-soft-releases/releases/download/v1.0.0/mizan-soft-release.apk',
  windowsExe:
    'https://github.com/abuazzzam84-hub/mizan-soft-releases/releases/download/v1.0.0/Mizan.Soft.Setup.1.0.0.exe',
  linuxDeb:
    'https://github.com/abuazzzam84-hub/mizan-soft-releases/releases/download/v1.0.0/mizan-soft_1.0.0_amd64.deb',
  linuxAppImage:
    'https://github.com/abuazzzam84-hub/mizan-soft-releases/releases/download/v1.0.0/Mizan.Soft-1.0.0.AppImage',
  webPwaZip:
    'https://github.com/abuazzzam84-hub/mizan-soft-releases/releases/download/v1.0.0/mizan-soft-web-pwa-dist.zip',
} as const;

export function openExternalSystemUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    Capacitor?: {
      Plugins?: {
        Browser?: {
          open?: (opts: { url: string }) => Promise<void> | void;
        };
      };
    };
  };

  const capBrowser = win.Capacitor?.Plugins?.Browser;
  if (capBrowser && typeof capBrowser.open === 'function') {
    void Promise.resolve(capBrowser.open({ url })).catch(() => {
      window.open(url, '_system', 'noopener,noreferrer');
    });
    return;
  }

  // Electron intercepts window.open via setWindowOpenHandler -> shell.openExternal(url);
  // Capacitor/Cordova WebView & desktop browsers use '_system' / external target.
  const opened = window.open(url, '_system', 'noopener,noreferrer');
  if (!opened) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export const PwaInstructionsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  lang: Language;
  canDirectInstall?: boolean;
  onDirectInstall?: () => Promise<boolean>;
}> = ({ open, onClose, lang, canDirectInstall, onDirectInstall }) => {
  const [copied, setCopied] = useState(false);
  if (!open) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyLink = () => {
    if (appUrl) {
      navigator.clipboard?.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#C88A2E]/50 bg-white text-neutral-900 shadow-2xl dark:bg-[#1D1014] dark:text-[#F8F3EC]">
        <div className="flex items-center justify-between bg-[#5C1120] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#E5A93C]" />
            <h3 className="text-sm font-bold text-[#F7E3B5]">
              {lang === 'ar'
                ? 'تثبيت ميزان سوفت (iOS / الشاشات الذكية / PWA)'
                : 'Install Mizan Soft (iOS / Smart TV / PWA)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs leading-relaxed">
          <div className="rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]">
            <div className="mb-1.5 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {lang === 'ar'
                ? '1) للآيفون والآيباد (iPhone / iPad):'
                : '1) For iPhone & iPad (iOS):'}
            </div>
            <p className="text-neutral-700 dark:text-neutral-300">
              {lang === 'ar'
                ? 'افتح رابط الويب في متصفح Safari، ثم اضغط على زر المشاركة (Share) واختر «إضافة إلى الشاشة الرئيسية / Add to Home Screen» لتثبيت التطبيق فوراً بدون متجر.'
                : 'Open the web link in Safari, tap the Share button, then choose "Add to Home Screen" to install immediately without an app store.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]">
            <div className="mb-1.5 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {lang === 'ar'
                ? '2) للشاشات الذكية والأجهزة اللوحية (Smart TV / Chrome):'
                : '2) For Smart TV & Browsers (Chrome):'}
            </div>
            <p className="text-neutral-700 dark:text-neutral-300">
              {lang === 'ar'
                ? 'افتح رابط الويب في متصفح Chrome على الشاشة أو الجهاز، ثم افتح القائمة واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية / Add to Home Screen».'
                : 'Open the web link in Chrome on your Smart TV or device, open the menu, and select "Install App" or "Add to Home Screen".'}
            </p>
          </div>

          {/* Direct App Link + Copy Button */}
          <div className="space-y-1.5">
            <div className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {lang === 'ar' ? 'رابط التطبيق المباشر:' : 'Direct App URL:'}
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[#C88A2E]/40 bg-[#FCFAF7] p-2 dark:bg-[#140B0E]">
              <span className="font-tabular flex-1 truncate px-1 text-[11px] text-neutral-700 dark:text-neutral-300">
                {appUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center gap-1 rounded-lg bg-[#C88A2E] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#b57b24] whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied
                  ? lang === 'ar'
                    ? 'تم النسخ!'
                    : 'Copied!'
                  : lang === 'ar'
                  ? 'نسخ رابط التطبيق المباشر'
                  : 'Copy Direct Link'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {canDirectInstall && onDirectInstall && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await onDirectInstall();
                  if (ok) onClose();
                }}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                {t(lang, 'installApp')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#5C1120] px-5 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
            >
              {t(lang, 'close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PlatformDownloadsGrid: React.FC<{ lang: Language }> = ({ lang }) => {
  const { isInstallable, install } = usePWAInstall();
  const [showPwaModal, setShowPwaModal] = useState(false);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Android & Smart TV (APK) */}
        <button
          type="button"
          onClick={() => openExternalSystemUrl(DIRECT_DOWNLOAD_URLS.androidApk)}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
        >
          <span className="flex items-center gap-2">
            <Tv className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{t(lang, 'downloadAndroid')}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
        </button>

        {/* Windows Setup (.exe) */}
        <button
          type="button"
          onClick={() => openExternalSystemUrl(DIRECT_DOWNLOAD_URLS.windowsExe)}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
        >
          <span className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-blue-600 shrink-0" />
            <span>{t(lang, 'downloadWindows')}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
        </button>

        {/* Linux (.deb) */}
        <button
          type="button"
          onClick={() => openExternalSystemUrl(DIRECT_DOWNLOAD_URLS.linuxDeb)}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
        >
          <span className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{t(lang, 'downloadLinux')}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
        </button>

        {/* Linux (AppImage) */}
        <button
          type="button"
          onClick={() => openExternalSystemUrl(DIRECT_DOWNLOAD_URLS.linuxAppImage)}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
        >
          <span className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-orange-600 shrink-0" />
            <span>{t(lang, 'downloadLinuxAppImage')}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
        </button>

        {/* Web PWA Package (.zip) */}
        <button
          type="button"
          onClick={() => openExternalSystemUrl(DIRECT_DOWNLOAD_URLS.webPwaZip)}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
        >
          <span className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#C88A2E] shrink-0" />
            <span>{t(lang, 'downloadWeb')}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
        </button>

        {/* iPhone / iPad (iOS Safari PWA Instructions + Direct Link Copy) */}
        <button
          type="button"
          onClick={() => setShowPwaModal(true)}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
        >
          <span className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-sky-600 shrink-0" />
            <span>{t(lang, 'downloadIos')}</span>
          </span>
          <Download className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
        </button>
      </div>

      <PwaInstructionsModal
        open={showPwaModal}
        onClose={() => setShowPwaModal(false)}
        lang={lang}
        canDirectInstall={isInstallable}
        onDirectInstall={install}
      />
    </div>
  );
};

export const PWAInstallButton: React.FC<{ lang: Language }> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/50 bg-[#7A1629] px-3 py-1.5 text-xs font-semibold text-[#F7E3B5] hover:bg-[#8E1B31] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        {t(lang, 'installApp')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/50 bg-[#7A1629] px-3 py-1.5 text-xs font-semibold text-[#F7E3B5] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          {t(lang, 'installApp')}
        </button>
        <PwaInstructionsModal
          open={showGuide}
          onClose={() => setShowGuide(false)}
          lang={lang}
        />
      </>
    );
  }

  return null;
};

interface QuickVaultModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  initialVault?: VaultChannel | null;
  onCreate: (vault: VaultChannel) => void;
}

export const QuickVaultModal: React.FC<QuickVaultModalProps> = ({
  open,
  onClose,
  lang,
  initialVault = null,
  onCreate,
}) => {
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [type, setType] = useState<VaultChannelType>('sub_vault');
  const [accountNumber, setAccountNumber] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (initialVault) {
      setNameAr(initialVault.nameAr);
      setNameEn(initialVault.nameEn);
      setType(initialVault.type);
      setAccountNumber(initialVault.accountNumber || '');
      setNotes(initialVault.notes || '');
    } else {
      setNameAr('');
      setNameEn('');
      setType('sub_vault');
      setAccountNumber('');
      setNotes('');
    }
  }, [initialVault, open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() && !nameEn.trim()) return;
    onCreate({
      id: initialVault?.id || generateId('vault'),
      nameAr: nameAr.trim() || nameEn.trim(),
      nameEn: nameEn.trim() || nameAr.trim(),
      type,
      accountNumber: accountNumber.trim() || undefined,
      notes: notes.trim() || undefined,
      isDefault: initialVault?.isDefault,
      openingBalances: initialVault?.openingBalances || zeroBalances(),
      balances: initialVault?.balances || zeroBalances(),
    });
    setNameAr('');
    setNameEn('');
    setAccountNumber('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[#C88A2E]/45 bg-white p-6 shadow-xl dark:bg-[#1D1014]"
      >
        <div className="flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {initialVault ? t(lang, 'editVaultTitle') : t(lang, 'addVaultTitle')}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-neutral-500 hover:text-neutral-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t(lang, 'vaultType')}
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as VaultChannelType)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="main_vault">{t(lang, 'typeMainVault')}</option>
              <option value="sub_vault">{t(lang, 'typeRegularVault')}</option>
              <option value="bank">{t(lang, 'typeBankOrExchange')}</option>
              <option value="exchange">{t(lang, 'typeExchange')}</option>
              <option value="wallet">{t(lang, 'typeWallet')}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'الاسم بالعربية *' : 'Arabic Name *'}
            </label>
            <input
              type="text"
              required
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'مثال: شركة المشقاص للصرافة - حساب 1'
                  : 'e.g. Al-Mishqas Exchange - Account 1'
              }
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'الاسم بالإنجليزية (اختياري)' : 'English Name (Optional)'}
            </label>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g. Al-Mishqas Exchange - Account 1"
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t(lang, 'accountNumberLabel')}
            </label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={lang === 'ar' ? 'رقم الحساب / رقم المحفظة...' : 'Account # / IBAN...'}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t(lang, 'vaultNotesLabel')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={lang === 'ar' ? 'ملاحظات إضافية...' : 'Optional notes...'}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            <Plus className="h-4 w-4" />
            {initialVault ? t(lang, 'save') : t(lang, 'add')}
          </button>
        </div>
      </form>
    </div>
  );
};

interface QuickPartyModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  defaultCategory?: PartyCategory;
  onCreate: (party: Party) => void;
}

export const QuickPartyModal: React.FC<QuickPartyModalProps> = ({
  open,
  onClose,
  lang,
  defaultCategory = 'customer',
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<PartyCategory>(defaultCategory);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    setCategory(defaultCategory);
  }, [defaultCategory, open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({
      id: generateId('party'),
      name: name.trim(),
      phone: phone.trim(),
      category,
      notes: notes.trim(),
      balances: zeroBalances(),
      createdAt: new Date().toISOString().slice(0, 10),
    });
    setName('');
    setPhone('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[#C88A2E]/45 bg-white p-6 shadow-xl dark:bg-[#1D1014]"
      >
        <div className="flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {lang === 'ar' ? 'إضافة حساب / طرف جديد' : 'Add New Account / Party'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-neutral-500 hover:text-neutral-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t(lang, 'classification')}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PartyCategory)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="customer">{t(lang, 'catCustomer')}</option>
              <option value="supplier">{t(lang, 'catSupplier')}</option>
              <option value="employee">{t(lang, 'catEmployee')}</option>
              <option value="debt">{t(lang, 'catDebt')}</option>
              <option value="expense">{t(lang, 'catExpense')}</option>
              <option value="other">{t(lang, 'catOther')}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'الاسم الكامل' : 'Full Name'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t(lang, 'customerPhone')}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'ملاحظات' : 'Notes'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            <Plus className="h-4 w-4" />
            {t(lang, 'add')}
          </button>
        </div>
      </form>
    </div>
  );
};
