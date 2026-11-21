import React, { useState } from 'react';
import { AlertOctagon, Camera, Lock, Plus, Printer, ScanBarcode, Trash2 } from 'lucide-react';
import {
  DamageVoucher,
  Language,
  MizanDatabaseState,
  Party,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { zeroBalances } from '../db/storage';
import { formatAmount, generateId } from '../utils/formatters';
import { BarcodeCameraModal } from './BarcodeCameraModal';
import { PrintPreviewModal } from './DocumentHeaderFooter';

interface DamageVoucherSectionProps {
  state: MizanDatabaseState;
  lang: Language;
  onAddDamageVoucher: (dv: DamageVoucher) => void;
  onDeleteDamageVoucher: (id: string) => void;
  onAddParty: (party: Party) => void;
}

export const DamageVoucherSection: React.FC<DamageVoucherSectionProps> = ({
  state,
  lang,
  onAddDamageVoucher,
  onDeleteDamageVoucher,
  onAddParty,
}) => {
  const isAdmin = state.settings.userRole === 'Admin';
  const stockItems = state.inventory.filter((it) => it.kind === 'stock');

  const damageAccounts = state.parties.filter(
    (p) => p.category === 'expense' || p.category === 'other'
  );

  const [itemId, setItemId] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeError, setBarcodeError] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);

  const [qty, setQty] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [reason, setReason] = useState('');
  const [damageAccountId, setDamageAccountId] = useState(
    damageAccounts[0]?.id || 'auto_damage_account'
  );
  const [printVoucher, setPrintVoucher] = useState<DamageVoucher | null>(null);

  const selectedItem = state.inventory.find((x) => x.id === itemId);
  const qtyNum = Math.max(0.01, Number(qty) || 0);
  const costNum = unitCost !== '' ? Number(unitCost) || 0 : selectedItem?.costPrice || 0;
  const totalCost = Number((qtyNum * costNum).toFixed(2));

  const selectItemByBarcode = (code: string) => {
    const clean = code.trim().toLowerCase();
    if (!clean) return;
    const hit = stockItems.find(
      (it) =>
        it.barcode.toLowerCase() === clean ||
        it.sku.toLowerCase() === clean ||
        it.name.toLowerCase().includes(clean)
    );
    if (!hit) {
      setBarcodeError(t(lang, 'barcodeNotFound'));
      return;
    }
    setBarcodeError('');
    setBarcodeInput('');
    setItemId(hit.id);
    setUnitCost(String(hit.costPrice));
  };

  const handlePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || qtyNum <= 0) return;

    const today = new Date().toISOString().slice(0, 10);
    let targetAccountId = damageAccountId;
    let targetAccountName =
      state.parties.find((p) => p.id === damageAccountId)?.name ||
      (lang === 'ar' ? 'حساب التوالف' : 'Damaged Goods Expense');

    // Auto-create "حساب التوالف" expense account if user hasn't created one yet
    if (damageAccountId === 'auto_damage_account') {
      const existingAuto = state.parties.find(
        (p) =>
          p.category === 'expense' &&
          (p.name.includes('التوالف') || p.name.toLowerCase().includes('damage'))
      );
      if (existingAuto) {
        targetAccountId = existingAuto.id;
        targetAccountName = existingAuto.name;
      } else {
        const created: Party = {
          id: generateId('party'),
          name: lang === 'ar' ? 'حساب التوالف وإتلاف البضاعة' : 'Damaged Goods Expense',
          phone: '',
          category: 'expense',
          notes:
            lang === 'ar'
              ? 'حساب تلقائي لقيد خسائر التلف والهالك'
              : 'Auto-managed inventory damage expense account',
          balances: zeroBalances(),
          createdAt: today,
        };
        onAddParty(created);
        targetAccountId = created.id;
        targetAccountName = created.name;
      }
    }

    const voucher: DamageVoucher = {
      id: generateId('dmg'),
      voucherNo: `DMG-${String((state.damageVouchers?.length || 0) + 101)}`,
      date: today,
      itemId: selectedItem.id,
      itemName: selectedItem.name,
      sku: selectedItem.sku,
      quantity: qtyNum,
      unitCost: costNum,
      totalCost,
      currency: selectedItem.currency,
      reason:
        reason.trim() || (lang === 'ar' ? 'تلف بضاعة / هالك مخزني' : 'Damaged stock write-off'),
      damageAccountId: targetAccountId,
      damageAccountName: targetAccountName,
      createdBy: state.settings.userName,
      createdAt: today,
    };

    onAddDamageVoucher(voucher);
    setItemId('');
    setQty('1');
    setUnitCost('');
    setReason('');
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handlePost}
        className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-red-600" />
            <div>
              <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {t(lang, 'damageVoucherTitle')}
              </h2>
              <p className="text-xs text-neutral-500">
                {lang === 'ar'
                  ? 'يتم خصم الكمية التالفة من المخزون وترحيل قيمتها بالتكلفة إلى حساب التوالف تلقائياً.'
                  : 'Automatically deducts damaged quantity from stock and posts cost value to the Damage Expense account.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCameraScanner(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[#E5A93C] px-3.5 py-2 text-xs font-bold text-[#4A0C18] hover:bg-[#F7E3B5] whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4" />
            {t(lang, 'scanBarcodeCamera')}
          </button>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <ScanBarcode className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-[#C88A2E]" />
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  selectItemByBarcode(barcodeInput);
                }
              }}
              placeholder={t(lang, 'fastBarcodePlaceholder')}
              className="font-tabular w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] py-2 ps-9 pe-3 text-xs dark:bg-[#140B0E]"
            />
          </div>
          {barcodeError && <span className="self-center text-xs text-red-600">{barcodeError}</span>}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'itemName')} *</label>
            <select
              required
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value);
                const found = stockItems.find((x) => x.id === e.target.value);
                if (found) setUnitCost(String(found.costPrice));
              }}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            >
              <option value="">
                {lang === 'ar' ? '-- اختر الصنف المخزني --' : '-- Select Stock Item --'}
              </option>
              {stockItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({t(lang, 'quantity')}: {it.quantity} · {formatAmount(it.costPrice, it.currency)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'damagedQty')} *</label>
            <input
              type="number"
              step="any"
              min={0.01}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs font-bold dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'costPrice')}</label>
            <input
              type="number"
              step="any"
              min={0}
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'damageAccountLabel')}</label>
            <select
              value={damageAccountId}
              onChange={(e) => setDamageAccountId(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            >
              <option value="auto_damage_account">
                {lang === 'ar' ? 'حساب التوالف (تلقائي)' : 'Damaged Goods Expense (Auto)'}
              </option>
              {damageAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'damageReason')}</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'مثال: تلف أثناء النقل / انتهاء الصلاحية / كسر...'
                  : 'e.g. Broken / Expired / Damaged in transit...'
              }
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            />
          </div>

          <div className="lg:col-span-2 flex items-end justify-between gap-3">
            <div>
              <div className="text-[11px] text-neutral-500">{t(lang, 'damageCostTotal')}</div>
              <div className="font-tabular text-base font-extrabold text-red-600">
                {formatAmount(totalCost, selectedItem?.currency || state.settings.defaultCurrency)}
              </div>
            </div>
            <button
              type="submit"
              disabled={!selectedItem}
              className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {t(lang, 'saveDamageVoucher')}
            </button>
          </div>
        </div>
      </form>

      {/* Damage Vouchers Log */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <h3 className="mb-3 text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
          {t(lang, 'subDamageVoucher')} ({state.damageVouchers?.length || 0})
        </h3>
        {!state.damageVouchers || state.damageVouchers.length === 0 ? (
          <div className="py-8 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                  <th className="py-2 px-2 text-start">#</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'date')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'itemName')}</th>
                  <th className="py-2 px-2 text-end">{t(lang, 'damagedQty')}</th>
                  <th className="py-2 px-2 text-end">{t(lang, 'damageCostTotal')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'damageAccountLabel')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'damageReason')}</th>
                  <th className="py-2 px-2 text-end">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {state.damageVouchers.map((dv) => (
                  <tr key={dv.id} className="hover:bg-[#F7E3B5]/10">
                    <td className="font-tabular py-2.5 px-2 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                      {dv.voucherNo}
                    </td>
                    <td className="font-tabular py-2.5 px-2">{dv.date}</td>
                    <td className="py-2.5 px-2 font-semibold">{dv.itemName}</td>
                    <td className="font-tabular py-2.5 px-2 text-end font-bold text-red-600">
                      -{dv.quantity}
                    </td>
                    <td className="font-tabular py-2.5 px-2 text-end font-bold">
                      {formatAmount(dv.totalCost, dv.currency)}
                    </td>
                    <td className="py-2.5 px-2">{dv.damageAccountName}</td>
                    <td className="py-2.5 px-2 max-w-[180px] truncate">{dv.reason}</td>
                    <td className="py-2.5 px-2">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPrintVoucher(dv)}
                          className="rounded-lg border border-[#C88A2E]/40 p-1.5 text-[#5C1120] dark:text-[#F7E3B5]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => onDeleteDamageVoucher(dv.id)}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="p-1.5 text-neutral-400">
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

      <PrintPreviewModal
        open={!!printVoucher}
        onClose={() => setPrintVoucher(null)}
        identity={state.businessIdentity}
        lang={lang}
        title={t(lang, 'subDamageVoucher')}
        docNumber={printVoucher?.voucherNo}
        docDate={printVoucher?.date}
        shareSummary={
          printVoucher
            ? `${t(lang, 'subDamageVoucher')} #${printVoucher.voucherNo}\n${printVoucher.itemName} (${printVoucher.quantity}) = ${formatAmount(
                printVoucher.totalCost,
                printVoucher.currency
              )}\n${printVoucher.reason}`
            : ''
        }
      >
        {printVoucher && (
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4 text-sm">
            <div>
              <span className="text-neutral-500">{t(lang, 'itemName')}: </span>
              <strong>{printVoucher.itemName}</strong>
            </div>
            <div>
              <span className="text-neutral-500">{t(lang, 'damagedQty')}: </span>
              <strong className="font-tabular text-red-600">{printVoucher.quantity}</strong>
            </div>
            <div>
              <span className="text-neutral-500">{t(lang, 'damageCostTotal')}: </span>
              <strong className="font-tabular text-[#5C1120]">
                {formatAmount(printVoucher.totalCost, printVoucher.currency)}
              </strong>
            </div>
            <div>
              <span className="text-neutral-500">{t(lang, 'damageAccountLabel')}: </span>
              <strong>{printVoucher.damageAccountName}</strong>
            </div>
            <div className="col-span-2">
              <span className="text-neutral-500">{t(lang, 'damageReason')}: </span>
              <strong>{printVoucher.reason}</strong>
            </div>
          </div>
        )}
      </PrintPreviewModal>

      <BarcodeCameraModal
        open={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        lang={lang}
        onDetected={selectItemByBarcode}
      />
    </div>
  );
};
