import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  ClipboardCheck,
  Download,
  Edit3,
  FileBarChart2,
  FileText,
  HandCoins,
  PackageX,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import {
  AccountingSubTab,
  CurrencyCode,
  InventorySubTab,
  Language,
  MainTab,
  MizanDatabaseState,
  PartyCategory,
} from '../types/accounting';
import { CURRENCY_META, t } from '../i18n/translations';
import { ALL_CURRENCIES, getTotalBalancesAcrossVaults } from '../db/storage';
import { formatAmount, getCurrencyLabel } from '../utils/formatters';

interface HomeDashboardProps {
  state: MizanDatabaseState;
  lang: Language;
  isOnline: boolean;
  onEditOpeningBalance: (currency: CurrencyCode, newAmount: number) => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenAccountingSub: (sub: AccountingSubTab, partyCat?: PartyCategory) => void;
  onOpenInventorySub?: (sub: InventorySubTab) => void;
  onOpenDownloads?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  state,
  lang,
  isOnline,
  onEditOpeningBalance,
  onNavigateTab,
  onOpenAccountingSub,
  onOpenInventorySub,
  onOpenDownloads,
}) => {
  const [editingCurrency, setEditingCurrency] = useState<CurrencyCode | null>(null);
  const [inputValue, setInputValue] = useState<string>('0');

  const { current, opening } = getTotalBalancesAcrossVaults(state);

  const shopDisplayName =
    state.businessIdentity.businessName.trim() ||
    (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft');

  const devicesInRepair = state.maintenanceTickets.filter(
    (tk) => tk.status === 'inspecting' || tk.status === 'in_repair'
  ).length;

  const lowStockCount = state.inventory.filter(
    (item) => item.kind === 'stock' && item.quantity <= item.minStock
  ).length;

  const openEditor = (currency: CurrencyCode) => {
    setEditingCurrency(currency);
    // Use exact stored main vault opening balance (preserving 0!)
    setInputValue(String(state.openingMainVaults[currency]));
  };

  const handleSaveOpening = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCurrency) return;
    const trimmed = inputValue.trim();
    const parsed = trimmed === '' ? 0 : Number(trimmed);
    const safeVal = Number.isFinite(parsed) ? parsed : 0;
    onEditOpeningBalance(editingCurrency, safeVal);
    setEditingCurrency(null);
  };

  const currencies: CurrencyCode[] = ALL_CURRENCIES;
  const isAdmin = state.settings.userRole === 'Admin';

  const quickCategories: {
    key: PartyCategory;
    label: string;
    icon: React.ReactNode;
    count: number;
  }[] = [
    {
      key: 'customer',
      label: t(lang, 'catCustomer'),
      icon: <Users className="h-5 w-5" />,
      count: state.parties.filter((p) => p.category === 'customer').length,
    },
    {
      key: 'supplier',
      label: t(lang, 'catSupplier'),
      icon: <Building2 className="h-5 w-5" />,
      count: state.parties.filter((p) => p.category === 'supplier').length,
    },
    {
      key: 'employee',
      label: t(lang, 'catEmployee'),
      icon: <Users className="h-5 w-5" />,
      count: state.parties.filter((p) => p.category === 'employee').length,
    },
    {
      key: 'debt',
      label: t(lang, 'catDebt'),
      icon: <HandCoins className="h-5 w-5" />,
      count: state.parties.filter((p) => p.category === 'debt').length,
    },
    {
      key: 'expense',
      label: t(lang, 'catExpense'),
      icon: <Receipt className="h-5 w-5" />,
      count: state.parties.filter((p) => p.category === 'expense').length,
    },
    {
      key: 'other',
      label: t(lang, 'catOther'),
      icon: <Wallet className="h-5 w-5" />,
      count: state.parties.filter((p) => p.category === 'other').length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Welcome Card */}
      <section className="rounded-2xl border-2 border-[#C88A2E] bg-gradient-to-br from-[#5C1120] via-[#6B1325] to-[#4A0C18] p-6 text-white shadow-md">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4">
            {state.businessIdentity.showLogo && state.businessIdentity.logoDataUrl && (
              <img
                src={state.businessIdentity.logoDataUrl}
                alt={shopDisplayName}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl border-2 border-[#E5A93C] bg-white object-contain p-1 shrink-0"
              />
            )}
            <div>
              <h1 className="text-2xl font-bold text-[#F7E3B5]" style={{ textWrap: 'balance' }}>
                {shopDisplayName}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-white/90">
                <span className="font-semibold">{state.settings.userName}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {state.settings.userRole === 'Admin'
                    ? t(lang, 'adminRole')
                    : t(lang, 'staffRole')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#F7E3B5]">
                  {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                  {isOnline ? t(lang, 'onlineMode') : t(lang, 'offlineMode')}
                </span>
              </div>
            </div>
          </div>

          {/* 2 Real Live Counters: Maintenance & Low Stock */}
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => onNavigateTab('maintenance')}
              className="flex items-center gap-3 rounded-xl border border-[#E5A93C]/60 bg-[#3B0913]/80 px-4 py-3 text-start hover:bg-[#3B0913] transition-colors"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E5A93C] text-[#4A0C18] shrink-0">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <div className="font-tabular text-xl font-bold text-white">{devicesInRepair}</div>
                <div className="text-[11px] font-semibold text-[#F7E3B5]">{t(lang, 'inMaintenanceCount')}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="flex items-center gap-3 rounded-xl border border-[#E5A93C]/60 bg-[#3B0913]/80 px-4 py-3 text-start hover:bg-[#3B0913] transition-colors"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E5A93C] text-[#4A0C18] shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <div className="font-tabular text-xl font-bold text-white">{lowStockCount}</div>
                <div className="text-[11px] font-semibold text-[#F7E3B5]">{t(lang, 'lowStockAlerts')}</div>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Five Independent Currency Vault Cards (YER, SAR, USD, OMR, AED) — Warm Royal Gold */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {currencies.map((code) => {
          const meta = CURRENCY_META[code];
          const currBal = current[code] || 0;
          const openBal = opening[code] || 0;
          return (
            <div
              key={code}
              className="flex flex-col justify-between rounded-2xl border-2 border-[#C88A2E] bg-gradient-to-b from-[#FFF9EB] to-[#F5E3BE] p-4 shadow-md dark:from-[#1D1014] dark:to-[#1D1014]"
            >
              <div className="flex items-center justify-between border-b border-[#C88A2E]/40 pb-2.5">
                <div>
                  <h2 className="text-sm font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                    {lang === 'ar' ? meta.nameAr : meta.nameEn}
                  </h2>
                  <div className="text-[11px] font-bold text-[#7A4B12] dark:text-neutral-400">
                    {code} · {getCurrencyLabel(code, lang)}
                  </div>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5C1120] text-xs font-extrabold text-[#F7E3B5] shadow-xs">
                  {getCurrencyLabel(code, lang)}
                </div>
              </div>

              <div className="my-3.5">
                <div className="text-[11px] font-bold text-[#6E4715] dark:text-neutral-400">
                  {t(lang, 'currentBalance')}
                </div>
                <div className="font-tabular mt-1 text-xl font-black text-[#4A0C18] dark:text-white">
                  {formatAmount(currBal)}{' '}
                  <span className="text-xs font-extrabold text-[#9A6318] dark:text-[#C88A2E]">
                    {getCurrencyLabel(code, lang)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#C88A2E]/40 pt-2.5 text-[11px]">
                <div>
                  <span className="font-semibold text-[#6E4715] dark:text-neutral-400">
                    {t(lang, 'openingBalance')}:{' '}
                  </span>
                  <span className="font-tabular font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                    {formatAmount(openBal)}
                  </span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditor(code)}
                    className="flex items-center gap-1 rounded-lg border border-[#C88A2E] bg-[#5C1120] px-2.5 py-1 text-[11px] font-bold text-[#F7E3B5] hover:bg-[#7A1629] transition-colors dark:bg-[#140B0E]"
                  >
                    <Edit3 className="h-3 w-3" />
                    {t(lang, 'edit')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Six Quick Category Cards — Warm Gold Cards */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-[#F7E3B5]">
          {t(lang, 'quickCategoriesTitle')}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {quickCategories.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => onOpenAccountingSub('parties', cat.key)}
              className="flex flex-col items-start justify-between rounded-2xl border-2 border-[#C88A2E] bg-gradient-to-b from-[#FFF9EB] to-[#F5E3BE] p-4 text-start shadow-sm hover:from-[#F7E3B5] hover:to-[#ECCB8E] transition-colors dark:from-[#1D1014] dark:to-[#1D1014] dark:hover:border-[#E5A93C]"
            >
              <div className="flex w-full items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5C1120] text-[#F7E3B5] dark:bg-[#E5A93C]/15 dark:text-[#F7E3B5]">
                  {cat.icon}
                </div>
                <span className="font-tabular rounded-lg bg-[#5C1120]/10 px-2 py-0.5 text-sm font-extrabold text-[#5C1120] dark:bg-transparent dark:text-[#C88A2E]">
                  {cat.count}
                </span>
              </div>
              <div className="mt-3 text-sm font-extrabold text-[#4A0C18] dark:text-white">
                {cat.label}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Quick Operational Shortcuts & Independent Account Statement Card */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-[#F7E3B5]">
          {t(lang, 'quickLaunchTitle')}
        </h2>

        {/* Featured Independent Account Statement Center Card */}
        <button
          type="button"
          onClick={() => onOpenAccountingSub('statement')}
          className="flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#C88A2E] bg-gradient-to-r from-[#FFF9EB] via-[#F7E3B5] to-[#F2D59B] p-4 text-start shadow-md hover:from-[#F7E3B5] hover:to-[#ECCB8E] transition-colors dark:from-[#2B171D] dark:via-[#1D1014] dark:to-[#2B171D]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#5C1120] text-[#F7E3B5] shrink-0 shadow-xs">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <div className="text-base font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                {t(lang, 'subStatement')}
              </div>
              <div className="text-xs font-semibold text-[#6E4715] dark:text-neutral-300">
                {lang === 'ar'
                  ? 'بحث واستعراض كشف حساب عادي أو تفصيلي تحليلي لأي عميل، مورد، صندوق، بنك، أو صرافة'
                  : 'Search Normal or Analytical Account Statement for any Customer, Supplier, Vault, Bank, or Exchange'}
              </div>
            </div>
          </div>
          <span className="rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] whitespace-nowrap shrink-0">
            {lang === 'ar' ? 'فتح' : 'Open'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 lg:grid-cols-5">
          {[
            {
              label: t(lang, 'tabSales'),
              icon: <ShoppingBag className="h-4 w-4" />,
              onClick: () => onNavigateTab('sales'),
            },
            {
              label: t(lang, 'tabPurchasesFull'),
              icon: <ShoppingCart className="h-4 w-4" />,
              onClick: () => onNavigateTab('purchases'),
            },
            {
              label: t(lang, 'voucherReceipt'),
              icon: <ArrowDownLeft className="h-4 w-4" />,
              onClick: () => onOpenAccountingSub('vouchers'),
            },
            {
              label: t(lang, 'voucherPayment'),
              icon: <ArrowUpRight className="h-4 w-4" />,
              onClick: () => onOpenAccountingSub('vouchers'),
            },
            {
              label: t(lang, 'voucherJournal'),
              icon: <ArrowLeftRight className="h-4 w-4" />,
              onClick: () => onOpenAccountingSub('vouchers'),
            },
            {
              label: t(lang, 'subRemittances'),
              icon: <Banknote className="h-4 w-4" />,
              onClick: () => onOpenAccountingSub('remittances'),
            },
            {
              label: t(lang, 'tabMaintenance'),
              icon: <Wrench className="h-4 w-4" />,
              onClick: () => onNavigateTab('maintenance'),
            },
            {
              label: t(lang, 'subStocktake'),
              icon: <ClipboardCheck className="h-4 w-4" />,
              onClick: () =>
                onOpenInventorySub ? onOpenInventorySub('stocktake') : onNavigateTab('inventory'),
            },
            {
              label: t(lang, 'subDamageVoucher'),
              icon: <PackageX className="h-4 w-4" />,
              onClick: () =>
                onOpenInventorySub ? onOpenInventorySub('damage') : onNavigateTab('inventory'),
            },
            {
              label: t(lang, 'subReports'),
              icon: <FileBarChart2 className="h-4 w-4" />,
              onClick: () => onOpenAccountingSub('reports'),
            },
          ].map((btn, i) => (
            <button
              key={i}
              type="button"
              onClick={btn.onClick}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-[#C88A2E] bg-gradient-to-b from-[#FFF9EB] to-[#F5E3BE] px-3 py-3.5 text-center text-xs font-extrabold text-[#5C1120] shadow-xs hover:from-[#E5A93C] hover:to-[#C88A2E] hover:text-[#4A0C18] transition-colors dark:from-[#1D1014] dark:to-[#1D1014] dark:text-[#F7E3B5]"
            >
              {btn.icon}
              <span className="line-clamp-2">{btn.label}</span>
            </button>
          ))}
        </div>

        {/* Direct shortcut to Business Identity & Multi-Platform Downloads */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#C88A2E] bg-gradient-to-r from-[#FFF9EB] to-[#F5E3BE] px-5 py-3.5 shadow-sm dark:from-[#1D1014] dark:to-[#1D1014]">
          <div className="text-xs font-bold text-[#5C1120] dark:text-neutral-300">
            {lang === 'ar'
              ? 'لتخصيص اسم المحل، الشعار، الختم الرسمي، والتوقيع، أو تحميل التطبيق لبقية الأجهزة:'
              : 'Customize your business name, logo, official stamp, signature, or download for other devices:'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenDownloads && (
              <button
                type="button"
                onClick={onOpenDownloads}
                className="flex items-center gap-1.5 rounded-xl border-2 border-[#C88A2E] bg-white px-4 py-2 text-xs font-extrabold text-[#5C1120] hover:bg-[#F7E3B5] whitespace-nowrap shrink-0 dark:bg-[#140B0E] dark:text-[#F7E3B5]"
              >
                <Download className="h-4 w-4 text-[#C88A2E]" />
                {t(lang, 'downloadsHubTitle')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAccountingSub('settings')}
              className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4" />
              {t(lang, 'identityTitle')}
            </button>
          </div>
        </div>
      </section>

      {/* Edit Opening Balance Modal (Strictly preserves 0!) */}
      {editingCurrency && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveOpening}
            className="w-full max-w-sm rounded-2xl border-2 border-[#C88A2E] bg-[#FFF9EB] p-6 shadow-xl dark:bg-[#1D1014]"
          >
            <div className="flex items-center justify-between border-b border-[#C88A2E]/40 pb-3">
              <h3 className="text-base font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                {t(lang, 'editOpeningBalance')} ({editingCurrency})
              </h3>
              <button
                type="button"
                onClick={() => setEditingCurrency(null)}
                className="p-1 text-[#5C1120] dark:text-neutral-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-xs font-semibold text-[#6E4715] dark:text-neutral-300">
              {lang === 'ar'
                ? 'أدخل الرصيد الافتتاحي للصندوق الرئيسي (يقبل القيمة 0 أو أي رقم ويتم الحفظ فوراً).'
                : 'Enter opening balance for Main Vault (accepts 0 or any valid number and saves immediately).'}
            </p>
            <input
              type="number"
              step="any"
              required
              autoFocus
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="font-tabular mt-3 w-full rounded-xl border-2 border-[#C88A2E] bg-white px-3.5 py-2.5 text-lg font-extrabold text-[#5C1120] dark:bg-[#140B0E] dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCurrency(null)}
                className="rounded-lg border border-[#C88A2E] bg-white px-4 py-2 text-xs font-bold text-[#5C1120] dark:bg-transparent dark:text-white"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#5C1120] px-5 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
