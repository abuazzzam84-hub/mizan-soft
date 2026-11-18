import React, { useState } from 'react';
import {
  Cloud,
  CloudDownload,
  HardDriveDownload,
  LogOut,
  MessageCircle,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { Language, MizanDatabaseState } from '../types/accounting';
import { t } from '../i18n/translations';
import {
  downloadGoogleDriveFile,
  listGoogleDriveBackups,
  uploadBackupToGoogleDrive,
} from '../firebase/client';

interface BackupModalProps {
  open: boolean;
  mode: 'exit' | 'restore';
  lang: Language;
  state: MizanDatabaseState;
  onClose: () => void;
  onRestoreState: (restored: MizanDatabaseState) => void;
  onConfirmFinalExit: () => void;
}

export const BackupAndRestoreModal: React.FC<BackupModalProps> = ({
  open,
  mode,
  lang,
  state,
  onClose,
  onRestoreState,
  onConfirmFinalExit,
}) => {
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [driveFiles, setDriveFiles] = useState<
    { id: string; name: string; modifiedTime?: string }[]
  >([]);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<{
    source: string;
    parsed: MizanDatabaseState;
  } | null>(null);

  if (!open) return null;

  const fileName = `MizanSoft_Backup_${state.accountId}_${new Date()
    .toISOString()
    .slice(0, 10)}.json`;
  const jsonPayload = JSON.stringify(state, null, 2);

  const downloadToDevice = () => {
    const blob = new Blob([jsonPayload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveDevice = () => {
    setErrorMsg('');
    downloadToDevice();
    setStatusMsg(
      lang === 'ar'
        ? 'تم حفظ النسخة الاحتياطية في مجلد التنزيلات على جهازك.'
        : 'Backup file saved to your device Downloads folder.'
    );
    if (mode === 'exit') {
      setTimeout(() => onConfirmFinalExit(), 800);
    }
  };

  const handleSaveGoogleDrive = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await uploadBackupToGoogleDrive(fileName, jsonPayload);
      setStatusMsg(
        lang === 'ar'
          ? 'تم رفع النسخة الاحتياطية إلى Google Drive بنجاح.'
          : 'Backup uploaded to Google Drive successfully.'
      );
      if (mode === 'exit') {
        setTimeout(() => onConfirmFinalExit(), 800);
      }
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى التأكد من الاتصال بالإنترنت وتسجيل الدخول بحساب Google أولاً.'
          : 'Ensure you are online and signed in with Google first.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleShareViaChannel = async (channel: 'telegram' | 'whatsapp') => {
    setErrorMsg('');
    const file = new File([jsonPayload], fileName, { type: 'application/json' });
    const nav = navigator as unknown as {
      canShare?: (d: { files: File[] }) => boolean;
      share?: (d: { title: string; text: string; files: File[] }) => Promise<void>;
    };

    if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
      try {
        await nav.share({
          title: fileName,
          text:
            lang === 'ar'
              ? `نسخة احتياطية - ميزان سوفت (${fileName})`
              : `Mizan Soft Backup (${fileName})`,
          files: [file],
        });
        setStatusMsg(
          lang === 'ar' ? 'تمت مشاركة ملف النسخة الاحتياطية.' : 'Backup file shared.'
        );
        if (mode === 'exit') setTimeout(() => onConfirmFinalExit(), 800);
        return;
      } catch {
        // Fallback below
      }
    }

    // Fallback: download file + open Telegram Saved Messages / WhatsApp share sheet
    downloadToDevice();
    const summaryText = encodeURIComponent(
      lang === 'ar'
        ? `نسخة احتياطية لنظام ميزان سوفت (${fileName}) - تم حفظ الملف على الجهاز لإرفاقه.`
        : `Mizan Soft Backup (${fileName}) - File saved locally to attach.`
    );
    if (channel === 'telegram') {
      window.open(`https://t.me/share/url?url=&text=${summaryText}`, '_blank', 'noopener,noreferrer');
    } else {
      window.open(`https://wa.me/?text=${summaryText}`, '_blank', 'noopener,noreferrer');
    }
    setStatusMsg(
      lang === 'ar'
        ? 'تم تنزيل الملف وفتح نافذة المشاركة لإرساله.'
        : 'Backup file downloaded and share window opened.'
    );
  };

  const handlePickRestoreFile = (file: File, sourceLabel: string) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as MizanDatabaseState;
        if (!parsed || !Array.isArray(parsed.vaults)) {
          setErrorMsg(lang === 'ar' ? 'ملف النسخة غير صالح.' : 'Invalid backup file.');
          return;
        }
        setPendingRestoreJson({ source: sourceLabel, parsed });
      } catch {
        setErrorMsg(lang === 'ar' ? 'تعذر قراءة ملف النسخة.' : 'Could not parse backup file.');
      }
    };
    reader.readAsText(file);
  };

  const handleLoadDriveList = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const files = await listGoogleDriveBackups();
      setDriveFiles(files);
      if (files.length === 0) {
        setStatusMsg(
          lang === 'ar'
            ? 'لا توجد نسخ احتياطية محفوظة في Google Drive حتى الآن.'
            : 'No backups found in Google Drive yet.'
        );
      }
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'تعذر الوصول إلى Google Drive. تأكد من الاتصال وتسجيل الدخول بجوجل.'
          : 'Could not access Google Drive. Ensure online Google Sign-In.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSelectDriveFile = async (fileId: string, name: string) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const content = await downloadGoogleDriveFile(fileId);
      const parsed = JSON.parse(content) as MizanDatabaseState;
      setPendingRestoreJson({ source: `Google Drive (${name})`, parsed });
    } catch {
      setErrorMsg(lang === 'ar' ? 'فشل تنزيل الملف من Drive.' : 'Failed to download Drive file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-3xl border border-[#C88A2E]/45 bg-white shadow-2xl overflow-hidden dark:bg-[#1D1014]">
        <div className="flex items-center justify-between bg-[#5C1120] px-6 py-4 text-white">
          <h3 className="text-base font-bold text-[#F7E3B5]">
            {mode === 'exit'
              ? t(lang, 'backupModalExitTitle')
              : t(lang, 'backupModalRestoreTitle')}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-white/80 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {statusMsg && (
            <div className="rounded-xl bg-emerald-600/15 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-red-600/15 px-4 py-2.5 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Explicit Confirmation Dialog before overwriting user data */}
          {pendingRestoreJson ? (
            <div className="rounded-2xl border border-[#C88A2E] bg-[#FCFAF7] p-5 dark:bg-[#140B0E]">
              <h4 className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                {lang === 'ar' ? 'تأكيد استعادة النسخة الاحتياطية' : 'Confirm Backup Restore'}
              </h4>
              <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">
                {lang === 'ar'
                  ? `سيتم استبدال بيانات مساحة العمل الحالية بالبيانات المستوردة من (${pendingRestoreJson.source}). هل تريد المتابعة؟`
                  : `This will replace current workspace data with the backup from (${pendingRestoreJson.source}). Proceed?`}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingRestoreJson(null)}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreState(pendingRestoreJson.parsed);
                    setPendingRestoreJson(null);
                    onClose();
                  }}
                  className="rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5]"
                >
                  {lang === 'ar' ? 'تأكيد الاستعادة' : 'Confirm Restore'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Save / Export 4 Destinations */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {lang === 'ar'
                    ? 'حفظ / تصدير نسخة احتياطية عبر 4 وجهات:'
                    : 'Save / Export Backup to 4 Destinations:'}
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveDevice}
                    className="flex items-center gap-3 rounded-2xl border border-[#C88A2E]/40 bg-[#FCFAF7] p-3.5 text-start hover:border-[#5C1120] dark:bg-[#140B0E]"
                  >
                    <HardDriveDownload className="h-5 w-5 text-[#5C1120] dark:text-[#E5A93C] shrink-0" />
                    <span className="text-xs font-bold">{t(lang, 'destDevice')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveGoogleDrive}
                    className="flex items-center gap-3 rounded-2xl border border-[#C88A2E]/40 bg-[#FCFAF7] p-3.5 text-start hover:border-[#5C1120] dark:bg-[#140B0E]"
                  >
                    <Cloud className="h-5 w-5 text-sky-600 shrink-0" />
                    <span className="text-xs font-bold">{t(lang, 'destGoogleDrive')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleShareViaChannel('telegram')}
                    className="flex items-center gap-3 rounded-2xl border border-[#C88A2E]/40 bg-[#FCFAF7] p-3.5 text-start hover:border-[#5C1120] dark:bg-[#140B0E]"
                  >
                    <Send className="h-5 w-5 text-sky-500 shrink-0" />
                    <span className="text-xs font-bold">{t(lang, 'destTelegram')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleShareViaChannel('whatsapp')}
                    className="flex items-center gap-3 rounded-2xl border border-[#C88A2E]/40 bg-[#FCFAF7] p-3.5 text-start hover:border-[#5C1120] dark:bg-[#140B0E]"
                  >
                    <MessageCircle className="h-5 w-5 text-emerald-600 shrink-0" />
                    <span className="text-xs font-bold">{t(lang, 'destWhatsapp')}</span>
                  </button>
                </div>
              </div>

              {/* Restore from 4 Destinations */}
              <div className="space-y-2.5 border-t border-[#C88A2E]/20 pt-4">
                <div className="text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {lang === 'ar'
                    ? 'استعادة نسخة احتياطية من إحدى الوجهات الأربع:'
                    : 'Restore Backup from Any of the 4 Destinations:'}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#C88A2E]/35 px-3 py-2.5 text-xs font-semibold hover:bg-[#F7E3B5]/25">
                    <Upload className="h-4 w-4 text-[#5C1120] dark:text-[#E5A93C]" />
                    {t(lang, 'restoreFromDevice')}
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePickRestoreFile(f, t(lang, 'restoreFromDevice'));
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLoadDriveList}
                    className="flex items-center gap-2 rounded-xl border border-[#C88A2E]/35 px-3 py-2.5 text-xs font-semibold hover:bg-[#F7E3B5]/25"
                  >
                    <CloudDownload className="h-4 w-4 text-sky-600" />
                    {t(lang, 'restoreFromDrive')}
                  </button>

                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#C88A2E]/35 px-3 py-2.5 text-xs font-semibold hover:bg-[#F7E3B5]/25">
                    <Send className="h-4 w-4 text-sky-500" />
                    {t(lang, 'restoreFromTelegram')}
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePickRestoreFile(f, 'Telegram');
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#C88A2E]/35 px-3 py-2.5 text-xs font-semibold hover:bg-[#F7E3B5]/25">
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    {t(lang, 'restoreFromWhatsapp')}
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePickRestoreFile(f, 'WhatsApp');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {driveFiles.length > 0 && (
                  <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-[#C88A2E]/30 bg-[#FCFAF7] p-2.5 dark:bg-[#140B0E]">
                    {driveFiles.map((df) => (
                      <button
                        key={df.id}
                        type="button"
                        onClick={() => handleSelectDriveFile(df.id, df.name)}
                        className="flex w-full items-center justify-between rounded-lg bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#F7E3B5]/30 dark:bg-[#1D1014]"
                      >
                        <span className="truncate">{df.name}</span>
                        <span className="text-[10px] text-neutral-500">
                          {df.modifiedTime ? df.modifiedTime.slice(0, 10) : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {mode === 'exit' && (
                <div className="flex justify-end border-t border-[#C88A2E]/20 pt-3">
                  <button
                    type="button"
                    onClick={onConfirmFinalExit}
                    className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-5 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
                  >
                    <LogOut className="h-4 w-4" />
                    {t(lang, 'exitNowNoBackup')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
