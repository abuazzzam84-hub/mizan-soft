import React, { useEffect, useState } from 'react';
import { Download, Plus, X } from 'lucide-react';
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

export const PWAInstallButton: React.FC<{ lang: Language }> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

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
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/50 bg-[#7A1629] px-3 py-1.5 text-xs font-semibold text-[#F7E3B5] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          {t(lang, 'installApp')}
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#C88A2E]/40 bg-white p-6 text-neutral-900 shadow-xl dark:bg-[#1D1014] dark:text-[#F8F3EC]">
              <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {lang === 'ar' ? 'تثبيت التطبيق على iPhone / iPad' : 'Install on iPhone / iPad'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                {lang === 'ar'
                  ? '1. اضغط على زر المشاركة (Share) في شريط Safari.\n2. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                  : '1. Tap the Share button in Safari.\n2. Tap "Add to Home Screen".'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#5C1120] py-2 text-sm font-semibold text-white"
              >
                {t(lang, 'close')}
              </button>
            </div>
          </div>
        )}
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
