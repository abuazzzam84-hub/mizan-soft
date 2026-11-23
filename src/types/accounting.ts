export type CurrencyCode = 'YER' | 'SAR' | 'USD' | 'OMR' | 'AED';
export type Language = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'Admin' | 'Staff';
export type PrintPaperFormat = 'A4' | '80mm' | '58mm';

export type MainTab = 'home' | 'maintenance' | 'sales' | 'purchases' | 'inventory' | 'accounting';
export type AccountingSubTab =
  | 'vaults'
  | 'vouchers'
  | 'remittances'
  | 'statement'
  | 'reports'
  | 'parties'
  | 'settings';
export type InventorySubTab = 'items' | 'stocktake' | 'damage';
export type VoucherType = 'receipt' | 'payment' | 'journal';

export type PartyCategory =
  | 'customer'
  | 'supplier'
  | 'employee'
  | 'debt'
  | 'expense'
  | 'other';

export type VaultChannelType = 'main_vault' | 'sub_vault' | 'bank' | 'wallet' | 'exchange';

export interface CurrencyBalances {
  YER: number;
  SAR: number;
  USD: number;
  OMR: number;
  AED: number;
}

export interface CurrencyRateEntry {
  buyRate: number;
  sellRate: number;
}

export type CurrencyRatesMap = Record<CurrencyCode, CurrencyRateEntry>;

export interface VaultChannel {
  id: string;
  nameAr: string;
  nameEn: string;
  type: VaultChannelType;
  accountNumber?: string;
  notes?: string;
  isDefault?: boolean;
  openingBalances: CurrencyBalances;
  balances: CurrencyBalances;
}

export interface BusinessIdentity {
  businessName: string;
  descriptionAddressPhone: string;
  invoiceFooter: string;
  logoDataUrl: string | null;
  stampDataUrl: string | null;
  stampMode: 'designer' | 'upload';
  stampShape: 'circle' | 'rectangle';
  stampTextTop: string;
  stampTextBottom: string;
  stampColor: '#1e3a8a' | '#991b1b' | '#111827';
  signatureDataUrl: string | null;
  showLogo: boolean;
  showStamp: boolean;
  showSignature: boolean;
}

export interface Party {
  id: string;
  name: string;
  phone: string;
  category: PartyCategory;
  notes: string;
  balances: CurrencyBalances;
  createdAt: string;
}

export type ItemKind = 'stock' | 'service';
export type PriceTier = 'retail' | 'wholesale' | 'bulk_wholesale' | 'vip';

export interface InventoryItem {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  kind: ItemKind;
  quantity: number;
  minStock: number;
  costPrice: number;
  salePrice: number; // Mirrors retailPrice for full backward compatibility
  retailPrice?: number;
  wholesalePrice?: number;
  bulkWholesalePrice?: number;
  vipPrice?: number;
  currency: CurrencyCode;
  updatedAt: string;
}

export interface StocktakeLine {
  itemId: string;
  itemName: string;
  sku: string;
  currency: CurrencyCode;
  systemQty: number;
  actualQty: number;
  deltaQty: number;
  costPrice: number;
  varianceValue: number;
  reason: string;
}

export interface StocktakeRecord {
  id: string;
  referenceNo: string;
  date: string;
  createdBy: string;
  notes: string;
  lines: StocktakeLine[];
  totalVarianceItems: number;
}

export interface DamageVoucher {
  id: string;
  voucherNo: string;
  date: string;
  itemId: string;
  itemName: string;
  sku: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  currency: CurrencyCode;
  reason: string;
  damageAccountId: string;
  damageAccountName: string;
  createdBy: string;
  createdAt: string;
}

export type VoucherClassification = 'cash' | 'balances' | 'receivables_payables';

export interface Voucher {
  id: string;
  voucherNo: string;
  type: VoucherType;
  date: string;
  vaultId: string;
  partyId: string;
  partyName: string;
  amount: number;
  currency: CurrencyCode;
  classification: VoucherClassification;
  description: string;
  attachmentDataUrl?: string | null;
  attachmentName?: string;
  targetVaultId?: string;
  targetPartyId?: string;
  targetPartyName?: string;
  targetCurrency?: CurrencyCode;
  exchangeRate?: number;
  targetAmount?: number;
  createdAt: string;
}

export type RemittanceDirection = 'incoming' | 'outgoing';

export interface Remittance {
  id: string;
  refNumber: string;
  direction: RemittanceDirection;
  date: string;
  vaultId: string;
  exchangeName: string;
  senderName: string;
  receiverName: string;
  partyId: string;
  amount: number;
  commission: number;
  currency: CurrencyCode;
  notes: string;
  rawMessage?: string;
  createdAt: string;
}

export type InvoiceKind =
  | 'sale'
  | 'purchase'
  | 'sale_return'
  | 'purchase_return'
  | 'quotation'
  | 'order';

export type PaymentMethod = 'cash' | 'credit';

export interface InvoiceLine {
  itemId: string;
  itemName: string;
  kind: ItemKind;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  priceTier?: PriceTier;
  discount: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  kind: InvoiceKind;
  paymentMethod: PaymentMethod;
  date: string;
  vaultId: string;
  partyId: string;
  partyName: string;
  currency: CurrencyCode;
  historicalRate?: CurrencyRateEntry;
  lines: InvoiceLine[];
  subtotal: number;
  discountTotal: number;
  grandTotal: number;
  paidAmount: number;
  notes: string;
  createdAt: string;
}

export type MaintenanceStatus =
  | 'inspecting'
  | 'in_repair'
  | 'ready'
  | 'rejected'
  | 'delivered';

export interface MaintenanceTicket {
  id: string;
  ticketNo: string;
  date: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  deviceColor: string;
  imei: string;
  lockCode: string;
  faultDescription: string;
  agreedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  currency: CurrencyCode;
  vaultId: string;
  status: MaintenanceStatus;
  warrantyDays?: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtReminderSchedule {
  enabled: boolean;
  dayOfWeek: number; // 0 (Sun) - 6 (Sat); Thursday = 4
  timeHHMM: string; // e.g. '10:00'
  targetMode: 'all' | 'selected';
  selectedPartyIds: string[];
  lastTriggeredDate: string | null;
}

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  userName: string;
  username?: string;
  userRole: UserRole;
  adminPassword: string;
  defaultCurrency: CurrencyCode;
  currencyRates: CurrencyRatesMap;
  autoBackupPromptOnOpenClose: boolean;
  debtSchedule: DebtReminderSchedule;
  lastSavedAt: string | null;
}

export interface MizanDatabaseState {
  version: number;
  accountId: string;
  settings: AppSettings;
  businessIdentity: BusinessIdentity;
  openingMainVaults: CurrencyBalances;
  vaults: VaultChannel[];
  parties: Party[];
  inventory: InventoryItem[];
  stocktakes: StocktakeRecord[];
  damageVouchers: DamageVoucher[];
  vouchers: Voucher[];
  remittances: Remittance[];
  invoices: Invoice[];
  maintenanceTickets: MaintenanceTicket[];
}

export type AuthMethod = 'google' | 'phone' | 'local_admin';
export type ConnectionMode = 'offline' | 'online';

export interface AuthSession {
  accountId: string;
  displayName: string;
  role: UserRole;
  method: AuthMethod;
  mode: ConnectionMode;
  email?: string;
  phone?: string;
}

export interface LocalUserAccount {
  id: string;
  username: string;
  password: string;
  role: UserRole;
  displayName: string;
  phone?: string;
  storageAccountId?: string;
  createdAt: string;
}

export type PlatformKind = 'Android' | 'Windows' | 'Linux' | 'iOS' | 'Smart TV' | 'Web';
export type LicenseTier = 'trial' | 'monthly' | 'yearly' | 'lifetime';
export type LicenseStatus = 'free' | 'trial' | 'paid';

export interface DeviceTelemetryRecord {
  deviceId: string;
  platform: PlatformKind;
  licenseStatus: LicenseStatus;
  isOnline: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface GlobalLicenseState {
  paidModeEnabled: boolean;
  developerWhatsapp: string;
  activeLicenseKey: string | null;
  activeLicenseTier: LicenseTier | null;
  licenseExpiresAt: string | null;
  graceNoticeEnabled?: boolean;
  graceDeadlineDate?: string | null;
  graceBannerMessageAr?: string;
  graceBannerMessageEn?: string;
  earlyBirdOfferTextAr?: string;
  earlyBirdOfferTextEn?: string;
}
