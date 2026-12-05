import React, { useEffect, useState } from 'react';
import {
  Banknote,
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileBarChart2,
  FileText,
  HardDrive,
  Home,
  Info,
  Landmark,
  Languages,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  AccountingSubTab,
  AppSettings,
  AuthSession,
  BusinessIdentity,
  CurrencyCode,
  DamageVoucher,
  DebtReminderSchedule,
  GlobalLicenseState,
  InventoryItem,
  InventorySubTab,
  Invoice,
  Language,
  LicenseStatus,
  LicenseTier,
  MainTab,
  MaintenanceStatus,
  MaintenanceTicket,
  MizanDatabaseState,
  Party,
  PartyCategory,
  Remittance,
  StocktakeRecord,
  StockTransfer,
  VaultChannel,
  Voucher,
} from './types/accounting';
import { t } from './i18n/translations';
import {
  ALL_CURRENCIES,
  clearSession,
  createCleanInitialState,
  createDemoPreviewData,
  loadDatabaseState,
  loadGlobalLicenseState,
  loadSavedSession,
  recalculateAllBalances,
  saveDatabaseState,
  saveGlobalLicenseState,
  saveSession,
  verifyActivationKeyForDevice,
} from './db/storage';
import {
  detectCurrentPlatform,
  fetchRemotePaidModeConfig,
  getOrCreateLocalDeviceId,
  googleSignOut,
  reportDevicePresence,
  saveLocalDeviceTelemetry,
} from './firebase/client';
import { PWAInstallButton } from './components/QuickModals';
import { LoginScreen } from './components/LoginScreen';
import { BackupAndRestoreModal } from './components/BackupAndRestoreModal';
import {
  AboutAndDeveloperModal,
  LicenseActivationGateModal,
} from './components/DeveloperPanelModal';
import { HomeDashboard } from './components/HomeDashboard';
import { MaintenanceModule } from './components/MaintenanceModule';
import { SalesModule } from './components/SalesModule';
import { InventoryAndStocktakeModule } from './components/InventoryAndStocktakeModule';
import {
  RemittancesModule,
  VouchersModule,
} from './components/VouchersAndRemittancesModule';
import { ReportsCenterModule } from './components/ReportsCenterModule';
import { PartiesManager, VaultsManager } from './components/VaultsAndPartiesModule';
import { BusinessIdentitySettings } from './components/BusinessIdentitySettings';
import { AccountStatementModule } from './components/AccountStatementModule';
import { openExternalSystemUrl } from './components/QuickModals';
import {
  checkForAppUpdates,
  launchUpdateDownload,
  UpdateCheckResult,
} from './utils/updates';

function applyInvoiceInventoryEffect(
  inventory: InventoryItem[],
  invoice: Invoice,
  multiplier: 1 | -1,
  fallbackBranchId = 'branch-main'
): InventoryItem[] {
  if (invoice.kind === 'quotation' || invoice.kind === 'order') return inventory;
  const targetBranchId = invoice.branchId || fallbackBranchId;

  return inventory.map((item) => {
    if (item.kind !== 'stock') return item;
    const matchingLines = invoice.lines.filter((l) => l.itemId === item.id);
    if (matchingLines.length === 0) return item;
    const qtySum = matchingLines.reduce((s, l) => s + l.quantity, 0);
    let delta = 0;
    if (invoice.kind === 'sale' || invoice.kind === 'purchase_return') delta = -qtySum;
    if (invoice.kind === 'purchase' || invoice.kind === 'sale_return') delta = qtySum;
    const appliedDelta = delta * multiplier;

    const branchStocks: Record<string, number> = { ...(item.branchStocks || {}) };
    if (Object.keys(branchStocks).length === 0) {
      branchStocks[fallbackBranchId] = item.quantity || 0;
    }
    branchStocks[targetBranchId] = (Number(branchStocks[targetBranchId]) || 0) + appliedDelta;

    const totalQty = Object.values(branchStocks).reduce((s, q) => s + (Number(q) || 0), 0);
    const lastUnitPrice = matchingLines[matchingLines.length - 1].unitPrice;
    const nextCostPrice =
      invoice.kind === 'purchase' && multiplier === 1 && lastUnitPrice > 0
        ? lastUnitPrice
        : item.costPrice;

    return {
      ...item,
      quantity: totalQty,
      branchStocks,
      costPrice: nextCostPrice,
      updatedAt: invoice.date,
    };
  });
}

function getLicenseStatus(
  licenseState: GlobalLicenseState,
  deviceId: string
): { status: LicenseStatus; isValidForPaidMode: boolean } {
  if (licenseState.activeLicenseKey) {
    const check = verifyActivationKeyForDevice(deviceId, licenseState.activeLicenseKey);
    const notExpired =
      !licenseState.licenseExpiresAt ||
      new Date(licenseState.licenseExpiresAt).getTime() > Date.now();
    if (check.valid && notExpired) {
      return {
        status: check.tier === 'trial' ? 'trial' : 'paid',
        isValidForPaidMode: true,
      };
    }
  }
  return { status: 'free', isValidForPaidMode: false };
}

function getRemainingGraceDays(deadlineDate?: string | null): number | null {
  if (!deadlineDate) return null;
  const target = new Date(`${deadlineDate}T23:59:59`).getTime();
  if (Number.isNaN(target)) return null;
  const diffMs = target - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export default function App() {
  const [preLoginLang, setPreLoginLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('mizan_soft_pre_lang');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });

  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadSavedSession());
  const [state, setState] = useState<MizanDatabaseState | null>(null);
  const [mainTab, setMainTab] = useState<MainTab>('home');
  const [inventorySub, setInventorySub] = useState<InventorySubTab>('items');
  const [accountingSub, setAccountingSub] = useState<AccountingSubTab>('vouchers');
  const [partyCategoryFilter, setPartyCategoryFilter] = useState<PartyCategory | 'all'>('all');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [safeExited, setSafeExited] = useState(false);

  // Backup & Restore Modal state
  const [backupModalMode, setBackupModalMode] = useState<'exit' | 'restore' | null>(null);
  const [startupPromptShown, setStartupPromptShown] = useState(false);

  // About & Developer Secret Control Panel + License state
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [deviceId] = useState<string>(() => getOrCreateLocalDeviceId());
  const [licenseState, setLicenseState] = useState<GlobalLicenseState>(() =>
    loadGlobalLicenseState()
  );

  // Weekly Debt Reminder due alert banner + App Update + Grace Period Popup (5s auto-dismiss)
  const [dueReminderBanner, setDueReminderBanner] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);
  const [showGracePopup, setShowGracePopup] = useState(false);
  const [gracePopupSeconds, setGracePopupSeconds] = useState(5);

  // Hydrate account-isolated database whenever authSession changes
  useEffect(() => {
    if (!authSession) {
      setState(null);
      setShowGracePopup(false);
      return;
    }
    let active = true;
    loadDatabaseState(authSession.accountId).then((loaded) => {
      if (!active) return;
      const synced: MizanDatabaseState = {
        ...loaded,
        trialStartedAt: loaded.trialStartedAt || new Date().toISOString(),
        settings: {
          ...loaded.settings,
          userName: authSession.displayName || loaded.settings.userName,
          userRole: authSession.role,
          language: loaded.settings.language || preLoginLang,
        },
      };
      setState(synced);

      // Show 5-second Trial / Early-Bird Notice Popup right after login
      const check = getLicenseStatus(licenseState, deviceId);
      const shouldShowNotice =
        (licenseState.graceNoticeEnabled !== false) &&
        !licenseState.paidModeEnabled &&
        !check.isValidForPaidMode;

      if (shouldShowNotice) {
        setGracePopupSeconds(5);
        setShowGracePopup(true);
      }

      // Show Startup Restore/Backup prompt once if enabled in Settings
      if (synced.settings.autoBackupPromptOnOpenClose && !startupPromptShown) {
        setStartupPromptShown(true);
        setBackupModalMode('restore');
      }
    });
    return () => {
      active = false;
    };
  }, [authSession?.accountId]);

  // 5-second auto-dismiss timer for the Login Grace Notice Popup
  useEffect(() => {
    if (!showGracePopup) return;
    const timer = window.setInterval(() => {
      setGracePopupSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setShowGracePopup(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [showGracePopup]);

  // Online / Offline connectivity listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Silent Background Telemetry & Remote License Config Sync (non-blocking)
  useEffect(() => {
    const platform = detectCurrentPlatform();
    const { status } = getLicenseStatus(licenseState, deviceId);
    const now = new Date().toISOString();
    saveLocalDeviceTelemetry(deviceId, platform, status, isOnline);

    void reportDevicePresence({
      deviceId,
      platform,
      licenseStatus: status,
      isOnline,
      firstSeenAt: now,
      lastSeenAt: now,
    });

    if (isOnline) {
      fetchRemotePaidModeConfig().then((remote) => {
        if (!remote) return;
        setLicenseState((prev) => {
          const next: GlobalLicenseState = {
            ...prev,
            paidModeEnabled: remote.paidModeEnabled,
            developerWhatsapp: remote.developerWhatsapp || prev.developerWhatsapp,
            graceNoticeEnabled:
              remote.graceNoticeEnabled !== undefined
                ? remote.graceNoticeEnabled
                : prev.graceNoticeEnabled,
            graceDeadlineDate:
              remote.graceDeadlineDate !== undefined
                ? remote.graceDeadlineDate
                : prev.graceDeadlineDate,
            graceBannerMessageAr:
              remote.graceBannerMessageAr || prev.graceBannerMessageAr,
            graceBannerMessageEn:
              remote.graceBannerMessageEn || prev.graceBannerMessageEn,
            earlyBirdOfferTextAr:
              remote.earlyBirdOfferTextAr || prev.earlyBirdOfferTextAr,
            earlyBirdOfferTextEn:
              remote.earlyBirdOfferTextEn || prev.earlyBirdOfferTextEn,
          };
          saveGlobalLicenseState(next);
          return next;
        });
      });

      checkForAppUpdates(platform).then((res) => {
        if (res.hasUpdate) setAvailableUpdate(res);
      });
    }
  }, [isOnline, deviceId, licenseState.activeLicenseKey, licenseState.paidModeEnabled]);

  // Sync HTML dir/lang & dark mode class
  useEffect(() => {
    const activeLang = state?.settings.language || preLoginLang;
    document.documentElement.lang = activeLang;
    document.documentElement.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    if (state?.settings.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state?.settings.language, state?.settings.theme, preLoginLang]);

  // Check Weekly Debt Reminder Schedule
  useEffect(() => {
    if (!state) return;
    const sched = state.settings.debtSchedule;
    if (!sched?.enabled) {
      setDueReminderBanner(false);
      return;
    }
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const hasDebtors = state.parties.some((p) =>
      ALL_CURRENCIES.some((c) => (p.balances[c] || 0) > 0)
    );
    if (
      hasDebtors &&
      now.getDay() === sched.dayOfWeek &&
      currentHHMM >= sched.timeHHMM &&
      sched.lastTriggeredDate !== todayStr
    ) {
      setDueReminderBanner(true);
    }
  }, [state?.settings.debtSchedule, state?.parties.length]);

  const commitState = (updater: (prev: MizanDatabaseState) => MizanDatabaseState) => {
    setState((prev) => {
      if (!prev) return prev;
      const updated = recalculateAllBalances(updater(prev));
      void saveDatabaseState(updated);
      return updated;
    });
  };

  const handleUpdateLicenseState = (next: GlobalLicenseState) => {
    setLicenseState(next);
    saveGlobalLicenseState(next);
    if (next.graceNoticeEnabled && !next.paidModeEnabled) {
      setGracePopupSeconds(5);
      setShowGracePopup(true);
    }
  };

  // Show Login Screen if no session is active
  if (!authSession) {
    return (
      <LoginScreen
        lang={preLoginLang}
        onToggleLang={() => {
          const next = preLoginLang === 'ar' ? 'en' : 'ar';
          setPreLoginLang(next);
          localStorage.setItem('mizan_soft_pre_lang', next);
        }}
        onAuthenticated={(session) => {
          saveSession(session);
          setAuthSession(session);
          setSafeExited(false);
        }}
      />
    );
  }

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#5C1120] text-[#F7E3
