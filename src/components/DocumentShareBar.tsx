import React, { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  MessageCircle,
  MessageSquare,
  Printer,
} from 'lucide-react';
import { BusinessIdentity, Language } from '../types/accounting';
import { t } from '../i18n/translations';
import {
  exportElementAsPngImage,
  exportHtmlToWordDoc,
  openSmsShare,
  openWhatsAppShare,
} from '../utils/formatters';

interface DocumentShareBarProps {
  lang: Language;
  identity: BusinessIdentity;
  title: string;
  fileName: string;
  docNumber?: string;
  docDate?: string;
  targetPhone?: string;
  shareMessage: string;
  getPrintElement: () => HTMLElement | null;
  getBodyHtml?: () => string;
  onPrintPdf?: () => void;
}

export const DocumentShareBar: React.FC<DocumentShareBarProps> = ({
  lang,
  identity,
  title,
  fileName,
  docNumber,
  docDate,
  targetPhone = '',
  shareMessage,
  getPrintElement,
  getBodyHtml,
  onPrintPdf,
}) => {
  const [exportingImage, setExportingImage] = useState(false);

  const handleWordExport = () => {
    const el = getPrintElement();
    const html = getBodyHtml ? getBodyHtml() : el?.innerHTML || `<p>${shareMessage}</p>`;
    exportHtmlToWordDoc({
      fileName,
      title,
      lang,
      identity,
      bodyHtml: html,
      docNumber,
      docDate,
    });
  };

  const handleImageExport = async () => {
    setExportingImage(true);
    await exportElementAsPngImage(getPrintElement(), fileName, title);
    setExportingImage(false);
  };

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-4 py-3 dark:bg-[#140B0E]">
      <span className="text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
        {t(lang, 'shareExportBarTitle')}:
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => (onPrintPdf ? onPrintPdf() : window.print())}
          className="flex items-center gap-1.5 rounded-lg bg-[#5C1120] px-3 py-1.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          PDF
        </button>

        <button
          type="button"
          onClick={handleWordExport}
          className="flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <FileText className="h-3.5 w-3.5" />
          {t(lang, 'exportWord')}
        </button>

        <button
          type="button"
          disabled={exportingImage}
          onClick={() => void handleImageExport()}
          className="flex items-center gap-1.5 rounded-lg bg-[#C88A2E] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#b57b24] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          {exportingImage
            ? lang === 'ar'
              ? 'جاري الحفظ...'
              : 'Saving...'
            : t(lang, 'exportImage')}
        </button>

        <button
          type="button"
          onClick={() => openWhatsAppShare(targetPhone, shareMessage)}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {t(lang, 'sendWhatsapp')}
        </button>

        <button
          type="button"
          onClick={() => openSmsShare(targetPhone, shareMessage)}
          className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          {t(lang, 'sendSms')}
        </button>
      </div>
    </div>
  );
};
