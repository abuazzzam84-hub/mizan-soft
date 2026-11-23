import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Lock,
  Package,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CurrencyCode,
  DamageVoucher,
  InventoryItem,
  InventorySubTab,
  ItemKind,
  Language,
  MizanDatabaseState,
  Party,
  StocktakeLine,
  StocktakeRecord,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { formatAmount, generateId } from '../utils/formatters';
import { BarcodeCameraModal } from './BarcodeCameraModal';
import { DamageVoucherSection } from './DamageVoucherSection';

interface InventoryModuleProps {
  state: MizanDatabaseState;
  lang: Language;
  subTab: InventorySubTab;
  onChangeSubTab: (sub: InventorySubTab) => void;
  onSaveItem: (item: InventoryItem) => void;
  onDeleteItem: (id: string) => void;
  onApproveStocktake: (record: StocktakeRecord) => void;
  onAddDamageVoucher: (dv: DamageVoucher) => void;
  onDeleteDamageVoucher: (id: string) => void;
  onAddParty: (party: Party) => void;
}

export const InventoryAndStocktakeModule: React.FC<InventoryModuleProps> = ({
  state,
  lang,
  subTab,
  onChangeSubTab,
  onSaveItem,
  onDeleteItem,
  onApproveStocktake,
  onAddDamageVoucher,
  onDeleteDamageVoucher,
  onAddParty,
}) => {
  const isAdmin = state.settings.userRole === 'Admin';
  // Inventory Item Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<ItemKind>('stock');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [minStock, setMinStock] = useState('3');
  const [costPrice, setCostPrice] = useState('0');
  const [retailPrice, setRetailPrice] = useState('0');
  const [wholesalePrice, setWholesalePrice] = useState('0');
  const [bulkWholesalePrice, setBulkWholesalePrice] = useState('0');
  const [vipPrice, setVipPrice] = useState('0');
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.settings.defaultCurrency || 'YER'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [cameraTarget, setCameraTarget] = useState<'form' | 'search' | null>(null);

  // Smart Stocktake & Manual Adjustment State
  const [adjustMode, setAdjustMode] = useState<'delta' | 'actual'>('delta');
  const [draftEntries, setDraftEntries] = useState<
    Record<string, { value: string; reason: string }>
  >({});
  const [stocktakeNotes, setStocktakeNotes] = useState('');
  const [stocktakeSuccess, setStocktakeSuccess] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setKind('stock');
    setName('');
    setSku('');
    setBarcode('');
    setCategory('');
    setQuantity('0');
    setMinStock('3');
    setCostPrice('0');
    setRetailPrice('0');
    setWholesalePrice('0');
    setBulkWholesalePrice('0');
    setVipPrice('0');
  };

  const handleEditItem = (item: InventoryItem) => {
    setEditingId(item.id);
    setKind(item.kind);
    setName(item.name);
    setSku(item.sku);
    setBarcode(item.barcode);
    setCategory(item.category);
    setQuantity(String(item.quantity));
    setMinStock(String(item.minStock));
    setCostPrice(String(item.costPrice));
    const ret = item.retailPrice ?? item.salePrice;
    setRetailPrice(String(ret));
    setWholesalePrice(String(item.wholesalePrice ?? ret));
    setBulkWholesalePrice(String(item.bulkWholesalePrice ?? ret));
    setVipPrice(String(item.vipPrice ?? ret));
    setCurrency(item.currency);
  };

  const handleSubmitItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const retailNum = Number(retailPrice) || 0;
    const wholesaleNum = wholesalePrice.trim() !== '' ? Number(wholesalePrice) || 0 : retailNum;
    const bulkNum =
      bulkWholesalePrice.trim() !== '' ? Number(bulkWholesalePrice) || 0 : wholesaleNum;
    const vipNum = vipPrice.trim() !== '' ? Number(vipPrice) || 0 : retailNum;

    const item: InventoryItem = {
      id: editingId || generateId('item'),
      sku: sku.trim() || `SKU-${state.inventory.length + 101}`,
      barcode: barcode.trim(),
      name: name.trim(),
      category:
        category.trim() ||
        (kind === 'stock'
          ? lang === 'ar'
            ? 'قطع غيار'
            : 'Spare Parts'
          : lang === 'ar'
          ? 'خدمات'
          : 'Services'),
      kind,
      quantity: kind === 'service' ? 0 : Number(quantity) || 0,
      minStock: kind === 'service' ? 0 : Number(minStock) || 0,
      costPrice: Number(costPrice) || 0,
      salePrice: retailNum,
      retailPrice: retailNum,
      wholesalePrice: wholesaleNum,
      bulkWholesalePrice: bulkNum,
      vipPrice: vipNum,
      currency,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onSaveItem(item);
    resetForm();
  };

  const stockItems = state.inventory.filter((it) => it.kind === 'stock');

  const computeStocktakeRow = (item: InventoryItem) => {
    const draft = draftEntries[item.id];
    const rawStr = draft?.value ?? '';
    const reason = draft?.reason ?? '';

    let actualQty = item.quantity;
    let deltaQty = 0;

    if (rawStr.trim() !== '') {
      const num = Number(rawStr);
      if (Number.isFinite(num)) {
        if (adjustMode === 'delta') {
          deltaQty = num;
          actualQty = item.quantity + num;
        } else {
          actualQty = num;
          deltaQty = num - item.quantity;
        }
      }
    }

    const varianceValue = Number((deltaQty * item.costPrice).toFixed(2));
    return { actualQty, deltaQty, varianceValue, reason, rawStr };
  };

  const handleApproveStocktake = () => {
    const lines: StocktakeLine[] = [];
    for (const item of stockItems) {
      const { actualQty, deltaQty, varianceValue, reason, rawStr } = computeStocktakeRow(item);
      if (deltaQty !== 0 || rawStr.trim() !== '') {
        lines.push({
          itemId: item.id,
          itemName: item.name,
          sku: item.sku,
          currency: item.currency,
          systemQty: item.quantity,
          actualQty,
          deltaQty,
          costPrice: item.costPrice,
          varianceValue,
          reason:
            reason.trim() ||
            (deltaQty > 0
              ? lang === 'ar'
                ? 'تسوية زيادة جرد'
                : 'Surplus adjustment'
              : deltaQty < 0
              ? lang === 'ar'
                ? 'تسوية نقص جرد'
                : 'Shortage adjustment'
              : lang === 'ar'
              ? 'مطابق للجرد'
              : 'Matched count'),
        });
      }
    }

    if (lines.length === 0) return;

    const record: StocktakeRecord = {
      id: generateId('stk'),
      referenceNo: `STK-${String(state.stocktakes.length + 101)}`,
      date: new Date().toISOString().slice(0, 10),
      createdBy: state.settings.userName,
      notes: stocktakeNotes.trim(),
      lines,
      totalVarianceItems: lines.filter((l) => l.deltaQty !== 0).length,
    };

    onApproveStocktake(record);
    setDraftEntries({});
    setStocktakeNotes('');
    setStocktakeSuccess(
      lang === 'ar'
        ? 'تم اعتماد تسوية الجرد وتحديث كميات المخزون رسمياً'
        : 'Stocktake approved and inventory quantities updated officially'
    );
    setTimeout(() => setStocktakeSuccess(''), 3000);
  };

  const filteredItems = state.inventory.filter((it) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      it.name.toLowerCase().includes(q) ||
      it.sku.toLowerCase().includes(q) ||
      it.barcode.toLowerCase().includes(q) ||
      it.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Section Switcher: 1) Inventory & Items | 2) Smart Stocktake | 3) Goods Damage Voucher */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#C88A2E]/35 bg-white p-2 dark:bg-[#1D1014]">
        <button
          type="button"
          onClick={() => onChangeSubTab('items')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            subTab === 'items'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
          }`}
        >
          <Package className="h-4 w-4" />
          {t(lang, 'subInventoryItems')}
        </button>

        <button
          type="button"
          onClick={() => onChangeSubTab('stocktake')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            subTab === 'stocktake'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" />
          {t(lang, 'subStocktake')}
        </button>

        <button
          type="button"
          onClick={() => onChangeSubTab('damage')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            subTab === 'damage'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
          }`}
        >
          <AlertOctagon className="h-4 w-4" />
          {t(lang, 'subDamageVoucher')}
        </button>
      </div>

      {subTab === 'damage' ? (
        <DamageVoucherSection
          state={state}
          lang={lang}
          onAddDamageVoucher={onAddDamageVoucher}
          onDeleteDamageVoucher={onDeleteDamageVoucher}
          onAddParty={onAddParty}
        />
      ) : subTab === 'items' ? (
        <>
          {/* Section 1: Inventory & Items Management */}
          <form
            onSubmit={handleSubmitItem}
            className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
              <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {editingId ? t(lang, 'edit') : t(lang, 'addItem')}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-neutral-500 hover:text-neutral-800"
                >
                  {t(lang, 'cancel')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'classification')}</label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as ItemKind)}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                >
                  <option value="stock">{t(lang, 'itemKindStock')}</option>
                  <option value="service">{t(lang, 'itemKindService')}</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'itemName')} *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'itemCategory')}</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={lang === 'ar' ? 'شاشات / بطاريات / صيانة' : 'Screens / Batteries'}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'skuCode')}</label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'barcode')}</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                  />
                  <button
                    type="button"
                    onClick={() => setCameraTarget('form')}
                    title={t(lang, 'scanBarcodeCamera')}
                    className="rounded-lg bg-[#E5A93C] px-2.5 text-[#4A0C18] hover:bg-[#F7E3B5] shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {kind === 'stock' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">{t(lang, 'quantity')}</label>
                    <input
                      type="number"
                      step="any"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">{t(lang, 'minStock')}</label>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'costPrice')}</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'retailPriceLabel')}</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'wholesalePriceLabel')}</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'bulkWholesalePriceLabel')}</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={bulkWholesalePrice}
                  onChange={(e) => setBulkWholesalePrice(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'vipPriceLabel')}</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={vipPrice}
                  onChange={(e) => setVipPrice(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                />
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
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
              >
                <Plus className="h-4 w-4" />
                {editingId ? t(lang, 'save') : t(lang, 'addItem')}
              </button>
            </div>
          </form>

          {/* Items Table */}
          <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {t(lang, 'subInventoryItems')} ({state.inventory.length})
              </h3>
              <div className="flex items-center gap-2">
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
                <button
                  type="button"
                  onClick={() => setCameraTarget('search')}
                  className="flex items-center gap-1 rounded-xl bg-[#E5A93C] px-3 py-2 text-xs font-bold text-[#4A0C18] hover:bg-[#F7E3B5] whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  {t(lang, 'scanBarcodeCamera')}
                </button>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                      <th className="py-2.5 px-2 text-start">{t(lang, 'skuCode')}</th>
                      <th className="py-2.5 px-2 text-start">{t(lang, 'itemName')}</th>
                      <th className="py-2.5 px-2 text-start">{t(lang, 'classification')}</th>
                      <th className="py-2.5 px-2 text-start">{t(lang, 'itemCategory')}</th>
                      <th className="py-2.5 px-2 text-end">{t(lang, 'quantity')}</th>
                      <th className="py-2.5 px-2 text-end">{t(lang, 'costPrice')}</th>
                      <th className="py-2.5 px-2 text-end">{t(lang, 'salePrice')}</th>
                      <th className="py-2.5 px-2 text-end">{t(lang, 'actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C88A2E]/15">
                    {filteredItems.map((it) => {
                      const isLow = it.kind === 'stock' && it.quantity <= it.minStock;
                      return (
                        <tr key={it.id} className="hover:bg-[#F7E3B5]/10">
                          <td className="font-tabular py-3 px-2 font-semibold">{it.sku}</td>
                          <td className="py-3 px-2">
                            <div className="font-bold">{it.name}</div>
                            {it.barcode && (
                              <div className="font-tabular text-[11px] text-neutral-500">
                                {it.barcode}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-2">
                            <select
                              value={it.kind}
                              disabled={!isAdmin}
                              onChange={(e) =>
                                onSaveItem({
                                  ...it,
                                  kind: e.target.value as ItemKind,
                                  updatedAt: new Date().toISOString().slice(0, 10),
                                })
                              }
                              className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2 py-1 text-[11px] font-bold dark:bg-[#140B0E] disabled:opacity-70"
                            >
                              <option value="stock">{t(lang, 'itemKindStock')}</option>
                              <option value="service">{t(lang, 'itemKindService')}</option>
                            </select>
                          </td>
                          <td className="py-3 px-2">{it.category}</td>
                          <td className="font-tabular py-3 px-2 text-end font-bold">
                            {it.kind === 'service' ? (
                              '∞'
                            ) : (
                              <span
                                className={
                                  isLow ? 'inline-flex items-center gap-1 text-red-600' : ''
                                }
                              >
                                {isLow && <AlertTriangle className="h-3.5 w-3.5" />}
                                {it.quantity}
                              </span>
                            )}
                          </td>
                          <td className="font-tabular py-3 px-2 text-end">
                            {formatAmount(it.costPrice, it.currency)}
                          </td>
                          <td className="font-tabular py-3 px-2 text-end">
                            <div className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                              {formatAmount(it.retailPrice ?? it.salePrice, it.currency)}
                            </div>
                            <div className="text-[10px] text-neutral-500">
                              {lang === 'ar' ? 'جملة:' : 'WS:'} {formatAmount(it.wholesalePrice ?? it.salePrice)} ·{' '}
                              {lang === 'ar' ? 'ج.ج:' : 'BWS:'} {formatAmount(it.bulkWholesalePrice ?? it.salePrice)} ·{' '}
                              VIP: {formatAmount(it.vipPrice ?? it.salePrice)}
                            </div>
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex justify-end gap-1">
                              {isAdmin ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleEditItem(it)}
                                    className="rounded-lg border border-[#C88A2E]/35 p-1.5 text-[#5C1120] dark:text-[#F7E3B5]"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteItem(it.id)}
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Section 2: Smart Stocktake & Manual Adjustment (Completely Independent) */
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C88A2E]/20 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {t(lang, 'subStocktake')}
                </h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                  {lang === 'ar'
                    ? 'اختر طريقة التسوية اليدوية: إدخال مقدار الزيادة/النقص (+ / -) أو إدخال الكمية الفعلية في المحل لحساب الفرق فوراً.'
                    : 'Choose manual adjustment mode: enter delta (+ / -) or enter actual physical count to compute variance instantly.'}
                </p>
              </div>

              {/* Toggle Adjustment Mode */}
              <div className="flex rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-1 dark:bg-[#140B0E]">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustMode('delta');
                    setDraftEntries({});
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    adjustMode === 'delta'
                      ? 'bg-[#5C1120] text-[#F7E3B5]'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {t(lang, 'stocktakeModeDelta')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjustMode('actual');
                    setDraftEntries({});
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    adjustMode === 'actual'
                      ? 'bg-[#5C1120] text-[#F7E3B5]'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {t(lang, 'stocktakeModeActual')}
                </button>
              </div>
            </div>

            {stocktakeSuccess && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white">
                <CheckCircle2 className="h-4 w-4" />
                {stocktakeSuccess}
              </div>
            )}

            {stockItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-neutral-500">
                {lang === 'ar'
                  ? 'لا توجد أصناف مخزنية بعد — أضف أصنافاً مخزنية أولاً للبدء بالجرد.'
                  : 'No stock items yet — add stock items first to run a stocktake.'}
              </div>
            ) : (
              <>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                        <th className="py-2.5 px-2 text-start">{t(lang, 'itemName')}</th>
                        <th className="py-2.5 px-2 text-end">{t(lang, 'systemQty')}</th>
                        <th className="py-2.5 px-2 text-center">
                          {adjustMode === 'delta'
                            ? t(lang, 'adjustmentDelta')
                            : t(lang, 'actualQty')}
                        </th>
                        <th className="py-2.5 px-2 text-end">
                          {adjustMode === 'delta' ? t(lang, 'actualQty') : t(lang, 'variance')}
                        </th>
                        <th className="py-2.5 px-2 text-end">{t(lang, 'varianceValue')}</th>
                        <th className="py-2.5 px-2 text-start">{t(lang, 'adjustmentReason')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C88A2E]/15">
                      {stockItems.map((item) => {
                        const { actualQty, deltaQty, varianceValue, reason, rawStr } =
                          computeStocktakeRow(item);
                        return (
                          <tr key={item.id}>
                            <td className="py-3 px-2">
                              <div className="font-bold">{item.name}</div>
                              <div className="font-tabular text-[11px] text-neutral-500">
                                {item.sku} · {formatAmount(item.costPrice, item.currency)}
                              </div>
                            </td>
                            <td className="font-tabular py-3 px-2 text-end font-bold">
                              {item.quantity}
                            </td>
                            <td className="py-3 px-2 text-center">
                              <input
                                type="number"
                                step="any"
                                value={rawStr}
                                placeholder={adjustMode === 'delta' ? '+0 / -0' : String(item.quantity)}
                                onChange={(e) =>
                                  setDraftEntries((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      value: e.target.value,
                                      reason: prev[item.id]?.reason || '',
                                    },
                                  }))
                                }
                                className="font-tabular w-28 rounded-lg border border-[#C88A2E]/45 bg-[#FCFAF7] px-2.5 py-1.5 text-center font-bold dark:bg-[#140B0E]"
                              />
                            </td>
                            <td className="font-tabular py-3 px-2 text-end font-bold">
                              {adjustMode === 'delta' ? (
                                actualQty
                              ) : (
                                <span
                                  className={
                                    deltaQty > 0
                                      ? 'text-emerald-600'
                                      : deltaQty < 0
                                      ? 'text-red-600'
                                      : 'text-neutral-500'
                                  }
                                >
                                  {deltaQty > 0 ? `+${deltaQty} (${t(lang, 'surplus')})` : deltaQty < 0 ? `${deltaQty} (${t(lang, 'shortage')})` : t(lang, 'matched')}
                                </span>
                              )}
                            </td>
                            <td className="font-tabular py-3 px-2 text-end font-bold">
                              {formatAmount(varianceValue, item.currency)}
                            </td>
                            <td className="py-3 px-2">
                              <input
                                type="text"
                                value={reason}
                                placeholder={lang === 'ar' ? 'سبب التسوية...' : 'Reason...'}
                                onChange={(e) =>
                                  setDraftEntries((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      value: prev[item.id]?.value || '',
                                      reason: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full min-w-[160px] rounded-lg border border-[#C88A2E]/30 bg-[#FCFAF7] px-2.5 py-1.5 text-xs dark:bg-[#140B0E]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#C88A2E]/20 pt-4">
                  <input
                    type="text"
                    value={stocktakeNotes}
                    onChange={(e) => setStocktakeNotes(e.target.value)}
                    placeholder={
                      lang === 'ar' ? 'ملاحظات محضر الجرد العام...' : 'General stocktake notes...'
                    }
                    className="flex-1 min-w-[220px] rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2 text-xs dark:bg-[#140B0E]"
                  />
                  <button
                    type="button"
                    onClick={handleApproveStocktake}
                    className="flex items-center gap-2 rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    {t(lang, 'approveStocktake')}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Stocktake History Log */}
          <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
            <h3 className="mb-3 text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'stocktakeHistory')} ({state.stocktakes.length})
            </h3>
            {state.stocktakes.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">{t(lang, 'noDataYet')}</div>
            ) : (
              <div className="space-y-3">
                {state.stocktakes.map((stk) => (
                  <div
                    key={stk.id}
                    className="rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-4 text-xs dark:bg-[#140B0E]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span className="font-tabular text-[#5C1120] dark:text-[#F7E3B5]">
                        {stk.referenceNo} · {stk.date}
                      </span>
                      <span>
                        {stk.createdBy} · {stk.lines.length}{' '}
                        {lang === 'ar' ? 'أصناف تمت تسويتها' : 'adjusted items'}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {stk.lines.map((ln, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 dark:bg-[#1D1014]"
                        >
                          <span className="truncate font-semibold">{ln.itemName}</span>
                          <span className="font-tabular">
                            {ln.systemQty} → {ln.actualQty} ({ln.deltaQty >= 0 ? `+${ln.deltaQty}` : ln.deltaQty})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <BarcodeCameraModal
        open={cameraTarget !== null}
        onClose={() => setCameraTarget(null)}
        lang={lang}
        onDetected={(code) => {
          if (cameraTarget === 'form') setBarcode(code);
          else if (cameraTarget === 'search') setSearchTerm(code);
        }}
      />
    </div>
  );
};
