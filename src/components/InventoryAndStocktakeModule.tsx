import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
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
  StockTransfer,
  StockTransferLine,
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
  onAddStockTransfer?: (transfer: StockTransfer) => void;
  onDeleteStockTransfer?: (id: string) => void;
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
  onAddStockTransfer,
  onDeleteStockTransfer,
  onAddDamageVoucher,
  onDeleteDamageVoucher,
  onAddParty,
}) => {
  const isAdmin = state.settings.userRole === 'Admin';
  const branches = state.branches && state.branches.length > 0 ? state.branches : [];
  const defaultBranchId = state.settings.activeBranchId || branches[0]?.id || 'branch-main';

  // Inventory Item Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<ItemKind>('stock');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('');
  const [itemBranchId, setItemBranchId] = useState(defaultBranchId);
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

  // Stock Transfer State
  const [fromBranchId, setFromBranchId] = useState(branches[0]?.id || defaultBranchId);
  const [toBranchId, setToBranchId] = useState(
    branches[1]?.id || branches[0]?.id || defaultBranchId
  );
  const [transferItemId, setTransferItemId] = useState('');
  const [transferQty, setTransferQty] = useState('1');
  const [transferLines, setTransferLines] = useState<StockTransferLine[]>([]);
  const [transferNotes, setTransferNotes] = useState('');
  const [transferError, setTransferError] = useState('');
  const [transferSuccess, setTransferSuccess] = useState('');

  // Smart Stocktake & Manual Adjustment State
  const [adjustMode, setAdjustMode] = useState<'delta' | 'actual'>('delta');
  const [draftEntries, setDraftEntries] = useState<
    Record<string, { value: string; reason: string }>
  >({});
  const [stocktakeNotes, setStocktakeNotes] = useState('');
  const [stocktakeSuccess, setStocktakeSuccess] = useState('');

  const getItemBranchQty = (item: InventoryItem, branchId: string): number => {
    if (item.kind !== 'stock') return 0;
    if (item.branchStocks && Object.prototype.hasOwnProperty.call(item.branchStocks, branchId)) {
      return Number(item.branchStocks[branchId] || 0);
    }
    const mainId = branches[0]?.id || 'branch-main';
    if (!item.branchStocks || Object.keys(item.branchStocks).length === 0) {
      return branchId === mainId ? item.quantity || 0 : 0;
    }
    return 0;
  };

  const resetForm = () => {
    setEditingId(null);
    setKind('stock');
    setName('');
    setSku('');
    setBarcode('');
    setCategory('');
    setItemBranchId(defaultBranchId);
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
    const targetB =
      item.branchStocks?.[defaultBranchId] !== undefined
        ? defaultBranchId
        : branches[0]?.id || 'branch-main';
    setItemBranchId(targetB);
    setQuantity(String(item.kind === 'stock' ? getItemBranchQty(item, targetB) : item.quantity));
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

    const existingItem = editingId ? state.inventory.find((x) => x.id === editingId) : undefined;
    const activeB = itemBranchId || branches[0]?.id || 'branch-main';
    const nextBranchStocks: Record<string, number> = {
      ...(existingItem?.branchStocks || {}),
    };
    const enteredQty = kind === 'service' ? 0 : Number(quantity) || 0;
    if (kind === 'stock') {
      nextBranchStocks[activeB] = enteredQty;
    }
    const totalQty =
      kind === 'service'
        ? 0
        : Object.values(nextBranchStocks).reduce((s, v) => s + (Number(v) || 0), 0);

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
      quantity: totalQty,
      branchStocks: kind === 'stock' ? nextBranchStocks : undefined,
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

  const handleAddTransferLine = () => {
    setTransferError('');
    if (!fromBranchId || !toBranchId) {
      setTransferError(
        lang === 'ar'
          ? 'يرجى اختيار الفرع المرسل والفرع المستلم'
          : 'Please select source and target branches'
      );
      return;
    }
    if (fromBranchId === toBranchId) {
      setTransferError(
        lang === 'ar'
          ? 'لا يمكن التحويل إلى نفس الفرع، اختر فرعاً آخر'
          : 'Source and target branches must be different'
      );
      return;
    }
    const found = stockItems.find((x) => x.id === transferItemId);
    if (!found) return;
    const qty = Math.max(0, Number(transferQty) || 0);
    if (qty <= 0) {
      setTransferError(lang === 'ar' ? 'أدخل كمية صحيحة أكبر من صفر' : 'Enter a valid quantity');
      return;
    }

    const availableInSource = getItemBranchQty(found, fromBranchId);
    const alreadyQueued = transferLines
      .filter((l) => l.itemId === found.id)
      .reduce((s, l) => s + l.quantity, 0);

    if (qty + alreadyQueued > availableInSource) {
      setTransferError(
        lang === 'ar'
          ? `الكمية المتوفرة في الفرع المرسل هي (${availableInSource}) فقط`
          : `Only ${availableInSource} available in source branch`
      );
      return;
    }

    setTransferLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === found.id);
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx ? { ...l, quantity: l.quantity + qty } : l
        );
      }
      return [
        ...prev,
        {
          itemId: found.id,
          sku: found.sku,
          itemName: found.name,
          quantity: qty,
          costPrice: found.costPrice,
        },
      ];
    });
    setTransferItemId('');
    setTransferQty('1');
  };

  const handleSaveTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError('');
    if (!onAddStockTransfer || transferLines.length === 0) return;
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      setTransferError(
        lang === 'ar' ? 'تأكد من اختيار فرعين مختلفين' : 'Select two different branches'
      );
      return;
    }
    const fromB = branches.find((b) => b.id === fromBranchId);
    const toB = branches.find((b) => b.id === toBranchId);
    if (!fromB || !toB) return;

    const transfer: StockTransfer = {
      id: generateId('trf'),
      transferNo: `TRF-${String((state.stockTransfers || []).length + 101)}`,
      date: new Date().toISOString().slice(0, 10),
      fromBranchId: fromB.id,
      fromBranchName: fromB.name,
      toBranchId: toB.id,
      toBranchName: toB.name,
      lines: transferLines,
      notes: transferNotes.trim(),
      createdBy: state.settings.userName,
      createdAt: new Date().toISOString(),
    };

    onAddStockTransfer(transfer);
    setTransferLines([]);
    setTransferNotes('');
    setTransferSuccess(
      lang === 'ar'
        ? 'تم تنفيذ التحويل المخزني وتحديث أرصدة الفروع بنجاح'
        : 'Stock transfer completed and branch balances updated'
    );
    setTimeout(() => setTransferSuccess(''), 3000);
  };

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
      {/* Section Switcher */}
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
          onClick={() => onChangeSubTab('transfers')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            subTab === 'transfers'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/30 dark:text-neutral-300'
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          {lang === 'ar' ? 'التحويل المخزني' : 'Stock Transfers'}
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
      ) : subTab === 'transfers' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveTransfer}
            className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
                <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {lang === 'ar'
                    ? 'سند تحويل مخزني بين الفروع'
                    : 'Inter-Branch Stock Transfer'}
                </h2>
              </div>
            </div>

            {branches.length < 2 && (
              <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-50 p-3 text-xs font-semibold text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                {lang === 'ar'
                  ? 'ملاحظة: أضف فرعاً إضافياً من إدارة الفروع لتفعيل التحويل بين فرعين أو أكثر.'
                  : 'Note: Add another branch in branch management to transfer stock between branches.'}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {lang === 'ar' ? 'من فرع (المرسل)' : 'From Branch (Source)'}
                </label>
                <select
                  value={fromBranchId}
                  onChange={(e) => {
                    setFromBranchId(e.target.value);
                    setTransferLines([]);
                  }}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {lang === 'ar' ? 'إلى فرع (المستلم)' : 'To Branch (Destination)'}
                </label>
                <select
                  value={toBranchId}
                  onChange={(e) => setToBranchId(e.target.value)}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold">
                    {t(lang, 'itemName')}
                  </label>
                  <select
                    value={transferItemId}
                    onChange={(e) => setTransferItemId(e.target.value)}
                    className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-2.5 py-2 text-xs dark:bg-[#1D1014]"
                  >
                    <option value="">
                      {lang === 'ar'
                        ? '-- اختر صنفاً للتحويل --'
                        : '-- Select item to transfer --'}
                    </option>
                    {stockItems.map((it) => {
                      const bQty = getItemBranchQty(it, fromBranchId);
                      return (
                        <option key={it.id} value={it.id}>
                          {it.sku ? `[${it.sku}] ` : ''}
                          {it.name} ({lang === 'ar' ? 'متوفر بالفرع:' : 'Avail:'} {bQty})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold">
                    {t(lang, 'quantity')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={transferQty}
                    onChange={(e) => setTransferQty(e.target.value)}
                    className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-2.5 py-2 text-xs dark:bg-[#1D1014]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleAddTransferLine}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#C88A2E] py-2 text-xs font-bold text-white hover:bg-[#b57b24]"
                  >
                    <Plus className="h-4 w-4" />
                    {t(lang, 'addLine')}
                  </button>
                </div>
              </div>

              {transferError && (
                <div className="mt-2.5 rounded-xl border border-red-500 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {transferError}
                </div>
              )}

              {transferLines.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#C88A2E]/20 text-neutral-500">
                        <th className="py-1.5 text-start">{t(lang, 'skuCode')}</th>
                        <th className="py-1.5 text-start">{t(lang, 'itemName')}</th>
                        <th className="py-1.5 text-end">{t(lang, 'quantity')}</th>
                        <th className="py-1.5 text-end"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {transferLines.map((ln, idx) => (
                        <tr key={idx} className="border-b border-[#C88A2E]/10">
                          <td className="font-tabular py-2 font-semibold">{ln.sku}</td>
                          <td className="py-2 font-semibold">{ln.itemName}</td>
                          <td className="font-tabular py-2 text-end font-bold">{ln.quantity}</td>
                          <td className="py-2 text-end">
                            <button
                              type="button"
                              onClick={() =>
                                setTransferLines((p) => p.filter((_, i) => i !== idx))
                              }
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

            {transferSuccess && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white">
                <CheckCircle2 className="h-4 w-4" />
                {transferSuccess}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#C88A2E]/20 pt-4">
              <input
                type="text"
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                placeholder={
                  lang === 'ar' ? 'ملاحظات التحويل المخزني...' : 'Transfer notes...'
                }
                className="flex-1 min-w-[220px] rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2 text-xs dark:bg-[#140B0E]"
              />
              <button
                type="submit"
                disabled={transferLines.length === 0 || !onAddStockTransfer}
                className="flex items-center gap-2 rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] disabled:opacity-40"
              >
                <ArrowLeftRight className="h-4 w-4" />
                {lang === 'ar' ? 'اعتماد التحويل المخزني' : 'Confirm Transfer'}
              </button>
            </div>
          </form>

          {/* Transfers Log */}
          <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
            <h3 className="mb-3 text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {lang === 'ar' ? 'سجل التحويلات المخزنية' : 'Stock Transfers Log'} (
              {(state.stockTransfers || []).length})
            </h3>
            {(state.stockTransfers || []).length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">{t(lang, 'noDataYet')}</div>
            ) : (
              <div className="space-y-3">
                {(state.stockTransfers || []).map((trf) => (
                  <div
                    key={trf.id}
                    className="rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-4 text-xs dark:bg-[#140B0E]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span className="font-tabular text-[#5C1120] dark:text-[#F7E3B5]">
                        {trf.transferNo} · {trf.date} · {trf.fromBranchName} ← {trf.toBranchName}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-neutral-500">{trf.createdBy}</span>
                        {isAdmin && onDeleteStockTransfer && (
                          <button
                            type="button"
                            onClick={() => onDeleteStockTransfer(trf.id)}
                            className="rounded-lg p-1 text-red-600 hover:bg-red-50"
                            title={t(lang, 'delete')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {trf.lines.map((ln, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 dark:bg-[#1D1014]"
                        >
                          <span className="truncate font-semibold">
                            [{ln.sku}] {ln.itemName}
                          </span>
                          <span className="font-tabular font-bold">{ln.quantity}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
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
                  {branches.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {lang === 'ar' ? 'فرع الكمية' : 'Stock Branch'}
                      </label>
                      <select
                        value={itemBranchId}
                        onChange={(e) => {
                          const bId = e.target.value;
                          setItemBranchId(bId);
                          if (editingId) {
                            const ex = state.inventory.find((x) => x.id === editingId);
                            if (ex) setQuantity(String(getItemBranchQty(ex, bId)));
                          }
                        }}
                        className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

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
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'retailPriceLabel')}
                </label>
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
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'wholesalePriceLabel')}
                </label>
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
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'bulkWholesalePriceLabel')}
                </label>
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
                            {it.kind === 'stock' && branches.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-neutral-600 dark:text-neutral-300">
                                {branches.map((b) => (
                                  <span
                                    key={b.id}
                                    className="font-tabular rounded bg-[#FCFAF7] px-1.5 py-0.5 border border-[#C88A2E]/25 dark:bg-[#140B0E]"
                                  >
                                    {b.name}: <strong>{getItemBranchQty(it, b.id)}</strong>
                                  </span>
                                ))}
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
                              {lang === 'ar' ? 'جملة:' : 'WS:'}{' '}
                              {formatAmount(it.wholesalePrice ?? it.salePrice)} ·{' '}
                              {lang === 'ar' ? 'ج.ج:' : 'BWS:'}{' '}
                              {formatAmount(it.bulkWholesalePrice ?? it.salePrice)} · VIP:{' '}
                              {formatAmount(it.vipPrice ?? it.salePrice)}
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
        /* Section 2: Smart Stocktake & Manual Adjustment */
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
                                placeholder={
                                  adjustMode === 'delta' ? '+0 / -0' : String(item.quantity)
                                }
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
                                  {deltaQty > 0
                                    ? `+${deltaQty} (${t(lang, 'surplus')})`
                                    : deltaQty < 0
                                    ? `${deltaQty} (${t(lang, 'shortage')})`
                                    : t(lang, 'matched')}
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
                      lang === 'ar'
                        ? 'ملاحظات محضر الجرد العام...'
                        : 'General stocktake notes...'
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
                            {ln.systemQty} → {ln.actualQty} (
                            {ln.deltaQty >= 0 ? `+${ln.deltaQty}` : ln.deltaQty})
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
