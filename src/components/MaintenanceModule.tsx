import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  MessageCircle,
  MessageSquare,
  Plus,
  Printer,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  CurrencyCode,
  Language,
  MaintenanceStatus,
  MaintenanceTicket,
  MizanDatabaseState,
  Party,
  VaultChannel,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { formatAmount, generateId } from '../utils/formatters';
import { PrintPreviewModal } from './DocumentHeaderFooter';
import { QuickPartyModal, QuickVaultModal } from './QuickModals';

interface MaintenanceModuleProps {
  state: MizanDatabaseState;
  lang: Language;
  onAddTicket: (ticket: MaintenanceTicket) => void;
  onUpdateTicketStatus: (id: string, status: MaintenanceStatus) => void;
  onDeleteTicket: (id: string) => void;
  onAddParty: (party: Party) => void;
  onAddVault: (vault: VaultChannel) => void;
}

export const MaintenanceModule: React.FC<MaintenanceModuleProps> = ({
  state,
  lang,
  onAddTicket,
  onUpdateTicketStatus,
  onDeleteTicket,
  onAddParty,
  onAddVault,
}) => {
  const [customerId, setCustomerId] = useState('none');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [deviceColor, setDeviceColor] = useState('');
  const [imei, setImei] = useState('');
  const [lockCode, setLockCode] = useState('');
  const [faultDescription, setFaultDescription] = useState('');
  const [agreedAmount, setAgreedAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.settings.defaultCurrency || 'YER'
  );
  const [vaultId, setVaultId] = useState('vault-main');
  const [warrantyDays, setWarrantyDays] = useState('14');
  const [notes, setNotes] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<MaintenanceStatus | 'all'>('all');
  const [revealedLockIds, setRevealedLockIds] = useState<Record<string, boolean>>({});
  const [printTicket, setPrintTicket] = useState<MaintenanceTicket | null>(null);
  const [showQuickParty, setShowQuickParty] = useState(false);
  const [showQuickVault, setShowQuickVault] = useState(false);

  const agreedNum = Number(agreedAmount) || 0;
  const paidNum = Number(paidAmount) || 0;
  const remainingNum = Math.max(0, agreedNum - paidNum);

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const p = state.parties.find((x) => x.id === id);
    if (p) {
      setCustomerName(p.name);
      setCustomerPhone(p.phone);
    }
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !deviceModel.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const ticket: MaintenanceTicket = {
      id: generateId('mnt'),
      ticketNo: `MNT-${String(state.maintenanceTickets.length + 101)}`,
      date: today,
      customerId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deviceModel: deviceModel.trim(),
      deviceColor: deviceColor.trim(),
      imei: imei.trim(),
      lockCode: lockCode.trim(),
      faultDescription: faultDescription.trim(),
      agreedAmount: agreedNum,
      paidAmount: paidNum,
      remainingAmount: remainingNum,
      currency,
      vaultId,
      status: 'inspecting',
      warrantyDays: Math.max(0, Number(warrantyDays) || 0),
      notes: notes.trim(),
      createdAt: today,
      updatedAt: today,
    };
    onAddTicket(ticket);
    setCustomerName('');
    setCustomerPhone('');
    setDeviceModel('');
    setDeviceColor('');
    setImei('');
    setLockCode('');
    setFaultDescription('');
    setAgreedAmount('');
    setPaidAmount('');
    setWarrantyDays('14');
    setNotes('');
  };

  const statusLabel = (s: MaintenanceStatus) => {
    switch (s) {
      case 'inspecting':
        return t(lang, 'statusInspecting');
      case 'in_repair':
        return t(lang, 'statusInRepair');
      case 'ready':
        return t(lang, 'statusReady');
      case 'rejected':
        return t(lang, 'statusRejected');
      case 'delivered':
        return t(lang, 'statusDelivered');
    }
  };

  const buildReadyMessage = (tk: MaintenanceTicket) => {
    const shop =
      state.businessIdentity.businessName.trim() ||
      (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft');
    if (lang === 'ar') {
      return `مرحباً ${tk.customerName}، جهازك (${tk.deviceModel}) في ${shop} جاهز للاستلام الآن. رقم التذكرة: ${tk.ticketNo}. المبلغ المتبقي: ${formatAmount(tk.remainingAmount, tk.currency)}.`;
    }
    return `Hello ${tk.customerName}, your device (${tk.deviceModel}) at ${shop} is ready for pickup. Ticket: ${tk.ticketNo}. Remaining balance: ${formatAmount(tk.remainingAmount, tk.currency)}.`;
  };

  const notifyWhatsApp = (tk: MaintenanceTicket) => {
    const phone = tk.customerPhone.replace(/[^0-9+]/g, '');
    const text = encodeURIComponent(buildReadyMessage(tk));
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const notifySms = (tk: MaintenanceTicket) => {
    const phone = tk.customerPhone.replace(/[^0-9+]/g, '');
    const text = encodeURIComponent(buildReadyMessage(tk));
    window.location.href = `sms:${phone}?body=${text}`;
  };

  const filtered = state.maintenanceTickets.filter((tk) => {
    const matchStatus = statusFilter === 'all' || tk.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchSearch =
      !q ||
      tk.customerName.toLowerCase().includes(q) ||
      tk.customerPhone.toLowerCase().includes(q) ||
      tk.deviceModel.toLowerCase().includes(q) ||
      tk.imei.toLowerCase().includes(q) ||
      tk.ticketNo.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const isAuthorized = state.settings.userRole === 'Admin';

  return (
    <div className="space-y-6">
      {/* Intake Form */}
      <form
        onSubmit={handleCreateTicket}
        className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
            <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'tabMaintenance')} — {t(lang, 'newTicket')}
            </h2>
          </div>
          <span className="rounded-lg bg-[#F7E3B5]/40 px-2.5 py-1 text-[11px] font-bold text-[#5C1120] dark:bg-[#2B171D] dark:text-[#F7E3B5]">
            {lang === 'ar' ? 'إيصال ضمان بدون خصم مخزون' : 'Warranty Receipt (No Stock Deduction)'}
          </span>
        </div>
        <p className="mb-3 rounded-xl border border-[#C88A2E]/30 bg-[#FCFAF7] px-3 py-2 text-xs text-neutral-600 dark:bg-[#140B0E] dark:text-neutral-300">
          {t(lang, 'maintenanceWarrantyNotice')}
        </p>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold">
              <span>{t(lang, 'catCustomer')}</span>
              <button
                type="button"
                onClick={() => setShowQuickParty(true)}
                className="flex items-center gap-0.5 text-[#5C1120] hover:underline dark:text-[#E5A93C]"
              >
                <Plus className="h-3.5 w-3.5" /> {t(lang, 'add')}
              </button>
            </label>
            <select
              value={customerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            >
              <option value="none">{lang === 'ar' ? '-- عميل مباشر --' : '-- Direct Customer --'}</option>
              {state.parties
                .filter((p) => p.category === 'customer')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'customerName')} *</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'customerPhone')}</label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'deviceModel')} *</label>
            <input
              type="text"
              required
              value={deviceModel}
              onChange={(e) => setDeviceModel(e.target.value)}
              placeholder="iPhone 15 Pro / Galaxy S24"
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'deviceColor')}</label>
            <input
              type="text"
              value={deviceColor}
              onChange={(e) => setDeviceColor(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'imei')}</label>
            <input
              type="text"
              value={imei}
              onChange={(e) => setImei(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'lockCode')}</label>
            <input
              type="password"
              value={lockCode}
              onChange={(e) => setLockCode(e.target.value)}
              placeholder="••••"
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'faultDesc')} *</label>
            <input
              type="text"
              required
              value={faultDescription}
              onChange={(e) => setFaultDescription(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'agreedAmount')}</label>
            <input
              type="number"
              step="any"
              min={0}
              value={agreedAmount}
              onChange={(e) => setAgreedAmount(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'paidAmount')}</label>
            <input
              type="number"
              step="any"
              min={0}
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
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
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'warrantyDaysLabel')}</label>
            <input
              type="number"
              min={0}
              value={warrantyDays}
              onChange={(e) => setWarrantyDays(e.target.value)}
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#C88A2E]/20 pt-4">
          <div className="text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {t(lang, 'remaining')}:{' '}
            <span className="font-tabular">{formatAmount(remainingNum, currency)}</span>
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            <Plus className="h-4 w-4" />
            {t(lang, 'save')}
          </button>
        </div>
      </form>

      {/* Filters & Tickets List */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t(lang, 'search')}
              className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] py-2 ps-9 pe-3 text-sm dark:bg-[#140B0E]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              ['all', 'inspecting', 'in_repair', 'ready', 'rejected', 'delivered'] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-[#5C1120] text-[#F7E3B5]'
                    : 'bg-[#FCFAF7] text-neutral-700 hover:bg-[#F7E3B5]/40 dark:bg-[#140B0E] dark:text-neutral-300'
                }`}
              >
                {st === 'all' ? (lang === 'ar' ? 'الكل' : 'All') : statusLabel(st)}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                  <th className="py-2.5 px-2 text-start">#</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'customerName')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'deviceModel')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'lockCode')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'faultDesc')}</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'agreedAmount')}</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'remaining')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'status')}</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {filtered.map((tk) => (
                  <tr key={tk.id} className="hover:bg-[#F7E3B5]/10">
                    <td className="font-tabular py-3 px-2 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                      {tk.ticketNo}
                    </td>
                    <td className="py-3 px-2">
                      <div className="font-semibold">{tk.customerName}</div>
                      <div className="text-[11px] text-neutral-500">{tk.customerPhone}</div>
                    </td>
                    <td className="py-3 px-2">
                      <div className="font-semibold">{tk.deviceModel}</div>
                      <div className="font-tabular text-[11px] text-neutral-500">
                        {tk.deviceColor} {tk.imei ? `· ${tk.imei}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      {tk.lockCode ? (
                        <div className="flex items-center gap-1 font-tabular">
                          <span>
                            {isAuthorized && revealedLockIds[tk.id] ? tk.lockCode : '••••'}
                          </span>
                          {isAuthorized && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedLockIds((prev) => ({
                                  ...prev,
                                  [tk.id]: !prev[tk.id],
                                }))
                              }
                              className="p-0.5 text-neutral-500 hover:text-[#5C1120]"
                            >
                              {revealedLockIds[tk.id] ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-2 max-w-[180px] truncate">{tk.faultDescription}</td>
                    <td className="font-tabular py-3 px-2 text-end font-semibold">
                      {formatAmount(tk.agreedAmount, tk.currency)}
                    </td>
                    <td className="font-tabular py-3 px-2 text-end font-bold text-[#5C1120] dark:text-[#E5A93C]">
                      {formatAmount(tk.remainingAmount, tk.currency)}
                    </td>
                    <td className="py-3 px-2">
                      <select
                        value={tk.status}
                        onChange={(e) =>
                          onUpdateTicketStatus(tk.id, e.target.value as MaintenanceStatus)
                        }
                        className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2 py-1 text-xs font-semibold dark:bg-[#140B0E]"
                      >
                        <option value="inspecting">{t(lang, 'statusInspecting')}</option>
                        <option value="in_repair">{t(lang, 'statusInRepair')}</option>
                        <option value="ready">{t(lang, 'statusReady')}</option>
                        <option value="rejected">{t(lang, 'statusRejected')}</option>
                        <option value="delivered">{t(lang, 'statusDelivered')}</option>
                      </select>
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => notifyWhatsApp(tk)}
                          title={t(lang, 'notifyWhatsapp')}
                          className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => notifySms(tk)}
                          title={t(lang, 'notifySms')}
                          className="rounded-lg bg-sky-600 p-1.5 text-white hover:bg-sky-700"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintTicket(tk)}
                          title={t(lang, 'printPdf')}
                          className="rounded-lg border border-[#C88A2E]/40 p-1.5 text-[#5C1120] hover:bg-[#F7E3B5]/35 dark:text-[#F7E3B5]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {isAuthorized ? (
                          <button
                            type="button"
                            onClick={() => onDeleteTicket(tk.id)}
                            title={t(lang, 'delete')}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span title={t(lang, 'staffEditLocked')} className="p-1.5 text-neutral-400">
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

      {/* Print Maintenance & Programming Warranty Receipt Modal */}
      <PrintPreviewModal
        open={!!printTicket}
        onClose={() => setPrintTicket(null)}
        identity={state.businessIdentity}
        lang={lang}
        title={
          lang === 'ar'
            ? 'الصيانة والبرمجة — إيصال استلام وضمان'
            : 'Maintenance & Programming — Warranty Receipt'
        }
        docNumber={printTicket?.ticketNo}
        docDate={printTicket?.date}
        targetPhone={printTicket?.customerPhone || ''}
        shareSummary={printTicket ? buildReadyMessage(printTicket) : ''}
      >
        {printTicket && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4">
              <div>
                <span className="text-neutral-500">{t(lang, 'customerName')}: </span>
                <strong>{printTicket.customerName}</strong>
              </div>
              <div>
                <span className="text-neutral-500">{t(lang, 'customerPhone')}: </span>
                <strong className="font-tabular">{printTicket.customerPhone || '—'}</strong>
              </div>
              <div>
                <span className="text-neutral-500">{t(lang, 'deviceModel')}: </span>
                <strong>
                  {printTicket.deviceModel} ({printTicket.deviceColor || '—'})
                </strong>
              </div>
              <div>
                <span className="text-neutral-500">{t(lang, 'imei')}: </span>
                <strong className="font-tabular">{printTicket.imei || '—'}</strong>
              </div>
              <div>
                <span className="text-neutral-500">{t(lang, 'warrantyDaysLabel')}: </span>
                <strong className="font-tabular">
                  {printTicket.warrantyDays ?? 0}{' '}
                  {lang === 'ar' ? 'يوم ضمان' : 'Days Warranty'}
                </strong>
              </div>
              <div className="col-span-2">
                <span className="text-neutral-500">{t(lang, 'faultDesc')}: </span>
                <strong>{printTicket.faultDescription}</strong>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-lg bg-[#FCFAF7] p-4 font-tabular border border-[#C88A2E]/30">
              <div>
                <div className="text-xs text-neutral-500">{t(lang, 'agreedAmount')}</div>
                <div className="text-base font-bold">
                  {formatAmount(printTicket.agreedAmount, printTicket.currency)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t(lang, 'paidAmount')}</div>
                <div className="text-base font-bold text-emerald-700">
                  {formatAmount(printTicket.paidAmount, printTicket.currency)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t(lang, 'remaining')}</div>
                <div className="text-base font-bold text-[#5C1120]">
                  {formatAmount(printTicket.remainingAmount, printTicket.currency)}
                </div>
              </div>
            </div>
          </div>
        )}
      </PrintPreviewModal>

      <QuickPartyModal
        open={showQuickParty}
        onClose={() => setShowQuickParty(false)}
        lang={lang}
        defaultCategory="customer"
        onCreate={(p) => {
          onAddParty(p);
          setCustomerId(p.id);
          setCustomerName(p.name);
          setCustomerPhone(p.phone);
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
