import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  MessageCircle,
  Monitor,
  PlayCircle,
  ShieldCheck,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import { usePWAInstall } from './QuickModals';
import {
  DeviceTelemetryRecord,
  GlobalLicenseState,
  Language,
  LicenseTier,
} from '../types/accounting';
import { t } from '../i18n/translations';
import {
  generateActivationKeyForDevice,
  verifyActivationKeyForDevice,
} from '../db/storage';
import {
  fetchAllCloudDevices,
  getLocalDeviceTelemetry,
  subscribeCloudDevices,
  updateRemotePaidModeConfig,
} from '../firebase/client';

interface AboutAndDevModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  currentDeviceId: string;
  licenseState: GlobalLicenseState;
  onUpdateLicenseState: (next: GlobalLicenseState) => void;
}

const DEV_SECRET_PIN = '7777';

export const AboutAndDeveloperModal: React.FC<AboutAndDevModalProps> = ({
  open,
  onClose,
  lang,
  currentDeviceId,
  licenseState,
  onUpdateLicenseState,
}) => {
  const [tapCount, setTapCount] = useState(0);
  const [showPinPrompt, setShowPinPrompt] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [devUnlocked, setDevUnlocked] = useState(false);

  // Live analytics devices
  const [devices, setDevices] = useState<DeviceTelemetryRecord[]>(() =>
    getLocalDeviceTelemetry()
  );

  // Key generator
  const [targetDeviceId, setTargetDeviceId] = useState(currentDeviceId);
  const [selectedTier, setSelectedTier] = useState<LicenseTier>('yearly');
  const [generatedKey, setGeneratedKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const { isInstallable, install } = usePWAInstall();

  const RELEASES_URL = 'https://github.com/abuazzzam84-hub/mizan-soft/releases/latest';
  const webUrl = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    if (!devUnlocked) return;
    fetchAllCloudDevices().then((cloud) => {
      if (cloud && cloud.length > 0) setDevices(cloud);
    });
    const unsub = subscribeCloudDevices((cloud) => {
      if (cloud.length > 0) setDevices(cloud);
    });
    return () => unsub();
  }, [devUnlocked]);

  if (!open) return null;

  const handleLogoTap = () => {
    if (devUnlocked) return;
    const next = tapCount + 1;
    if (next >= 5) {
      setTapCount(0);
      setShowPinPrompt(true);
    } else {
      setTapCount(next);
    }
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === DEV_SECRET_PIN) {
      setDevUnlocked(true);
      setShowPinPrompt(false);
      setPinError('');
      setPinInput('');
    } else {
      setPinError(lang === 'ar' ? 'رمز المطور غير صحيح' : 'Invalid Developer PIN');
    }
  };

  const handleTogglePaidMode = async () => {
    const nextVal = !licenseState.paidModeEnabled;
    const nextState = { ...licenseState, paidModeEnabled: nextVal };
    onUpdateLicenseState(nextState);
    await updateRemotePaidModeConfig(nextVal, nextState.developerWhatsapp);
  };

  const handleGenerateKey = () => {
    if (!targetDeviceId.trim()) return;
    const key = generateActivationKeyForDevice(targetDeviceId.trim(), selectedTier);
    setGeneratedKey(key);
    setCopiedKey(false);
  };

  const nowMs = Date.now();
  const dayMs = 86400000;
  const monthMs = 30 * dayMs;
  const totalInstalls = devices.length;
  const onlineNow = devices.filter((d) => d.isOnline).length;
  const dailyActive = devices.filter(
    (d) => nowMs - new Date(d.lastSeenAt).getTime() <= dayMs
  ).length;
  const monthlyActive = devices.filter(
    (d) => nowMs - new Date(d.lastSeenAt).getTime() <= monthMs
  ).length;

  const byPlatform = {
    Android: devices.filter((d) => d.platform === 'Android').length,
    Windows: devices.filter((d) => d.platform === 'Windows').length,
    iOS: devices.filter((d) => d.platform === 'iOS').length,
    'Smart TV': devices.filter((d) => d.platform === 'Smart TV').length,
    Web: devices.filter((d) => d.platform === 'Web').length,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#C88A2E]/45 bg-white shadow-2xl dark:bg-[#1D1014]">
        <div className="flex items-center justify-between bg-[#5C1120] px-6 py-4 text-white">
          <h3 className="text-base font-bold text-[#F7E3B5]">
            {devUnlocked ? t(lang, 'devPanelTitle') : t(lang, 'aboutAppTitle')}
          </h3>
          <button
            type="button"
            onClick={() => {
              setTapCount(0);
              onClose();
            }}
            className="p-1 text-white/80 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* App Logo (5 consecutive taps opens Developer Secret Control Panel) */}
          <div className="flex flex-col items-center text-center">
            <button
              type="button"
              onClick={handleLogoTap}
              className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#5C1120] to-[#4A0C18] border-2 border-[#E5A93C] text-3xl font-extrabold text-[#F7E3B5] shadow-md active:scale-95 transition-transform"
            >
              M
            </button>
            <h4 className="mt-3 text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              ميزان سوفت — Mizan Soft
            </h4>
            <p className="mt-1 text-xs text-neutral-500">
              {lang === 'ar'
                ? 'نظام محاسبة وإدارة متكامل متعدد المنصات يعمل بدون إنترنت وبالمزامنة السحابية'
                : 'Cross-Platform Bilingual Offline-First Accounting & Business Management System'}
            </p>
            <div className="mt-2 font-tabular text-xs text-neutral-600 dark:text-neutral-300">
              Device ID: <strong className="text-[#5C1120] dark:text-[#E5A93C]">{currentDeviceId}</strong>
            </div>
          </div>

          {/* 1. Unified All-Platform Downloads Hub */}
          <div className="space-y-3 rounded-2xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
            <h5 className="flex items-center gap-2 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              <Download className="h-4 w-4 text-[#C88A2E]" />
              {t(lang, 'downloadsHubTitle')}
            </h5>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {/* Android APK */}
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
              >
                <span className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{t(lang, 'downloadAndroid')}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
              </a>

              {/* iPhone / iPad PWA */}
              <button
                type="button"
                onClick={async () => {
                  if (isInstallable) {
                    await install();
                  } else {
                    setShowIosGuide((v) => !v);
                  }
                }}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
              >
                <span className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-sky-600 shrink-0" />
                  <span>{t(lang, 'downloadIos')}</span>
                </span>
                <Download className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
              </button>

              {/* Smart TV */}
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
              >
                <span className="flex items-center gap-2">
                  <Tv className="h-4 w-4 text-purple-600 shrink-0" />
                  <span>{t(lang, 'downloadSmartTv')}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
              </a>

              {/* Windows 7/8/10/11 (x86 & x64) */}
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
              >
                <span className="flex items-center gap-2">
                  <Monitor className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>{t(lang, 'downloadWindows')}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
              </a>

              {/* Linux (x86 & x64) */}
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
              >
                <span className="flex items-center gap-2">
                  <Monitor className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>{t(lang, 'downloadLinux')}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
              </a>

              {/* Direct Web Browser */}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(webUrl);
                  setCopiedUrl(true);
                  setTimeout(() => setCopiedUrl(false), 2000);
                }}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/35 bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1E1416] hover:border-[#5C1120] dark:bg-[#1D1014] dark:text-[#F8F3EC]"
              >
                <span className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#C88A2E] shrink-0" />
                  <span>{t(lang, 'downloadWeb')}</span>
                </span>
                {copiedUrl ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#C88A2E] shrink-0" />
                )}
              </button>
            </div>

            {showIosGuide && (
              <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200">
                {lang === 'ar'
                  ? 'لتثبيت التطبيق على iPhone / iPad: افتح الرابط في متصفح Safari ثم اضغط زر المشاركة (Share) واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                  : 'To install on iPhone / iPad: open this link in Safari, tap Share, then select "Add to Home Screen".'}
              </div>
            )}
          </div>

          {/* 2. Educational Tutorials & 3. Contact Us (WhatsApp) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Tutorials */}
            <div className="space-y-2.5 rounded-2xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
              <h5 className="flex items-center gap-2 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                <PlayCircle className="h-4 w-4 text-[#C88A2E]" />
                {t(lang, 'tutorialsTitle')}
              </h5>
              <div className="flex flex-col gap-2">
                <a
                  href="https://www.youtube.com/@TechHolool"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-700"
                >
                  <span>{lang === 'ar' ? 'شروحات يوتيوب (YouTube)' : 'YouTube Tutorials'} (@TechHolool)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href="https://www.tiktok.com/@techholool"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-black"
                >
                  <span>{lang === 'ar' ? 'فيديوهات تيك توك (TikTok)' : 'TikTok Tutorials'} (@techholool)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Direct Contact Us via WhatsApp */}
            <div className="space-y-2.5 rounded-2xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
              <h5 className="flex items-center gap-2 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                {t(lang, 'contactUsTitle')}
              </h5>
              <div className="flex flex-col gap-2">
                <a
                  href="https://wa.me/967774401339"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-tabular flex items-center justify-between rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <span>WhatsApp: +967 774 401 339</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href="https://wa.me/967738485553"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-tabular flex items-center justify-between rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <span>WhatsApp: +967 738 485 553</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          {showPinPrompt && !devUnlocked && (
            <form
              onSubmit={handleVerifyPin}
              className="mx-auto max-w-xs rounded-2xl border border-[#C88A2E] bg-[#FCFAF7] p-4 text-center dark:bg-[#140B0E]"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                <Lock className="h-4 w-4" />
                {lang === 'ar' ? 'أدخل رمز المطور السري' : 'Enter Developer Secret PIN'}
              </div>
              <input
                type="password"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="font-tabular mt-2.5 w-full rounded-xl border border-[#C88A2E]/40 bg-white px-3 py-2 text-center text-sm font-bold dark:bg-[#1D1014]"
              />
              {pinError && <p className="mt-1 text-xs text-red-600">{pinError}</p>}
              <button
                type="submit"
                className="mt-3 w-full rounded-xl bg-[#5C1120] py-2 text-xs font-bold text-[#F7E3B5]"
              >
                {lang === 'ar' ? 'دخول المطور' : 'Unlock Developer Panel'}
              </button>
            </form>
          )}

          {devUnlocked && (
            <div className="space-y-6 border-t border-[#C88A2E]/25 pt-5">
              {/* Section 1: Live App Analytics */}
              <div className="space-y-3">
                <h5 className="flex items-center gap-2 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  <Activity className="h-4 w-4 text-[#C88A2E]" />
                  {t(lang, 'devStatsGroup')}
                </h5>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
                    <div className="text-xs text-neutral-500">{t(lang, 'totalInstalls')}</div>
                    <div className="font-tabular mt-1 text-2xl font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                      {totalInstalls}
                    </div>
                    <div className="mt-1.5 text-[11px] text-neutral-500">
                      Android: {byPlatform.Android} · Win: {byPlatform.Windows} · iOS: {byPlatform.iOS} · TV: {byPlatform['Smart TV']} · Web: {byPlatform.Web}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
                    <div className="text-xs text-neutral-500">{t(lang, 'onlineNow')}</div>
                    <div className="font-tabular mt-1 text-2xl font-extrabold text-emerald-600">
                      {onlineNow}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
                    <div className="text-xs text-neutral-500">{t(lang, 'activeDailyMonthly')}</div>
                    <div className="font-tabular mt-1 text-2xl font-extrabold text-[#C88A2E]">
                      {dailyActive} / {monthlyActive}
                    </div>
                  </div>
                </div>

                {/* Device Registry */}
                <div className="rounded-2xl border border-[#C88A2E]/30 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#5C1120] text-[#F7E3B5]">
                      <tr>
                        <th className="py-2 px-3 text-start">Device ID</th>
                        <th className="py-2 px-3 text-start">Platform</th>
                        <th className="py-2 px-3 text-start">First Seen</th>
                        <th className="py-2 px-3 text-start">Last Seen</th>
                        <th className="py-2 px-3 text-start">License</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C88A2E]/15">
                      {devices.map((d) => (
                        <tr key={d.deviceId}>
                          <td className="font-tabular py-2 px-3 font-bold">{d.deviceId}</td>
                          <td className="py-2 px-3">{d.platform}</td>
                          <td className="font-tabular py-2 px-3">{d.firstSeenAt.slice(0, 10)}</td>
                          <td className="font-tabular py-2 px-3">{d.lastSeenAt.slice(0, 16).replace('T', ' ')}</td>
                          <td className="py-2 px-3 font-semibold">{d.licenseStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 2: License & Activation Control */}
              <div className="space-y-4 rounded-2xl border border-[#C88A2E]/40 bg-[#FCFAF7] p-5 dark:bg-[#140B0E]">
                <h5 className="flex items-center gap-2 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  <ShieldCheck className="h-4 w-4 text-[#C88A2E]" />
                  {t(lang, 'devLicenseGroup')}
                </h5>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold">{t(lang, 'activatePaidMode')}</div>
                    <div className="text-[11px] text-neutral-500">
                      {licenseState.paidModeEnabled
                        ? lang === 'ar'
                          ? 'الوضع المدفوع مُفعّل (يتطلب كود تفعيل مرتبط بالجهاز)'
                          : 'Paid Mode ACTIVE (requires device-bound key)'
                        : lang === 'ar'
                        ? 'الوضع المفتوح المجاني مُفعّل حالياً'
                        : 'Free Open Mode active by default'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleTogglePaidMode}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      licenseState.paidModeEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-300 text-neutral-800 dark:bg-neutral-700 dark:text-white'
                    }`}
                  >
                    {licenseState.paidModeEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    {lang === 'ar' ? 'رقم واتساب المطور لطلبات التفعيل' : 'Developer WhatsApp for License Requests'}
                  </label>
                  <input
                    type="text"
                    value={licenseState.developerWhatsapp}
                    onChange={(e) =>
                      onUpdateLicenseState({
                        ...licenseState,
                        developerWhatsapp: e.target.value,
                      })
                    }
                    className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-xs dark:bg-[#1D1014]"
                  />
                </div>

                {/* Activation Key Generator */}
                <div className="border-t border-[#C88A2E]/20 pt-3">
                  <div className="mb-2 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                    {t(lang, 'generateKeyBtn')}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={targetDeviceId}
                      onChange={(e) => setTargetDeviceId(e.target.value)}
                      placeholder="Device ID"
                      className="font-tabular rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-xs dark:bg-[#1D1014]"
                    />
                    <select
                      value={selectedTier}
                      onChange={(e) => setSelectedTier(e.target.value as LicenseTier)}
                      className="rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-xs dark:bg-[#1D1014]"
                    >
                      <option value="trial">{lang === 'ar' ? 'تجريبي 7 أيام' : '7-Day Trial'}</option>
                      <option value="monthly">{lang === 'ar' ? 'اشتراك شهري' : 'Monthly'}</option>
                      <option value="yearly">{lang === 'ar' ? 'اشتراك سنوي' : 'Yearly'}</option>
                      <option value="lifetime">{lang === 'ar' ? 'ترخيص مدى الحياة' : 'Lifetime'}</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleGenerateKey}
                      className="rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5]"
                    >
                      {t(lang, 'generateKeyBtn')}
                    </button>
                  </div>

                  {generatedKey && (
                    <div className="mt-3 flex items-center justify-between rounded-xl border border-[#C88A2E] bg-white px-4 py-2.5 dark:bg-[#1D1014]">
                      <span className="font-tabular text-sm font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                        {generatedKey}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(generatedKey);
                          setCopiedKey(true);
                        }}
                        className="flex items-center gap-1 text-xs font-bold text-[#C88A2E]"
                      >
                        {copiedKey ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiedKey ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : (lang === 'ar' ? 'نسخ' : 'Copy')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const LicenseActivationGateModal: React.FC<{
  lang: Language;
  deviceId: string;
  developerWhatsapp: string;
  onActivated: (key: string, tier: LicenseTier, expiresAt: string | null) => void;
}> = ({ lang, deviceId, developerWhatsapp, onActivated }) => {
  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState('');

  const handleActivate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyActivationKeyForDevice(deviceId, keyInput);
    if (!res.valid || !res.tier) {
      setError(
        lang === 'ar'
          ? 'كود التفعيل غير صالح أو غير مرتبط بهذا الجهاز.'
          : 'Invalid activation key or key is not bound to this Device ID.'
      );
      return;
    }
    onActivated(keyInput.trim().toUpperCase(), res.tier, res.expiresAt);
  };

  const handleRequestWhatsapp = () => {
    const cleanPhone = developerWhatsapp.replace(/[^0-9]/g, '');
    const msg = encodeURIComponent(
      lang === 'ar'
        ? `مرحباً، أرغب في الحصول على كود تفعيل تطبيق ميزان سوفت لجهازي رقم: ${deviceId}`
        : `Hello, I would like to request a Mizan Soft activation key for Device ID: ${deviceId}`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${msg}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-3xl border border-[#C88A2E]/60 bg-white p-6 text-center shadow-2xl dark:bg-[#1D1014]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5C1120] text-[#F7E3B5]">
          <KeyRound className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
          {t(lang, 'activationRequiredTitle')}
        </h2>
        <div className="mt-2 rounded-xl bg-[#FCFAF7] px-3 py-2 text-xs font-tabular dark:bg-[#140B0E]">
          <Smartphone className="inline h-3.5 w-3.5 me-1 text-[#C88A2E]" />
          Device ID: <strong>{deviceId}</strong>
        </div>

        <form onSubmit={handleActivate} className="mt-4 space-y-3">
          <input
            type="text"
            required
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="MZN-XXX-XXXXXX-XXXXXX"
            className="font-tabular w-full rounded-xl border border-[#C88A2E]/45 bg-[#FCFAF7] px-3.5 py-2.5 text-center text-sm font-bold uppercase dark:bg-[#140B0E]"
          />
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-[#5C1120] py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            {t(lang, 'activateLicenseBtn')}
          </button>
        </form>

        <button
          type="button"
          onClick={handleRequestWhatsapp}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <MessageCircle className="h-4 w-4" />
          {t(lang, 'requestKeyWhatsapp')}
        </button>
      </div>
    </div>
  );
};
