import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  ClipboardPaste,
  Edit3,
  Lock,
  Mic,
  Paperclip,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  Language,
  MizanDatabaseState,
  Party,
  Remittance,
  RemittanceDirection,
  VaultChannel,
  Voucher,
  VoucherClassification,
  VoucherType,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { formatAmount, generateId, parseRemittanceMessage } from '../utils/formatters';
import { PrintPreviewModal } from './DocumentHeaderFooter';
import { QuickPartyModal, QuickVaultModal } from './QuickModals';

interface VouchersModuleProps {
  state: MizanDatabaseState;
  lang: Language;
  onAddVoucher: (voucher: Voucher) => void;
  onUpdateVoucher: (voucher: Voucher) => void;
  onDeleteVoucher: (id: string) => void;
  onAddParty: (party: Party) => void;
  onAddVault: (vault: VaultChannel) => void;
  onOpenDamageVoucher?: () => void;
}

export const VouchersModule: React.FC<VouchersModuleProps> = ({
  state,
  lang,
  onAddVoucher,
  onUpdateVoucher,
  onDeleteVoucher,
  onAddParty,
  onAddVault,
  onOpenDamageVoucher,
}) => {
  const isAdmin = state.settings.userRole === 'Admin';

  // Strictly separate 3 independent tabs: receipt | payment | journal
  const [activeTab, setActiveTab] = useState<VoucherType>('receipt');
  const [editingVoucherId, setEditingVoucherId] = useState<string | null>(null);
  const [editingVoucherNo, setEditingVoucherNo] = useState<string | null>(null);
  const [editingVoucherDate, setEditingVoucherDate] = useState<string | null>(null);

  // Shared form fields for Receipt & Payment
  const [vaultId, setVaultId] = useState('vault-main');
  const [partyId, setPartyId] = useState('none');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.settings.defaultCurrency || 'YER'
  );
  const [classification, setClassification] = useState<VoucherClassification>('cash');
  const [description, setDescription] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState('');
  const [listeningVoice, setListeningVoice] = useState(false);

  // Cross-currency settlement option inside Payment Voucher + Journal Exchange
  const [crossCurrencyPayment, setCrossCurrencyPayment] = useState(false);
  const [targetVaultId, setTargetVaultId] = useState('bank-kuraimi');
  const [targetPartyId, setTargetPartyId] = useState('none');
  const [targetCurrency, setTargetCurrency] = useState<CurrencyCode>('SAR');
  const [exchangeRate, setExchangeRate] = useState('1');

  const [printVoucher, setPrintVoucher] = useState<Voucher | null>(null);
  const [showQuickParty, setShowQuickParty] = useState(false);
  const [showQuickVault, setShowQuickVault] = useState(false);

  const srcAmount = Number(amount) || 0;
  const rateNum = Number(exchangeRate) || 1;
  const computedTargetAmount =
    currency === targetCurrency
      ? srcAmount
      : Number((srcAmount * rateNum).toFixed(2));

  const resetVoucherForm = () => {
    setEditingVoucherId(null);
    setEditingVoucherNo(null);
    setEditingVoucherDate(null);
    setAmount('');
    setDescription('');
    setAttachmentDataUrl(null);
    setAttachmentName('');
    setCrossCurrencyPayment(false);
  };

  const handleStartEditVoucher = (v: Voucher) => {
    if (!isAdmin) return;
    setActiveTab(v.type);
    setEditingVoucherId(v.id);
    setEditingVoucherNo(v.voucherNo);
    setEditingVoucherDate(v.date);
    setVaultId(v.vaultId);
    setPartyId(v.partyId);
    setAmount(String(v.amount));
    setCurrency(v.currency);
    setClassification(v.classification);
    setDescription(v.description);
    setAttachmentDataUrl(v.attachmentDataUrl || null);
    setAttachmentName(v.attachmentName || '');
    if (v.type === 'journal') {
      setTargetVaultId(v.targetVaultId || 'none');
      setTargetPartyId(v.targetPartyId || 'none');
      setTargetCurrency(v.targetCurrency || 'SAR');
      setExchangeRate(String(v.exchangeRate || 1));
    } else if (v.type === 'payment' && v.targetCurrency && v.targetCurrency !== v.currency) {
      setCrossCurrencyPayment(true);
      setTargetCurrency(v.targetCurrency);
      setExchangeRate(String(v.exchangeRate || 1));
    } else {
      setCrossCurrencyPayment(false);
    }
  };

  const startVoiceDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    setListeningVoice(true);
    rec.onresult = (event) => {
      const text = event.results[0][0].transcript;
      setDescription((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onend = () => setListeningVoice(false);
    rec.start();
  };

  const handleAttachment = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentDataUrl(reader.result);
        setAttachmentName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePostVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (srcAmount <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const party = state.parties.find((p) => p.id === partyId);
    const tParty = state.parties.find((p) => p.id === targetPartyId);
    const prefix = activeTab === 'receipt' ? 'RV' : activeTab === 'payment' ? 'PV' : 'JV';

    const existing = editingVoucherId
      ? state.vouchers.find((v) => v.id === editingVoucherId)
      : null;

    const voucher: Voucher = {
      id: editingVoucherId || generateId('vch'),
      voucherNo: editingVoucherNo || `${prefix}-${String(state.vouchers.length + 1001)}`,
      type: activeTab,
      date: editingVoucherDate || today,
      vaultId,
      partyId,
      partyName: party ? party.name : t(lang, 'withoutVault'),
      amount: srcAmount,
      currency,
      classification,
      description:
        description.trim() ||
        (activeTab === 'receipt'
          ? t(lang, 'voucherReceipt')
          : activeTab === 'payment'
          ? t(lang, 'voucherPayment')
          : t(lang, 'voucherJournal')),
      attachmentDataUrl,
      attachmentName,
      ...(activeTab === 'journal'
        ? {
            targetVaultId,
            targetPartyId,
            targetPartyName: tParty ? tParty.name : '',
            targetCurrency,
            exchangeRate: rateNum,
            targetAmount: computedTargetAmount,
          }
        : activeTab === 'payment' && crossCurrencyPayment
        ? {
            targetCurrency,
            exchangeRate: rateNum,
            targetAmount: computedTargetAmount,
          }
        : {}),
      createdAt: existing?.createdAt || today,
    };

    if (editingVoucherId) {
      onUpdateVoucher(voucher);
    } else {
      onAddVoucher(voucher);
    }
    resetVoucherForm();
  };

  const tabVouchers = state.vouchers.filter((v) => v.type === activeTab);

  return (
    <div className="space-y-6">
      {/* Three Independent Voucher Tabs */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#C88A2E]/35 bg-white p-2 sm:grid-cols-3 dark:bg-[#1D1014]">
        <button
          type="button"
          onClick={() => {
            setActiveTab('receipt');
            resetVoucherForm();
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition-colors ${
            activeTab === 'receipt'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/25 dark:text-neutral-300'
          }`}
        >
          <ArrowDownLeft className="h-4 w-4" />
          {t(lang, 'voucherReceipt')}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('payment');
            resetVoucherForm();
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition-colors ${
            activeTab === 'payment'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/25 dark:text-neutral-300'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          {t(lang, 'voucherPayment')}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('journal');
            resetVoucherForm();
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition-colors ${
            activeTab === 'journal'
              ? 'bg-[#5C1120] text-[#F7E3B5]'
              : 'text-neutral-700 hover:bg-[#F7E3B5]/25 dark:text-neutral-300'
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          {t(lang, 'voucherJournal')}
        </button>
      </div>

      {/* Voucher Entry Form */}
      <form
        onSubmit={handlePostVoucher}
        className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#C88A2E]/20 pb-3">
          <h2 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {editingVoucherId
              ? `${t(lang, 'edit')}: ${editingVoucherNo}`
              : activeTab === 'receipt'
              ? t(lang, 'voucherReceipt')
              : activeTab === 'payment'
              ? t(lang, 'voucherPayment')
              : t(lang, 'voucherJournal')}
          </h2>
          <div className="flex items-center gap-2">
            {onOpenDamageVoucher && (
              <button
                type="button"
                onClick={onOpenDamageVoucher}
                className="rounded-lg border border-red-500/40 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100 dark:bg-red-950/30 dark:text-red-300"
              >
                {t(lang, 'subDamageVoucher')}
              </button>
            )}
            {editingVoucherId && (
              <button
                type="button"
                onClick={resetVoucherForm}
                className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold"
              >
                <X className="h-3.5 w-3.5" />
                {t(lang, 'cancel')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold">
              <span>{activeTab === 'journal' ? t(lang, 'fromVault') : t(lang, 'selectVault')}</span>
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
              <span>{activeTab === 'journal' ? t(lang, 'fromParty') : t(lang, 'selectParty')}</span>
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
              <option value="none">{t(lang, 'withoutVault')}</option>
              {state.parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'amount')} *</label>
            <input
              type="number"
              step="any"
              min={0.01}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm font-bold dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              {activeTab === 'journal' ? t(lang, 'sourceCurrency') : t(lang, 'currency')}
            </label>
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

          {activeTab !== 'journal' ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'classification')}</label>
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as VoucherClassification)}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                >
                  <option value="cash">{t(lang, 'classCash')}</option>
                  <option value="balances">{t(lang, 'classBalances')}</option>
                  <option value="receivables_payables">{t(lang, 'classReceivables')}</option>
                </select>
              </div>

              {activeTab === 'payment' && (
                <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#C88A2E]/30 bg-[#FCFAF7] p-3 dark:bg-[#140B0E]">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                    <input
                      type="checkbox"
                      checked={crossCurrencyPayment}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setCrossCurrencyPayment(checked);
                        if (checked) {
                          const defaultTgt = currency === 'SAR' ? 'YER' : 'SAR';
                          setTargetCurrency(defaultTgt);
                          const srcSell = state.settings.currencyRates[currency]?.sellRate || 1;
                          const tgtBuy = state.settings.currencyRates[defaultTgt]?.buyRate || 1;
                          if (srcSell > 0 && tgtBuy > 0) {
                            setExchangeRate(String(Number((srcSell / tgtBuy).toFixed(6))));
                          }
                        }
                      }}
                      className="h-4 w-4 accent-[#5C1120]"
                    />
                    {t(lang, 'crossCurrencySettle')}
                  </label>

                  {crossCurrencyPayment && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold">
                          {t(lang, 'partyCurrencyLabel')}
                        </label>
                        <select
                          value={targetCurrency}
                          onChange={(e) => {
                            const tc = e.target.value as CurrencyCode;
                            setTargetCurrency(tc);
                            const srcSell = state.settings.currencyRates[currency]?.sellRate || 1;
                            const tgtBuy = state.settings.currencyRates[tc]?.buyRate || 1;
                            if (srcSell > 0 && tgtBuy > 0) {
                              setExchangeRate(String(Number((srcSell / tgtBuy).toFixed(6))));
                            }
                          }}
                          className="w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-1.5 text-xs dark:bg-[#1D1014]"
                        >
                          {ALL_CURRENCIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold">
                          {t(lang, 'exchangeRate')} ({currency} → {targetCurrency})
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={exchangeRate}
                          onChange={(e) => setExchangeRate(e.target.value)}
                          className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-1.5 text-xs font-bold dark:bg-[#1D1014]"
                        />
                      </div>
                      <div className="flex flex-col justify-end rounded-lg bg-white px-3 py-1.5 border border-[#C88A2E]/25 dark:bg-[#1D1014]">
                        <span className="text-[10px] text-neutral-500">
                          {t(lang, 'convertedAmount')}
                        </span>
                        <span className="font-tabular text-sm font-extrabold text-[#5C1120] dark:text-[#F7E3B5]">
                          {formatAmount(computedTargetAmount, targetCurrency)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'toVault')}</label>
                <select
                  value={targetVaultId}
                  onChange={(e) => setTargetVaultId(e.target.value)}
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
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'toParty')}</label>
                <select
                  value={targetPartyId}
                  onChange={(e) => setTargetPartyId(e.target.value)}
                  className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
                >
                  <option value="none">{t(lang, 'withoutVault')}</option>
                  {state.parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t(lang, 'targetCurrency')}</label>
                <select
                  value={targetCurrency}
                  onChange={(e) => setTargetCurrency(e.target.value as CurrencyCode)}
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
                <label className="mb-1 block text-xs font-semibold">
                  {t(lang, 'exchangeRate')} ({currency} → {targetCurrency})
                </label>
                <input
                  type="number"
                  step="any"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm font-bold dark:bg-[#140B0E]"
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'description')}</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="flex-1 rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
              />
              <button
                type="button"
                onClick={startVoiceDictation}
                title={t(lang, 'voiceInput')}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                  listeningVoice
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-[#C88A2E]/40 text-[#5C1120] dark:text-[#F7E3B5]'
                }`}
              >
                <Mic className="h-4 w-4" />
              </button>
              <label
                title={t(lang, 'attachDoc')}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#C88A2E]/40 px-3 py-2 text-xs font-semibold text-[#5C1120] dark:text-[#F7E3B5]"
              >
                <Paperclip className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAttachment(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {attachmentName && (
              <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                {attachmentName}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#C88A2E]/20 pt-4">
          {activeTab === 'journal' ? (
            <div className="text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'convertedAmount')}:{' '}
              <span className="font-tabular">{formatAmount(computedTargetAmount, targetCurrency)}</span>
            </div>
          ) : (
            <div />
          )}
          <button
            type="submit"
            className="rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            {editingVoucherId ? t(lang, 'save') : t(lang, 'postVoucher')}
          </button>
        </div>
      </form>

      {/* Vouchers Table */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {activeTab === 'receipt'
              ? t(lang, 'voucherReceipt')
              : activeTab === 'payment'
              ? t(lang, 'voucherPayment')
              : t(lang, 'voucherJournal')}{' '}
            ({tabVouchers.length})
          </h3>
          {!isAdmin && (
            <span className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
              <Lock className="h-3 w-3" />
              {t(lang, 'staffEditLocked')}
            </span>
          )}
        </div>
        {tabVouchers.length === 0 ? (
          <div className="py-8 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                  <th className="py-2 px-2 text-start">{t(lang, 'voucherNo')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'date')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'selectVault')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'selectParty')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'description')}</th>
                  <th className="py-2 px-2 text-end">{t(lang, 'amount')}</th>
                  <th className="py-2 px-2 text-end">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {tabVouchers.map((v) => {
                  const vaultObj = state.vaults.find((x) => x.id === v.vaultId);
                  return (
                    <tr key={v.id} className="hover:bg-[#F7E3B5]/10">
                      <td className="font-tabular py-2.5 px-2 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                        {v.voucherNo}
                      </td>
                      <td className="font-tabular py-2.5 px-2">{v.date}</td>
                      <td className="py-2.5 px-2">
                        {vaultObj ? (lang === 'ar' ? vaultObj.nameAr : vaultObj.nameEn) : t(lang, 'withoutVault')}
                      </td>
                      <td className="py-2.5 px-2 font-semibold">{v.partyName}</td>
                      <td className="py-2.5 px-2 max-w-[200px] truncate">{v.description}</td>
                      <td className="font-tabular py-2.5 px-2 text-end font-bold">
                        {formatAmount(v.amount, v.currency)}
                        {v.targetAmount !== undefined &&
                          v.targetCurrency &&
                          (v.type === 'journal' || v.targetCurrency !== v.currency) && (
                            <div className="text-[11px] text-[#C88A2E]">
                              → {formatAmount(v.targetAmount, v.targetCurrency)}
                            </div>
                          )}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPrintVoucher(v)}
                            className="rounded-lg border border-[#C88A2E]/40 p-1.5 text-[#5C1120] dark:text-[#F7E3B5]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {isAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEditVoucher(v)}
                                title={t(lang, 'edit')}
                                className="rounded-lg border border-[#C88A2E]/40 p-1.5 text-[#5C1120] dark:text-[#F7E3B5]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteVoucher(v.id)}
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
                  );
                })}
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
        title={
          printVoucher?.type === 'receipt'
            ? t(lang, 'voucherReceipt')
            : printVoucher?.type === 'payment'
            ? t(lang, 'voucherPayment')
            : t(lang, 'voucherJournal')
        }
        docNumber={printVoucher?.voucherNo}
        docDate={printVoucher?.date}
        targetPhone={
          printVoucher
            ? state.parties.find((p) => p.id === printVoucher.partyId)?.phone || ''
            : ''
        }
        shareSummary={
          printVoucher
            ? `${
                state.businessIdentity.businessName.trim() ||
                (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft')
              }\n${
                printVoucher.type === 'receipt'
                  ? t(lang, 'voucherReceipt')
                  : printVoucher.type === 'payment'
                  ? t(lang, 'voucherPayment')
                  : t(lang, 'voucherJournal')
              } #${printVoucher.voucherNo}\n${t(lang, 'selectParty')}: ${
                printVoucher.partyName
              }\n${t(lang, 'amount')}: ${formatAmount(
                printVoucher.amount,
                printVoucher.currency
              )}${
                printVoucher.targetAmount !== undefined &&
                printVoucher.targetCurrency &&
                printVoucher.targetCurrency !== printVoucher.currency
                  ? ` → ${formatAmount(printVoucher.targetAmount, printVoucher.targetCurrency)}`
                  : ''
              }\n${printVoucher.description}`
            : ''
        }
      >
        {printVoucher && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4">
              <div>
                <span className="text-neutral-500">{t(lang, 'selectParty')}: </span>
                <strong>{printVoucher.partyName}</strong>
              </div>
              <div>
                <span className="text-neutral-500">{t(lang, 'amount')}: </span>
                <strong className="font-tabular text-[#5C1120]">
                  {formatAmount(printVoucher.amount, printVoucher.currency)}
                  {printVoucher.targetAmount !== undefined &&
                    printVoucher.targetCurrency &&
                    printVoucher.targetCurrency !== printVoucher.currency && (
                      <span className="ms-2 text-[#C88A2E]">
                        → {formatAmount(printVoucher.targetAmount, printVoucher.targetCurrency)}
                      </span>
                    )}
                </strong>
              </div>
              <div className="col-span-2">
                <span className="text-neutral-500">{t(lang, 'description')}: </span>
                <strong>{printVoucher.description}</strong>
              </div>
            </div>
          </div>
        )}
      </PrintPreviewModal>

      <QuickPartyModal
        open={showQuickParty}
        onClose={() => setShowQuickParty(false)}
        lang={lang}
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

interface RemittancesModuleProps {
  state: MizanDatabaseState;
  lang: Language;
  onAddRemittance: (rem: Remittance) => void;
  onDeleteRemittance: (id: string) => void;
  onAddVault: (vault: VaultChannel) => void;
}

export const RemittancesModule: React.FC<RemittancesModuleProps> = ({
  state,
  lang,
  onAddRemittance,
  onDeleteRemittance,
  onAddVault,
}) => {
  const isAdmin = state.settings.userRole === 'Admin';
  const [direction, setDirection] = useState<RemittanceDirection>('incoming');
  const [vaultId, setVaultId] = useState('ex-omqi');
  const [refNumber, setRefNumber] = useState('');
  const [exchangeName, setExchangeName] = useState('شركة العمقي للصرافة');
  const [senderName, setSenderName] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [amount, setAmount] = useState('');
  const [commission, setCommission] = useState('0');
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.settings.defaultCurrency || 'SAR'
  );
  const [notes, setNotes] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showQuickVault, setShowQuickVault] = useState(false);

  const handleParsePaste = () => {
    const parsed = parseRemittanceMessage(pasteText);
    if (parsed.direction) setDirection(parsed.direction);
    if (parsed.currency) setCurrency(parsed.currency);
    if (parsed.refNumber) setRefNumber(parsed.refNumber);
    if (parsed.amount !== undefined) setAmount(String(parsed.amount));
    if (parsed.exchangeName) setExchangeName(parsed.exchangeName);
    if (parsed.senderName) setSenderName(parsed.senderName);
    if (parsed.receiverName) setReceiverName(parsed.receiverName);
    setNotes(pasteText.slice(0, 140));
    setShowPasteModal(false);
    setPasteText('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    if (amt <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    onAddRemittance({
      id: generateId('rem'),
      refNumber: refNumber.trim() || String(Date.now()).slice(-7),
      direction,
      date: today,
      vaultId,
      exchangeName: exchangeName.trim(),
      senderName: senderName.trim(),
      receiverName: receiverName.trim(),
      partyId: 'none',
      amount: amt,
      commission: Number(commission) || 0,
      currency,
      notes: notes.trim(),
      createdAt: today,
    });
    setRefNumber('');
    setSenderName('');
    setReceiverName('');
    setAmount('');
    setCommission('0');
    setNotes('');
  };

  const filtered = state.remittances.filter((r) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      r.refNumber.toLowerCase().includes(q) ||
      r.senderName.toLowerCase().includes(q) ||
      r.receiverName.toLowerCase().includes(q) ||
      r.exchangeName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
            <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'newRemittance')}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowPasteModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[#E5A93C] px-4 py-2 text-xs font-bold text-[#4A0C18] hover:bg-[#F7E3B5]"
          >
            <ClipboardPaste className="h-4 w-4" />
            {t(lang, 'pasteAutoFill')}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'remittanceDirection')}</label>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as RemittanceDirection)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="incoming">{t(lang, 'incoming')}</option>
              <option value="outgoing">{t(lang, 'outgoing')}</option>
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
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'refNumber')}</label>
            <input
              type="text"
              value={refNumber}
              onChange={(e) => setRefNumber(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'exchangeCompany')}</label>
            <input
              type="text"
              value={exchangeName}
              onChange={(e) => setExchangeName(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'senderName')}</label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'receiverName')}</label>
            <input
              type="text"
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'amount')} *</label>
            <input
              type="number"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm font-bold dark:bg-[#140B0E]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">{t(lang, 'currency')}</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2.5 py-2 text-sm dark:bg-[#140B0E]"
              >
                {ALL_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">{t(lang, 'commission')}</label>
              <input
                type="number"
                step="any"
                min={0}
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2.5 py-2 text-sm dark:bg-[#140B0E]"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#C88A2E]/20 pt-4">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t(lang, 'description')}
            className="flex-1 min-w-[200px] rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            {t(lang, 'saveRemittance')}
          </button>
        </div>
      </form>

      {/* Remittances List */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {t(lang, 'subRemittances')} ({filtered.length})
          </h3>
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

        {filtered.length === 0 ? (
          <div className="py-8 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                  <th className="py-2 px-2 text-start">{t(lang, 'refNumber')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'date')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'remittanceDirection')}</th>
                  <th className="py-2 px-2 text-start">{t(lang, 'exchangeCompany')}</th>
                  <th className="py-2 px-2 text-start">
                    {t(lang, 'senderName')} / {t(lang, 'receiverName')}
                  </th>
                  <th className="py-2 px-2 text-end">{t(lang, 'amount')}</th>
                  <th className="py-2 px-2 text-end">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="font-tabular py-2.5 px-2 font-bold">{r.refNumber}</td>
                    <td className="font-tabular py-2.5 px-2">{r.date}</td>
                    <td className="py-2.5 px-2 font-semibold">
                      {r.direction === 'incoming' ? t(lang, 'incoming') : t(lang, 'outgoing')}
                    </td>
                    <td className="py-2.5 px-2">{r.exchangeName}</td>
                    <td className="py-2.5 px-2">
                      {r.senderName || '—'} → {r.receiverName || '—'}
                    </td>
                    <td className="font-tabular py-2.5 px-2 text-end font-bold">
                      {formatAmount(r.amount, r.currency)}
                    </td>
                    <td className="py-2.5 px-2 text-end">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => onDeleteRemittance(r.id)}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <Lock className="inline h-3.5 w-3.5 text-neutral-400" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Paste SMS Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#C88A2E]/45 bg-white p-6 shadow-xl dark:bg-[#1D1014]">
            <div className="flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
              <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {t(lang, 'pasteModalTitle')}
              </h3>
              <button type="button" onClick={() => setShowPasteModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              rows={5}
              autoFocus
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={t(lang, 'pastePlaceholder')}
              className="mt-3 w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-3 text-sm dark:bg-[#140B0E]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={handleParsePaste}
                className="rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5]"
              >
                {t(lang, 'parseAndFill')}
              </button>
            </div>
          </div>
        </div>
      )}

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
