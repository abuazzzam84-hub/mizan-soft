import React, { useState } from 'react';
import {
  BellRing,
  Building2,
  Edit3,
  Landmark,
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DebtReminderSchedule,
  Language,
  MizanDatabaseState,
  Party,
  PartyCategory,
  VaultChannel,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { buildDebtReminderMessage, formatAmount } from '../utils/formatters';
import { QuickPartyModal, QuickVaultModal } from './QuickModals';

interface VaultsManagerProps {
  state: MizanDatabaseState;
  lang: Language;
  onAddVault: (v: VaultChannel) => void;
  onUpdateVault: (v: VaultChannel) => void;
  onUpdateVaultOpening: (vaultId: string, currency: CurrencyCode, val: number) => void;
  onDeleteVault: (id: string) => void;
}

export const VaultsManager: React.FC<VaultsManagerProps> = ({
  state,
  lang,
  onAddVault,
  onUpdateVault,
  onUpdateVaultOpening,
  onDeleteVault,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [editingVaultMeta, setEditingVaultMeta] = useState<VaultChannel | null>(null);
  const [editing, setEditing] = useState<{
    vaultId: string;
    name: string;
    currency: CurrencyCode;
    val: string;
  } | null>(null);

  const isAdmin = state.settings.userRole === 'Admin';

  const vaultTypeLabel = (type: VaultChannel['type']) => {
    switch (type) {
      case 'main_vault':
        return t(lang, 'typeMainVault');
      case 'sub_vault':
        return t(lang, 'typeRegularVault');
      case 'bank':
        return t(lang, 'typeBankOrExchange');
      case 'wallet':
        return t(lang, 'typeWallet');
      case 'exchange':
        return t(lang, 'typeExchange');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="flex items-center gap-2.5">
          <Landmark className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
          <div>
            <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'subVaults')}
            </h2>
            <p className="text-xs text-neutral-500">
              {lang === 'ar'
                ? 'إدارة الصندوق الرئيسي، الصناديق العادية، البنوك وشركات الصرافة — مع دعم تعدد الحسابات لنفس البنك أو الصرافة.'
                : 'Manage Main Vault, Regular Vaults, Banks & Exchange Companies — supports multiple accounts per bank/exchange.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
        >
          <Plus className="h-4 w-4" />
          {t(lang, 'addVaultTitle')}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {state.vaults.map((v) => (
          <div
            key={v.id}
            className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#C88A2E]/20 pb-3">
              <div className="min-w-0">
                <h3 className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {lang === 'ar' ? v.nameAr : v.nameEn}
                </h3>
                <div className="text-[11px] text-neutral-500">{vaultTypeLabel(v.type)}</div>
                {v.accountNumber && (
                  <div className="font-tabular mt-1 text-[11px] font-semibold text-[#C88A2E]">
                    {t(lang, 'accountNumberLabel')}: {v.accountNumber}
                  </div>
                )}
                {v.notes && (
                  <div className="mt-0.5 text-[11px] text-neutral-500 truncate">{v.notes}</div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingVaultMeta(v)}
                  title={t(lang, 'edit')}
                  className="flex items-center gap-1 rounded-lg border border-[#C88A2E]/35 px-2 py-1 text-[11px] font-bold text-[#5C1120] hover:bg-[#F7E3B5]/35 dark:text-[#F7E3B5]"
                >
                  <Edit3 className="h-3 w-3" />
                  {t(lang, 'edit')}
                </button>
                {!v.isDefault && isAdmin && (
                  <button
                    type="button"
                    onClick={() => onDeleteVault(v.id)}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 space-y-2 text-xs">
              {ALL_CURRENCIES.map((curr) => (
                <div
                  key={curr}
                  className="flex items-center justify-between rounded-lg bg-[#FCFAF7] px-3 py-2 dark:bg-[#140B0E]"
                >
                  <div>
                    <span className="font-bold text-[#C88A2E]">{curr}</span>
                    <span className="ms-2 text-[11px] text-neutral-500">
                      ({t(lang, 'openingBalance')}: {formatAmount(v.openingBalances[curr] || 0)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-tabular font-bold">
                      {formatAmount(v.balances[curr] || 0)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          vaultId: v.id,
                          name: lang === 'ar' ? v.nameAr : v.nameEn,
                          currency: curr,
                          val: String(v.openingBalances[curr] || 0),
                        })
                      }
                      title={t(lang, 'editOpeningBalance')}
                      className="rounded p-1 text-[#5C1120] hover:bg-[#F7E3B5]/40 dark:text-[#F7E3B5]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = editing.val.trim() === '' ? 0 : Number(editing.val);
              onUpdateVaultOpening(
                editing.vaultId,
                editing.currency,
                Number.isFinite(parsed) ? parsed : 0
              );
              setEditing(null);
            }}
            className="w-full max-w-sm rounded-2xl border border-[#C88A2E]/45 bg-white p-6 shadow-xl dark:bg-[#1D1014]"
          >
            <div className="flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
              <h4 className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {editing.name} ({editing.currency})
              </h4>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="mt-3 block text-xs font-semibold">{t(lang, 'openingBalance')}</label>
            <input
              type="number"
              step="any"
              required
              autoFocus
              value={editing.val}
              onChange={(e) => setEditing({ ...editing, val: e.target.value })}
              className="font-tabular mt-2 w-full rounded-xl border border-[#C88A2E]/45 bg-[#FCFAF7] px-3 py-2 text-base font-bold dark:bg-[#140B0E]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5]"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}

      <QuickVaultModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        lang={lang}
        onCreate={onAddVault}
      />

      <QuickVaultModal
        open={!!editingVaultMeta}
        initialVault={editingVaultMeta}
        onClose={() => setEditingVaultMeta(null)}
        lang={lang}
        onCreate={(updated) => {
          onUpdateVault(updated);
          setEditingVaultMeta(null);
        }}
      />
    </div>
  );
};

interface PartiesManagerProps {
  state: MizanDatabaseState;
  lang: Language;
  selectedCategory: PartyCategory | 'all';
  onChangeCategory: (cat: PartyCategory | 'all') => void;
  onAddParty: (party: Party) => void;
  onDeleteParty: (id: string) => void;
  onUpdateDebtSchedule: (schedule: DebtReminderSchedule) => void;
}

export const PartiesManager: React.FC<PartiesManagerProps> = ({
  state,
  lang,
  selectedCategory,
  onChangeCategory,
  onAddParty,
  onDeleteParty,
  onUpdateDebtSchedule,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showQueueModal, setShowQueueModal] = useState(false);

  const isAdmin = state.settings.userRole === 'Admin';
  const schedule = state.settings.debtSchedule;

  const catLabels: Record<PartyCategory, string> = {
    customer: t(lang, 'catCustomer'),
    supplier: t(lang, 'catSupplier'),
    employee: t(lang, 'catEmployee'),
    debt: t(lang, 'catDebt'),
    expense: t(lang, 'catExpense'),
    other: t(lang, 'catOther'),
  };

  const daysOfWeek = [
    { val: 6, ar: 'السبت', en: 'Saturday' },
    { val: 0, ar: 'الأحد', en: 'Sunday' },
    { val: 1, ar: 'الإثنين', en: 'Monday' },
    { val: 2, ar: 'الثلاثاء', en: 'Tuesday' },
    { val: 3, ar: 'الأربعاء', en: 'Wednesday' },
    { val: 4, ar: 'الخميس', en: 'Thursday' },
    { val: 5, ar: 'الجمعة', en: 'Friday' },
  ];

  const debtors = state.parties.filter((p) => {
    const hasDue = ALL_CURRENCIES.some((c) => (p.balances[c] || 0) > 0);
    if (!hasDue) return false;
    if (schedule.targetMode === 'selected') {
      return schedule.selectedPartyIds.includes(p.id);
    }
    return true;
  });

  const sendWhatsAppReminder = (p: Party) => {
    const phone = p.phone.replace(/[^0-9+]/g, '');
    const text = encodeURIComponent(
      buildDebtReminderMessage(p, state.businessIdentity.businessName, lang)
    );
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const sendSmsReminder = (p: Party) => {
    const phone = p.phone.replace(/[^0-9+]/g, '');
    const text = encodeURIComponent(
      buildDebtReminderMessage(p, state.businessIdentity.businessName, lang)
    );
    window.location.href = `sms:${phone}?body=${text}`;
  };

  const filtered = state.parties.filter((p) => {
    const matchCat = selectedCategory === 'all' || p.category === selectedCategory;
    const q = searchTerm.trim().toLowerCase();
    const matchQ =
      !q || p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
          <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {t(lang, 'subParties')}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
        >
          <Plus className="h-4 w-4" />
          {t(lang, 'add')}
        </button>
      </div>

      {/* Weekly Debt Reminder Scheduler */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-[#C88A2E]" />
            <h3 className="text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'debtSchedulerTitle')}
            </h3>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={schedule.enabled}
              onChange={(e) =>
                onUpdateDebtSchedule({ ...schedule, enabled: e.target.checked })
              }
              className="h-4 w-4 accent-[#5C1120]"
            />
            {t(lang, 'enableAutoDebtReminder')}
          </label>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'reminderDayLabel')}</label>
            <select
              value={schedule.dayOfWeek}
              onChange={(e) =>
                onUpdateDebtSchedule({ ...schedule, dayOfWeek: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            >
              {daysOfWeek.map((d) => (
                <option key={d.val} value={d.val}>
                  {lang === 'ar' ? d.ar : d.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'reminderTimeLabel')}</label>
            <input
              type="time"
              value={schedule.timeHHMM}
              onChange={(e) =>
                onUpdateDebtSchedule({ ...schedule, timeHHMM: e.target.value })
              }
              className="font-tabular w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              {lang === 'ar' ? 'العملاء المستهدفون' : 'Target Customers'}
            </label>
            <select
              value={schedule.targetMode}
              onChange={(e) =>
                onUpdateDebtSchedule({
                  ...schedule,
                  targetMode: e.target.value as 'all' | 'selected',
                })
              }
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
            >
              <option value="all">
                {lang === 'ar' ? 'كل من عليه مديونية' : 'All Debtors'}
              </option>
              <option value="selected">
                {lang === 'ar' ? 'عملاء محددون' : 'Selected Customers'}
              </option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setShowQueueModal(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C88A2E] py-2 text-xs font-bold text-white hover:bg-[#b57b24]"
            >
              <MessageCircle className="h-4 w-4" />
              {t(lang, 'sendRemindersQueueNow')} ({debtors.length})
            </button>
          </div>
        </div>
      </div>

      {/* Parties List Table */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onChangeCategory('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                selectedCategory === 'all'
                  ? 'bg-[#5C1120] text-[#F7E3B5]'
                  : 'bg-[#FCFAF7] text-neutral-700 dark:bg-[#140B0E] dark:text-neutral-300'
              }`}
            >
              {lang === 'ar' ? 'الكل' : 'All'}
            </button>
            {(Object.keys(catLabels) as PartyCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onChangeCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  selectedCategory === cat
                    ? 'bg-[#5C1120] text-[#F7E3B5]'
                    : 'bg-[#FCFAF7] text-neutral-700 dark:bg-[#140B0E] dark:text-neutral-300'
                }`}
              >
                {catLabels[cat]}
              </button>
            ))}
          </div>

          <div className="relative w-60">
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
          <div className="py-10 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/25 text-neutral-500">
                  {schedule.targetMode === 'selected' && <th className="py-2.5 px-2"></th>}
                  <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'classification')}</th>
                  <th className="py-2.5 px-2 text-start">{t(lang, 'customerPhone')}</th>
                  <th className="py-2.5 px-2 text-end">YER</th>
                  <th className="py-2.5 px-2 text-end">SAR</th>
                  <th className="py-2.5 px-2 text-end">USD</th>
                  <th className="py-2.5 px-2 text-end">OMR / AED</th>
                  <th className="py-2.5 px-2 text-end">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F7E3B5]/10">
                    {schedule.targetMode === 'selected' && (
                      <td className="py-3 px-2">
                        <input
                          type="checkbox"
                          checked={schedule.selectedPartyIds.includes(p.id)}
                          onChange={(e) => {
                            const nextIds = e.target.checked
                              ? [...schedule.selectedPartyIds, p.id]
                              : schedule.selectedPartyIds.filter((x) => x !== p.id);
                            onUpdateDebtSchedule({ ...schedule, selectedPartyIds: nextIds });
                          }}
                        />
                      </td>
                    )}
                    <td className="py-3 px-2 font-bold">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-[#C88A2E]" />
                        {p.name}
                      </div>
                    </td>
                    <td className="py-3 px-2">{catLabels[p.category]}</td>
                    <td className="font-tabular py-3 px-2">{p.phone || '—'}</td>
                    <td className="font-tabular py-3 px-2 text-end font-semibold">
                      {formatAmount(p.balances.YER)}
                    </td>
                    <td className="font-tabular py-3 px-2 text-end font-semibold">
                      {formatAmount(p.balances.SAR)}
                    </td>
                    <td className="font-tabular py-3 px-2 text-end font-semibold">
                      {formatAmount(p.balances.USD)}
                    </td>
                    <td className="font-tabular py-3 px-2 text-end font-semibold">
                      {formatAmount(p.balances.OMR || 0)} / {formatAmount(p.balances.AED || 0)}
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => sendWhatsAppReminder(p)}
                          title={t(lang, 'notifyWhatsapp')}
                          className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => sendSmsReminder(p)}
                          title={t(lang, 'notifySms')}
                          className="rounded-lg bg-sky-600 p-1.5 text-white hover:bg-sky-700"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onDeleteParty(p.id)}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      {/* Debt Reminders Queue Modal */}
      {showQueueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#C88A2E]/45 bg-white p-6 shadow-xl dark:bg-[#1D1014]">
            <div className="flex items-center justify-between border-b border-[#C88A2E]/20 pb-3">
              <h4 className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {t(lang, 'sendRemindersQueueNow')}
              </h4>
              <button type="button" onClick={() => setShowQueueModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
              {debtors.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-500">
                  {lang === 'ar' ? 'لا توجد مديونيات مستحقة حالياً.' : 'No outstanding debts right now.'}
                </p>
              ) : (
                debtors.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3 text-xs dark:bg-[#140B0E]"
                  >
                    <div>
                      <div className="font-bold">{d.name}</div>
                      <div className="text-[11px] text-neutral-500">
                        {buildDebtReminderMessage(d, state.businessIdentity.businessName, lang)}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => sendWhatsAppReminder(d)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                      >
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => sendSmsReminder(d)}
                        className="rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white"
                      >
                        SMS
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <QuickPartyModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        lang={lang}
        defaultCategory={selectedCategory === 'all' ? 'customer' : selectedCategory}
        onCreate={onAddParty}
      />
    </div>
  );
};
