import {
  AuthSession,
  Branch,
  CurrencyBalances,
  CurrencyCode,
  CurrencyRatesMap,
  GlobalLicenseState,
  LicenseTier,
  LocalUserAccount,
  MizanDatabaseState,
  VaultChannel,
} from '../types/accounting';

const DB_NAME = 'MizanSoftDB';
const STORE_NAME = 'state_store';
const LS_PREFIX = 'mizan_soft_state_v2_';
const ACCOUNTS_KEY = 'mizan_soft_local_accounts_v1';
const SESSION_KEY = 'mizan_soft_active_session_v1';
const LICENSE_KEY = 'mizan_soft_license_state_v1';

export const ALL_CURRENCIES: CurrencyCode[] = ['YER', 'SAR', 'USD', 'OMR', 'AED'];

export const zeroBalances = (): CurrencyBalances => ({
  YER: 0,
  SAR: 0,
  USD: 0,
  OMR: 0,
  AED: 0,
});

export const defaultCurrencyRates = (): CurrencyRatesMap => ({
  YER: { buyRate: 1, sellRate: 1 },
  SAR: { buyRate: 1, sellRate: 1 },
  USD: { buyRate: 1, sellRate: 1 },
  OMR: { buyRate: 1, sellRate: 1 },
  AED: { buyRate: 1, sellRate: 1 },
});

export function createDefaultBranches(): Branch[] {
  const now = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'branch-main',
      name: 'الفرع الرئيسي',
      location: '',
      phone: '',
      isMain: true,
      isActive: true,
      createdAt: now,
    },
  ];
}

export function createDefaultVaults(): VaultChannel[] {
  return [
    {
      id: 'vault-main',
      nameAr: 'الصندوق الرئيسي',
      nameEn: 'Main Cash Vault',
      type: 'main_vault',
      branchId: 'branch-main',
      isDefault: true,
      openingBalances: zeroBalances(),
      balances: zeroBalances(),
    },
    {
      id: 'bank-kuraimi',
      nameAr: 'بنك الكريمي',
      nameEn: 'Al-Kuraimi Bank',
      type: 'bank',
      branchId: 'branch-main',
      openingBalances: zeroBalances(),
      balances: zeroBalances(),
    },
    {
      id: 'ex-omqi',
      nameAr: 'شركة العمقي للصرافة',
      nameEn: 'Al-Omqi Exchange',
      type: 'exchange',
      branchId: 'branch-main',
      openingBalances: zeroBalances(),
      balances: zeroBalances(),
    },
    {
      id: 'ex-bindoal',
      nameAr: 'شركة بن دول للصرافة',
      nameEn: 'Bin Dowal Exchange',
      type: 'exchange',
      branchId: 'branch-main',
      openingBalances: zeroBalances(),
      balances: zeroBalances(),
    },
    {
      id: 'ex-amjad',
      nameAr: 'شركة أمجاد للصرافة',
      nameEn: 'Amjad Exchange',
      type: 'exchange',
      branchId: 'branch-main',
      openingBalances: zeroBalances(),
      balances: zeroBalances(),
    },
  ];
}

export function createCleanInitialState(accountId = 'default'): MizanDatabaseState {
  const nowIso = new Date().toISOString();
  const defaultBranches = createDefaultBranches();
  return {
    version: 2,
    accountId,
    settings: {
      language: 'ar',
      theme: 'light',
      userName: 'Admin',
      username: 'admin',
      userRole: 'Admin',
      adminPassword: '1234',
      defaultCurrency: 'YER',
      activeBranchId: defaultBranches[0]?.id || 'branch-main',
      currencyRates: defaultCurrencyRates(),
      autoBackupPromptOnOpenClose: true,
      debtSchedule: {
        enabled: false,
        dayOfWeek: 4, // Thursday
        timeHHMM: '10:00',
        targetMode: 'all',
        selectedPartyIds: [],
        lastTriggeredDate: null,
      },
      lastSavedAt: null,
    },
    businessIdentity: {
      businessName: '',
      descriptionAddressPhone: '',
      invoiceFooter: '',
      logoDataUrl: null,
      stampDataUrl: null,
      stampMode: 'designer',
      stampShape: 'circle',
      stampTextTop: '',
      stampTextBottom: '',
      stampColor: '#1e3a8a',
      signatureDataUrl: null,
      showLogo: true,
      showStamp: true,
      showSignature: true,
    },
    branches: defaultBranches,
    openingMainVaults: zeroBalances(),
    vaults: createDefaultVaults(),
    parties: [],
    inventory: [],
    stockTransfers: [],
    stocktakes: [],
    damageVouchers: [],
    vouchers: [],
    remittances: [],
    invoices: [],
    maintenanceTickets: [],
    trialStartedAt: nowIso,
    lastSyncedAt: null,
  };
}

function normalizeBalances(b?: Partial<CurrencyBalances>): CurrencyBalances {
  return {
    YER: Number.isFinite(b?.YER) ? (b!.YER as number) : 0,
    SAR: Number.isFinite(b?.SAR) ? (b!.SAR as number) : 0,
    USD: Number.isFinite(b?.USD) ? (b!.USD as number) : 0,
    OMR: Number.isFinite(b?.OMR) ? (b!.OMR as number) : 0,
    AED: Number.isFinite(b?.AED) ? (b!.AED as number) : 0,
  };
}

export function recalculateAllBalances(state: MizanDatabaseState): MizanDatabaseState {
  const vaultMap = new Map<string, VaultChannel>();
  for (const v of state.vaults) {
    const ob =
      v.id === 'vault-main'
        ? normalizeBalances(state.openingMainVaults)
        : normalizeBalances(v.openingBalances);

    vaultMap.set(v.id, {
      ...v,
      openingBalances: ob,
      balances: { ...ob },
    });
  }

  const partyBalancesMap = new Map<string, CurrencyBalances>();
  for (const p of state.parties) {
    partyBalancesMap.set(p.id, zeroBalances());
  }

  const addToVault = (vaultId: string, currency: CurrencyCode, delta: number) => {
    if (!vaultId || vaultId === 'none') return;
    const vault = vaultMap.get(vaultId);
    if (!vault) return;
    vault.balances[currency] = Number(((vault.balances[currency] || 0) + delta).toFixed(4));
  };

  const addToParty = (partyId: string, currency: CurrencyCode, delta: number) => {
    if (!partyId || partyId === 'none') return;
    const pb = partyBalancesMap.get(partyId);
    if (!pb) return;
    pb[currency] = Number(((pb[currency] || 0) + delta).toFixed(4));
  };

  for (const vch of state.vouchers) {
    if (vch.type === 'receipt') {
      addToVault(vch.vaultId, vch.currency, vch.amount);
      addToParty(vch.partyId, vch.currency, -vch.amount);
    } else if (vch.type === 'payment') {
      addToVault(vch.vaultId, vch.currency, -vch.amount);
      const settleCurr = vch.targetCurrency || vch.currency;
      const settleAmt =
        vch.targetCurrency &&
        vch.targetCurrency !== vch.currency &&
        Number.isFinite(vch.targetAmount)
          ? (vch.targetAmount as number)
          : vch.amount;
      addToParty(vch.partyId, settleCurr, settleAmt);
    } else if (vch.type === 'journal') {
      addToVault(vch.vaultId, vch.currency, -vch.amount);
      addToParty(vch.partyId, vch.currency, -vch.amount);
      const tCurr = vch.targetCurrency || vch.currency;
      const tAmt = Number.isFinite(vch.targetAmount) ? (vch.targetAmount as number) : vch.amount;
      if (vch.targetVaultId) addToVault(vch.targetVaultId, tCurr, tAmt);
      if (vch.targetPartyId) addToParty(vch.targetPartyId, tCurr, tAmt);
    }
  }

  for (const dv of state.damageVouchers || []) {
    addToParty(dv.damageAccountId, dv.currency, dv.totalCost);
  }

  for (const rem of state.remittances) {
    if (rem.direction === 'incoming') {
      addToVault(rem.vaultId, rem.currency, rem.amount - rem.commission);
      addToParty(rem.partyId, rem.currency, -rem.amount);
    } else {
      addToVault(rem.vaultId, rem.currency, -(rem.amount + rem.commission));
      addToParty(rem.partyId, rem.currency, rem.amount);
    }
  }

  for (const inv of state.invoices) {
    if (inv.kind === 'quotation' || inv.kind === 'order') continue;

    if (inv.kind === 'sale') {
      if (inv.paymentMethod === 'cash') {
        const cashIn = inv.paidAmount > 0 ? inv.paidAmount : inv.grandTotal;
        addToVault(inv.vaultId, inv.currency, cashIn);
        const unpaid = inv.grandTotal - cashIn;
        if (unpaid !== 0) addToParty(inv.partyId, inv.currency, unpaid);
      } else {
        if (inv.paidAmount > 0) addToVault(inv.vaultId, inv.currency, inv.paidAmount);
        addToParty(inv.partyId, inv.currency, inv.grandTotal - inv.paidAmount);
      }
    } else if (inv.kind === 'purchase') {
      if (inv.paymentMethod === 'cash') {
        const cashOut = inv.paidAmount > 0 ? inv.paidAmount : inv.grandTotal;
        addToVault(inv.vaultId, inv.currency, -cashOut);
        const unpaid = inv.grandTotal - cashOut;
        if (unpaid !== 0) addToParty(inv.partyId, inv.currency, -unpaid);
      } else {
        if (inv.paidAmount > 0) addToVault(inv.vaultId, inv.currency, -inv.paidAmount);
        addToParty(inv.partyId, inv.currency, -(inv.grandTotal - inv.paidAmount));
      }
    } else if (inv.kind === 'sale_return') {
      if (inv.paymentMethod === 'cash') addToVault(inv.vaultId, inv.currency, -inv.grandTotal);
      else addToParty(inv.partyId, inv.currency, -inv.grandTotal);
    } else if (inv.kind === 'purchase_return') {
      if (inv.paymentMethod === 'cash') addToVault(inv.vaultId, inv.currency, inv.grandTotal);
      else addToParty(inv.partyId, inv.currency, inv.grandTotal);
    }
  }

  for (const tk of state.maintenanceTickets) {
    if (tk.paidAmount > 0) addToVault(tk.vaultId, tk.currency, tk.paidAmount);
    const rem = tk.agreedAmount - tk.paidAmount;
    if (rem > 0 && tk.status !== 'rejected') addToParty(tk.customerId, tk.currency, rem);
  }

  const branches =
    state.branches && state.branches.length > 0 ? state.branches : createDefaultBranches();
  const mainBranchId = branches[0]?.id || 'branch-main';

  const normalizedInventory = (state.inventory || []).map((it) => {
    const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
    if (Object.keys(branchStocks).length === 0) {
      branchStocks[mainBranchId] = it.quantity || 0;
    }
    const totalQty =
      it.kind === 'stock'
        ? Object.values(branchStocks).reduce((sum, q) => sum + (Number(q) || 0), 0)
        : it.quantity || 0;
    return {
      ...it,
      quantity: it.kind === 'stock' ? totalQty : it.quantity || 0,
      branchStocks,
    };
  });

  return {
    ...state,
    branches,
    openingMainVaults: normalizeBalances(state.openingMainVaults),
    vaults: Array.from(vaultMap.values()),
    parties: state.parties.map((p) => ({
      ...p,
      balances: partyBalancesMap.get(p.id) || zeroBalances(),
    })),
    inventory: normalizedInventory,
    stockTransfers: state.stockTransfers || [],
  };
}

export function getTotalBalancesAcrossVaults(state: MizanDatabaseState): {
  current: CurrencyBalances;
  opening: CurrencyBalances;
} {
  const current = zeroBalances();
  const opening = zeroBalances();
  for (const v of state.vaults) {
    for (const code of ALL_CURRENCIES) {
      current[code] += v.balances[code] || 0;
      opening[code] += v.openingBalances[code] || 0;
    }
  }
  return { current, opening };
}

function openIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function mergeWithDefaults(
  partial: Partial<MizanDatabaseState>,
  accountId: string
): MizanDatabaseState {
  const base = createCleanInitialState(accountId);
  const branches =
    partial.branches && partial.branches.length > 0 ? partial.branches : base.branches;
  const mainBranchId = branches[0]?.id || 'branch-main';

  return {
    ...base,
    ...partial,
    accountId,
    trialStartedAt: partial.trialStartedAt || base.trialStartedAt,
    branches,
    settings: {
      ...base.settings,
      ...(partial.settings || {}),
      activeBranchId: partial.settings?.activeBranchId || mainBranchId,
      currencyRates: {
        ...base.settings.currencyRates,
        ...(partial.settings?.currencyRates || {}),
      },
      debtSchedule: {
        ...base.settings.debtSchedule,
        ...(partial.settings?.debtSchedule || {}),
      },
    },
    businessIdentity: { ...base.businessIdentity, ...(partial.businessIdentity || {}) },
    openingMainVaults: normalizeBalances(partial.openingMainVaults),
    vaults: partial.vaults && partial.vaults.length > 0 ? partial.vaults : base.vaults,
    parties: partial.parties || [],
    inventory: (partial.inventory || []).map((it) => {
      const branchStocks: Record<string, number> = { ...(it.branchStocks || {}) };
      if (Object.keys(branchStocks).length === 0) {
        branchStocks[mainBranchId] = it.quantity || 0;
      }
      return {
        ...it,
        branchStocks,
        retailPrice: it.retailPrice ?? it.salePrice,
        wholesalePrice: it.wholesalePrice ?? it.salePrice,
        bulkWholesalePrice: it.bulkWholesalePrice ?? it.salePrice,
        vipPrice: it.vipPrice ?? it.salePrice,
      };
    }),
    stockTransfers: partial.stockTransfers || [],
    stocktakes: partial.stocktakes || [],
    damageVouchers: partial.damageVouchers || [],
    vouchers: partial.vouchers || [],
    remittances: partial.remittances || [],
    invoices: partial.invoices || [],
    maintenanceTickets: partial.maintenanceTickets || [],
  };
}

export async function loadDatabaseState(accountId = 'default'): Promise<MizanDatabaseState> {
  const stateKey = `primary_state_${accountId}`;
  const lsKey = `${LS_PREFIX}${accountId}`;

  try {
    const db = await openIndexedDB();
    const idbResult = await new Promise<MizanDatabaseState | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(stateKey);
      getReq.onsuccess = () => resolve((getReq.result as MizanDatabaseState) || null);
      getReq.onerror = () => resolve(null);
    });
    if (idbResult && typeof idbResult === 'object') {
      return recalculateAllBalances(mergeWithDefaults(idbResult, accountId));
    }
  } catch {
    // Fallback
  }

  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      return recalculateAllBalances(mergeWithDefaults(JSON.parse(raw), accountId));
    }
    if (accountId === 'default') {
      const legacy = localStorage.getItem('mizan_soft_state_v1');
      if (legacy) {
        return recalculateAllBalances(mergeWithDefaults(JSON.parse(legacy), accountId));
      }
    }
  } catch {
    // Clean state
  }

  return createCleanInitialState(accountId);
}

export async function saveDatabaseState(state: MizanDatabaseState): Promise<MizanDatabaseState> {
  const accountId = state.accountId || 'default';
  const stateKey = `primary_state_${accountId}`;
  const lsKey = `${LS_PREFIX}${accountId}`;

  const stamped: MizanDatabaseState = {
    ...state,
    accountId,
    settings: {
      ...state.settings,
      lastSavedAt: new Date().toISOString(),
    },
  };

  try {
    localStorage.setItem(lsKey, JSON.stringify(stamped));
  } catch {
    // Quota fallback
  }

  try {
    const db = await openIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(stamped, stateKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // localStorage already persisted
  }

  return stamped;
}

export function createDemoPreviewData(current: MizanDatabaseState): MizanDatabaseState {
  const today = new Date().toISOString().slice(0, 10);
  const mainBranchId = current.branches?.[0]?.id || 'branch-main';
  const demo: MizanDatabaseState = {
    ...current,
    openingMainVaults: { YER: 250000, SAR: 4500, USD: 1200, OMR: 150, AED: 800 },
    parties: [
      {
        id: 'party-demo-1',
        name: 'عادل محمد الصلاحي',
        phone: '967771234567',
        category: 'customer',
        notes: 'عميل دائم',
        balances: zeroBalances(),
        createdAt: today,
      },
      {
        id: 'party-demo-2',
        name: 'مؤسسة الفجر لقطع الغيار',
        phone: '967733987654',
        category: 'supplier',
        notes: 'مورد شاشات وبطاريات',
        balances: zeroBalances(),
        createdAt: today,
      },
    ],
    inventory: [
      {
        id: 'item-demo-1',
        sku: 'SCR-IP14P',
        barcode: '62810001001',
        name: 'شاشة iPhone 14 Pro OLED أصلية',
        category: 'شاشات',
        kind: 'stock',
        quantity: 6,
        branchStocks: { [mainBranchId]: 6 },
        minStock: 3,
        costPrice: 380,
        salePrice: 460,
        currency: 'SAR',
        updatedAt: today,
      },
      {
        id: 'item-demo-2',
        sku: 'BAT-S23U',
        barcode: '62810001002',
        name: 'بطارية Samsung S23 Ultra أصلية',
        category: 'بطاريات',
        kind: 'stock',
        quantity: 2,
        branchStocks: { [mainBranchId]: 2 },
        minStock: 5,
        costPrice: 75,
        salePrice: 115,
        currency: 'SAR',
        updatedAt: today,
      },
    ],
    invoices: [
      {
        id: 'inv-demo-1',
        invoiceNo: 'SAL-1001',
        branchId: mainBranchId,
        kind: 'sale',
        paymentMethod: 'credit',
        date: today,
        vaultId: 'none',
        partyId: 'party-demo-1',
        partyName: 'عادل محمد الصلاحي',
        currency: 'SAR',
        lines: [
          {
            itemId: 'item-demo-1',
            sku: 'SCR-IP14P',
            itemName: 'شاشة iPhone 14 Pro OLED أصلية',
            kind: 'stock',
            quantity: 1,
            unitPrice: 460,
            costPrice: 380,
            discount: 0,
            lineTotal: 460,
          },
        ],
        subtotal: 460,
        discountTotal: 0,
        grandTotal: 460,
        paidAmount: 100,
        notes: 'فاتورة آجل للمعاينة',
        createdAt: today,
      },
    ],
  };
  return recalculateAllBalances(demo);
}

// Local User Accounts (Admin / Staff)
export function loadLocalAccounts(): LocalUserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as LocalUserAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAccount(account: LocalUserAccount): LocalUserAccount[] {
  const existing = loadLocalAccounts();
  const filtered = existing.filter(
    (a) =>
      a.id !== account.id &&
      a.username.toLowerCase() !== account.username.toLowerCase()
  );
  const next = [account, ...filtered];
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  return next;
}

export function updateLocalAccount(
  id: string,
  updates: Partial<LocalUserAccount>
): LocalUserAccount[] {
  const existing = loadLocalAccounts();
  const next = existing.map((a) => (a.id === id ? { ...a, ...updates } : a));
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  return next;
}

export function deleteLocalAccount(id: string): LocalUserAccount[] {
  const existing = loadLocalAccounts();
  const next = existing.filter((a) => a.id !== id);
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  return next;
}

export function loadSavedSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

// Global License & Activation Cryptographic Key Utilities
export function loadGlobalLicenseState(): GlobalLicenseState {
  const defaults: GlobalLicenseState = {
    paidModeEnabled: false,
    developerWhatsapp: '967774401339',
    activeLicenseKey: null,
    activeLicenseTier: null,
    licenseExpiresAt: null,
    linkedCompanionAllowed: true,
    graceNoticeEnabled: true,
    graceDeadlineDate: null,
    graceBannerMessageAr:
      'تنويه هام: تطبيق ميزان سوفت متاح مجاناً خلال الفترة الحالية لتجربة النظام (شهر من التسجيل أو 100 فاتورة)، وبعد انتهائها سيتم الانتقال إلى نظام الاشتراكات المدفوعة (3، 6، 9، 12 شهراً) مع ربط ومزامنة الأجهزة والفروع.',
    graceBannerMessageEn:
      'Important Notice: Mizan Soft is available free during the trial period (1 month from registration or 100 invoices), followed by subscription plans (3, 6, 9, 12 months) with device & branch sync.',
    earlyBirdOfferTextAr:
      '🎁 ميزة خاصة للمستخدمين الأوائل: خصم خاص على رسوم الاشتراك مستقبلاً لمن ينضم خلال الفترة المجانية.',
    earlyBirdOfferTextEn:
      '🎁 Special Early-Bird Benefit: Exclusive discount on future subscription fees for early adopters.',
  };
  try {
    const raw = localStorage.getItem(LICENSE_KEY);
    if (raw) {
      return { ...defaults, ...(JSON.parse(raw) as GlobalLicenseState) };
    }
  } catch {
    // ignore
  }
  return defaults;
}

export function saveGlobalLicenseState(next: GlobalLicenseState): void {
  localStorage.setItem(LICENSE_KEY, JSON.stringify(next));
}

function hashDeviceSignature(deviceId: string, tierCode: string): string {
  const secret = 'MIZAN_SOFT_KEY_SALT_2026';
  const input = `${deviceId.trim().toUpperCase()}::${tierCode}::${secret}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x1a2b3c4d;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  const p2 = (h2 >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `${p1}-${p2}`;
}

export function generateActivationKeyForDevice(
  deviceId: string,
  tier: LicenseTier
): string {
  const codeMap: Record<LicenseTier, string> = {
    trial: 'TR7',
    '3m': 'M03',
    '6m': 'M06',
    '9m': 'M09',
    '12m': 'M12',
    monthly: 'M30',
    yearly: 'Y36',
    lifetime: 'LFT',
  };
  const tierCode = codeMap[tier] || 'M03';
  const sig = hashDeviceSignature(deviceId, tierCode);
  return `MZN-${tierCode}-${sig}`;
}

export function verifyActivationKeyForDevice(
  deviceId: string,
  key: string
): { valid: boolean; tier: LicenseTier | null; expiresAt: string | null } {
  const clean = key.trim().toUpperCase();
  const tiers: { tier: LicenseTier; code: string; days: number | null }[] = [
    { tier: 'trial', code: 'TR7', days: 7 },
    { tier: '3m', code: 'M03', days: 90 },
    { tier: '6m', code: 'M06', days: 180 },
    { tier: '9m', code: 'M09', days: 270 },
    { tier: '12m', code: 'M12', days: 365 },
    { tier: 'monthly', code: 'M30', days: 30 },
    { tier: 'yearly', code: 'Y36', days: 365 },
    { tier: 'lifetime', code: 'LFT', days: null },
  ];
  for (const item of tiers) {
    const expected = `MZN-${item.code}-${hashDeviceSignature(deviceId, item.code)}`;
    if (clean === expected) {
      const expiresAt = item.days
        ? new Date(Date.now() + item.days * 86400000).toISOString()
        : null;
      return { valid: true, tier: item.tier, expiresAt };
    }
  }
  return { valid: false, tier: null, expiresAt: null };
}
