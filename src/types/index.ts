export interface ChakConfig {
  name: string;
  urduName: string;
  data: [number, number][]; // [size, cut]
}

export interface RowCalculation {
  size: number;
  cut: number;
  qty: number;
  rowTotal: number;
  hundred: number;
}

export interface ShopProfile {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  businessTagline: string; // "ہمارے ہاں ہر قسم کی لکڑی، چک وغیرہ دستیاب ہیں"
}

export interface SavedBill {
  id: string;
  billNo: string;
  customerName: string;
  customerPhone: string;
  date: string;
  time: string;
  chakName: string;
  items: {
    size: number;
    cut: number;
    qty: number;
    rowTotal: number;
    hundred: number;
  }[];
  grandTotal: number;
  grandHundred: number;
  fotwariRate: number;
  hundredRate: number;
  fotwariAmount: number;
  hundredAmount: number;
  // Split calculations: Upper (Size >= 12) and Lower (Size <= 11)
  upperTotal?: number;
  upperHundred?: number;
  lowerTotal?: number;
  lowerHundred?: number;
  fotwariRateUpper?: number;
  hundredRateUpper?: number;
  fotwariAmountUpper?: number;
  hundredAmountUpper?: number;
  fotwariRateLower?: number;
  hundredRateLower?: number;
  fotwariAmountLower?: number;
  hundredAmountLower?: number;
  totalBillAmount?: number;
  createdAt: number;
  updatedAt?: number;
  isSent?: boolean;
  sentAt?: number;
  pdfSaved?: boolean;
  shopProfile?: ShopProfile;
}

export type CloudRegistrationStatus = 'pending' | 'verified' | 'blocked' | 'suspicious';
export type RuntimePlatform = 'APK' | 'PWA' | 'WEB';

export interface RegisteredUser {
  id?: string;
  name: string;
  phone: string;
  deviceId: string;
  registeredAt: string;
  couponCode: string;
  isBlocked?: boolean;
  status?: CloudRegistrationStatus;
  platform?: RuntimePlatform;
  attempts?: number;
  adminNote?: string;
  updatedAtMs?: number;
}

export type AppStatus = 'register' | 'locked' | 'unlocked';
export type AppTheme = 'dark' | 'light';
export type ThemePreference = 'auto' | 'dark' | 'light';
