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
        licenseState.graceNoticeEnabled !== false &&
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
      <div className="flex min-h-screen items-center justify-center bg-[#5C1120] text-[#F7E3B5] dark:bg-[#140B0E]">
        <div className="text-sm font-bold">Mizan Soft — ميزان سوفت...</div>
      </div>
    );
  }

  const lang: Language = state.settings.language;
  const displayBrandName =
    state.businessIdentity.businessName.trim() ||
    (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft');

  const mainBranchId = state.settings.activeBranchId || state.branches?.[0]?.id || 'branch-main';
  const licenseCheck = getLicenseStatus(licenseState, deviceId);

  // 1-month (30-day) trial window from trialStartedAt (regardless of invoice count)
  const trialStartMs = state.trialStartedAt
    ? new Date(state.trialStartedAt).getTime()
    : Date.now();
  const elapsedTrialDays = Math.max(
    0,
    Math.floor((Date.now() - (Number.isNaN(trialStartMs) ? Date.now() : trialStartMs)) / 86400000)
  );
  const remainingTrialDays = Math.max(0, 30 - elapsedTrialDays);
  const isTrialExpired = remainingTrialDays <= 0;

  const requiresLicenseActivation =
    !licenseCheck.isValidForPaidMode && (licenseState.paidModeEnabled || isTrialExpired);
  const remainingGraceDays = getRemainingGraceDays(licenseState.graceDeadlineDate);

  const handleToggleLanguage = () => {
    const nextLang: Language = lang === 'ar' ? 'en' : 'ar';
    setPreLoginLang(nextLang);
    localStorage.setItem('mizan_soft_pre_lang', nextLang);
    commitState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: nextLang,
      },
    }));
  };

  const handleToggleTheme = () => {
    commitState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'light' ? 'dark' : 'light',
      },
    }));
  };

  const handleSwitchAccount = async () => {
    await saveDatabaseState(recalculateAllBalances(state));
    if (authSession.method === 'google') {
      await googleSignOut();
    }
    clearSession();
    setStartupPromptShown(false);
    setAuthSession(null);
  };

  const handleEditOpeningBalance = (currency: CurrencyCode, newAmount: number) => {
    commitState((prev) => ({
      ...prev,
      openingMainVaults: {
        ...prev.openingMainVaults,
        [currency]: newAmount,
      },
    }));
  };

  const handleUpdateVaultOpening = (vaultId: string, currency: CurrencyCode, val: number) => {
    if (vaultId === 'vault-main') {
      handleEditOpeningBalance(currency, val);
      return;
    }
    commitState((prev) => ({
      ...prev,
      vaults: prev.vaults.map((v) =>
        v.id === vaultId
          ? {
              ...v,
              openingBalances: { ...v.openingBalances, [currency]: val },
            }
          : v
      ),
    }));
  };

  const handleSaveInvoice = (invoice: Invoice) => {
    commitState((prev) => {
      const invWithBranch: Invoice = {
        ...invoice,
        branchId: invoice.branchId || mainBranchId,
      };
      return {
        ...prev,
        inventory: applyInvoiceInventoryEffect(prev.inventory, invWithBranch, 1, mainBranchId),
        invoices: [invWithBranch, ...prev.invoices],
      };
    });
  };

  const handleUpdateInvoice = (updatedInv: Invoice) => {
    commitState((prev) => {
      const oldInv = prev.invoices.find((i) => i.id === updatedInv.id);
      let nextInv = prev.inventory;
      if (oldInv) {
        nextInv = applyInvoiceInventoryEffect(nextInv, oldInv, -1, mainBranchId);
      }
      const normUpdated: Invoice = {
        ...updatedInv,
        branchId: updatedInv.branchId || oldInv?.branchId || mainBranchId,
      };
      nextInv = applyInvoiceInventoryEffect(nextInv, normUpdated, 1, mainBranchId);
      return {
        ...prev,
        inventory: nextInv,
        invoices: prev.invoices.map((i) => (i.id === updatedInv.id ? normUpdated : i)),
      };
    });
  };

  const handleDeleteInvoice = (id: string) => {
    commitState((prev) => {
      const oldInv = prev.invoices.find((i) => i.id === id);
      const nextInv = oldInv
        ? applyInvoiceInventoryEffect(prev.inventory, oldInv, -1, mainBranchId)
        : prev.inventory;
      return {
        ...prev,
        inventory: nextInv,
        invoices: prev.invoices.filter((i) => i.id !== id),
      };
    });
  };

  const handleAddStockTransfer = (transfer: StockTransfer) => {
    commitState((prev) => {
      const updatedInventory = prev.inventory.map((it) => {
        if (it.kind !== 'stock') return it;
        const line = transfer.lines.find((l) => l.itemId === it.id);
        if (!line) return it;

        const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
        if (Object.keys(branchStocks).length === 0) {
          branchStocks[mainBranchId] = it.quantity || 0;
        }
        branchStocks[transfer.fromBranchId] =
          (Number(branchStocks[transfer.fromBranchId]) || 0) - line.quantity;
        branchStocks[transfer.toBranchId] =
          (Number(branchStocks[transfer.toBranchId]) || 0) + line.quantity;

        const totalQty = Object.values(branchStocks).reduce((s, q) => s + (Number(q) || 0), 0);
        return {
          ...it,
          quantity: totalQty,
          branchStocks,
          updatedAt: transfer.date,
        };
      });

      return {
        ...prev,
        inventory: updatedInventory,
        stockTransfers: [transfer, ...(prev.stockTransfers || [])],
      };
    });
  };

  const handleDeleteStockTransfer = (id: string) => {
    commitState((prev) => {
      const oldTrf = (prev.stockTransfers || []).find((tItem) => tItem.id === id);
      if (!oldTrf) return prev;

      const updatedInventory = prev.inventory.map((it) => {
        if (it.kind !== 'stock') return it;
        const line = oldTrf.lines.find((l) => l.itemId === it.id);
        if (!line) return it;

        const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
        branchStocks[oldTrf.fromBranchId] =
          (Number(branchStocks[oldTrf.fromBranchId]) || 0) + line.quantity;
        branchStocks[oldTrf.toBranchId] =
          (Number(branchStocks[oldTrf.toBranchId]) || 0) - line.quantity;

        const totalQty = Object.values(branchStocks).reduce((s, q) => s + (Number(q) || 0), 0);
        return {
          ...it,
          quantity: totalQty,
          branchStocks,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
      });

      return {
        ...prev,
        inventory: updatedInventory,
        stockTransfers: (prev.stockTransfers || []).filter((tItem) => tItem.id !== id),
      };
    });
  };

  const handleApproveStocktake = (record: StocktakeRecord) => {
    commitState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((it) => {
        const line = record.lines.find((l) => l.itemId === it.id);
        if (!line) return it;
        const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
        if (Object.keys(branchStocks).length <= 1) {
          const targetB = record.branchId || Object.keys(branchStocks)[0] || mainBranchId;
          branchStocks[targetB] = line.actualQty;
        }
        return {
          ...it,
          quantity: line.actualQty,
          branchStocks: Object.keys(branchStocks).length > 0 ? branchStocks : it.branchStocks,
          updatedAt: record.date,
        };
      }),
      stocktakes: [record, ...prev.stocktakes],
    }));
  };

  const handleAddDamageVoucher = (dv: DamageVoucher) => {
    commitState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((it) => {
        if (it.id !== dv.itemId) return it;
        const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
        if (Object.keys(branchStocks).length > 0) {
          const bId = dv.branchId || Object.keys(branchStocks)[0] || mainBranchId;
          branchStocks[bId] = (Number(branchStocks[bId]) || 0) - dv.quantity;
        }
        return {
          ...it,
          quantity: it.quantity - dv.quantity,
          branchStocks: Object.keys(branchStocks).length > 0 ? branchStocks : it.branchStocks,
          updatedAt: dv.date,
        };
      }),
      damageVouchers: [dv, ...(prev.damageVouchers || [])],
    }));
  };

  const handleDeleteDamageVoucher = (id: string) => {
    commitState((prev) => {
      const oldDv = (prev.damageVouchers || []).find((d) => d.id === id);
      const nextInventory = oldDv
        ? prev.inventory.map((it) => {
            if (it.id !== oldDv.itemId) return it;
            const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
            if (Object.keys(branchStocks).length > 0) {
              const bId = oldDv.branchId || Object.keys(branchStocks)[0] || mainBranchId;
              branchStocks[bId] = (Number(branchStocks[bId]) || 0) + oldDv.quantity;
            }
            return {
              ...it,
              quantity: it.quantity + oldDv.quantity,
              branchStocks:
                Object.keys(branchStocks).length > 0 ? branchStocks : it.branchStocks,
              updatedAt: new Date().toISOString().slice(0, 10),
            };
          })
        : prev.inventory;
      return {
        ...prev,
        inventory: nextInventory,
        damageVouchers: (prev.damageVouchers || []).filter((d) => d.id !== id),
      };
    });
  };

  const executeFinalExit = async () => {
    const flushed = await saveDatabaseState(recalculateAllBalances(state));
    setState(flushed);
    setBackupModalMode(null);
    setSafeExited(true);
    try {
      window.close();
    } catch {
      // Ignored in browser tabs
    }
  };

  const handleSafeExitRequest = async () => {
    const flushed = await saveDatabaseState(recalculateAllBalances(state));
    setState(flushed);
    if (flushed.settings.autoBackupPromptOnOpenClose) {
      setBackupModalMode('exit');
    } else {
      await executeFinalExit();
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MizanSoft_Backup_${state.accountId}_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as MizanDatabaseState;
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.vaults)) {
          const restored = recalculateAllBalances({
            ...parsed,
            accountId: state.accountId,
          });
          setState(restored);
          void saveDatabaseState(restored);
        }
      } catch {
        // Ignore invalid JSON
      }
    };
    reader.readAsText(file);
  };

  if (safeExited) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#5C1120] p-6 dark:bg-[#140B0E]">
        <div className="w-full max-w-md rounded-2xl border-2 border-[#C88A2E] bg-[#FFF9EB] p-8 text-center shadow-xl dark:bg-[#1D1014]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {t(lang, 'safeExitSuccessTitle')}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#6E4715] dark:text-neutral-300">
            {t(lang, 'safeExitSuccessDesc')}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setSafeExited(false)}
              className="w-full rounded-xl bg-[#5C1120] py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
            >
              {t(lang, 'reopenApp')}
            </button>
            <button
              type="button"
              onClick={handleExportBackup}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#C88A2E] py-2.5 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]"
            >
              <Download className="h-4 w-4" />
              {t(lang, 'downloadBackup')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const mainTabs: { id: MainTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: t(lang, 'tabHome'), icon: <Home className="h-4 w-4" /> },
    { id: 'maintenance', label: t(lang, 'tabMaintenance'), icon: <Wrench className="h-4 w-4" /> },
    { id: 'sales', label: t(lang, 'tabSales'), icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'purchases', label: t(lang, 'tabPurchases'), icon: <ShoppingCart className="h-4 w-4" /> },
    { id: 'inventory', label: t(lang, 'tabInventory'), icon: <Package className="h-4 w-4" /> },
    { id: 'accounting', label: t(lang, 'tabAccounting'), icon: <BookOpen className="h-4 w-4" /> },
  ];

  const accountingSubTabs: { id: AccountingSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'vaults', label: t(lang, 'subVaults'), icon: <Landmark className="h-4 w-4" /> },
    { id: 'vouchers', label: t(lang, 'subVouchers'), icon: <BookOpen className="h-4 w-4" /> },
    { id: 'remittances', label: t(lang, 'subRemittances'), icon: <Banknote className="h-4 w-4" /> },
    { id: 'statement', label: t(lang, 'subStatement'), icon: <FileText className="h-4 w-4" /> },
    { id: 'reports', label: t(lang, 'subReports'), icon: <FileBarChart2 className="h-4 w-4" /> },
    { id: 'parties', label: t(lang, 'subParties'), icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: t(lang, 'subSettings'), icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-[#3B0913] via-[#5C1120] to-[#26060C] text-[#1E1416] dark:from-[#0E0709] dark:via-[#140B0E] dark:to-[#090406] dark:text-[#F8F3EC]">
      {/* Top Bar — Gold & Burgundy */}
      <header className="no-print sticky top-0 z-30 border-b-2 border-[#E5A93C] bg-[#4A0C18] text-[#F7E3B5] shadow-md dark:bg-[#1D1014]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-2.5">
          {/* Left/Start: Mobile menu trigger + Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menu"
              className="rounded-lg p-1.5 text-[#F7E3B5] hover:bg-white/10 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setMainTab('home')}
              className="flex items-center gap-2.5 text-start min-w-0"
            >
              <img
                src="./logo.png"
                alt="Mizan Soft"
                className="h-9 w-9 rounded-full border-2 border-[#E5A93C] bg-white object-cover shrink-0 shadow-xs"
              />
              <span className="truncate text-base font-extrabold text-[#F7E3B5] whitespace-nowrap">
                {displayBrandName}
              </span>
            </button>
          </div>

          {/* Center: Main Tabs (Desktop & Smart TV) */}
          <nav className="hidden lg:flex items-center gap-1">
            {mainTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMainTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                  mainTab === tab.id
                    ? 'bg-[#E5A93C] text-[#4A0C18] shadow-xs'
                    : 'text-[#F7E3B5]/90 hover:bg-white/10'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Right/End: Instant AR/EN toggle + Theme + About (i) + Backup + Safe Exit */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleLanguage}
              className="flex items-center gap-1.5 rounded-lg border border-[#E5A93C] bg-[#5C1120] px-3 py-1.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5 text-[#E5A93C]" />
              {lang === 'ar' ? 'EN' : 'AR'}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Theme"
              className="rounded-lg border border-[#E5A93C] bg-[#5C1120] p-1.5 text-[#F7E3B5] hover:bg-[#7A1629]"
            >
              {state.settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#E5A93C]" />
              ) : (
                <Moon className="h-4 w-4 text-[#E5A93C]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowAboutModal(true)}
              title={t(lang, 'aboutAppBtn')}
              className="rounded-lg border border-[#E5A93C] bg-[#5C1120] p-1.5 text-[#F7E3B5] hover:bg-[#7A1629]"
            >
              <Info className="h-4 w-4 text-[#E5A93C]" />
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton lang={lang} />
            </div>

            <button
              type="button"
              onClick={() => void handleSafeExitRequest()}
              className="flex items-center gap-1.5 rounded-lg bg-[#E5A93C] px-3 py-1.5 text-xs font-extrabold text-[#4A0C18] hover:bg-[#F7E3B5] whitespace-nowrap shrink-0 shadow-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{t(lang, 'safeExit')}</span>
              <span className="md:hidden">{t(lang, 'safeExitShort')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Remote Update Available Banner */}
      {availableUpdate?.hasUpdate && !dismissedUpdate && (
        <div className="no-print border-b border-[#E5A93C] bg-[#FFF9EB] px-4 py-2 text-xs shadow-xs dark:bg-emerald-950/60">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-200">
              <Download className="h-4 w-4 text-emerald-600" />
              <span>
                {t(lang, 'updateAvailableTitle')} (v{availableUpdate.latestVersion})
                {availableUpdate.notesAr || availableUpdate.notesEn
                  ? ` — ${lang === 'ar' ? availableUpdate.notesAr : availableUpdate.notesEn}`
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => launchUpdateDownload(availableUpdate.downloadUrl)}
                className="rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white hover:bg-emerald-800"
              >
                {t(lang, 'downloadUpdateNow')}
              </button>
              <button
                type="button"
                onClick={() => setDismissedUpdate(true)}
                className="p-1 text-neutral-600 dark:text-neutral-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scheduled Debt Reminder Banner */}
      {dueReminderBanner && (
        <div className="no-print border-b border-[#E5A93C] bg-[#FFF9EB] px-4 py-2.5 text-xs shadow-xs dark:bg-[#2B171D]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              <BellRing className="h-4 w-4 text-[#C88A2E]" />
              {lang === 'ar'
                ? 'حان موعد التذكير الأسبوعي للمديونيات — يمكنك إرسال تنبيهات واتساب / SMS للعملاء الآن.'
                : 'Weekly debt reminder schedule is due — send WhatsApp / SMS reminders to debtors now.'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const today = new Date().toISOString().slice(0, 10);
                  commitState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      debtSchedule: { ...prev.settings.debtSchedule, lastTriggeredDate: today },
                    },
                  }));
                  setDueReminderBanner(false);
                  setMainTab('accounting');
                  setAccountingSub('parties');
                }}
                className="rounded-lg bg-[#5C1120] px-3 py-1 font-bold text-[#F7E3B5]"
              >
                {t(lang, 'sendRemindersQueueNow')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const today = new Date().toISOString().slice(0, 10);
                  commitState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      debtSchedule: { ...prev.settings.debtSchedule, lastTriggeredDate: today },
                    },
                  }));
                  setDueReminderBanner(false);
                }}
                className="p-1 text-neutral-600 dark:text-neutral-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-6 px-4 py-5 pb-24 lg:pb-8">
        {/* Desktop Persistent Sidebar — Gold & Burgundy */}
        <aside className="no-print hidden lg:flex w-60 shrink-0 flex-col justify-between rounded-2xl border-2 border-[#E5A93C] bg-[#4A0C18] p-4 text-[#F7E3B5] shadow-lg dark:bg-[#1D1014]">
          <div className="space-y-1">
            <div className="mb-2 px-2 text-[11px] font-extrabold text-[#E5A93C]">
              {t(lang, 'tabAccounting')}
            </div>
            {accountingSubTabs.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setMainTab('accounting');
                  setAccountingSub(sub.id);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors ${
                  mainTab === 'accounting' && accountingSub === sub.id
                    ? 'bg-[#E5A93C] text-[#4A0C18] shadow-xs'
                    : 'text-[#F7E3B5]/90 hover:bg-white/10'
                }`}
              >
                {sub.icon}
                <span className="truncate">{sub.label}</span>
              </button>
            ))}

            <div className="pt-2 border-t border-[#E5A93C]/30 mt-2 space-y-1">
              <button
                type="button"
                onClick={() => setBackupModalMode('restore')}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#F7E3B5]/90 hover:bg-white/10"
              >
                <HardDrive className="h-4 w-4 text-[#E5A93C]" />
                <span className="truncate">{t(lang, 'backupRestoreCenter')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAboutModal(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#F7E3B5]/90 hover:bg-white/10"
              >
                <Info className="h-4 w-4 text-[#E5A93C]" />
                <span className="truncate">{t(lang, 'aboutAppBtn')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#E5A93C]/30 pt-3">
            <button
              type="button"
              onClick={() => void handleSwitchAccount()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5A93C] px-3 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-white/10"
            >
              <UserCheck className="h-4 w-4 text-[#E5A93C]" />
              {t(lang, 'switchAccountBtn')}
            </button>
            <button
              type="button"
              onClick={() => void handleSafeExitRequest()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5A93C] px-3 py-2.5 text-xs font-extrabold text-[#4A0C18] hover:bg-[#F7E3B5] transition-colors"
            >
              <LogOut className="h-4 w-4" />
              {t(lang, 'safeExit')}
            </button>
          </div>
        </aside>

        {/* Active Viewport */}
        <main className="min-w-0 flex-1">
          {mainTab === 'home' && (
            <HomeDashboard
              state={state}
              lang={lang}
              isOnline={isOnline}
              onEditOpeningBalance={handleEditOpeningBalance}
              onNavigateTab={(tab) => setMainTab(tab)}
              onOpenAccountingSub={(sub, partyCat) => {
                setMainTab('accounting');
                setAccountingSub(sub);
                if (partyCat) setPartyCategoryFilter(partyCat);
              }}
              onOpenInventorySub={(sub) => {
                setMainTab('inventory');
                setInventorySub(sub);
              }}
              onOpenDownloads={() => setShowAboutModal(true)}
            />
          )}

          {mainTab === 'maintenance' && (
            <MaintenanceModule
              state={state}
              lang={lang}
              onAddTicket={(tk: MaintenanceTicket) =>
                commitState((prev) => ({
                  ...prev,
                  maintenanceTickets: [tk, ...prev.maintenanceTickets],
                }))
              }
              onUpdateTicketStatus={(id: string, status: MaintenanceStatus) =>
                commitState((prev) => ({
                  ...prev,
                  maintenanceTickets: prev.maintenanceTickets.map((tk) =>
                    tk.id === id
                      ? { ...tk, status, updatedAt: new Date().toISOString().slice(0, 10) }
                      : tk
                  ),
                }))
              }
              onDeleteTicket={(id: string) =>
                commitState((prev) => ({
                  ...prev,
                  maintenanceTickets: prev.maintenanceTickets.filter((tk) => tk.id !== id),
                }))
              }
              onAddParty={(p: Party) =>
                commitState((prev) => ({ ...prev, parties: [p, ...prev.parties] }))
              }
              onAddVault={(v: VaultChannel) =>
                commitState((prev) => ({ ...prev, vaults: [...prev.vaults, v] }))
              }
            />
          )}

          {(mainTab === 'sales' || mainTab === 'purchases') && (
            <SalesModule
              key={mainTab}
              mode={mainTab === 'purchases' ? 'purchase' : 'sale'}
              state={state}
              lang={lang}
              onSaveInvoice={handleSaveInvoice}
              onUpdateInvoice={handleUpdateInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              onAddParty={(p: Party) =>
                commitState((prev) => ({ ...prev, parties: [p, ...prev.parties] }))
              }
              onAddVault={(v: VaultChannel) =>
                commitState((prev) => ({ ...prev, vaults: [...prev.vaults, v] }))
              }
            />
          )}

          {mainTab === 'inventory' && (
            <InventoryAndStocktakeModule
              state={state}
              lang={lang}
              subTab={inventorySub}
              onChangeSubTab={setInventorySub}
              onSaveItem={(item: InventoryItem) =>
                commitState((prev) => {
                  const exists = prev.inventory.some((x) => x.id === item.id);
                  return {
                    ...prev,
                    inventory: exists
                      ? prev.inventory.map((x) => (x.id === item.id ? item : x))
                      : [item, ...prev.inventory],
                  };
                })
              }
              onDeleteItem={(id: string) =>
                commitState((prev) => ({
                  ...prev,
                  inventory: prev.inventory.filter((x) => x.id !== id),
                }))
              }
              onApproveStocktake={handleApproveStocktake}
              onAddStockTransfer={handleAddStockTransfer}
              onDeleteStockTransfer={handleDeleteStockTransfer}
              onAddDamageVoucher={handleAddDamageVoucher}
              onDeleteDamageVoucher={handleDeleteDamageVoucher}
              onAddParty={(p: Party) =>
                commitState((prev) => ({ ...prev, parties: [p, ...prev.parties] }))
              }
            />
          )}

          {mainTab === 'accounting' && (
            <div className="space-y-5">
              {/* Accounting Sub-navigation Bar */}
              <div className="no-print flex flex-wrap gap-1.5 rounded-2xl border-2 border-[#E5A93C] bg-[#4A0C18] p-2 shadow-md dark:bg-[#1D1014]">
                {accountingSubTabs.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setAccountingSub(sub.id)}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
                      accountingSub === sub.id
                        ? 'bg-[#E5A93C] text-[#4A0C18]'
                        : 'text-[#F7E3B5]/90 hover:bg-white/10'
                    }`}
                  >
                    {sub.icon}
                    {sub.label}
                  </button>
                ))}
              </div>

              {accountingSub === 'vaults' && (
                <VaultsManager
                  state={state}
                  lang={lang}
                  onAddVault={(v) =>
                    commitState((prev) => ({ ...prev, vaults: [...prev.vaults, v] }))
                  }
                  onUpdateVault={(updatedV) =>
                    commitState((prev) => ({
                      ...prev,
                      vaults: prev.vaults.map((v) => (v.id === updatedV.id ? updatedV : v)),
                    }))
                  }
                  onUpdateVaultOpening={handleUpdateVaultOpening}
                  onDeleteVault={(id) =>
                    commitState((prev) => ({
                      ...prev,
                      vaults: prev.vaults.filter((v) => v.id !== id),
                    }))
                  }
                />
              )}

              {accountingSub === 'vouchers' && (
                <VouchersModule
                  state={state}
                  lang={lang}
                  onAddVoucher={(vch: Voucher) =>
                    commitState((prev) => ({ ...prev, vouchers: [vch, ...prev.vouchers] }))
                  }
                  onUpdateVoucher={(vch: Voucher) =>
                    commitState((prev) => ({
                      ...prev,
                      vouchers: prev.vouchers.map((x) => (x.id === vch.id ? vch : x)),
                    }))
                  }
                  onDeleteVoucher={(id) =>
                    commitState((prev) => ({
                      ...prev,
                      vouchers: prev.vouchers.filter((v) => v.id !== id),
                    }))
                  }
                  onAddParty={(p: Party) =>
                    commitState((prev) => ({ ...prev, parties: [p, ...prev.parties] }))
                  }
                  onAddVault={(v: VaultChannel) =>
                    commitState((prev) => ({ ...prev, vaults: [...prev.vaults, v] }))
                  }
                  onOpenDamageVoucher={() => {
                    setMainTab('inventory');
                    setInventorySub('damage');
                  }}
                />
              )}

              {accountingSub === 'remittances' && (
                <RemittancesModule
                  state={state}
                  lang={lang}
                  onAddRemittance={(rem: Remittance) =>
                    commitState((prev) => ({
                      ...prev,
                      remittances: [rem, ...prev.remittances],
                    }))
                  }
                  onDeleteRemittance={(id) =>
                    commitState((prev) => ({
                      ...prev,
                      remittances: prev.remittances.filter((r) => r.id !== id),
                    }))
                  }
                  onAddVault={(v: VaultChannel) =>
                    commitState((prev) => ({ ...prev, vaults: [...prev.vaults, v] }))
                  }
                />
              )}

              {accountingSub === 'statement' && (
                <AccountStatementModule state={state} lang={lang} />
              )}

              {accountingSub === 'reports' && (
                <ReportsCenterModule state={state} lang={lang} />
              )}

              {accountingSub === 'parties' && (
                <PartiesManager
                  state={state}
                  lang={lang}
                  selectedCategory={partyCategoryFilter}
                  onChangeCategory={setPartyCategoryFilter}
                  onAddParty={(p: Party) =>
                    commitState((prev) => ({ ...prev, parties: [p, ...prev.parties] }))
                  }
                  onDeleteParty={(id) =>
                    commitState((prev) => ({
                      ...prev,
                      parties: prev.parties.filter((p) => p.id !== id),
                    }))
                  }
                  onUpdateDebtSchedule={(sched: DebtReminderSchedule) =>
                    commitState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, debtSchedule: sched },
                    }))
                  }
                />
              )}

              {accountingSub === 'settings' && (
                <BusinessIdentitySettings
                  lang={lang}
                  state={state}
                  identity={state.businessIdentity}
                  settings={state.settings}
                  onUpdateIdentity={(nextIdentity: BusinessIdentity) =>
                    commitState((prev) => ({ ...prev, businessIdentity: nextIdentity }))
                  }
                  onUpdateSettings={(nextSettings: AppSettings) =>
                    commitState((prev) => ({ ...prev, settings: nextSettings }))
                  }
                  onUpdateBranches={(nextBranches, nextActiveBranchId) =>
                    commitState((prev) => ({
                      ...prev,
                      branches: nextBranches,
                      settings: {
                        ...prev.settings,
                        activeBranchId: nextActiveBranchId || prev.settings.activeBranchId,
                      },
                    }))
                  }
                  onUpdateAuthDisplayName={(nextDisplayName: string) => {
                    if (!authSession) return;
                    const updatedSession = { ...authSession, displayName: nextDisplayName };
                    saveSession(updatedSession);
                    setAuthSession(updatedSession);
                  }}
                  onImportItems={(importedItems: InventoryItem[]) =>
                    commitState((prev) => ({
                      ...prev,
                      inventory: [...importedItems, ...prev.inventory],
                    }))
                  }
                  onImportParties={(importedParties: Party[]) =>
                    commitState((prev) => ({
                      ...prev,
                      parties: [...importedParties, ...prev.parties],
                    }))
                  }
                  onOpenBackupCenter={() => setBackupModalMode('restore')}
                  onFiscalReset={() => {
                    const clean = createCleanInitialState(state.accountId);
                    clean.settings = { ...state.settings };
                    clean.businessIdentity = { ...state.businessIdentity };
                    const finalClean = recalculateAllBalances(clean);
                    setState(finalClean);
                    void saveDatabaseState(finalClean);
                  }}
                  onLoadDemo={() => {
                    const demo = createDemoPreviewData(state);
                    setState(demo);
                    void saveDatabaseState(demo);
                  }}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onSafeExit={() => void handleSafeExitRequest()}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom 6-Tab Navigation Bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t-2 border-[#E5A93C] bg-[#4A0C18] shadow-lg lg:hidden dark:bg-[#1D1014]">
        {mainTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMainTab(tab.id)}
            className={`flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-extrabold ${
              mainTab === tab.id
                ? 'bg-[#E5A93C] text-[#4A0C18]'
                : 'text-[#F7E3B5]/85'
            }`}
          >
            {tab.icon}
            <span className="truncate max-w-full px-1">{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/60 lg:hidden">
          <div className="flex h-full w-72 flex-col justify-between border-e-2 border-[#E5A93C] bg-[#4A0C18] p-5 text-[#F7E3B5] dark:bg-[#1D1014]">
            <div>
              <div className="flex items-center justify-between border-b border-[#E5A93C]/40 pb-3">
                <div className="flex items-center gap-2">
                  <img
                    src="./logo.png"
                    alt="Mizan Soft"
                    className="h-7 w-7 rounded-full border border-[#E5A93C] bg-white object-cover"
                  />
                  <span className="font-extrabold text-[#F7E3B5]">
                    {displayBrandName}
                  </span>
                </div>
                <button type="button" onClick={() => setMobileMenuOpen(false)}>
                  <X className="h-5 w-5 text-[#F7E3B5]" />
                </button>
              </div>
              <div className="mt-4 space-y-1">
                {accountingSubTabs.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setMainTab('accounting');
                      setAccountingSub(sub.id);
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#F7E3B5]/90 hover:bg-white/10"
                  >
                    {sub.icon}
                    {sub.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setBackupModalMode('restore');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#F7E3B5]/90 hover:bg-white/10"
                >
                  <HardDrive className="h-4 w-4 text-[#E5A93C]" />
                  {t(lang, 'backupRestoreCenter')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowAboutModal(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#F7E3B5]/90 hover:bg-white/10"
                >
                  <Info className="h-4 w-4 text-[#E5A93C]" />
                  {t(lang, 'aboutAppBtn')}
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#E5A93C]/40 pt-4">
              <PWAInstallButton lang={lang} />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleSwitchAccount();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5A93C] py-2 text-xs font-bold text-[#F7E3B5]"
              >
                <UserCheck className="h-4 w-4 text-[#E5A93C]" />
                {t(lang, 'switchAccountBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleSafeExitRequest();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5A93C] py-2.5 text-xs font-extrabold text-[#4A0C18]"
              >
                <LogOut className="h-4 w-4" />
                {t(lang, 'safeExit')}
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* 5-Second Auto-Dismissing Trial & Early-Bird VIP Popup after Login */}
      {showGracePopup && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-lg rounded-3xl border-2 border-[#E5A93C] bg-gradient-to-br from-[#5C1120] via-[#6B1325] to-[#2B060D] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5A93C]/35 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5A93C] text-[#4A0C18]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#F7E3B5]">
                    {lang === 'ar'
                      ? 'تنويه هام لمستخدمي ميزان سوفت'
                      : 'Important Notice for Mizan Soft Users'}
                  </h3>
                  <span className="text-[11px] font-semibold text-[#F7E3B5]/80">
                    {lang === 'ar'
                      ? `تُغلق هذه الرسالة تلقائياً خلال ${gracePopupSeconds} ثوانٍ`
                      : `Auto-closing in ${gracePopupSeconds}s`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGracePopup(false)}
                className="rounded-lg bg-white/10 p-1.5 text-[#F7E3B5] hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-white/95">
              <p className="font-bold text-sm text-[#F7E3B5]">
                {lang === 'ar'
                  ? licenseState.graceBannerMessageAr ||
                    'تطبيق ميزان سوفت متاح للتجربة المجانية لمدة شهر واحد فقط من بدء الاستخدام (بغض النظر عن عدد الفواتير)، وبعد انتهاء الشهر يتم الانتقال إلى نظام الاشتراكات المدفوعة مع ربط ومزامنة الأجهزة والفروع.'
                  : licenseState.graceBannerMessageEn}
              </p>

              <div className="font-tabular flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5A93C]/35 bg-black/25 px-3.5 py-2 text-xs font-bold text-[#F7E3B5]">
                <span>
                  {lang === 'ar'
                    ? `مدة التجربة المجانية: شهر واحد (30 يوماً) — المتبقي: ${remainingTrialDays} يوم`
                    : `Free trial: 1 month (30 days) — ${remainingTrialDays} day(s) left`}
                </span>
                <span className="text-[#E5A93C]">
                  {lang === 'ar' ? 'بدون حد لعدد الفواتير' : 'No invoice limit during trial'}
                </span>
              </div>

              <div className="rounded-2xl border border-[#E5A93C]/40 bg-black/25 p-3.5">
                <div className="font-extrabold text-[#E5A93C]">
                  {lang === 'ar'
                    ? '🎁 ميزة خاصة للمستخدمين الأوائل:'
                    : '🎁 Special Early-Bird Benefit:'}
                </div>
                <p className="mt-1 text-white/90">
                  {lang === 'ar'
                    ? licenseState.earlyBirdOfferTextAr ||
                      'سيحصل جميع المستخدمين الأوائل والعملاء الذين ينضمون خلال الفترة المجانية على خصم خاص على رسوم الاشتراك مستقبلاً تقديراً لثقتكم ودعمكم لنا منذ البداية.'
                    : licenseState.earlyBirdOfferTextEn}
                </p>
              </div>

              {remainingGraceDays !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5A93C] px-3 py-1 text-xs font-extrabold text-[#4A0C18]">
                  <Clock className="h-3.5 w-3.5" />
                  {remainingGraceDays > 0
                    ? lang === 'ar'
                      ? `متبقي ${remainingGraceDays} يوم على انتهاء الفترة المجانية`
                      : `${remainingGraceDays} day(s) remaining`
                    : lang === 'ar'
                    ? 'الفترة المجانية شارفت على الانتهاء'
                    : 'Free period ending soon'}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5A93C]/35 pt-3.5">
              <button
                type="button"
                onClick={() => {
                  const cleanPhone = (licenseState.developerWhatsapp || '967774401339').replace(
                    /[^0-9]/g,
                    ''
                  );
                  const msg = encodeURIComponent(
                    lang === 'ar'
                      ? `مرحباً، أرغب بالاستفادة من باقات العملاء الأوائل المميزين لتطبيق ميزان سوفت (Device ID: ${deviceId})`
                      : `Hello, I would like to claim an Early-Bird VIP package for Mizan Soft (Device ID: ${deviceId})`
                  );
                  openExternalSystemUrl(`https://wa.me/${cleanPhone}?text=${msg}`);
                }}
                className="rounded-xl bg-[#E5A93C] px-4 py-2 text-xs font-extrabold text-[#4A0C18] hover:bg-[#F7E3B5]"
              >
                {lang === 'ar' ? 'احجز باقة العملاء الأوائل (واتساب)' : 'Claim Early-Bird VIP'}
              </button>
              <button
                type="button"
                onClick={() => setShowGracePopup(false)}
                className="rounded-xl border border-white/30 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
              >
                {lang === 'ar' ? `متابعة (${gracePopupSeconds})` : `Continue (${gracePopupSeconds})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4-Destination Backup & Restore Modal */}
      <BackupAndRestoreModal
        open={backupModalMode !== null}
        mode={backupModalMode || 'restore'}
        lang={lang}
        state={state}
        onClose={() => setBackupModalMode(null)}
        onRestoreState={(parsed) => {
          const restored = recalculateAllBalances({
            ...parsed,
            accountId: state.accountId,
          });
          setState(restored);
          void saveDatabaseState(restored);
        }}
        onConfirmFinalExit={() => void executeFinalExit()}
      />

      {/* About App & Secret Developer Control Panel Modal */}
      <AboutAndDeveloperModal
        open={showAboutModal}
        onClose={() => setShowAboutModal(false)}
        lang={lang}
        currentDeviceId={deviceId}
        licenseState={licenseState}
        onUpdateLicenseState={handleUpdateLicenseState}
      />

      {/* Paid Mode Activation Gate (shown if paidModeEnabled is ON or 1-month trial expired without valid key) */}
      {requiresLicenseActivation && (
        <LicenseActivationGateModal
          lang={lang}
          deviceId={deviceId}
          developerWhatsapp={licenseState.developerWhatsapp}
          onActivated={(key: string, tier: LicenseTier, expiresAt: string | null) => {
            handleUpdateLicenseState({
              ...licenseState,
              activeLicenseKey: key,
              activeLicenseTier: tier,
              licenseExpiresAt: expiresAt,
            });
          }}
        />
      )}
    </div>
  );
}
