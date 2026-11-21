import React, { useMemo, useRef, useState } from 'react';
import { FileBarChart2, FileSpreadsheet, Printer } from 'lucide-react';
import {
  CurrencyCode,
  Language,
  MizanDatabaseState,
} from '../types/accounting';
import { t } from '../i18n/translations';
import { ALL_CURRENCIES } from '../db/storage';
import { exportToExcel, formatAmount } from '../utils/formatters';
import { PrintPreviewModal } from './DocumentHeaderFooter';
import { DocumentShareBar } from './DocumentShareBar';

type ReportId =
  | 'inv_stocktake'
  | 'inv_capital'
  | 'inv_low_stagnant'
  | 'inv_movement'
  | 'acc_party_statements'
  | 'acc_vault_movement'
  | 'acc_debts'
  | 'acc_sales_maint'
  | 'acc_profit_loss';

interface ReportsCenterProps {
  state: MizanDatabaseState;
  lang: Language;
}

export const ReportsCenterModule: React.FC<ReportsCenterProps> = ({ state, lang }) => {
  const [selectedReport, setSelectedReport] = useState<ReportId>('inv_capital');
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showPrintModal, setShowPrintModal] = useState(false);
  const reportContainerRef = useRef<HTMLDivElement | null>(null);

  const inDateRange = (dateStr: string) => {
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  };

  const matchCurr = (c: CurrencyCode) => currencyFilter === 'ALL' || c === currencyFilter;

  const inventoryReports: { id: ReportId; label: string }[] = [
    { id: 'inv_stocktake', label: t(lang, 'repStocktake') },
    { id: 'inv_capital', label: t(lang, 'repCapital') },
    { id: 'inv_low_stagnant', label: t(lang, 'repLowStagnant') },
    { id: 'inv_movement', label: t(lang, 'repItemMovement') },
  ];

  const accountingReports: { id: ReportId; label: string }[] = [
    { id: 'acc_party_statements', label: t(lang, 'repPartyStatements') },
    { id: 'acc_vault_movement', label: t(lang, 'repVaultMovement') },
    { id: 'acc_debts', label: t(lang, 'repDebts') },
    { id: 'acc_sales_maint', label: t(lang, 'repSalesMaint') },
    { id: 'acc_profit_loss', label: t(lang, 'repProfitLoss') },
  ];

  const activeTitle =
    [...inventoryReports, ...accountingReports].find((r) => r.id === selectedReport)?.label || '';

  const reportData = useMemo((): {
    columns: string[];
    rows: (string | number)[][];
    excelRows: Record<string, string | number>[];
  } => {
    switch (selectedReport) {
      case 'inv_stocktake': {
        const cols = [
          lang === 'ar' ? 'المرجع' : 'Ref',
          t(lang, 'date'),
          t(lang, 'itemName'),
          t(lang, 'systemQty'),
          t(lang, 'actualQty'),
          t(lang, 'variance'),
          t(lang, 'varianceValue'),
          t(lang, 'adjustmentReason'),
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const stk of state.stocktakes) {
          if (!inDateRange(stk.date)) continue;
          for (const ln of stk.lines) {
            if (!matchCurr(ln.currency)) continue;
            rows.push([
              stk.referenceNo,
              stk.date,
              ln.itemName,
              ln.systemQty,
              ln.actualQty,
              ln.deltaQty,
              formatAmount(ln.varianceValue, ln.currency),
              ln.reason,
            ]);
            excelRows.push({
              Ref: stk.referenceNo,
              Date: stk.date,
              Item: ln.itemName,
              SystemQty: ln.systemQty,
              ActualQty: ln.actualQty,
              Delta: ln.deltaQty,
              VarianceValue: ln.varianceValue,
              Currency: ln.currency,
              Reason: ln.reason,
            });
          }
        }
        return { columns: cols, rows, excelRows };
      }

      case 'inv_capital': {
        const cols = [
          t(lang, 'skuCode'),
          t(lang, 'itemName'),
          t(lang, 'quantity'),
          t(lang, 'costPrice'),
          lang === 'ar' ? 'إجمالي التكلفة' : 'Total Cost Capital',
          lang === 'ar' ? 'إجمالي قيمة البيع' : 'Total Retail Value',
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const it of state.inventory.filter((x) => x.kind === 'stock' && matchCurr(x.currency))) {
          const totalCost = it.quantity * it.costPrice;
          const totalRetail = it.quantity * it.salePrice;
          rows.push([
            it.sku,
            it.name,
            it.quantity,
            formatAmount(it.costPrice, it.currency),
            formatAmount(totalCost, it.currency),
            formatAmount(totalRetail, it.currency),
          ]);
          excelRows.push({
            SKU: it.sku,
            Item: it.name,
            Qty: it.quantity,
            CostPrice: it.costPrice,
            TotalCost: totalCost,
            TotalRetail: totalRetail,
            Currency: it.currency,
          });
        }
        return { columns: cols, rows, excelRows };
      }

      case 'inv_low_stagnant': {
        const soldItemIds = new Set<string>();
        state.invoices.forEach((inv) => inv.lines.forEach((l) => soldItemIds.add(l.itemId)));
        const cols = [
          t(lang, 'skuCode'),
          t(lang, 'itemName'),
          t(lang, 'quantity'),
          t(lang, 'minStock'),
          t(lang, 'status'),
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const it of state.inventory.filter((x) => x.kind === 'stock' && matchCurr(x.currency))) {
          const isLow = it.quantity <= it.minStock;
          const isStagnant = !soldItemIds.has(it.id);
          if (!isLow && !isStagnant) continue;
          const status =
            isLow && isStagnant
              ? lang === 'ar'
                ? 'ناقص + راكد'
                : 'Low & Stagnant'
              : isLow
              ? lang === 'ar'
                ? 'ناقص عن الحد'
                : 'Low Stock'
              : lang === 'ar'
              ? 'صنف راكد'
              : 'Stagnant';
          rows.push([it.sku, it.name, it.quantity, it.minStock, status]);
          excelRows.push({
            SKU: it.sku,
            Item: it.name,
            Qty: it.quantity,
            MinStock: it.minStock,
            Status: status,
          });
        }
        return { columns: cols, rows, excelRows };
      }

      case 'inv_movement': {
        const cols = [
          t(lang, 'date'),
          lang === 'ar' ? 'المستند' : 'Document',
          t(lang, 'itemName'),
          t(lang, 'quantity'),
          t(lang, 'total'),
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const inv of state.invoices) {
          if (!inDateRange(inv.date) || !matchCurr(inv.currency)) continue;
          for (const ln of inv.lines) {
            rows.push([
              inv.date,
              `${inv.invoiceNo} (${inv.kind})`,
              ln.itemName,
              ln.quantity,
              formatAmount(ln.lineTotal, inv.currency),
            ]);
            excelRows.push({
              Date: inv.date,
              Doc: inv.invoiceNo,
              Kind: inv.kind,
              Item: ln.itemName,
              Qty: ln.quantity,
              Total: ln.lineTotal,
              Currency: inv.currency,
            });
          }
        }
        return { columns: cols, rows, excelRows };
      }

      case 'acc_party_statements': {
        const cols = [
          lang === 'ar' ? 'الاسم' : 'Name',
          t(lang, 'classification'),
          ...ALL_CURRENCIES,
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const p of state.parties) {
          rows.push([
            p.name,
            p.category,
            ...ALL_CURRENCIES.map((c) => formatAmount(p.balances[c] || 0)),
          ]);
          excelRows.push({
            Name: p.name,
            Category: p.category,
            YER: p.balances.YER,
            SAR: p.balances.SAR,
            USD: p.balances.USD,
            OMR: p.balances.OMR || 0,
            AED: p.balances.AED || 0,
          });
        }
        return { columns: cols, rows, excelRows };
      }

      case 'acc_vault_movement': {
        const cols = [
          t(lang, 'selectVault'),
          t(lang, 'vaultType'),
          ...ALL_CURRENCIES,
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const v of state.vaults) {
          const name = lang === 'ar' ? v.nameAr : v.nameEn;
          rows.push([
            name,
            v.type,
            ...ALL_CURRENCIES.map((c) => formatAmount(v.balances[c] || 0)),
          ]);
          excelRows.push({
            Vault: name,
            Type: v.type,
            YER: v.balances.YER,
            SAR: v.balances.SAR,
            USD: v.balances.USD,
            OMR: v.balances.OMR || 0,
            AED: v.balances.AED || 0,
          });
        }
        return { columns: cols, rows, excelRows };
      }

      case 'acc_debts': {
        const cols = [
          lang === 'ar' ? 'الطرف / الحساب' : 'Account / Party',
          t(lang, 'classification'),
          ...ALL_CURRENCIES,
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const p of state.parties) {
          const hasBalance = ALL_CURRENCIES.some((c) => (p.balances[c] || 0) !== 0);
          if (!hasBalance && p.category !== 'debt') continue;
          rows.push([
            p.name,
            p.category,
            ...ALL_CURRENCIES.map((c) => formatAmount(p.balances[c] || 0)),
          ]);
          excelRows.push({
            Account: p.name,
            Category: p.category,
            YER: p.balances.YER,
            SAR: p.balances.SAR,
            USD: p.balances.USD,
            OMR: p.balances.OMR || 0,
            AED: p.balances.AED || 0,
          });
        }
        return { columns: cols, rows, excelRows };
      }

      case 'acc_sales_maint': {
        const cols = [
          t(lang, 'date'),
          lang === 'ar' ? 'المصدر' : 'Source',
          lang === 'ar' ? 'العميل / الطرف' : 'Party',
          t(lang, 'grandTotal'),
          t(lang, 'paidAmount'),
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];
        for (const inv of state.invoices) {
          if (!inDateRange(inv.date) || !matchCurr(inv.currency)) continue;
          rows.push([
            inv.date,
            `${inv.invoiceNo} (${inv.kind})`,
            inv.partyName,
            formatAmount(inv.grandTotal, inv.currency),
            formatAmount(inv.paidAmount, inv.currency),
          ]);
          excelRows.push({
            Date: inv.date,
            Doc: inv.invoiceNo,
            Party: inv.partyName,
            Total: inv.grandTotal,
            Paid: inv.paidAmount,
            Currency: inv.currency,
          });
        }
        for (const tk of state.maintenanceTickets) {
          if (!inDateRange(tk.date) || !matchCurr(tk.currency)) continue;
          rows.push([
            tk.date,
            `${tk.ticketNo} (${tk.deviceModel})`,
            tk.customerName,
            formatAmount(tk.agreedAmount, tk.currency),
            formatAmount(tk.paidAmount, tk.currency),
          ]);
          excelRows.push({
            Date: tk.date,
            Doc: tk.ticketNo,
            Party: tk.customerName,
            Total: tk.agreedAmount,
            Paid: tk.paidAmount,
            Currency: tk.currency,
          });
        }
        return { columns: cols, rows, excelRows };
      }

      case 'acc_profit_loss': {
        const currencies: CurrencyCode[] =
          currencyFilter === 'ALL' ? ALL_CURRENCIES : [currencyFilter];
        const cols = [
          t(lang, 'currency'),
          t(lang, 'revenue'),
          t(lang, 'expenses'),
          t(lang, 'profit'),
        ];
        const rows: (string | number)[][] = [];
        const excelRows: Record<string, string | number>[] = [];

        for (const curr of currencies) {
          let revenue = 0;
          let costAndExp = 0;
          for (const inv of state.invoices) {
            if (inv.currency !== curr || !inDateRange(inv.date)) continue;
            if (inv.kind === 'sale') {
              revenue += inv.grandTotal;
              costAndExp += inv.lines.reduce((s, l) => s + l.costPrice * l.quantity, 0);
            } else if (inv.kind === 'sale_return') {
              revenue -= inv.grandTotal;
            }
          }
          for (const tk of state.maintenanceTickets) {
            if (tk.currency === curr && inDateRange(tk.date) && tk.status !== 'rejected') {
              revenue += tk.agreedAmount;
            }
          }
          for (const vch of state.vouchers) {
            if (vch.currency === curr && inDateRange(vch.date) && vch.type === 'payment') {
              const targetParty = state.parties.find((p) => p.id === vch.partyId);
              if (targetParty?.category === 'expense' || targetParty?.category === 'employee') {
                costAndExp += vch.amount;
              }
            }
          }
          for (const dv of state.damageVouchers || []) {
            if (dv.currency === curr && inDateRange(dv.date)) {
              costAndExp += dv.totalCost;
            }
          }
          const net = revenue - costAndExp;
          rows.push([
            curr,
            formatAmount(revenue, curr),
            formatAmount(costAndExp, curr),
            formatAmount(net, curr),
          ]);
          excelRows.push({
            Currency: curr,
            Revenue: revenue,
            CostAndExpenses: costAndExp,
            NetProfit: net,
          });
        }
        return { columns: cols, rows, excelRows };
      }
    }
  }, [selectedReport, currencyFilter, fromDate, toDate, state, lang]);

  return (
    <div className="space-y-6">
      {/* Unified Categorized Reports Selector (Group 1: Inventory | Group 2: Accounting) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-4 dark:bg-[#1D1014]">
          <h3 className="mb-3 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            1) {t(lang, 'reportsInventoryGroup')}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {inventoryReports.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedReport(r.id)}
                className={`rounded-xl border px-3 py-2.5 text-start text-xs font-semibold transition-colors ${
                  selectedReport === r.id
                    ? 'border-[#5C1120] bg-[#5C1120] text-[#F7E3B5]'
                    : 'border-[#C88A2E]/25 bg-[#FCFAF7] text-neutral-700 hover:border-[#C88A2E] dark:bg-[#140B0E] dark:text-neutral-300'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-4 dark:bg-[#1D1014]">
          <h3 className="mb-3 text-sm font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            2) {t(lang, 'reportsAccountingGroup')}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {accountingReports.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedReport(r.id)}
                className={`rounded-xl border px-3 py-2.5 text-start text-xs font-semibold transition-colors ${
                  selectedReport === r.id
                    ? 'border-[#5C1120] bg-[#5C1120] text-[#F7E3B5]'
                    : 'border-[#C88A2E]/25 bg-[#FCFAF7] text-neutral-700 hover:border-[#C88A2E] dark:bg-[#140B0E] dark:text-neutral-300'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters + Export Bar */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b border-[#C88A2E]/20 pb-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'fromDate')}</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-1.5 text-xs dark:bg-[#140B0E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'toDate')}</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-1.5 text-xs dark:bg-[#140B0E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{t(lang, 'currency')}</label>
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)}
                className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-1.5 text-xs dark:bg-[#140B0E]"
              >
                <option value="ALL">{t(lang, 'allCurrencies')}</option>
                {ALL_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportToExcel(activeTitle, `MizanSoft_${selectedReport}`, reportData.excelRows)}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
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

        <div className="mb-3 flex items-center gap-2">
          <FileBarChart2 className="h-4 w-4 text-[#C88A2E]" />
          <h2 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">{activeTitle}</h2>
        </div>

        {reportData.rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-neutral-500">{t(lang, 'noDataYet')}</div>
        ) : (
          <div ref={reportContainerRef} className="overflow-x-auto bg-white dark:bg-[#1D1014] rounded-xl p-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#C88A2E]/30 text-neutral-500">
                  {reportData.columns.map((c, idx) => (
                    <th key={idx} className="py-2.5 px-2 text-start font-bold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C88A2E]/15">
                {reportData.rows.map((r, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#F7E3B5]/10">
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} className="font-tabular py-2.5 px-2">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <DocumentShareBar
            lang={lang}
            identity={state.businessIdentity}
            title={activeTitle}
            fileName={`MizanSoft_${selectedReport}_${new Date().toISOString().slice(0, 10)}`}
            docDate={new Date().toISOString().slice(0, 10)}
            shareMessage={`${activeTitle}\n${lang === 'ar' ? 'عدد السجلات' : 'Rows'}: ${reportData.rows.length}`}
            getPrintElement={() => reportContainerRef.current}
            onPrintPdf={() => setShowPrintModal(true)}
          />
        </div>
      </div>

      {/* Print PDF Modal with Shop Logo, Stamp & Signature */}
      <PrintPreviewModal
        open={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        identity={state.businessIdentity}
        lang={lang}
        title={activeTitle}
        docDate={new Date().toISOString().slice(0, 10)}
      >
        <table className="w-full border-collapse border border-neutral-200 text-xs">
          <thead>
            <tr className="bg-[#5C1120] text-[#F7E3B5]">
              {reportData.columns.map((c, idx) => (
                <th key={idx} className="border border-neutral-200 p-2 text-start">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reportData.rows.map((r, rIdx) => (
              <tr key={rIdx}>
                {r.map((cell, cIdx) => (
                  <td key={cIdx} className="font-tabular border border-neutral-200 p-2">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>
    </div>
  );
};
