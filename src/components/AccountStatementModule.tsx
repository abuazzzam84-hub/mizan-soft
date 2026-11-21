import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, Layers, List, Printer, Search } from 'lucide-react';
import {
  CurrencyCode,
  Language,
  MizanDatabaseState,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { exportToExcel, formatAmount } from '../utils/formatters';
import { PrintableDocumentLayout, PrintPreviewModal } from './DocumentHeaderFooter';
import { DocumentShareBar } from './DocumentShareBar';

interface AccountStatementModuleProps {
  state: MizanDatabaseState;
  lang: Language;
  initialTargetKey?: string;
}

interface StatementRow {
  id: string;
  date: string;
  docNo: string;
  opType: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  analyticalLines: string[];
}

export const AccountStatementModule: React.FC<AccountStatementModuleProps> = ({
  state,
  lang,
  initialTargetKey,
}) => {
  const [accountSearch, setAccountSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>(
    initialTargetKey || 'vault:vault-main'
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.settings.defaultCurrency || 'YER'
  );
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [mode, setMode] = useState<'normal' | 'analytical'>('normal');
  const [showPrintModal, setShowPrintModal] = useState(false);

  const statementSheetRef = useRef<HTMLDivElement | null>(null);

  const accountOptions = useMemo(() => {
    const vaults = state.vaults.map((v) => ({
      key: `vault:${v.id}`,
      group: t(lang, 'subVaults'),
      label: `${lang === 'ar' ? v.nameAr : v.nameEn}${
        v.accountNumber ? ` (${v.accountNumber})` : ''
      }`,
      phone: '',
    }));

    const parties = state.parties.map((p) => ({
      key: `party:${p.id}`,
      group: t(lang, 'subParties'),
      label: `${p.name}${p.phone ? ` · ${p.phone}` : ''}`,
      phone: p.phone,
    }));

    const all = [...vaults, ...parties];
    const q = accountSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.group.toLowerCase().includes(q)
    );
  }, [state.vaults, state.parties, accountSearch, lang]);

  const activeAccount = useMemo(() => {
    const [kind, id] = selectedKey.split(':');
    if (kind === 'vault') {
      const v = state.vaults.find((x) => x.id === id) || state.vaults[0];
      if (!v) return null;
      const opening =
        v.id === 'vault-main'
          ? state.openingMainVaults[currency] || 0
          : v.openingBalances[currency] || 0;
      return {
        kind: 'vault' as const,
        id: v.id,
        name: `${lang === 'ar' ? v.nameAr : v.nameEn}${
          v.accountNumber ? ` (${v.accountNumber})` : ''
        }`,
        phone: '',
        openingBalance: opening,
      };
    }
    const p = state.parties.find((x) => x.id === id);
    if (!p) return null;
    return {
      kind: 'party' as const,
      id: p.id,
      name: p.name,
      phone: p.phone || '',
      openingBalance: 0,
    };
  }, [selectedKey, state.vaults, state.parties, state.openingMainVaults, currency, lang]);

  const statement = useMemo(() => {
    if (!activeAccount) {
      return {
        broughtForward: 0,
        rows: [] as StatementRow[],
        totalDebit: 0,
        totalCredit: 0,
        closingBalance: 0,
      };
    }

    type RawEvent = Omit<StatementRow, 'runningBalance'>;
    const events: RawEvent[] = [];

    if (activeAccount.kind === 'vault') {
      const vid = activeAccount.id;

      // Vouchers affecting vault
      for (const vch of state.vouchers) {
        if (vch.vaultId === vid && vch.currency === currency) {
          const isIn = vch.type === 'receipt';
          events.push({
            id: vch.id,
            date: vch.date,
            docNo: vch.voucherNo,
            opType:
              vch.type === 'receipt'
                ? t(lang, 'voucherReceipt')
                : vch.type === 'payment'
                ? t(lang, 'voucherPayment')
                : t(lang, 'voucherJournal'),
            description: `${vch.partyName} — ${vch.description}`,
            debit: isIn ? vch.amount : 0,
            credit: !isIn ? vch.amount : 0,
            analyticalLines: [
              `${t(lang, 'classification')}: ${vch.classification}`,
              ...(vch.targetCurrency && vch.targetAmount !== undefined
                ? [
                    `${t(lang, 'convertedAmount')}: ${formatAmount(
                      vch.targetAmount,
                      vch.targetCurrency
                    )} @ ${vch.exchangeRate || 1}`,
                  ]
                : []),
            ],
          });
        }
        if (
          vch.type === 'journal' &&
          vch.targetVaultId === vid &&
          (vch.targetCurrency || vch.currency) === currency
        ) {
          const amt = vch.targetAmount ?? vch.amount;
          events.push({
            id: `${vch.id}-in`,
            date: vch.date,
            docNo: vch.voucherNo,
            opType: t(lang, 'voucherJournal'),
            description: `${vch.description} (${vch.partyName})`,
            debit: amt,
            credit: 0,
            analyticalLines: [
              `${t(lang, 'sourceCurrency')}: ${formatAmount(vch.amount, vch.currency)} @ ${
                vch.exchangeRate || 1
              }`,
            ],
          });
        }
      }

      // Remittances affecting vault
      for (const rem of state.remittances) {
        if (rem.vaultId === vid && rem.currency === currency) {
          const isIn = rem.direction === 'incoming';
          const net = isIn ? rem.amount - rem.commission : rem.amount + rem.commission;
          events.push({
            id: rem.id,
            date: rem.date,
            docNo: rem.refNumber,
            opType: isIn ? t(lang, 'incoming') : t(lang, 'outgoing'),
            description: `${rem.exchangeName} · ${rem.senderName} → ${rem.receiverName}`,
            debit: isIn ? net : 0,
            credit: !isIn ? net : 0,
            analyticalLines: [
              `${t(lang, 'amount')}: ${formatAmount(rem.amount, rem.currency)} | ${t(
                lang,
                'commission'
              )}: ${formatAmount(rem.commission, rem.currency)}`,
              ...(rem.notes ? [rem.notes] : []),
            ],
          });
        }
      }

      // Invoices affecting vault
      for (const inv of state.invoices) {
        if (
          inv.kind === 'quotation' ||
          inv.kind === 'order' ||
          inv.vaultId !== vid ||
          inv.currency !== currency
        ) {
          continue;
        }
        let delta = 0;
        if (inv.kind === 'sale') {
          delta = inv.paymentMethod === 'cash' ? (inv.paidAmount > 0 ? inv.paidAmount : inv.grandTotal) : inv.paidAmount;
        } else if (inv.kind === 'purchase') {
          delta = -(inv.paymentMethod === 'cash' ? (inv.paidAmount > 0 ? inv.paidAmount : inv.grandTotal) : inv.paidAmount);
        } else if (inv.kind === 'sale_return' && inv.paymentMethod === 'cash') {
          delta = -inv.grandTotal;
        } else if (inv.kind === 'purchase_return' && inv.paymentMethod === 'cash') {
          delta = inv.grandTotal;
        }
        if (delta === 0) continue;

        events.push({
          id: inv.id,
          date: inv.date,
          docNo: inv.invoiceNo,
          opType: inv.kind === 'purchase' ? t(lang, 'kindPurchase') : t(lang, 'kindSale'),
          description: `${inv.partyName}${inv.notes ? ` — ${inv.notes}` : ''}`,
          debit: delta > 0 ? delta : 0,
          credit: delta < 0 ? Math.abs(delta) : 0,
          analyticalLines: inv.lines.map(
            (ln) =>
              `• ${ln.itemName}: ${ln.quantity} × ${formatAmount(ln.unitPrice)} ${
                ln.discount > 0 ? `(-${formatAmount(ln.discount)})` : ''
              } = ${formatAmount(ln.lineTotal, inv.currency)}`
          ),
        });
      }

      // Maintenance payments into vault
      for (const tk of state.maintenanceTickets) {
        if (tk.vaultId === vid && tk.currency === currency && tk.paidAmount > 0) {
          events.push({
            id: tk.id,
            date: tk.date,
            docNo: tk.ticketNo,
            opType: t(lang, 'tabMaintenance'),
            description: `${tk.customerName} — ${tk.deviceModel}`,
            debit: tk.paidAmount,
            credit: 0,
            analyticalLines: [
              `${t(lang, 'faultDesc')}: ${tk.faultDescription}`,
              `${t(lang, 'agreedAmount')}: ${formatAmount(tk.agreedAmount, tk.currency)}`,
            ],
          });
        }
      }
    } else {
      // Party Ledger Statement
      const pid = activeAccount.id;

      for (const vch of state.vouchers) {
        if (vch.partyId === pid) {
          if (vch.type === 'receipt' && vch.currency === currency) {
            events.push({
              id: vch.id,
              date: vch.date,
              docNo: vch.voucherNo,
              opType: t(lang, 'voucherReceipt'),
              description: vch.description,
              debit: 0,
              credit: vch.amount,
              analyticalLines: [
                `${t(lang, 'classification')}: ${vch.classification}`,
              ],
            });
          } else if (vch.type === 'payment') {
            const settleCurr = vch.targetCurrency || vch.currency;
            if (settleCurr === currency) {
              const settleAmt =
                vch.targetCurrency &&
                vch.targetCurrency !== vch.currency &&
                Number.isFinite(vch.targetAmount)
                  ? (vch.targetAmount as number)
                  : vch.amount;
              events.push({
                id: vch.id,
                date: vch.date,
                docNo: vch.voucherNo,
                opType: t(lang, 'voucherPayment'),
                description: vch.description,
                debit: settleAmt,
                credit: 0,
                analyticalLines: [
                  ...(vch.targetCurrency && vch.targetCurrency !== vch.currency
                    ? [
                        `${lang === 'ar' ? 'مدفوع من الصندوق بعملة' : 'Paid in'} ${formatAmount(
                          vch.amount,
                          vch.currency
                        )} @ ${vch.exchangeRate || 1}`,
                      ]
                    : []),
                ],
              });
            }
          } else if (vch.type === 'journal' && vch.currency === currency) {
            events.push({
              id: `${vch.id}-src`,
              date: vch.date,
              docNo: vch.voucherNo,
              opType: t(lang, 'voucherJournal'),
              description: vch.description,
              debit: 0,
              credit: vch.amount,
              analyticalLines: [
                `${t(lang, 'toParty')}: ${vch.targetPartyName || '—'}`,
              ],
            });
          }
        }
        if (
          vch.type === 'journal' &&
          vch.targetPartyId === pid &&
          (vch.targetCurrency || vch.currency) === currency
        ) {
          events.push({
            id: `${vch.id}-dst`,
            date: vch.date,
            docNo: vch.voucherNo,
            opType: t(lang, 'voucherJournal'),
            description: vch.description,
            debit: vch.targetAmount ?? vch.amount,
            credit: 0,
            analyticalLines: [
              `${t(lang, 'fromParty')}: ${vch.partyName}`,
            ],
          });
        }
      }

      // Invoices affecting party
      for (const inv of state.invoices) {
        if (
          inv.kind === 'quotation' ||
          inv.kind === 'order' ||
          inv.partyId !== pid ||
          inv.currency !== currency
        ) {
          continue;
        }
        let netPartyEffect = 0;
        if (inv.kind === 'sale') {
          const paid = inv.paymentMethod === 'cash' ? (inv.paidAmount > 0 ? inv.paidAmount : inv.grandTotal) : inv.paidAmount;
          netPartyEffect = inv.grandTotal - paid;
        } else if (inv.kind === 'purchase') {
          const paid = inv.paymentMethod === 'cash' ? (inv.paidAmount > 0 ? inv.paidAmount : inv.grandTotal) : inv.paidAmount;
          netPartyEffect = -(inv.grandTotal - paid);
        } else if (inv.kind === 'sale_return' && inv.paymentMethod === 'credit') {
          netPartyEffect = -inv.grandTotal;
        } else if (inv.kind === 'purchase_return' && inv.paymentMethod === 'credit') {
          netPartyEffect = inv.grandTotal;
        }

        // Also show full cash invoices for party in analytical history if delta=0? Only include balance-affecting or full breakdown cleanly:
        // Show full invoice balance impact accurately so running balance strictly equals Party.balances[currency]!
        if (netPartyEffect === 0) continue;

        events.push({
          id: inv.id,
          date: inv.date,
          docNo: inv.invoiceNo,
          opType:
            inv.kind === 'purchase'
              ? t(lang, 'kindPurchase')
              : inv.kind === 'sale'
              ? t(lang, 'kindSale')
              : inv.kind,
          description: `${inv.notes || (inv.paymentMethod === 'credit' ? t(lang, 'payCredit') : t(lang, 'payCash'))} (${t(
            lang,
            'grandTotal'
          )}: ${formatAmount(inv.grandTotal, inv.currency)}, ${t(lang, 'paidAmount')}: ${formatAmount(
            inv.paidAmount,
            inv.currency
          )})`,
          debit: netPartyEffect > 0 ? netPartyEffect : 0,
          credit: netPartyEffect < 0 ? Math.abs(netPartyEffect) : 0,
          analyticalLines: inv.lines.map(
            (ln) =>
              `• ${ln.itemName}: ${ln.quantity} × ${formatAmount(ln.unitPrice)} ${
                ln.discount > 0 ? `(-${formatAmount(ln.discount)})` : ''
              } = ${formatAmount(ln.lineTotal, inv.currency)}`
          ),
        });
      }

      // Maintenance tickets remaining balance on customer
      for (const tk of state.maintenanceTickets) {
        if (
          tk.customerId === pid &&
          tk.currency === currency &&
          tk.status !== 'rejected' &&
          tk.agreedAmount - tk.paidAmount > 0
        ) {
          events.push({
            id: tk.id,
            date: tk.date,
            docNo: tk.ticketNo,
            opType: t(lang, 'tabMaintenance'),
            description: `${tk.deviceModel} — ${tk.faultDescription}`,
            debit: tk.agreedAmount - tk.paidAmount,
            credit: 0,
            analyticalLines: [
              `IMEI: ${tk.imei || '—'} | ${t(lang, 'agreedAmount')}: ${formatAmount(
                tk.agreedAmount,
                tk.currency
              )} | ${t(lang, 'paidAmount')}: ${formatAmount(tk.paidAmount, tk.currency)}`,
            ],
          });
        }
      }

      // Damage vouchers posted to this account
      for (const dv of state.damageVouchers || []) {
        if (dv.damageAccountId === pid && dv.currency === currency) {
          events.push({
            id: dv.id,
            date: dv.date,
            docNo: dv.voucherNo,
            opType: t(lang, 'subDamageVoucher'),
            description: `${dv.itemName} (${dv.quantity}) — ${dv.reason}`,
            debit: dv.totalCost,
            credit: 0,
            analyticalLines: [
              `${t(lang, 'skuCode')}: ${dv.sku} | ${t(lang, 'damagedQty')}: ${dv.quantity} × ${formatAmount(
                dv.unitCost,
                dv.currency
              )}`,
            ],
          });
        }
      }
    }

    // Sort chronologically
    events.sort((a, b) => a.date.localeCompare(b.date));

    let broughtForward = activeAccount.openingBalance;
    const filteredEvents: RawEvent[] = [];
    for (const ev of events) {
      if (fromDate && ev.date < fromDate) {
        broughtForward += ev.debit - ev.credit;
      } else if (toDate && ev.date > toDate) {
        continue;
      } else {
        filteredEvents.push(ev);
      }
    }

    let running = broughtForward;
    let totalDebit = 0;
    let totalCredit = 0;

    const rows: StatementRow[] = filteredEvents.map((ev) => {
      running = Number((running + ev.debit - ev.credit).toFixed(4));
      totalDebit += ev.debit;
      totalCredit += ev.credit;
      return { ...ev, runningBalance: running };
    });

    return {
      broughtForward,
      rows,
      totalDebit,
      totalCredit,
      closingBalance: running,
    };
  }, [activeAccount, state, currency, fromDate, toDate, lang]);

  const titleText = `${t(lang, 'subStatement')}: ${activeAccount?.name || ''} (${currency}) — ${
    mode === 'normal' ? t(lang, 'statementModeNormal') : t(lang, 'statementModeAnalytical')
  }`;

  const shareSummary = `${
    state.businessIdentity.businessName.trim() || (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft')
  }\n${t(lang, 'subStatement')}: ${activeAccount?.name || '—'}\n${t(
    lang,
    'currency'
  )}: ${currency}\n${t(lang, 'openingBalanceRow')}: ${formatAmount(
    statement.broughtForward,
    currency
  )}\n${t(lang, 'debitCol')}: ${formatAmount(statement.totalDebit, currency)}\n${t(
    lang,
    'creditCol'
  )}: ${formatAmount(statement.totalCredit, currency)}\n${t(
    lang,
    'currentBalance'
  )}: ${formatAmount(statement.closingBalance, currency)}`;

  const handleExportExcel = () => {
    exportToExcel(
      t(lang, 'subStatement'),
      `Statement_${activeAccount?.name || 'Account'}_${currency}`,
      statement.rows.map((r) => ({
        Date: r.date,
        DocNo: r.docNo,
        Type: r.opType,
        Description: r.description,
        Details: mode === 'analytical' ? r.analyticalLines.join(' | ') : '',
        Debit: r.debit,
        Credit: r.credit,
        Balance: r.runningBalance,
        Currency: currency,
      }))
    );
  };

  const StatementTableBody = (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
        <div className="rounded-xl border border-[#C88A2E]/30 bg-[#FCFAF7] p-3">
          <div className="text-[11px] text-neutral-500">{t(lang, 'openingBalanceRow')}</div>
          <div className="font-tabular mt-1 text-sm font-bold text-[#1E1416]">
            {formatAmount(statement.broughtForward, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#C88A2E]/30 bg-[#FCFAF7] p-3">
          <div className="text-[11px] text-neutral-500">{t(lang, 'debitCol')}</div>
          <div className="font-tabular mt-1 text-sm font-bold text-emerald-700">
            {formatAmount(statement.totalDebit, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#C88A2E]/30 bg-[#FCFAF7] p-3">
          <div className="text-[11px] text-neutral-500">{t(lang, 'creditCol')}</div>
          <div className="font-tabular mt-1 text-sm font-bold text-red-700">
            {formatAmount(statement.totalCredit, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#5C1120]/40 bg-[#5C1120] p-3 text-white">
          <div className="text-[11px] text-[#F7E3B5]/80">{t(lang, 'currentBalance')}</div>
          <div className="font-tabular mt-1 text-sm font-extrabold text-[#F7E3B5]">
            {formatAmount(statement.closingBalance, currency)}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-neutral-200 text-xs">
          <thead>
            <tr className="bg-[#5C1120] text-[#F7E3B5]">
              <th className="border border-neutral-200 p-2 text-start">{t(lang, 'date')}</th>
              <th className="border border-neutral-200 p-2 text-start">#</th>
              <th className="border border-neutral-200 p-2 text-start">{t(lang, 'classification')}</th>
              <th className="border border-neutral-200 p-2 text-start">{t(lang, 'description')}</th>
              <th className="border border-neutral-200 p-2 text-end">{t(lang, 'debitCol')}</th>
              <th className="border border-neutral-200 p-2 text-end">{t(lang, 'creditCol')}</th>
              <th className="border border-neutral-200 p-2 text-end">{t(lang, 'runningBalanceCol')}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-[#F7E3B5]/20 font-semibold">
              <td className="border border-neutral-200 p-2" colSpan={4}>
                {t(lang, 'openingBalanceRow')}
              </td>
              <td className="font-tabular border border-neutral-200 p-2 text-end">—</td>
              <td className="font-tabular border border-neutral-200 p-2 text-end">—</td>
              <td className="font-tabular border border-neutral-200 p-2 text-end font-bold">
                {formatAmount(statement.broughtForward, currency)}
              </td>
            </tr>
            {statement.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="border border-neutral-200 p-6 text-center text-neutral-500">
                  {t(lang, 'noDataYet')}
                </td>
              </tr>
            ) : (
              statement.rows.map((r) => (
                <tr key={r.id}>
                  <td className="font-tabular border border-neutral-200 p-2 whitespace-nowrap">
                    {r.date}
                  </td>
                  <td className="font-tabular border border-neutral-200 p-2 font-bold text-[#5C1120]">
                    {r.docNo}
                  </td>
                  <td className="border border-neutral-200 p-2">{r.opType}</td>
                  <td className="border border-neutral-200 p-2">
                    <div className="font-semibold">{r.description}</div>
                    {mode === 'analytical' && r.analyticalLines.length > 0 && (
                      <div className="mt-1 space-y-0.5 border-s-2 border-[#C88A2E] ps-2 text-[11px] text-neutral-600">
                        {r.analyticalLines.map((line, i) => (
                          <div key={i}>{line}</div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="font-tabular border border-neutral-200 p-2 text-end text-emerald-700 font-semibold">
                    {r.debit > 0 ? formatAmount(r.debit) : '—'}
                  </td>
                  <td className="font-tabular border border-neutral-200 p-2 text-end text-red-700 font-semibold">
                    {r.credit > 0 ? formatAmount(r.credit) : '—'}
                  </td>
                  <td className="font-tabular border border-neutral-200 p-2 text-end font-bold">
                    {formatAmount(r.runningBalance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Controls Card */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C]" />
            <h2 className="text-lg font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'statementTitle')}
            </h2>
          </div>

          {/* Toggle Normal vs Detailed Analytical Statement */}
          <div className="flex rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-1 dark:bg-[#140B0E]">
            <button
              type="button"
              onClick={() => setMode('normal')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                mode === 'normal'
                  ? 'bg-[#5C1120] text-[#F7E3B5]'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              {t(lang, 'statementModeNormal')}
            </button>
            <button
              type="button"
              onClick={() => setMode('analytical')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                mode === 'analytical'
                  ? 'bg-[#5C1120] text-[#F7E3B5]'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {t(lang, 'statementModeAnalytical')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'search')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-neutral-400" />
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث عن حساب / عميل...' : 'Filter accounts...'}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] py-2 ps-9 pe-3 text-xs dark:bg-[#140B0E]"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold">
              {t(lang, 'selectAnyAccount')}
            </label>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs font-semibold dark:bg-[#140B0E]"
            >
              {accountOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  [{opt.group}] {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'currency')}</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs font-bold dark:bg-[#140B0E]"
            >
              {ALL_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'fromDate')}</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2 py-1.5 text-xs dark:bg-[#140B0E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'toDate')}</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2 py-1.5 text-xs dark:bg-[#140B0E]"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#C88A2E]/20 pt-3">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {t(lang, 'exportExcel')}
          </button>
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
          >
            <Printer className="h-4 w-4" />
            {t(lang, 'printPdf')}
          </button>
        </div>
      </div>

      {/* Live Printable Statement Sheet + Direct Export & Share Bar */}
      <PrintableDocumentLayout
        ref={statementSheetRef}
        identity={state.businessIdentity}
        lang={lang}
        title={titleText}
        docDate={new Date().toISOString().slice(0, 10)}
      >
        {StatementTableBody}
      </PrintableDocumentLayout>

      <DocumentShareBar
        lang={lang}
        identity={state.businessIdentity}
        title={titleText}
        fileName={`Statement_${activeAccount?.name || 'Account'}_${currency}`}
        docDate={new Date().toISOString().slice(0, 10)}
        targetPhone={activeAccount?.phone || ''}
        shareMessage={shareSummary}
        getPrintElement={() => statementSheetRef.current}
      />

      <PrintPreviewModal
        open={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        identity={state.businessIdentity}
        lang={lang}
        title={titleText}
        docDate={new Date().toISOString().slice(0, 10)}
        targetPhone={activeAccount?.phone || ''}
        shareSummary={shareSummary}
      >
        {StatementTableBody}
      </PrintPreviewModal>
    </div>
  );
};
