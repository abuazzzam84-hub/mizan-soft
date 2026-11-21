import React, { useEffect, useState } from 'react';
import {
  Camera,
  Edit3,
  Lock,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  Invoice,
  InvoiceKind,
  InvoiceLine,
  Language,
  MizanDatabaseState,
  Party,
  PaymentMethod,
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
  const [lineQty, setLineQty] = useState('1');
  const [linePrice, setLinePrice] = useState('');
  const [lineDiscount, setLineDiscount] = useState('0');

  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null);
  const [showQuickParty, setShowQuickParty] = useState(false);
  const [showQuickVault, setShowQuickVault] = useState(false);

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
      kind === 'purchase' || kind === 'purchase_return' ? found.costPrice : found.salePrice;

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

  const handleSelectInventoryItem = (itemId: string) => {
    setSelectedItemId(itemId);
    const found = state.inventory.find((x) => x.id === itemId);
    if (found) {
      const defaultPrice =
        kind === 'purchase' || kind === 'purchase_return' ? found.costPrice : found.salePrice;
      setLinePrice(String(defaultPrice));
    }
  };

  const handleAddLine = () => {
    const found = state.inventory.find((x) => x.id === selectedItemId);
    if (!found) return;
    const qty = Math.max(1, Number(lineQty) || 1);
    const price = Number(linePrice) || 0;
    const disc = Number(lineDiscount) || 0;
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

  const handleSubmitInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) return;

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

    // Preserve historical rate snapshot when editing or capture current rate for new invoice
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

    if (editingInvoiceId) {
      onUpdateInvoice(inv);
    } else {
      onSaveInvoice(inv);
    }
    resetForm();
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

        {/* Add Line Item Row + Fast Barcode & Camera Scanner */}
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
                    {it.name} ({it.kind === 'stock' ? `${it.quantity}` : 'Service'})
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
                onChange={(e) => setLinePrice(e.target.value)}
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
                disabled={!selectedItemId}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#C88A2E] py-2 text-xs font-bold text-white hover:bg-[#b57b24] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                {t(lang, 'addLine')}
              </button>
            </div>
          </div>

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
    </div>
  );
};
