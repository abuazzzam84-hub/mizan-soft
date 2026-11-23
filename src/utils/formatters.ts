import * as XLSX from 'xlsx';
import { toPng } from 'html-to-image';
import {
  BusinessIdentity,
  CurrencyCode,
  InventoryItem,
  ItemKind,
  Language,
  MizanDatabaseState,
  Party,
  PartyCategory,
  RemittanceDirection,
} from '../types/accounting';
import { CURRENCY_META } from '../i18n/translations';
import { ALL_CURRENCIES, zeroBalances } from '../db/storage';

export function formatAmount(value: number, currency?: CurrencyCode): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return currency ? `${formatted} ${currency}` : formatted;
}

export function getCurrencyLabel(currency: CurrencyCode, lang: Language): string {
  return lang === 'ar' ? CURRENCY_META[currency].symbolAr : CURRENCY_META[currency].symbolEn;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function exportToExcel(
  sheetName: string,
  fileName: string,
  rows: Record<string, string | number>[]
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Status: 'No Data' }]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}

/**
 * Exports a linked 9-Sheet Excel Workbook covering the entire Mizan Soft system.
 */
export function export9SheetsExcel(state: MizanDatabaseState, lang: Language): void {
  const wb = XLSX.utils.book_new();

  const append = (name: string, rows: Record<string, string | number>[]) => {
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Status: 'Empty / 0 Rows' }]);
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  // 1. Vaults & Balances
  append(
    '01_Vaults_Balances',
    state.vaults.map((v) => ({
      ID: v.id,
      Name: lang === 'ar' ? v.nameAr : v.nameEn,
      Type: v.type,
      YER: v.balances.YER,
      SAR: v.balances.SAR,
      USD: v.balances.USD,
      OMR: v.balances.OMR || 0,
      AED: v.balances.AED || 0,
    }))
  );

  // 2. Parties & Chart of Accounts
  append(
    '02_Parties_Accounts',
    state.parties.map((p) => ({
      ID: p.id,
      Name: p.name,
      Phone: p.phone,
      Category: p.category,
      YER: p.balances.YER,
      SAR: p.balances.SAR,
      USD: p.balances.USD,
      OMR: p.balances.OMR || 0,
      AED: p.balances.AED || 0,
      Notes: p.notes,
    }))
  );

  // 3. Inventory Items
  append(
    '03_Inventory_Items',
    state.inventory.map((it) => ({
      SKU: it.sku,
      Barcode: it.barcode,
      Name: it.name,
      Category: it.category,
      Kind: it.kind,
      Quantity: it.quantity,
      MinStock: it.minStock,
      CostPrice: it.costPrice,
      SalePrice: it.salePrice,
      RetailPrice: it.retailPrice ?? it.salePrice,
      WholesalePrice: it.wholesalePrice ?? it.salePrice,
      BulkWholesalePrice: it.bulkWholesalePrice ?? it.salePrice,
      VIPPrice: it.vipPrice ?? it.salePrice,
      Currency: it.currency,
    }))
  );

  // 4. Stocktakes
  const stkRows: Record<string, string | number>[] = [];
  state.stocktakes.forEach((stk) => {
    stk.lines.forEach((ln) => {
      stkRows.push({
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
    });
  });
  append('04_Stocktakes', stkRows);

  // 5. Sales & Purchases Invoices
  append(
    '05_Sales_Purchases',
    state.invoices.map((inv) => ({
      InvoiceNo: inv.invoiceNo,
      Date: inv.date,
      Kind: inv.kind,
      Payment: inv.paymentMethod,
      Party: inv.partyName,
      Currency: inv.currency,
      BuyRateSnapshot: inv.historicalRate?.buyRate ?? 1,
      SellRateSnapshot: inv.historicalRate?.sellRate ?? 1,
      Subtotal: inv.subtotal,
      Discount: inv.discountTotal,
      GrandTotal: inv.grandTotal,
      Paid: inv.paidAmount,
    }))
  );

  // 6. Vouchers & Journals
  append(
    '06_Vouchers_Ledger',
    state.vouchers.map((v) => ({
      VoucherNo: v.voucherNo,
      Date: v.date,
      Type: v.type,
      VaultID: v.vaultId,
      Party: v.partyName,
      Amount: v.amount,
      Currency: v.currency,
      TargetCurrency: v.targetCurrency || '',
      TargetAmount: v.targetAmount || '',
      Description: v.description,
    }))
  );

  // 7. Remittances
  append(
    '07_Remittances',
    state.remittances.map((r) => ({
      RefNumber: r.refNumber,
      Date: r.date,
      Direction: r.direction,
      Exchange: r.exchangeName,
      Sender: r.senderName,
      Receiver: r.receiverName,
      Amount: r.amount,
      Commission: r.commission,
      Currency: r.currency,
    }))
  );

  // 8. Maintenance Tickets
  append(
    '08_Maintenance',
    state.maintenanceTickets.map((tk) => ({
      TicketNo: tk.ticketNo,
      Date: tk.date,
      Customer: tk.customerName,
      Phone: tk.customerPhone,
      Device: tk.deviceModel,
      IMEI: tk.imei,
      Fault: tk.faultDescription,
      Agreed: tk.agreedAmount,
      Paid: tk.paidAmount,
      Remaining: tk.remainingAmount,
      Currency: tk.currency,
      Status: tk.status,
    }))
  );

  // 9. Currency Rates & Identity
  append(
    '09_Rates_Summary',
    ALL_CURRENCIES.map((code) => ({
      Currency: code,
      BuyRate: state.settings.currencyRates[code]?.buyRate ?? 1,
      SellRate: state.settings.currencyRates[code]?.sellRate ?? 1,
      IsDefault: state.settings.defaultCurrency === code ? 'YES' : 'NO',
    }))
  );

  XLSX.writeFile(wb, `MizanSoft_9Sheets_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export async function importInventoryFromExcel(file: File): Promise<InventoryItem[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  const today = new Date().toISOString().slice(0, 10);

  return rows
    .filter((r) => r.Name || r['اسم الصنف'] || r.name)
    .map((r, idx) => {
      const name = String(r.Name ?? r['اسم الصنف'] ?? r.name ?? '').trim();
      const rawKind = String(r.Kind ?? r['النوع'] ?? 'stock').toLowerCase();
      const kind: ItemKind = rawKind.includes('serv') || rawKind.includes('خدم') ? 'service' : 'stock';
      const rawCurr = String(r.Currency ?? r['العملة'] ?? 'YER').toUpperCase();
      const currency: CurrencyCode = ALL_CURRENCIES.includes(rawCurr as CurrencyCode)
        ? (rawCurr as CurrencyCode)
        : 'YER';

      const retail =
        Number(r.RetailPrice ?? r.SalePrice ?? r['سعر التجزئة'] ?? r['سعر البيع'] ?? 0) || 0;
      return {
        id: generateId(`imp${idx}`),
        sku: String(r.SKU ?? r['الرمز'] ?? `IMP-${idx + 1}`),
        barcode: String(r.Barcode ?? r['الباركود'] ?? ''),
        name,
        category: String(r.Category ?? r['التصنيف'] ?? 'General'),
        kind,
        quantity: Number(r.Quantity ?? r['الكمية'] ?? 0) || 0,
        minStock: Number(r.MinStock ?? r['الحد الأدنى'] ?? 2) || 0,
        costPrice: Number(r.CostPrice ?? r['سعر الشراء'] ?? 0) || 0,
        salePrice: retail,
        retailPrice: retail,
        wholesalePrice: Number(r.WholesalePrice ?? r['سعر الجملة'] ?? retail) || retail,
        bulkWholesalePrice:
          Number(r.BulkWholesalePrice ?? r['سعر جملة الجملة'] ?? retail) || retail,
        vipPrice: Number(r.VIPPrice ?? r['سعر VIP'] ?? retail) || retail,
        currency,
        updatedAt: today,
      };
    });
}

export async function importPartiesFromExcel(file: File): Promise<Party[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  const today = new Date().toISOString().slice(0, 10);
  const validCats: PartyCategory[] = ['customer', 'supplier', 'employee', 'debt', 'expense', 'other'];

  return rows
    .filter((r) => r.Name || r['الاسم'] || r.name)
    .map((r, idx) => {
      const name = String(r.Name ?? r['الاسم'] ?? r.name ?? '').trim();
      const rawCat = String(r.Category ?? r['التصنيف'] ?? 'customer').toLowerCase();
      const category: PartyCategory = validCats.includes(rawCat as PartyCategory)
        ? (rawCat as PartyCategory)
        : rawCat.includes('مورد')
        ? 'supplier'
        : rawCat.includes('موظف')
        ? 'employee'
        : rawCat.includes('دين') || rawCat.includes('ديون')
        ? 'debt'
        : rawCat.includes('صرف') || rawCat.includes('مصروف')
        ? 'expense'
        : 'customer';

      return {
        id: generateId(`prty${idx}`),
        name,
        phone: String(r.Phone ?? r['الهاتف'] ?? r['الجوال'] ?? ''),
        category,
        notes: String(r.Notes ?? r['ملاحظات'] ?? ''),
        balances: zeroBalances(),
        createdAt: today,
      };
    });
}

export function buildDebtReminderMessage(
  party: Party,
  businessName: string,
  lang: Language
): string {
  const shop = businessName.trim() || (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft');
  const dueParts = ALL_CURRENCIES.filter((c) => (party.balances[c] || 0) > 0).map((c) =>
    formatAmount(party.balances[c], c)
  );
  const summary =
    dueParts.length > 0
      ? dueParts.join(' | ')
      : lang === 'ar'
      ? '0 (مطابق)'
      : '0 (Settled)';

  if (lang === 'ar') {
    return `السلام عليكم أخي ${party.name}، تذكير لطيف من (${shop}) بخصوص الرصيد المستحق عليكم: ${summary}. نرجو المراجعة والتسديد، مع خالص الشكر.`;
  }
  return `Hello ${party.name}, friendly reminder from ${shop} regarding your outstanding balance: ${summary}. Thank you for your prompt attention.`;
}

export function parseRemittanceMessage(raw: string): {
  refNumber?: string;
  amount?: number;
  currency?: CurrencyCode;
  direction?: RemittanceDirection;
  exchangeName?: string;
  senderName?: string;
  receiverName?: string;
} {
  const text = raw.trim();
  const result: ReturnType<typeof parseRemittanceMessage> = {};

  if (/سعودي|SAR|ر\.س|ريال سعودي/i.test(text)) result.currency = 'SAR';
  else if (/دولار|USD|\$/i.test(text)) result.currency = 'USD';
  else if (/عماني|OMR|ر\.ع/i.test(text)) result.currency = 'OMR';
  else if (/إماراتي|AED|د\.إ/i.test(text)) result.currency = 'AED';
  else if (/يمني|YER|ر\.ي|ريال يمني/i.test(text)) result.currency = 'YER';

  if (/صادرة|تم إرسال|مرسلة|outgoing|sent/i.test(text)) result.direction = 'outgoing';
  else if (/واردة|استلام|وصلت|إيداع|incoming|received/i.test(text)) result.direction = 'incoming';

  if (/الكريمي|kuraimi/i.test(text)) result.exchangeName = 'بنك الكريمي';
  else if (/العمقي|omqi/i.test(text)) result.exchangeName = 'شركة العمقي للصرافة';
  else if (/بن دول|dowal/i.test(text)) result.exchangeName = 'شركة بن دول للصرافة';
  else if (/أمجاد|amjad/i.test(text)) result.exchangeName = 'شركة أمجاد للصرافة';
  else if (/النجم|najm/i.test(text)) result.exchangeName = 'النجم للصرافة';

  const refMatch = text.match(/(?:رقم(?:\s*الحوالة)?|برقم|ref(?:erence)?|no\.?)[:\s#-]*([0-9]{4,15})/i);
  if (refMatch) result.refNumber = refMatch[1];
  else {
    const fallbackNum = text.match(/\b([0-9]{6,12})\b/);
    if (fallbackNum) result.refNumber = fallbackNum[1];
  }

  const amountMatch = text.match(/(?:بمبلغ|مبلغ|amount|amt)[:\s]*([0-9,]+(?:\.[0-9]+)?)/i);
  if (amountMatch) result.amount = Number(amountMatch[1].replace(/,/g, ''));
  else {
    const currNum = text.match(/([0-9,]+(?:\.[0-9]+)?)\s*(?:SAR|USD|YER|OMR|AED|ريال|دولار|ر\.س|ر\.ي|\$)/i);
    if (currNum) result.amount = Number(currNum[1].replace(/,/g, ''));
  }

  const senderMatch = text.match(/(?:من(?:\s*الأخ)?|المرسل|from)[:\s]+([^\n،,]+)/i);
  if (senderMatch) result.senderName = senderMatch[1].trim().slice(0, 45);

  const receiverMatch = text.match(/(?:إلى(?:\s*الأخ)?|المستلم|to)[:\s]+([^\n،,]+)/i);
  if (receiverMatch) result.receiverName = receiverMatch[1].trim().slice(0, 45);

  return result;
}

export function makeImageBackgroundTransparent(
  dataUrl: string,
  threshold = 228
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (luminance >= threshold) data[i + 3] = 0;
        else if (luminance >= threshold - 25) {
          data[i + 3] = Math.round(((threshold - luminance) / 25) * 255);
        }
      }
      ctx.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function renderStampCanvasToDataUrl(params: {
  shape: 'circle' | 'rectangle';
  topText: string;
  bottomText: string;
  color: string;
}): string {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = params.shape === 'circle' ? 420 : 220;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = params.color;
  ctx.fillStyle = params.color;

  const top = params.topText.trim() || 'الختم الرسمي';
  const bottom = params.bottomText.trim() || 'Mizan Soft';

  if (params.shape === 'circle') {
    const cx = 210;
    const cy = 210;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 184, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 166, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(54, cy - 32);
    ctx.lineTo(366, cy - 32);
    ctx.moveTo(54, cy + 32);
    ctx.lineTo(366, cy + 32);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px Cairo, sans-serif';
    ctx.fillText(top.slice(0, 26), cx, cy - 86, 260);
    ctx.font = 'bold 24px Cairo, sans-serif';
    ctx.fillText('★  معتمد  ★', cx, cy, 260);
    ctx.font = '600 22px Cairo, sans-serif';
    ctx.fillText(bottom.slice(0, 28), cx, cy + 86, 260);
  } else {
    ctx.lineWidth = 7;
    ctx.strokeRect(14, 14, 392, 192);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(24, 24, 372, 172);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px Cairo, sans-serif';
    ctx.fillText(top.slice(0, 28), 210, 74, 340);
    ctx.beginPath();
    ctx.moveTo(46, 114);
    ctx.lineTo(374, 114);
    ctx.stroke();
    ctx.font = '600 22px Cairo, sans-serif';
    ctx.fillText(bottom.slice(0, 32), 210, 152, 340);
  }

  return canvas.toDataURL('image/png');
}

export function exportHtmlToWordDoc(params: {
  fileName: string;
  title: string;
  lang: Language;
  identity: BusinessIdentity;
  bodyHtml: string;
  docNumber?: string;
  docDate?: string;
}): void {
  const dir = params.lang === 'ar' ? 'rtl' : 'ltr';
  const shop =
    params.identity.businessName.trim() ||
    (params.lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft');
  const desc = params.identity.descriptionAddressPhone.trim();
  const footer =
    params.identity.invoiceFooter.trim() ||
    (params.lang === 'ar'
      ? 'تم إصدار هذا المستند عبر نظام ميزان سوفت'
      : 'Generated by Mizan Soft Accounting System');

  const logoHtml =
    params.identity.showLogo && params.identity.logoDataUrl
      ? `<img src="${params.identity.logoDataUrl}" width="72" height="72" style="object-fit:contain;" />`
      : '';
  const stampHtml =
    params.identity.showStamp && params.identity.stampDataUrl
      ? `<img src="${params.identity.stampDataUrl}" width="96" height="96" style="object-fit:contain;" />`
      : '';
  const sigHtml =
    params.identity.showSignature && params.identity.signatureDataUrl
      ? `<img src="${params.identity.signatureDataUrl}" width="130" height="60" style="object-fit:contain;" />`
      : '';

  const wordHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40"
          dir="${dir}">
      <head>
        <meta charset="utf-8" />
        <title>${params.title}</title>
        <style>
          body { font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif; direction: ${dir}; color: #1E1416; margin: 24px; }
          .header { border-bottom: 2px solid #5C1120; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; }
          h1 { color: #5C1120; margin: 0; font-size: 20px; }
          .badge { background: #5C1120; color: #F7E3B5; padding: 6px 12px; font-weight: bold; display: inline-block; border-radius: 6px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
          th { background: #5C1120; color: #F7E3B5; padding: 8px; border: 1px solid #d4d4d4; text-align: ${dir === 'rtl' ? 'right' : 'left'}; }
          td { padding: 7px; border: 1px solid #d4d4d4; }
          .footer { margin-top: 24px; border-top: 1px solid #C88A2E; padding-top: 12px; font-size: 11px; color: #555; }
        </style>
      </head>
      <body>
        <table style="border:none; margin-bottom:14px;">
          <tr>
            <td style="border:none; width:80px;">${logoHtml}</td>
            <td style="border:none;">
              <h1>${shop}</h1>
              ${desc ? `<div style="font-size:11px;color:#555;white-space:pre-line;">${desc}</div>` : ''}
            </td>
            <td style="border:none; text-align:${dir === 'rtl' ? 'left' : 'right'};">
              <div class="badge">${params.title}</div>
              ${params.docNumber ? `<div style="font-size:11px;margin-top:4px;">#${params.docNumber}</div>` : ''}
              ${params.docDate ? `<div style="font-size:11px;">${params.docDate}</div>` : ''}
            </td>
          </tr>
        </table>
        ${params.bodyHtml}
        <table style="border:none; margin-top:24px;" class="footer">
          <tr>
            <td style="border:none;">${footer}</td>
            <td style="border:none; text-align:center;">${stampHtml}</td>
            <td style="border:none; text-align:center;">${sigHtml}</td>
          </tr>
        </table>
      </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${params.fileName.replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '_')}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportElementAsPngImage(
  element: HTMLElement | null,
  fileName: string,
  shareTitle?: string
): Promise<boolean> {
  if (!element) return false;
  try {
    const dataUrl = await toPng(element, {
      quality: 1,
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      cacheBust: true,
    });
    const cleanName = `${fileName.replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '_')}.png`;

    // Try Web Share API with PNG file when supported on mobile browsers
    if (typeof navigator !== 'undefined' && 'share' in navigator && 'canShare' in navigator) {
      try {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], cleanName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: shareTitle || fileName, files: [file] });
          return true;
        }
      } catch {
        // Fallback to direct download below
      }
    }

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = cleanName;
    a.click();
    return true;
  } catch {
    return false;
  }
}

export function openWhatsAppShare(phone: string, message: string): void {
  const cleanPhone = (phone || '').replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(message);
  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openSmsShare(phone: string, message: string): void {
  const cleanPhone = (phone || '').replace(/[^0-9+]/g, '');
  const encoded = encodeURIComponent(message);
  window.location.href = `sms:${cleanPhone}?body=${encoded}`;
}

