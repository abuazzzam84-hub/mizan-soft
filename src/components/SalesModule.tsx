import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Edit3,
  Lock,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  InventoryItem,
  Invoice,
  InvoiceKind,
  InvoiceLine,
  Language,
  MizanDatabaseState,
  Party,
  PaymentMethod,
  PriceTier,
  VaultChannel,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { formatAmount, generateId } from '../utils/formatters';
import { BarcodeCameraModal } from './BarcodeCameraModal';
import { PrintPreviewModal } from './DocumentHeaderFooter';
import { QuickPartyModal, QuickVaultModal } from './QuickModals';

interface SalesModuleProps {
  state: MizanDatabaseState;
  lang: Language;
  mode?: 'sale' | 'purchase';
  onSaveInvoice: (invoice: Invoice) => void;
  onUpdateInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (id: string) => void;
  onAddParty: (party: Party) => void;
  onAddVault: (vault: VaultChannel) => void;
}

export const SalesModule: React.FC<SalesModuleProps> = ({
  state,
  lang,
  mode = 'sale',
  onSaveInvoice,
  onUpdateInvoice,
  onDeleteInvoice,
  onAddParty,
  onAddVault,
}) => {
  const isAdmin = state.settings.userRole === 'Admin';
  const defaultKind: InvoiceKind = mode === 'purchase' ? 'purchase' : 'sale';

  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingInvoiceNo, setEditingInvoiceNo] = useState<string | null>(null);
  const [editingInvoiceDate, setEditingInvoiceDate] = useState<string | null>(null);

  const [kind, setKind] = useState<InvoiceKind>(defaultKind);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.settings.defaultCurrency || 'YER'
  );
  const [vaultId, setVaultId] = useState('vault-main');
  const [partyId, setPartyId] = useState('none');
  const [notes, setNotes] = useState('');
  const [paidAmountInput, setPaidAmountInput] = useState('');

  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [priceTier, setPriceTier] = useState<PriceTier>('retail');
  const [lineQty, setLineQty] = useState('1');
  const [linePrice, setLinePrice] = useState('');
  const [lineDiscount, setLineDiscount] = useState('0');

  const [priceAlertError, setPriceAlertError] = useState('');
  const [priceAlertWarning, setPriceAlertWarning] = useState('');
  const [pendingAdminConfirmInvoice, setPendingAdminConfirmInvoice] = useState<Invoice | null>(null);

  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null);
  const [showQuickParty, setShowQuickParty] = useState(false);
  const [showQuickVault, setShowQuickVault] = useState(false);

  const resolveTierPrice = (item: InventoryItem, tier: PriceTier): number => {
    const retail = item.retailPrice ?? item.salePrice;
    switch (tier) {
      case 'retail':
        return retail;
      case 'wholesale':
        return item.wholesalePrice && item.wholesalePrice > 0 ? item.wholesalePrice : retail;
      case 'bulk_wholesale':
        return item.bulkWholesalePrice && item.bulkWholesalePrice > 0
          ? item.bulkWholesalePrice
          : retail;
      case 'vip':
        return item.vipPrice && item.vipPrice > 0 ? item.vipPrice : retail;
    }
  };

  const evaluatePriceGuard = (
    item: InventoryItem | undefined,
    price: number,
    tier: PriceTier
  ): { blocked: boolean; warning: string; error: string; adminNeedsConfirm: boolean } => {
    if (!item || (kind !== 'sale' && kind !== 'quotation' && kind !== 'order')) {
      return { blocked: false, warning: '', error: '', adminNeedsConfirm: false };
    }
    if (kind !== 'sale') {
      return { blocked: false, warning: '', error: '', adminNeedsConfirm: false };
    }
    const cost = item.costPrice || 0;
    const bulk = item.bulkWholesalePrice || 0;
    const isBelowCost = cost > 0 && price < cost;
    const isBulkOrNearCost =
      !isBelowCost &&
      (tier === 'bulk_wholesale' ||
        (bulk > 0 && price <= bulk) ||
        (cost > 0 && price >= cost && price <= cost * 1.05));

    if (!isAdmin) {
      if (isBelowCost) {
        return {
          blocked: true,
          error: t(lang, 'staffBelowCostBlocked'),
          warning: '',
          adminNeedsConfirm: false,
        };
      }
      if (isBulkOrNearCost) {
        return {
          blocked: false,
          error: '',
          warning: t(lang, 'staffBulkWholesaleWarning'),
          adminNeedsConfirm: false,
        };
      }
    } else if (isBelowCost) {
      return {
        blocked: false,
        error: '',
        warning: t(lang, 'adminBelowCostConfirm'),
        adminNeedsConfirm: true,
      };
    }

    return { blocked: false, warning: '', error: '', adminNeedsConfirm: false };
  };

  useEffect(() => {
    setEditingInvoiceId(null);
    setEditingInvoiceNo(null);
    setEditingInvoiceDate(null);
    setKind(mode === 'purchase' ? 'purchase' : 'sale');
    setLines([]);
    setPartyId('none');
    setNotes('');
    setPaidAmountInput('');
  }, [mode]);

  const resetForm = () => {
    setEditingInvoiceId(null);
    setEditingInvoiceNo(null);
    setEditingInvoiceDate(null);
    setKind(defaultKind);
    setPaymentMethod('cash');
    setCurrency(state.settings.defaultCurrency || 'YER');
    setVaultId('vault-main');
    setPartyId('none');
    setLines([]);
    setNotes('');
    setPaidAmountInput('');
  };

  const handleBarcodeLookup = (rawCode: string) => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return;
    const found = state.inventory.find(
      (it) =>
        it.barcode.toLowerCase() === clean ||
        it.sku.toLowerCase() === clean ||
        it.name.toLowerCase() === clean
    );
    if (!found) {
      setBarcodeFeedback(t(lang, 'barcodeNotFound'));
      setTimeout(() => setBarcodeFeedback(''), 2500);
      return;
    }
    setBarcodeFeedback('');
    setBarcodeInput('');
    const unitPrice =
      kind === 'purchase' || kind === 'purchase_return'
        ? found.costPrice
        : resolveTierPrice(found, priceTier);

    const guard = evaluatePriceGuard(found, unitPrice, priceTier);
    if (guard.blocked) {
      setPriceAlertError(guard.error);
      setPriceAlertWarning('');
      return;
    }
    setPriceAlertError('');
    setPriceAlertWarning(guard.warning);

    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === found.id && l.unitPrice === unitPrice);
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx
            ? {
                ...l,
                quantity: l.quantity + 1,
                lineTotal: Math.max(0, (l.quantity + 1) * l.unitPrice - l.discount),
              }
            : l
        );
      }
      return [
        ...prev,
        {
          itemId: found.id,
          itemName: found.name,
          kind: found.kind,
          quantity: 1,
          unitPrice,
          costPrice: found.costPrice,
          priceTier: kind === 'sale' ? priceTier : undefined,
          discount: 0,
          lineTotal: unitPrice,
        },
      ];
    });
  };

  const handleStartEdit = (inv: Invoice) => {
    if (!isAdmin) return;
    setEditingInvoiceId(inv.id);
    setEditingInvoiceNo(inv.invoiceNo);
    setEditingInvoiceDate(inv.date);
    setKind(inv.kind);
    setPaymentMethod(inv.paymentMethod);
    setCurrency(inv.currency);
    setVaultId(inv.vaultId === 'none' ? 'vault-main' : inv.vaultId);
    setPartyId(inv.partyId || 'none');
    setLines([...inv.lines]);
    setNotes(inv.notes || '');
    setPaidAmountInput(String(inv.paidAmount));
  };

  const handleSelectInventoryItem = (itemId: string, overrideTier?: PriceTier) => {
    setSelectedItemId(itemId);
    const activeTier = overrideTier || priceTier;
    const found = state.inventory.find((x) => x.id === itemId);
    if (found) {
      const defaultPrice =
        kind === 'purchase' || kind === 'purchase_return'
          ? found.costPrice
          : resolveTierPrice(found, activeTier);
      setLinePrice(String(defaultPrice));
      const guard = evaluatePriceGuard(found, defaultPrice, activeTier);
      setPriceAlertError(guard.error);
      setPriceAlertWarning(guard.warning);
    } else {
      setPriceAlertError('');
      setPriceAlertWarning('');
    }
  };

  const handleChangePriceTier = (nextTier: PriceTier) => {
    setPriceTier(nextTier);
    if (selectedItemId) {
      const found = state.inventory.find((x) => x.id === selectedItemId);
      if (found && kind !== 'purchase' && kind !== 'purchase_return') {
        const nextPrice = resolveTierPrice(found, nextTier);
        setLinePrice(String(nextPrice));
        const guard = evaluatePriceGuard(found, nextPrice, nextTier);
        setPriceAlertError(guard.error);
        setPriceAlertWarning(guard.warning);
      }
    }
  };

  const handleAddLine = () => {
    const found = state.inventory.find((x) => x.id === selectedItemId);
    if (!found) return;
    const qty = Math.max(1, Number(lineQty) || 1);
    const price = Number(linePrice) || 0;
    const disc = Number(lineDiscount) || 0;
    const effectiveUnit = qty > 0 ? Math.max(0, (qty * price - disc) / qty) : price;

    const guard = evaluatePriceGuard(found, effectiveUnit, priceTier);
    if (guard.blocked) {
      setPriceAlertError(guard.error);
      return;
    }
    setPriceAlertError('');
    setPriceAlertWarning(guard.warning);

    const total = Math.max(0, qty * price - disc);
    setLines((prev) => [
      ...prev,
      {
        itemId: found.id,
        itemName: found.name,
        kind: found.kind,
        quantity: qty,
        unitPrice: price,
        costPrice: found.costPrice,
        priceTier: kind === 'sale' ? priceTier : undefined,
        discount: disc,
        lineTotal: total,
      },
    ]);
    setSelectedItemId('');
    setLineQty('1');
    setLinePrice('');
    setLineDiscount('0');
  };

  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const discountTotal = lines.reduce((sum, l) => sum + l.discount, 0);
  const grandTotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);

  const commitPreparedInvoice = (inv: Invoice) => {
    if (editingInvoiceId) {
      onUpdateInvoice(inv);
    } else {
      onSaveInvoice(inv);
    }
    resetForm();
    setPriceAlertError('');
    setPriceAlertWarning('');
    setPendingAdminConfirmInvoice(null);
  };

  const handleSubmitInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) return;

    // Enforce Smart Price Guardrails on all lines before finalizing Sale invoice
    if (kind === 'sale') {
      let hasBelowCost = false;
      for (const ln of lines) {
        const item = state.inventory.find((x) => x.id === ln.itemId);
        const effUnit = ln.quantity > 0 ? ln.lineTotal / ln.quantity : ln.unitPrice;
        const cost = item?.costPrice ?? ln.costPrice ?? 0;
        if (cost > 0 && effUnit < cost) {
          hasBelowCost = true;
          break;
        }
      }
      if (hasBelowCost && !isAdmin) {
        setPriceAlertError(t(lang, 'staffBelowCostBlocked'));
        return;
      }
      const party = state.parties.find((p) => p.id === partyId);
      const prefixMap: Record<InvoiceKind, string> = {
        sale: 'SAL',
        purchase: 'PUR',
        sale_return: 'SRT',
        purchase_return: 'PRT',
        quotation: 'QUO',
        order: 'ORD',
      };
      const today = new Date().toISOString().slice(0, 10);
      const paid =
        paymentMethod === 'cash'
          ? paidAmountInput === ''
            ? grandTotal
            : Number(paidAmountInput) || 0
          : Number(paidAmountInput) || 0;
      const existingInv = editingInvoiceId
        ? state.invoices.find((x) => x.id === editingInvoiceId)
        : null;
      const rateSnapshot =
        existingInv?.historicalRate ||
        state.settings.currencyRates[currency] || { buyRate: 1, sellRate: 1 };

      const inv: Invoice = {
        id: editingInvoiceId || generateId('inv'),
        invoiceNo:
          editingInvoiceNo || `${prefixMap[kind]}-${String(state.invoices.length + 1001)}`,
        kind,
        paymentMethod,
        date: editingInvoiceDate || today,
        vaultId: paymentMethod === 'credit' && paid === 0 ? 'none' : vaultId,
        partyId,
        partyName: party
          ? party.name
          : lang === 'ar'
          ? 'عميل نقدي مباشر'
          : 'Walk-in Party',
        currency,
        historicalRate: rateSnapshot,
        lines,
        subtotal,
        discountTotal,
        grandTotal,
        paidAmount: paid,
        notes: notes.trim(),
        createdAt: existingInv?.createdAt || today,
      };

      if (hasBelowCost && isAdmin) {
        setPendingAdminConfirmInvoice(inv);
        return;
      }

      commitPreparedInvoice(inv);
      return;
    }

    const party = state.parties.find((p) => p.id === partyId);
    const prefixMap: Record<InvoiceKind, string> = {
      sale: 'SAL',
      purchase: 'PUR',
      sale_return: 'SRT',
      purchase_return: 'PRT',
      quotation: 'QUO',
      order: 'ORD',
    };
    const today = new Date().toISOString().slice(0, 10);
    const paid =
      paymentMethod === 'cash'
        ? paidAmountInput === ''
          ? grandTotal
          : Number(paidAmountInput) || 0
        : Number(paidAmountInput) || 0;

    const existingInv = editingInvoiceId
      ? state.invoices.find((x) => x.id === editingInvoiceId)
      : null;

    const rateSnapshot =
      existingInv?.historicalRate ||
      state.settings.currencyRates[currency] || { buyRate: 1, sellRate: 1 };

    const inv: Invoice = {
      id: editingInvoiceId || generateId('inv'),
      invoiceNo:
        editingInvoiceNo || `${prefixMap[kind]}-${String(state.invoices.length + 1001)}`,
      kind,
      paymentMethod,
      date: editingInvoiceDate || today,
      vaultId: paymentMethod === 'credit' && paid === 0 ? 'none' : vaultId,
      partyId,
      partyName: party
        ? party.name
        : lang === 'ar'
        ? 'عميل نقدي مباشر'
        : 'Walk-in Party',
      currency,
      historicalRate: rateSnapshot,
      lines,
      subtotal,
      discountTotal,
      grandTotal,
      paidAmount: paid,
      notes: notes.trim(),
      createdAt: existingInv?.createdAt || today,
    };

    commitPreparedInvoice(inv);
  };

  const kindLabel = (k: InvoiceKind) => {
    switch (k) {
      case 'sale':
        return t(lang, 'kindSale');
      case 'purchase':
        return t(lang, 'kindPurchase');
      case 'sale_return':
        return t(lang, 'kindSaleReturn');
      case 'purchase_return':
        return t(lang, 'kindPurchaseReturn');
      case 'quotation':
        return t(lang, 'kindQuotation');
      case 'order':
        return t(lang, 'kindOrder');
    }
  };

  const modeInvoices = state.invoices.filter((inv) =>
    mode === 'purchase'
      ? inv.kind === 'purchase' || inv.kind === 'purchase_return'
      : inv.kind !== 'purchase' && inv.kind !== 'purchase_return'
  );

  const filteredInvoices = modeInvoices.filter((inv) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.invoiceNo.toLowerCase().includes(q) ||
      inv.partyName.toLowerCase().includes(q) ||
      inv.notes.toLowerCase().includes(q)
    );
  });

  const sortedParties = [...state.parties].sort((a, b) => {
    if (mode === 'purchase') {
      if (a.category === 'supplier' && b.category !== 'supplier') return -1;
      if (a.category !== 'supplier' && b.category === 'supplier') return 1;
    } else {
      if (a.category === 'customer' && b.category !== 'customer') return -1;
      if (a.category !== 'customer' && b.category === 'customer') return 1;
    }
    return 0;
  });

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmitInvoice}
        className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
            <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {editingInvoiceId
                ? `${t(lang, 'edit')}: ${editingInvoiceNo}`
                : mode === 'purchase'
                ? t(lang, 'tabPurchasesFull')
                : t(lang, 'tabSalesFull')}
            </h2>
          </div>
          {editingInvoiceId && (
            <button
              type="button"
              onClick={resetForm}
              className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold"
            >
              <X className="h-3.5 w-3.5" />
              {t(lang, 'cancel')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'classification')}</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as InvoiceKind)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="sale">{t(lang, 'kindSale')}</option>
              <option value="purchase">{t(lang, 'kindPurchase')}</option>
              <option value="sale_return">{t(lang, 'kindSaleReturn')}</option>
              <option value="purchase_return">{t(lang, 'kindPurchaseReturn')}</option>
              <option value="quotation">{t(lang, 'kindQuotation')}</option>
              <option value="order">{t(lang, 'kindOrder')}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              {lang === 'ar' ? 'طريقة الدفع' : 'Payment Mode'}
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="cash">{t(lang, 'payCash')}</option>
              <option value="credit">{t(lang, 'payCredit')}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'currency')}</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              {ALL_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold">
              <span>{t(lang, 'selectVault')}</span>
              <button
                type="button"
                onClick={() => setShowQuickVault(true)}
                className="flex items-center gap-0.5 text-[#5C1120] hover:underline dark:text-[#E5A93C]"
              >
                <Plus className="h-3.5 w-3.5" /> {t(lang, 'add')}
              </button>
            </label>
            <select
              value={vaultId}
              onChange={(e) => setVaultId(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="none">{t(lang, 'withoutVault')}</option>
              {state.vaults.map((v) => (
                <option key={v.id} value={v.id}>
                  {lang === 'ar' ? v.nameAr : v.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold">
              <span>{t(lang, 'selectParty')}</span>
              <button
                type="button"
                onClick={() => setShowQuickParty(true)}
                className="flex items-center gap-0.5 text-[#5C1120] hover:underline dark:text-[#E5A93C]"
              >
                <Plus className="h-3.5 w-3.5" /> {t(lang, 'add')}
              </button>
            </label>
            <select
              value={partyId}
              onChange={(e) => setPartyId(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="none">
                {mode === 'purchase'
                  ? lang === 'ar'
                    ? 'مورد نقدي مباشر'
                    : 'Direct Cash Supplier'
                  : lang === 'ar'
                  ? 'نقدي مباشر'
                  : 'Walk-in'}
              </option>
              {sortedParties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Add Line Item Row + 4-Tier Pricing + Smart Price Guardrails + Fast Barcode Scanner */}
        <div className="mt-4 rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]">
          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[#C88A2E]/15 pb-3">
            <div className="relative flex-1 min-w-[220px]">
              <ScanBarcode className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-[#C88A2E]" />
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleBarcodeLookup(barcodeInput);
                  }
                }}
                placeholder={t(lang, 'fastBarcodePlaceholder')}
                className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white py-2 ps-9 pe-3 text-xs dark:bg-[#1D1014]"
              />
            </div>

            {mode === 'sale' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {t(lang, 'priceTierLabel')}:
                </span>
                <select
                  value={priceTier}
                  onChange={(e) => handleChangePriceTier(e.target.value as PriceTier)}
                  className="rounded-lg border border-[#C88A2E]/40 bg-white px-2.5 py-2 text-xs font-bold text-[#5C1120] dark:bg-[#1D1014] dark:text-[#F7E3B5]"
                >
                  <option value="retail">{t(lang, 'retailPriceLabel')}</option>
                  <option value="wholesale">{t(lang, 'wholesalePriceLabel')}</option>
                  <option value="bulk_wholesale">{t(lang, 'bulkWholesalePriceLabel')}</option>
                  <option value="vip">{t(lang, 'vipPriceLabel')}</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleBarcodeLookup(barcodeInput)}
              className="rounded-lg border border-[#C88A2E]/40 bg-white px-3 py-2 text-xs font-bold text-[#5C1120] hover:bg-[#F7E3B5]/30 dark:bg-[#1D1014] dark:text-[#F7E3B5] whitespace-nowrap shrink-0"
            >
              {t(lang, 'add')}
            </button>
            <button
              type="button"
              onClick={() => setShowCameraScanner(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#E5A93C] px-3.5 py-2 text-xs font-bold text-[#4A0C18] hover:bg-[#F7E3B5] whitespace-nowrap shrink-0"
            >
              <Camera className="h-4 w-4" />
              {t(lang, 'scanBarcodeCamera')}
            </button>
            {barcodeFeedback && (
              <span className="text-xs font-semibold text-red-600">{barcodeFeedback}</span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'itemName')}</label>
              <select
                value={selectedItemId}
                onChange={(e) => handleSelectInventoryItem(e.target.value)}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-2.5 py-2 text-xs dark:bg-[#1D1014]"
              >
                <option value="">
                  {state.inventory.length === 0
                    ? lang === 'ar'
                      ? '-- أضف أصنافاً من المخزون أولاً --'
                      : '-- Add items in Inventory first --'
                    : lang === 'ar'
                    ? '-- اختر صنفاً أو خدمة --'
                    : '-- Select Item / Service --'}
                </option>
                {state.inventory.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.kind === 'stock' ? `${it.quantity}` : lang === 'ar' ? 'خدمي' : 'Service'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'quantity')}</label>
              <input
                type="number"
                min={1}
                value={lineQty}
                onChange={(e) => setLineQty(e.target.value)}
                className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-2.5 py-2 text-xs dark:bg-[#1D1014]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">
                {lang === 'ar' ? 'السعر' : 'Unit Price'}
              </label>
              <input
                type="number"
                step="any"
                value={linePrice}
                onChange={(e) => {
                  const val = e.target.value;
                  setLinePrice(val);
                  const item = state.inventory.find((x) => x.id === selectedItemId);
                  if (item) {
                    const guard = evaluatePriceGuard(item, Number(val) || 0, priceTier);
                    setPriceAlertError(guard.error);
                    setPriceAlertWarning(guard.warning);
                  }
                }}
                className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-2.5 py-2 text-xs dark:bg-[#1D1014]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'discount')}</label>
              <input
                type="number"
                step="any"
                min={0}
                value={lineDiscount}
                onChange={(e) => setLineDiscount(e.target.value)}
                className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-2.5 py-2 text-xs dark:bg-[#1D1014]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleAddLine}
                disabled={!selectedItemId || !!priceAlertError}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#C88A2E] py-2 text-xs font-bold text-white hover:bg-[#b57b24] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                {t(lang, 'addLine')}
              </button>
            </div>
          </div>

          {/* Live Approved Price Tiers Bar when an item is selected */}
          {selectedItemId &&
            (() => {
              const selItem = state.inventory.find((x) => x.id === selectedItemId);
              if (!selItem || kind === 'purchase' || kind === 'purchase_return') return null;
              const tiers: { id: PriceTier; label: string; val: number }[] = [
                {
                  id: 'retail',
                  label: t(lang, 'retailPriceLabel'),
                  val: selItem.retailPrice ?? selItem.salePrice,
                },
                {
                  id: 'wholesale',
                  label: t(lang, 'wholesalePriceLabel'),
                  val: selItem.wholesalePrice ?? selItem.salePrice,
                },
                {
                  id: 'bulk_wholesale',
                  label: t(lang, 'bulkWholesalePriceLabel'),
                  val: selItem.bulkWholesalePrice ?? selItem.salePrice,
                },
                {
                  id: 'vip',
                  label: t(lang, 'vipPriceLabel'),
                  val: selItem.vipPrice ?? selItem.salePrice,
                },
              ];
              return (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-[#C88A2E]/30 bg-white px-3 py-2 text-[11px] dark:bg-[#1D1014]">
                  <span className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                    {t(lang, 'approvedPricesLabel')}:
                  </span>
                  {tiers.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        setPriceTier(tr.id);
                        setLinePrice(String(tr.val));
                        const guard = evaluatePriceGuard(selItem, tr.val, tr.id);
                        setPriceAlertError(guard.error);
                        setPriceAlertWarning(guard.warning);
                      }}
                      className={`font-tabular rounded-md border px-2 py-1 font-bold transition-colors ${
                        priceTier === tr.id
                          ? 'border-[#5C1120] bg-[#5C1120] text-[#F7E3B5]'
                          : 'border-[#C88A2E]/35 bg-[#FCFAF7] text-neutral-700 hover:bg-[#F7E3B5]/35 dark:bg-[#140B0E] dark:text-neutral-200'
                      }`}
                    >
                      {tr.label}: {formatAmount(tr.val, selItem.currency)}
                    </button>
                  ))}
                  {isAdmin && (
                    <span className="font-tabular ms-auto text-neutral-500">
                      {t(lang, 'costPrice')}: {formatAmount(selItem.costPrice, selItem.currency)}
                    </span>
                  )}
                </div>
              );
            })()}

          {/* Smart Price Control Alert Banners (Red Block / Yellow Warning) */}
          {priceAlertError && (
            <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-red-500 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{priceAlertError}</span>
            </div>
          )}
          {priceAlertWarning && !priceAlertError && (
            <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-500 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{priceAlertWarning}</span>
            </div>
          )}

          {lines.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#C88A2E]/20 text-neutral-500">
                    <th className="py-1.5 text-start">{t(lang, 'itemName')}</th>
                    <th className="py-1.5 text-end">{t(lang, 'quantity')}</th>
                    <th className="py-1.5 text-end">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                    <th className="py-1.5 text-end">{t(lang, 'discount')}</th>
                    <th className="py-1.5 text-end">{t(lang, 'total')}</th>
                    <th className="py-1.5 text-end"></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((ln, idx) => (
                    <tr key={idx} className="border-b border-[#C88A2E]/10">
                      <td className="py-2 font-semibold">{ln.itemName}</td>
                      <td className="font-tabular py-2 text-end">{ln.quantity}</td>
                      <td className="font-tabular py-2 text-end">{formatAmount(ln.unitPrice)}</td>
                      <td className="font-tabular py-2 text-end">{formatAmount(ln.discount)}</td>
                      <td className="font-tabular py-2 text-end font-bold">
                        {formatAmount(ln.lineTotal, currency)}
                      </td>
                      <td className="py-2 text-end">
                        <button
                          type="button"
                          onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                          className="text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Totals */}
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-[#C88A2E]/20 pt-4">
          <div className="flex flex-wrap gap-3 flex-1">
            <div className="min-w-[160px]">
              <label className="mb-1 block text-xs font-semibold">{t(lang, 'paidAmount')}</label>
              <input
                type="number"
                step="any"
                min={0}
                value={paidAmountInput}
                onChange={(e) => setPaidAmountInput(e.target.value)}
                placeholder={paymentMethod === 'cash' ? String(grandTotal) : '0'}
                className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="mb-1 block text-xs font-semibold">{t(lang, 'description')}</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-end">
              <div className="text-xs text-neutral-500">{t(lang, 'grandTotal')}</div>
              <div className="font-tabular text-xl font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                {formatAmount(grandTotal, currency)}
              </div>
            </div>
            <button
              type="submit"
              disabled={lines.length === 0}
              className="rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] disabled:opacity-40"
            >
              {editingInvoiceId ? t(lang, 'save') : t(lang, 'saveInvoice')}
            </button>
          </div>
        </div>
      </form>

      {/* Invoices List */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {lang === 'ar' ? 'سجل الفواتير والمستندات' : 'Invoices & Documents Log'}
            </h3>
            {!isAdmin && (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                <Lock className="h-3 w-3" />
                {t(lang, 'staffEditLocked')}
              </p>
            )}
          </div>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t(lang, 'search')}
              className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] py-2 ps-9 pe-3 text-xs dark:bg-[#140B0E]"
            />
          </div>
        </div>

        {filteredInvoices.length === 0 ? (
          <div className="py-10 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                  <th className="py-2.5 px-2 text-start">#</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'date')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'classification')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'selectParty')}</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'grandTotal')}</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'paidAmount')}</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F7E3B5]/10">
                    <td className="font-tabular py-3 px-2 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                      {inv.invoiceNo}
                    </td>
                    <td className="font-tabular py-3 px-2">{inv.date}</td>
                    <td className="py-3 px-2">
                      {kindLabel(inv.kind)} · {inv.paymentMethod === 'cash' ? t(lang, 'payCash') : t(lang, 'payCredit')}
                    </td>
                    <td className="py-3 px-2 font-semibold">{inv.partyName}</td>
                    <td className="font-tabular py-3 px-2 text-end font-bold">
                      {formatAmount(inv.grandTotal, inv.currency)}
                    </td>
                    <td className="font-tabular py-3 px-2 text-end">
                      {formatAmount(inv.paidAmount, inv.currency)}
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPrintInvoice(inv)}
                          title={t(lang, 'printPdf')}
                          className="rounded-lg border border-[#C88A2E]/40 p-1.5 text-[#5C1120] hover:bg-[#F7E3B5]/35 dark:text-[#F7E3B5]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {isAdmin ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(inv)}
                              title={t(lang, 'edit')}
                              className="rounded-lg border border-[#C88A2E]/40 p-1.5 text-[#5C1120] hover:bg-[#F7E3B5]/35 dark:text-[#F7E3B5]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteInvoice(inv.id)}
                              title={t(lang, 'delete')}
                              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span
                            title={t(lang, 'staffEditLocked')}
                            className="rounded-lg p-1.5 text-neutral-400"
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print Invoice Modal */}
      <PrintPreviewModal
        open={!!printInvoice}
        onClose={() => setPrintInvoice(null)}
        identity={state.businessIdentity}
        lang={lang}
        title={printInvoice ? kindLabel(printInvoice.kind) : ''}
        docNumber={printInvoice?.invoiceNo}
        docDate={printInvoice?.date}
        targetPhone={
          printInvoice
            ? state.parties.find((p) => p.id === printInvoice.partyId)?.phone || ''
            : ''
        }
        shareSummary={
          printInvoice
            ? `${
                state.businessIdentity.businessName.trim() ||
                (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft')
              }\n${kindLabel(printInvoice.kind)} #${printInvoice.invoiceNo}\n${t(
                lang,
                'selectParty'
              )}: ${printInvoice.partyName}\n${printInvoice.lines
                .map(
                  (l) =>
                    `• ${l.itemName} (${l.quantity} × ${formatAmount(l.unitPrice)}) = ${formatAmount(
                      l.lineTotal,
                      printInvoice.currency
                    )}`
                )
                .join('\n')}\n${t(lang, 'grandTotal')}: ${formatAmount(
                printInvoice.grandTotal,
                printInvoice.currency
              )} | ${t(lang, 'paidAmount')}: ${formatAmount(
                printInvoice.paidAmount,
                printInvoice.currency
              )}`
            : ''
        }
      >
        {printInvoice && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-neutral-200 p-3">
              <div>
                <span className="text-neutral-500">{t(lang, 'selectParty')}: </span>
                <strong>{printInvoice.partyName}</strong>
              </div>
              <div>
                <span className="text-neutral-500">{lang === 'ar' ? 'طريقة الدفع:' : 'Payment:'} </span>
                <strong>
                  {printInvoice.paymentMethod === 'cash' ? t(lang, 'payCash') : t(lang, 'payCredit')}
                </strong>
              </div>
              {printInvoice.historicalRate && (
                <div className="font-tabular text-[11px] text-neutral-500">
                  {printInvoice.currency}: {printInvoice.historicalRate.buyRate} /{' '}
                  {printInvoice.historicalRate.sellRate}
                </div>
              )}
            </div>

            <table className="w-full border-collapse border border-neutral-200">
              <thead>
                <tr className="bg-[#5C1120] text-[#F7E3B5]">
                  <th className="border border-neutral-200 p-2 text-start">{t(lang, 'itemName')}</th>
                  <th className="border border-neutral-200 p-2 text-end">{t(lang, 'quantity')}</th>
                  <th className="border border-neutral-200 p-2 text-end">
                    {lang === 'ar' ? 'السعر' : 'Price'}
                  </th>
                  <th className="border border-neutral-200 p-2 text-end">{t(lang, 'discount')}</th>
                  <th className="border border-neutral-200 p-2 text-end">{t(lang, 'total')}</th>
                </tr>
              </thead>
              <tbody>
                {printInvoice.lines.map((ln, idx) => (
                  <tr key={idx}>
                    <td className="border border-neutral-200 p-2">{ln.itemName}</td>
                    <td className="font-tabular border border-neutral-200 p-2 text-end">{ln.quantity}</td>
                    <td className="font-tabular border border-neutral-200 p-2 text-end">
                      {formatAmount(ln.unitPrice)}
                    </td>
                    <td className="font-tabular border border-neutral-200 p-2 text-end">
                      {formatAmount(ln.discount)}
                    </td>
                    <td className="font-tabular border border-neutral-200 p-2 text-end font-bold">
                      {formatAmount(ln.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 space-y-1.5 rounded-lg border border-[#C88A2E]/40 bg-[#FCFAF7] p-3 font-tabular">
                <div className="flex justify-between">
                  <span>{t(lang, 'subtotal')}</span>
                  <span>{formatAmount(printInvoice.subtotal, printInvoice.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t(lang, 'discount')}</span>
                  <span>{formatAmount(printInvoice.discountTotal, printInvoice.currency)}</span>
                </div>
                <div className="flex justify-between border-t border-neutral-300 pt-1.5 text-sm font-bold text-[#5C1120]">
                  <span>{t(lang, 'grandTotal')}</span>
                  <span>{formatAmount(printInvoice.grandTotal, printInvoice.currency)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </PrintPreviewModal>

      <BarcodeCameraModal
        open={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        lang={lang}
        onDetected={handleBarcodeLookup}
      />

      <QuickPartyModal
        open={showQuickParty}
        onClose={() => setShowQuickParty(false)}
        lang={lang}
        defaultCategory={
          mode === 'purchase' || kind === 'purchase' || kind === 'purchase_return'
            ? 'supplier'
            : 'customer'
        }
        onCreate={(p) => {
          onAddParty(p);
          setPartyId(p.id);
        }}
      />

      <QuickVaultModal
        open={showQuickVault}
        onClose={() => setShowQuickVault(false)}
        lang={lang}
        onCreate={(v) => {
          onAddVault(v);
          setVaultId(v.id);
        }}
      />

      {/* Admin Below-Cost Sale Confirmation Modal */}
      {pendingAdminConfirmInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/60 bg-white p-6 shadow-2xl dark:bg-[#1D1014]">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {lang === 'ar' ? 'تأكيد البيع بأقل من التكلفة' : 'Confirm Below-Cost Sale'}
              </h3>
            </div>
            <p className="mt-3 text-sm font-semibold text-neutral-700 dark:text-neutral-200">
              {t(lang, 'adminBelowCostConfirm')}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAdminConfirmInvoice(null)}
                className="rounded-xl border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => commitPreparedInvoice(pendingAdminConfirmInvoice)}
                className="rounded-xl bg-[#5C1120] px-5 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
              >
                {lang === 'ar' ? 'نعم، متابعة وحفظ الفاتورة' : 'Yes, Continue & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
