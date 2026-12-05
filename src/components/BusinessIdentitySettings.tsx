import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  Coins,
  Crop,
  Download,
  Edit3,
  Eraser,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDrive,
  Image as ImageIcon,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Stamp,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  AppSettings,
  Branch,
  BusinessIdentity,
  CurrencyCode,
  InventoryItem,
  Language,
  LocalUserAccount,
  MizanDatabaseState,
  Party,
  UserRole,
} from '../types/accounting';
import { CURRENCY_META, t } from '../i18n/translations';
import {
  ALL_CURRENCIES,
  deleteLocalAccount,
  loadLocalAccounts,
  saveLocalAccount,
  updateLocalAccount,
} from '../db/storage';
import {
  export9SheetsExcel,
  exportToExcel,
  generateId,
  importInventoryFromExcel,
  importPartiesFromExcel,
  makeImageBackgroundTransparent,
  renderStampCanvasToDataUrl,
} from '../utils/formatters';
import {
  APP_VERSION,
  checkForAppUpdates,
  launchUpdateDownload,
  UpdateCheckResult,
} from '../utils/updates';
import { detectCurrentPlatform } from '../firebase/client';
import { PrintableDocumentLayout } from './DocumentHeaderFooter';
import { PlatformDownloadsGrid } from './QuickModals';

interface BusinessIdentitySettingsProps {
  lang: Language;
  state: MizanDatabaseState;
  identity: BusinessIdentity;
  settings: AppSettings;
  onUpdateIdentity: (next: BusinessIdentity) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateBranches?: (nextBranches: Branch[], nextActiveBranchId?: string) => void;
  onUpdateAuthDisplayName?: (displayName: string) => void;
  onImportItems: (items: InventoryItem[]) => void;
  onImportParties: (parties: Party[]) => void;
  onOpenBackupCenter: () => void;
  onFiscalReset: () => void;
  onLoadDemo: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onSafeExit: () => void;
}

export const BusinessIdentitySettings: React.FC<BusinessIdentitySettingsProps> = ({
  lang,
  state,
  identity,
  settings,
  onUpdateIdentity,
  onUpdateSettings,
  onUpdateBranches,
  onUpdateAuthDisplayName,
  onImportItems,
  onImportParties,
  onOpenBackupCenter,
  onFiscalReset,
  onLoadDemo,
  onExportBackup,
  onImportBackup,
  onSafeExit,
}) => {
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sigMode, setSigMode] = useState<'draw' | 'upload'>('draw');
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetPassInput, setResetPassInput] = useState('');
  const [resetError, setResetError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  // Multi-Branch Management State
  const [branchName, setBranchName] = useState('');
  const [branchLocation, setBranchLocation] = useState('');
  const [branchPhone, setBranchPhone] = useState('');

  // Admin & Staff Credential Management
  const [accountsList, setAccountsList] = useState<LocalUserAccount[]>(() => loadLocalAccounts());
  const [adminFullName, setAdminFullName] = useState(settings.userName || 'Admin');
  const [adminUsername, setAdminUsername] = useState(settings.username || 'admin');
  const [adminPass, setAdminPass] = useState(settings.adminPassword || '1234');
  const [showAdminPass, setShowAdminPass] = useState(false);

  const [newStaffDisplayName, setNewStaffDisplayName] = useState('');
  const [newStaffUser, setNewStaffUser] = useState('');
  const [newStaffPass, setNewStaffPass] = useState('');
  const [accFormError, setAccFormError] = useState('');

  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editAccDisplayName, setEditAccDisplayName] = useState('');
  const [editAccUsername, setEditAccUsername] = useState('');
  const [editAccPassword, setEditAccPassword] = useState('');

  // App Update Check
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    setAdminFullName(settings.userName || 'Admin');
    setAdminUsername(settings.username || 'admin');
    setAdminPass(settings.adminPassword || '1234');
  }, [settings.userName, settings.username, settings.adminPassword]);

  useEffect(() => {
    if (!cropSource || !cropCanvasRef.current) return;
    const canvas = cropCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const baseScale = Math.min(canvas.width / img.width, canvas.height / img.height);
      const scale = baseScale * cropZoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(
        img,
        (canvas.width - drawW) / 2 + cropOffsetX,
        (canvas.height - drawH) / 2 + cropOffsetY,
        drawW,
        drawH
      );
    };
    img.src = cropSource;
  }, [cropSource, cropZoom, cropOffsetX, cropOffsetY]);

  const flashSaved = (msg?: string) => {
    setSavedNotice(msg || (lang === 'ar' ? 'تم الحفظ في قاعدة البيانات' : 'Saved to database'));
    setTimeout(() => setSavedNotice(''), 2600);
  };

  const handleFileToDataUrl = (file: File, cb: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCroppedLogo = () => {
    if (!cropCanvasRef.current) return;
    onUpdateIdentity({
      ...identity,
      logoDataUrl: cropCanvasRef.current.toDataURL('image/png'),
      showLogo: true,
    });
    setCropSource(null);
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    flashSaved();
  };

  const handleGenerateDesignedStamp = () => {
    const url = renderStampCanvasToDataUrl({
      shape: identity.stampShape,
      topText:
        identity.stampTextTop ||
        identity.businessName ||
        (lang === 'ar' ? 'ميزان سوفت' : 'Mizan Soft'),
      bottomText: identity.stampTextBottom || (lang === 'ar' ? 'معتمد رسمياً' : 'Authorized'),
      color: identity.stampColor,
    });
    onUpdateIdentity({ ...identity, stampMode: 'designer', stampDataUrl: url, showStamp: true });
    flashSaved();
  };

  const handleUploadStamp = (file: File) => {
    handleFileToDataUrl(file, async (rawUrl) => {
      const transparentUrl = await makeImageBackgroundTransparent(rawUrl, 225);
      onUpdateIdentity({
        ...identity,
        stampMode: 'upload',
        stampDataUrl: transparentUrl,
        showStamp: true,
      });
      flashSaved();
    });
  };

  const handleUploadSignature = (file: File) => {
    handleFileToDataUrl(file, async (rawUrl) => {
      const transparentUrl = await makeImageBackgroundTransparent(rawUrl, 225);
      onUpdateIdentity({ ...identity, signatureDataUrl: transparentUrl, showSignature: true });
      flashSaved();
    });
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e, canvas);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e, canvas);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = branchName.trim();
    if (!cleanName || !onUpdateBranches) return;
    const newBranch: Branch = {
      id: generateId('br'),
      name: cleanName,
      location: branchLocation.trim(),
      phone: branchPhone.trim(),
      isMain: (state.branches || []).length === 0,
      isActive: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const nextBranches = [...(state.branches || []), newBranch];
    onUpdateBranches(nextBranches, settings.activeBranchId || newBranch.id);
    setBranchName('');
    setBranchLocation('');
    setBranchPhone('');
    flashSaved(lang === 'ar' ? 'تم إضافة الفرع بنجاح' : 'Branch added successfully');
  };

  const handleDeleteBranch = (branchId: string) => {
    if (!onUpdateBranches) return;
    const current = state.branches || [];
    if (current.length <= 1) return;
    const target = current.find((b) => b.id === branchId);
    if (target?.isMain) return;
    const nextBranches = current.filter((b) => b.id !== branchId);
    const nextActive =
      settings.activeBranchId === branchId
        ? nextBranches[0]?.id || 'branch-main'
        : settings.activeBranchId;
    onUpdateBranches(nextBranches, nextActive);
    flashSaved(lang === 'ar' ? 'تم حذف الفرع' : 'Branch removed');
  };

  const handleSaveAdminCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    setAccFormError('');
    const cleanName = adminFullName.trim() || 'Admin';
    const cleanUser = adminUsername.trim();
    if (!cleanUser || !adminPass) {
      setAccFormError(
        lang === 'ar' ? 'يرجى إدخال اسم المستخدم وكلمة المرور' : 'Enter username and password'
      );
      return;
    }

    const currentAccounts = loadLocalAccounts();
    const existingAdmin =
      currentAccounts.find(
        (a) => a.role === 'Admin' && a.storageAccountId === state.accountId
      ) ||
      currentAccounts.find(
        (a) =>
          a.role === 'Admin' &&
          a.username.toLowerCase() === (settings.username || 'admin').toLowerCase()
      ) ||
      currentAccounts.find((a) => a.role === 'Admin');

    const conflict = currentAccounts.find(
      (a) =>
        a.id !== existingAdmin?.id &&
        a.username.toLowerCase() === cleanUser.toLowerCase()
    );
    if (conflict) {
      setAccFormError(
        lang === 'ar' ? 'اسم المستخدم مستخدم في حساب آخر' : 'Username is already in use'
      );
      return;
    }

    if (existingAdmin) {
      const nextList = updateLocalAccount(existingAdmin.id, {
        displayName: cleanName,
        username: cleanUser,
        password: adminPass,
        storageAccountId: existingAdmin.storageAccountId || state.accountId,
      });
      setAccountsList(nextList);
    } else {
      const nextList = saveLocalAccount({
        id: generateId('adm'),
        username: cleanUser,
        password: adminPass,
        role: 'Admin',
        displayName: cleanName,
        storageAccountId: state.accountId,
        createdAt: new Date().toISOString().slice(0, 10),
      });
      setAccountsList(nextList);
    }

    onUpdateSettings({
      ...settings,
      userName: cleanName,
      username: cleanUser,
      adminPassword: adminPass,
    });
    onUpdateAuthDisplayName?.(cleanName);
    flashSaved(
      lang === 'ar'
        ? 'تم تحديث بيانات المدير بنجاح'
        : 'Admin credentials updated successfully'
    );
  };

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    setAccFormError('');
    const cleanUser = newStaffUser.trim();
    if (!cleanUser || !newStaffPass) return;

    const currentAccounts = loadLocalAccounts();
    if (currentAccounts.some((a) => a.username.toLowerCase() === cleanUser.toLowerCase())) {
      setAccFormError(
        lang === 'ar' ? 'اسم المستخدم مسجل مسبقاً' : 'Username already exists'
      );
      return;
    }

    const nextList = saveLocalAccount({
      id: generateId('stf'),
      username: cleanUser,
      password: newStaffPass,
      role: 'Staff',
      displayName: newStaffDisplayName.trim() || cleanUser,
      storageAccountId: `local_${cleanUser.toLowerCase()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    });
    setAccountsList(nextList);
    setNewStaffDisplayName('');
    setNewStaffUser('');
    setNewStaffPass('');
    flashSaved(lang === 'ar' ? 'تم إنشاء حساب الموظف بنجاح' : 'Staff account created');
  };

  const handleStartEditAccount = (acc: LocalUserAccount) => {
    setAccFormError('');
    setEditingAccountId(acc.id);
    setEditAccDisplayName(acc.displayName);
    setEditAccUsername(acc.username);
    setEditAccPassword(acc.password);
  };

  const handleSaveEditedAccount = (acc: LocalUserAccount) => {
    setAccFormError('');
    const cleanUser = editAccUsername.trim();
    const cleanName = editAccDisplayName.trim() || cleanUser;
    if (!cleanUser || !editAccPassword) {
      setAccFormError(
        lang === 'ar' ? 'يرجى إدخال اسم المستخدم وكلمة المرور' : 'Enter username and password'
      );
      return;
    }
    const currentAccounts = loadLocalAccounts();
    if (
      currentAccounts.some(
        (a) => a.id !== acc.id && a.username.toLowerCase() === cleanUser.toLowerCase()
      )
    ) {
      setAccFormError(
        lang === 'ar' ? 'اسم المستخدم مسجل مسبقاً' : 'Username already exists'
      );
      return;
    }

    const preservedStorageId =
      acc.storageAccountId ||
      (acc.role === 'Admin' ? state.accountId : `local_${acc.username.toLowerCase()}`);

    const nextList = updateLocalAccount(acc.id, {
      displayName: cleanName,
      username: cleanUser,
      password: editAccPassword,
      storageAccountId: preservedStorageId,
    });
    setAccountsList(nextList);

    if (
      acc.role === 'Admin' &&
      (preservedStorageId === state.accountId ||
        acc.username.toLowerCase() === (settings.username || 'admin').toLowerCase())
    ) {
      onUpdateSettings({
        ...settings,
        userName: cleanName,
        username: cleanUser,
        adminPassword: editAccPassword,
      });
      onUpdateAuthDisplayName?.(cleanName);
    }

    setEditingAccountId(null);
    flashSaved(lang === 'ar' ? 'تم تحديث بيانات الحساب فوراً' : 'Account updated immediately');
  };

  const handleDeleteStaffAccount = (acc: LocalUserAccount) => {
    if (acc.role === 'Admin') return;
    const nextList = deleteLocalAccount(acc.id);
    setAccountsList(nextList);
    flashSaved(lang === 'ar' ? 'تم حذف حساب الموظف' : 'Staff account removed');
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    const res = await checkForAppUpdates(detectCurrentPlatform());
    setUpdateResult(res);
    setCheckingUpdates(false);
  };

  const branches = state.branches || [];
  const activeBranchId = settings.activeBranchId || branches[0]?.id || 'branch-main';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div>
          <h2 className="text-xl font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {t(lang, 'identityTitle')}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            {t(lang, 'identitySubtitle')}
          </p>
        </div>
        {savedNotice && (
          <div className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">
            <Check className="h-4 w-4" />
            {savedNotice}
          </div>
        )}
      </div>

      {/* Multi-Branch Management & Sync Section */}
      {onUpdateBranches && (
        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C88A2E]/20 pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#C88A2E]" />
              <div>
                <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {lang === 'ar'
                    ? 'إدارة الفروع والربط المخزني بين الفروع'
                    : 'Branches & Inter-Branch Inventory Sync'}
                </h3>
                <p className="text-xs text-neutral-500">
                  {lang === 'ar'
                    ? 'أضف فروعك وحدد الفرع النشط للجهاز الحالي لمتابعة أرصدة المخزون والتحويل بين الفروع ومزامنتها.'
                    : 'Add branches and set the active branch for this device to track stock, transfers, and sync.'}
                </p>
              </div>
            </div>
          </div>

          {settings.userRole === 'Admin' && (
            <form
              onSubmit={handleAddBranch}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]"
            >
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder={lang === 'ar' ? 'اسم الفرع الجديد *' : 'New branch name *'}
                className="rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-xs dark:bg-[#1D1014]"
              />
              <input
                type="text"
                value={branchLocation}
                onChange={(e) => setBranchLocation(e.target.value)}
                placeholder={lang === 'ar' ? 'العنوان / المنطقة (اختياري)' : 'Location (optional)'}
                className="rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-xs dark:bg-[#1D1014]"
              />
              <input
                type="text"
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
                placeholder={lang === 'ar' ? 'رقم هاتف الفرع (اختياري)' : 'Branch phone (optional)'}
                className="font-tabular rounded-lg border border-[#C88A2E]/35 bg-white px-3 py-2 text-xs dark:bg-[#1D1014]"
              />
              <button
                type="submit"
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
              >
                <Plus className="h-4 w-4" />
                {lang === 'ar' ? 'إضافة فرع' : 'Add Branch'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map((br) => {
              const isCurrent = br.id === activeBranchId;
              return (
                <div
                  key={br.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-xs transition-colors ${
                    isCurrent
                      ? 'border-[#5C1120] bg-[#F7E3B5]/35 dark:border-[#E5A93C] dark:bg-[#2B171D]'
                      : 'border-[#C88A2E]/30 bg-[#FCFAF7] dark:bg-[#140B0E]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#5C1120] dark:text-[#F7E3B5]">
                        {br.name}
                      </span>
                      {br.isMain && (
                        <span className="rounded bg-[#5C1120] px-2 py-0.5 text-[10px] font-bold text-[#F7E3B5]">
                          {lang === 'ar' ? 'رئيسي' : 'Main'}
                        </span>
                      )}
                    </div>
                    {br.location && (
                      <div className="mt-1 text-neutral-600 dark:text-neutral-300">
                        {br.location}
                      </div>
                    )}
                    {br.phone && (
                      <div className="font-tabular mt-0.5 text-neutral-500">{br.phone}</div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#C88A2E]/20 pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ ...settings, activeBranchId: br.id });
                        flashSaved(
                          lang === 'ar'
                            ? `تم اعتماد (${br.name}) كفرع نشط لهذا الجهاز`
                            : `Active branch set to ${br.name}`
                        );
                      }}
                      className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
                        isCurrent
                          ? 'bg-emerald-600 text-white'
                          : 'border border-[#C88A2E]/45 text-[#5C1120] hover:bg-[#F7E3B5]/40 dark:text-[#F7E3B5]'
                      }`}
                    >
                      {isCurrent
                        ? lang === 'ar'
                          ? '✓ الفرع النشط حالياً'
                          : '✓ Active Branch'
                        : lang === 'ar'
                        ? 'تعيين كفرع نشط'
                        : 'Set Active'}
                    </button>

                    {settings.userRole === 'Admin' && !br.isMain && branches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBranch(br.id)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        title={t(lang, 'delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 1 & 2: Business Profile + Logo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/30 bg-white p-5 dark:bg-[#1D1014]">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            1) {lang === 'ar' ? 'بيانات النشاط والفواتير' : 'Business Profile Details'}
          </h3>
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'businessNameLabel')}</label>
            <input
              type="text"
              value={identity.businessName}
              onChange={(e) => onUpdateIdentity({ ...identity, businessName: e.target.value })}
              placeholder={t(lang, 'businessNamePlaceholder')}
              className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'businessDescLabel')}</label>
            <textarea
              rows={2}
              value={identity.descriptionAddressPhone}
              onChange={(e) =>
                onUpdateIdentity({ ...identity, descriptionAddressPhone: e.target.value })
              }
              placeholder={t(lang, 'businessDescPlaceholder')}
              className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">{t(lang, 'invoiceFooterLabel')}</label>
            <input
              type="text"
              value={identity.invoiceFooter}
              onChange={(e) => onUpdateIdentity({ ...identity, invoiceFooter: e.target.value })}
              placeholder={t(lang, 'invoiceFooterPlaceholder')}
              className="w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] px-3.5 py-2.5 text-sm dark:bg-[#140B0E]"
            />
          </div>
          <div className="border-t border-[#C88A2E]/20 pt-3">
            <div className="mb-2 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'visibilityToggles')}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { key: 'showLogo' as const, label: t(lang, 'showLogoToggle') },
                { key: 'showStamp' as const, label: t(lang, 'showStampToggle') },
                { key: 'showSignature' as const, label: t(lang, 'showSignatureToggle') },
              ].map((item) => {
                const active = identity[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onUpdateIdentity({ ...identity, [item.key]: !active })}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
                      active
                        ? 'border-[#5C1120] bg-[#5C1120] text-[#F7E3B5]'
                        : 'border-neutral-300 bg-neutral-50 text-neutral-600 dark:border-neutral-700 dark:bg-[#140B0E]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Logo */}
        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/30 bg-white p-5 dark:bg-[#1D1014]">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            2) {t(lang, 'logoSection')}
          </h3>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#C88A2E]/60 bg-[#FCFAF7] dark:bg-[#140B0E]">
              {identity.logoDataUrl ? (
                <img
                  src={identity.logoDataUrl}
                  alt="Logo"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain p-1"
                />
              ) : (
                <ImageIcon className="h-8 w-8 text-[#C88A2E]/60" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#5C1120] px-3.5 py-2 text-xs font-bold text-[#F7E3B5]">
                <Upload className="h-4 w-4" />
                {t(lang, 'chooseFromGallery')}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileToDataUrl(f, setCropSource);
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C88A2E]/50 px-3.5 py-2 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                <Camera className="h-4 w-4" />
                {t(lang, 'captureWithCamera')}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileToDataUrl(f, setCropSource);
                    e.target.value = '';
                  }}
                />
              </label>
              {identity.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateIdentity({ ...identity, logoDataUrl: null })}
                  className="flex items-center gap-1 rounded-xl border border-red-300 px-3 py-2 text-xs font-semibold text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t(lang, 'removeImage')}
                </button>
              )}
            </div>
          </div>

          {cropSource && (
            <div className="rounded-xl border border-[#C88A2E] bg-[#FCFAF7] p-4 dark:bg-[#140B0E]">
              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5">
                  <Crop className="h-4 w-4" />
                  {t(lang, 'cropAndSave')}
                </span>
                <button type="button" onClick={() => setCropSource(null)}>
                  {t(lang, 'cancel')}
                </button>
              </div>
              <div className="flex flex-col items-center gap-3 sm:flex-row">
                <canvas
                  ref={cropCanvasRef}
                  width={200}
                  height={200}
                  className="h-36 w-36 rounded-lg border border-[#C88A2E]/40 bg-white"
                />
                <div className="flex-1 space-y-2 text-xs">
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    value={cropZoom}
                    onChange={(e) => setCropZoom(Number(e.target.value))}
                    className="w-full accent-[#5C1120]"
                  />
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={cropOffsetX}
                    onChange={(e) => setCropOffsetX(Number(e.target.value))}
                    className="w-full accent-[#5C1120]"
                  />
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={cropOffsetY}
                    onChange={(e) => setCropOffsetY(Number(e.target.value))}
                    className="w-full accent-[#5C1120]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCroppedLogo}
                    className="rounded-lg bg-[#5C1120] px-4 py-1.5 font-bold text-[#F7E3B5]"
                  >
                    {t(lang, 'cropAndSave')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3 & 4: Official Stamp & Signature */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/30 bg-white p-5 dark:bg-[#1D1014]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              3) {t(lang, 'stampSection')}
            </h3>
            <div className="flex rounded-lg border border-[#C88A2E]/25 bg-[#FCFAF7] p-1 dark:bg-[#140B0E]">
              <button
                type="button"
                onClick={() => onUpdateIdentity({ ...identity, stampMode: 'designer' })}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  identity.stampMode === 'designer' ? 'bg-[#5C1120] text-[#F7E3B5]' : ''
                }`}
              >
                {t(lang, 'stampDesignMode')}
              </button>
              <button
                type="button"
                onClick={() => onUpdateIdentity({ ...identity, stampMode: 'upload' })}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  identity.stampMode === 'upload' ? 'bg-[#5C1120] text-[#F7E3B5]' : ''
                }`}
              >
                {t(lang, 'stampUploadMode')}
              </button>
            </div>
          </div>

          {identity.stampMode === 'designer' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={identity.stampShape}
                  onChange={(e) =>
                    onUpdateIdentity({
                      ...identity,
                      stampShape: e.target.value as 'circle' | 'rectangle',
                    })
                  }
                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
                >
                  <option value="circle">{t(lang, 'stampCircle')}</option>
                  <option value="rectangle">{t(lang, 'stampRectangle')}</option>
                </select>
                <select
                  value={identity.stampColor}
                  onChange={(e) =>
                    onUpdateIdentity({
                      ...identity,
                      stampColor: e.target.value as '#1e3a8a' | '#991b1b' | '#111827',
                    })
                  }
                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
                >
                  <option value="#1e3a8a">{t(lang, 'colorBlue')}</option>
                  <option value="#991b1b">{t(lang, 'colorRed')}</option>
                  <option value="#111827">{t(lang, 'colorBlack')}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={identity.stampTextTop}
                  onChange={(e) => onUpdateIdentity({ ...identity, stampTextTop: e.target.value })}
                  placeholder={t(lang, 'stampTopText')}
                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
                />
                <input
                  type="text"
                  value={identity.stampTextBottom}
                  onChange={(e) =>
                    onUpdateIdentity({ ...identity, stampTextBottom: e.target.value })
                  }
                  placeholder={t(lang, 'stampBottomText')}
                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-xs dark:bg-[#140B0E]"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleGenerateDesignedStamp}
                  className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5]"
                >
                  <Stamp className="h-4 w-4" />
                  {lang === 'ar' ? 'توليد وحفظ الختم' : 'Generate & Save Stamp'}
                </button>
                {identity.stampDataUrl && (
                  <img
                    src={identity.stampDataUrl}
                    alt="Stamp"
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-lg border bg-white object-contain p-1"
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#5C1120] px-3.5 py-2 text-xs font-bold text-[#F7E3B5]">
                <Upload className="h-4 w-4" />
                {t(lang, 'chooseFromGallery')}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadStamp(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}
        </div>

        {/* Signature */}
        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/30 bg-white p-5 dark:bg-[#1D1014]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              4) {t(lang, 'signatureSection')}
            </h3>
            <div className="flex rounded-lg border border-[#C88A2E]/25 bg-[#FCFAF7] p-1 dark:bg-[#140B0E]">
              <button
                type="button"
                onClick={() => setSigMode('draw')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  sigMode === 'draw' ? 'bg-[#5C1120] text-[#F7E3B5]' : ''
                }`}
              >
                {t(lang, 'signatureDrawMode')}
              </button>
              <button
                type="button"
                onClick={() => setSigMode('upload')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  sigMode === 'upload' ? 'bg-[#5C1120] text-[#F7E3B5]' : ''
                }`}
              >
                {t(lang, 'signatureUploadMode')}
              </button>
            </div>
          </div>
          {sigMode === 'draw' ? (
            <div className="space-y-2.5">
              <canvas
                ref={sigCanvasRef}
                width={460}
                height={120}
                onPointerDown={handleSigPointerDown}
                onPointerMove={handleSigPointerMove}
                onPointerUp={() => (isDrawingRef.current = false)}
                onPointerLeave={() => (isDrawingRef.current = false)}
                className="w-full touch-none rounded-xl border border-[#C88A2E]/45 bg-white cursor-crosshair"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const c = sigCanvasRef.current;
                      c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
                    }}
                    className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    {t(lang, 'clearSignature')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const c = sigCanvasRef.current;
                      if (!c) return;
                      onUpdateIdentity({
                        ...identity,
                        signatureDataUrl: c.toDataURL('image/png'),
                        showSignature: true,
                      });
                      flashSaved();
                    }}
                    className="flex items-center gap-1 rounded-lg bg-[#5C1120] px-3.5 py-1.5 text-xs font-bold text-[#F7E3B5]"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    {t(lang, 'saveSignature')}
                  </button>
                </div>
                {identity.signatureDataUrl && (
                  <img
                    src={identity.signatureDataUrl}
                    alt="Sig"
                    referrerPolicy="no-referrer"
                    className="h-10 w-24 rounded border bg-white object-contain p-1"
                  />
                )}
              </div>
            </div>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#5C1120] px-3.5 py-2 text-xs font-bold text-[#F7E3B5]">
              <Upload className="h-4 w-4" />
              {t(lang, 'chooseFromGallery')}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadSignature(f);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </div>

      {/* 5. Currencies & Manual Exchange Rates (SAR, USD, OMR, AED, YER) + Default Currency */}
      <div className="rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#C88A2E]/20 pb-3">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-[#C88A2E]" />
            <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
              {t(lang, 'currencyRatesTitle')}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">{t(lang, 'defaultCurrencyLabel')}:</span>
            <select
              value={settings.defaultCurrency}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultCurrency: e.target.value as CurrencyCode,
                })
              }
              className="rounded-lg border border-[#C88A2E]/40 bg-[#FCFAF7] px-3 py-1.5 text-xs font-bold dark:bg-[#140B0E]"
            >
              {ALL_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} ({lang === 'ar' ? CURRENCY_META[c].nameAr : CURRENCY_META[c].nameEn})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ALL_CURRENCIES.map((code) => {
            const rate = settings.currencyRates[code] || { buyRate: 1, sellRate: 1 };
            return (
              <div
                key={code}
                className="rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3 text-xs dark:bg-[#140B0E]"
              >
                <div className="mb-2 font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  {code} · {lang === 'ar' ? CURRENCY_META[code].nameAr : CURRENCY_META[code].nameEn}
                </div>
                <div className="space-y-1.5">
                  <div>
                    <label className="block text-[11px] text-neutral-500">{t(lang, 'buyRate')}</label>
                    <input
                      type="number"
                      step="any"
                      value={rate.buyRate}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          currencyRates: {
                            ...settings.currencyRates,
                            [code]: { ...rate, buyRate: Number(e.target.value) || 0 },
                          },
                        })
                      }
                      className="font-tabular w-full rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1 text-xs font-bold dark:bg-[#1D1014]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500">{t(lang, 'sellRate')}</label>
                    <input
                      type="number"
                      step="any"
                      value={rate.sellRate}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          currencyRates: {
                            ...settings.currencyRates,
                            [code]: { ...rate, sellRate: Number(e.target.value) || 0 },
                          },
                        })
                      }
                      className="font-tabular w-full rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1 text-xs font-bold dark:bg-[#1D1014]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. Universal Import & Export (Excel .xlsx / CSV & 9-Sheet Linked Workbook) + 4-Destination Backup */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            {t(lang, 'importExportTitle')}
          </h3>

          <button
            type="button"
            onClick={() => export9SheetsExcel(state, lang)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {t(lang, 'export9SheetsBtn')}
          </button>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#C88A2E]/45 px-3 py-2 text-xs font-bold text-[#5C1120] hover:bg-[#F7E3B5]/30 dark:text-[#F7E3B5]">
              <Upload className="h-4 w-4" />
              {t(lang, 'importItemsExcel')}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const items = await importInventoryFromExcel(f);
                    if (items.length > 0) {
                      onImportItems(items);
                      flashSaved(
                        lang === 'ar'
                          ? `تم استيراد ${items.length} صنف بنجاح`
                          : `Imported ${items.length} items`
                      );
                    }
                  }
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              onClick={() =>
                exportToExcel(
                  'Inventory',
                  'MizanSoft_Inventory',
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
                    Currency: it.currency,
                  }))
                )
              }
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#C88A2E]/45 px-3 py-2 text-xs font-bold text-[#5C1120] hover:bg-[#F7E3B5]/30 dark:text-[#F7E3B5]"
            >
              <Download className="h-4 w-4" />
              {t(lang, 'exportItemsExcel')}
            </button>

            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#C88A2E]/45 px-3 py-2 text-xs font-bold text-[#5C1120] hover:bg-[#F7E3B5]/30 dark:text-[#F7E3B5]">
              <Upload className="h-4 w-4" />
              {t(lang, 'importPartiesExcel')}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const parties = await importPartiesFromExcel(f);
                    if (parties.length > 0) {
                      onImportParties(parties);
                      flashSaved(
                        lang === 'ar'
                          ? `تم استيراد ${parties.length} حساب بنجاح`
                          : `Imported ${parties.length} accounts`
                      );
                    }
                  }
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              onClick={() =>
                exportToExcel(
                  'Accounts',
                  'MizanSoft_Accounts',
                  state.parties.map((p) => ({
                    Name: p.name,
                    Phone: p.phone,
                    Category: p.category,
                    YER: p.balances.YER,
                    SAR: p.balances.SAR,
                    USD: p.balances.USD,
                    OMR: p.balances.OMR || 0,
                    AED: p.balances.AED || 0,
                  }))
                )
              }
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#C88A2E]/45 px-3 py-2 text-xs font-bold text-[#5C1120] hover:bg-[#F7E3B5]/30 dark:text-[#F7E3B5]"
            >
              <Download className="h-4 w-4" />
              {t(lang, 'exportPartiesExcel')}
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#C88A2E]/35 bg-white p-5 dark:bg-[#1D1014]">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            <HardDrive className="h-5 w-5 text-[#C88A2E]" />
            {t(lang, 'backupRestoreCenter')}
          </h3>
          <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoBackupPromptOnOpenClose}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  autoBackupPromptOnOpenClose: e.target.checked,
                })
              }
              className="h-4 w-4 accent-[#5C1120]"
            />
            {t(lang, 'autoBackupPromptToggle')}
          </label>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenBackupCenter}
              className="flex items-center gap-1.5 rounded-xl bg-[#5C1120] px-4 py-2.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
            >
              <HardDrive className="h-4 w-4" />
              {t(lang, 'backupRestoreCenter')}
            </button>
            <button
              type="button"
              onClick={onExportBackup}
              className="flex items-center gap-1.5 rounded-xl border border-[#C88A2E]/45 px-3.5 py-2 text-xs font-bold"
            >
              <Download className="h-4 w-4" />
              {t(lang, 'downloadBackup')}
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C88A2E]/45 px-3.5 py-2 text-xs font-bold">
              <Upload className="h-4 w-4" />
              {lang === 'ar' ? 'استعادة JSON' : 'Restore JSON'}
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <PrintableDocumentLayout
        identity={identity}
        lang={lang}
        title={lang === 'ar' ? 'نموذج معاينة فاتورة مبيعات' : 'Sample Sales Invoice Preview'}
        docNumber="INV-0001"
        docDate={new Date().toISOString().slice(0, 10)}
      >
        <div className="rounded-lg border border-[#C88A2E]/25 p-3 text-xs text-neutral-600">
          {lang === 'ar'
            ? 'تظهر هنا بنود الفاتورة أو السند أو التقرير المالي بالهوية المخصصة أعلاه.'
            : 'Invoice items, voucher details, and financial reports render cleanly between the header and footer.'}
        </div>
      </PrintableDocumentLayout>

      {/* User Permissions, Admin Credentials, Staff Management, Fiscal Year Reset & Safe Exit */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/30 bg-white p-5 dark:bg-[#1D1014]">
          <h3 className="text-base font-bold text-[#5C1120] dark:text-[#F7E3B5]">
            {t(lang, 'userSettingsTitle')}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">{t(lang, 'userNameLabel')}</label>
              <input
                type="text"
                value={settings.userName}
                onChange={(e) => {
                  onUpdateSettings({ ...settings, userName: e.target.value });
                  onUpdateAuthDisplayName?.(e.target.value);
                }}
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">{t(lang, 'userRoleLabel')}</label>
              <select
                value={settings.userRole}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, userRole: e.target.value as UserRole })
                }
                className="w-full rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-3 py-2 text-sm dark:bg-[#140B0E]"
              >
                <option value="Admin">{t(lang, 'adminRole')}</option>
                <option value="Staff">{t(lang, 'staffRole')}</option>
              </select>
            </div>
          </div>

          {accFormError && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {accFormError}
            </div>
          )}

          {settings.userRole === 'Admin' && (
            <>
              {/* Admin Personal Credentials Editor */}
              <form
                onSubmit={handleSaveAdminCredentials}
                className="space-y-2.5 rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  <UserCheck className="h-4 w-4 text-[#C88A2E]" />
                  {t(lang, 'editAdminAccountTitle')}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-0.5 block text-[11px] font-semibold">
                      {t(lang, 'fullNameLabel')}
                    </label>
                    <input
                      type="text"
                      required
                      value={adminFullName}
                      onChange={(e) => setAdminFullName(e.target.value)}
                      className="w-full rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1.5 text-xs dark:bg-[#1D1014]"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-semibold">
                      {t(lang, 'usernameLabel')}
                    </label>
                    <input
                      type="text"
                      required
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      className="w-full rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1.5 text-xs dark:bg-[#1D1014]"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-semibold">
                      {t(lang, 'passwordLabel')}
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        value={adminPass}
                        onChange={(e) => setAdminPass(e.target.value)}
                        className="w-full rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1.5 pe-7 text-xs dark:bg-[#1D1014]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass((v) => !v)}
                        className="absolute top-1.5 end-2 text-neutral-400 hover:text-neutral-700"
                      >
                        {showAdminPass ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#5C1120] px-3.5 py-1.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
                >
                  {t(lang, 'updateAccountBtn')}
                </button>
              </form>

              {/* Add New Staff Account */}
              <form
                onSubmit={handleCreateStaff}
                className="space-y-2 rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                  <UserPlus className="h-4 w-4 text-[#C88A2E]" />
                  {lang === 'ar' ? 'إضافة حساب موظف (Staff)' : 'Add Staff Account'}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newStaffDisplayName}
                    onChange={(e) => setNewStaffDisplayName(e.target.value)}
                    placeholder={t(lang, 'fullNameLabel')}
                    className="rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1.5 text-xs dark:bg-[#1D1014]"
                  />
                  <input
                    type="text"
                    required
                    value={newStaffUser}
                    onChange={(e) => setNewStaffUser(e.target.value)}
                    placeholder={t(lang, 'usernameLabel')}
                    className="rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1.5 text-xs dark:bg-[#1D1014]"
                  />
                  <input
                    type="password"
                    required
                    value={newStaffPass}
                    onChange={(e) => setNewStaffPass(e.target.value)}
                    placeholder={t(lang, 'passwordLabel')}
                    className="rounded-lg border border-[#C88A2E]/30 bg-white px-2.5 py-1.5 text-xs dark:bg-[#1D1014]"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#5C1120] px-3 py-1.5 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629]"
                >
                  {t(lang, 'add')}
                </button>
              </form>

              {/* Existing Local Users & Staff Editor */}
              {accountsList.length > 0 && (
                <div className="space-y-2 rounded-xl border border-[#C88A2E]/25 bg-[#FCFAF7] p-3.5 dark:bg-[#140B0E]">
                  <div className="text-xs font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                    {t(lang, 'manageStaffAccountsTitle')} ({accountsList.length})
                  </div>
                  <div className="space-y-2">
                    {accountsList.map((acc) => {
                      const isEditing = editingAccountId === acc.id;
                      return (
                        <div
                          key={acc.id}
                          className="rounded-lg border border-[#C88A2E]/25 bg-white p-2.5 text-xs dark:bg-[#1D1014]"
                        >
                          {isEditing ? (
                            <div className="space-y-2">
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                <input
                                  type="text"
                                  value={editAccDisplayName}
                                  onChange={(e) => setEditAccDisplayName(e.target.value)}
                                  placeholder={t(lang, 'fullNameLabel')}
                                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2.5 py-1.5 text-xs dark:bg-[#140B0E]"
                                />
                                <input
                                  type="text"
                                  value={editAccUsername}
                                  onChange={(e) => setEditAccUsername(e.target.value)}
                                  placeholder={t(lang, 'usernameLabel')}
                                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2.5 py-1.5 text-xs dark:bg-[#140B0E]"
                                />
                                <input
                                  type="text"
                                  value={editAccPassword}
                                  onChange={(e) => setEditAccPassword(e.target.value)}
                                  placeholder={t(lang, 'passwordLabel')}
                                  className="rounded-lg border border-[#C88A2E]/35 bg-[#FCFAF7] px-2.5 py-1.5 text-xs dark:bg-[#140B0E]"
                                />
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditedAccount(acc)}
                                  className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white"
                                >
                                  {t(lang, 'save')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingAccountId(null)}
                                  className="rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold dark:border-neutral-700"
                                >
                                  {t(lang, 'cancel')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-bold text-[#5C1120] dark:text-[#F7E3B5]">
                                  {acc.displayName}
                                </span>{' '}
                                <span className="text-neutral-500">(@{acc.username})</span>
                                <span className="ms-2 rounded bg-[#F7E3B5]/60 px-1.5 py-0.5 text-[10px] font-bold text-[#5C1120]">
                                  {acc.role}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditAccount(acc)}
                                  className="flex items-center gap-1 rounded-lg border border-[#C88A2E]/40 px-2.5 py-1 text-[11px] font-bold text-[#5C1120] hover:bg-[#F7E3B5]/30 dark:text-[#F7E3B5]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  {t(lang, 'edit')}
                                </button>
                                {acc.role !== 'Admin' && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStaffAccount(acc)}
                                    className="rounded-lg border border-red-300 p-1 text-red-600 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-[#C88A2E]/30 bg-white p-5 dark:bg-[#1D1014]"
