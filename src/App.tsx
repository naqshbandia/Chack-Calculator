import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { RegistrationCard } from './components/RegistrationCard';
import { SecurityLockCard } from './components/SecurityLockCard';
import { CustomerHeader } from './components/CustomerHeader';
import { CalculatorTable } from './components/CalculatorTable';
import { InstallPromptModal } from './components/InstallPromptModal';
import { SavedBillsModal } from './components/SavedBillsModal';
import { BillPrintModal } from './components/BillPrintModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { ShopSettingsModal } from './components/ShopSettingsModal';
import { MoreAppsModal } from './components/MoreAppsModal';
import { AppStatus, SavedBill, ShopProfile, RegisteredUser, AppTheme, ThemePreference } from './types';
import { 
  CHAK_CONFIGS, 
  getDeviceId, 
  isUserBlocked, 
  syncRemoteBlacklist,
  DEFAULT_SHOP_PROFILE,
  computeSectionSubtotal,
} from './utils/calculator';
import { loadLifetimeBills, persistBillLifetime } from './utils/billsStorage';
import {
  checkRemoteDeviceBlocked,
  flushPendingCloudSyncs,
  submitCustomerRegistrationToCloud,
} from './services/firebaseService';
import { MessageCircle, ShieldAlert, RotateCcw, RefreshCw, ArrowDown } from 'lucide-react';

export default function App() {
  const [status, setStatus] = useState<AppStatus>('register');
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);

  // Theme preference: defaults to crisp pure-white 'light' mode
  const [themePreference, setThemePreference] = useState<ThemePreference>('light');
  const [theme, setTheme] = useState<AppTheme>('light');

  // Shop / Contractor Branding Profile
  const [shopProfile, setShopProfile] = useState<ShopProfile>(DEFAULT_SHOP_PROFILE);

  // Admin and Registered Users Log
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);

  // Calculator inputs & state
  const [activeTab, setActiveTab] = useState(0);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [fotwariRateUpper, setFotwariRateUpper] = useState('');
  const [hundredRateUpper, setHundredRateUpper] = useState('');
  const [fotwariRateLower, setFotwariRateLower] = useState('');
  const [hundredRateLower, setHundredRateLower] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [billCounter, setBillCounter] = useState(1);
  const [savedBills, setSavedBills] = useState<SavedBill[]>([]);

  // Modals
  const [isAPKModalOpen, setIsAPKModalOpen] = useState(false);
  const [isMoreAppsModalOpen, setIsMoreAppsModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isShopSettingsModalOpen, setIsShopSettingsModalOpen] = useState(false);
  const [isSavedBillsModalOpen, setIsSavedBillsModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isNewCalcConfirmOpen, setIsNewCalcConfirmOpen] = useState(false);
  const [currentPrintBill, setCurrentPrintBill] = useState<SavedBill | null>(null);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  // Network status & Pull-to-Refresh state
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const isPullingRef = useRef(false);

  // Check user block status dynamically
  const checkBlockStatus = (phone?: string) => {
    const currentPhone = phone !== undefined ? phone : (userPhone || localStorage.getItem('userPhone') || '');
    const deviceId = getDeviceId();
    const blocked = isUserBlocked(currentPhone, deviceId);
    setIsBlocked(blocked);
  };

  // Resolve active theme ('dark' | 'light') from preference ('auto' | 'dark' | 'light')
  const applyResolvedTheme = (pref: ThemePreference) => {
    let resolved: AppTheme = 'light';
    if (pref === 'light' || pref === 'dark') {
      resolved = pref;
    } else if (typeof window !== 'undefined' && window.matchMedia) {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    setTheme(resolved);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', resolved === 'dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#03070b' : '#071c26');
    }
  };

  const handleChangeThemePreference = (pref: ThemePreference) => {
    setThemePreference(pref);
    localStorage.setItem('app_theme_pref_v2', pref);
    localStorage.setItem('app_theme_pref', pref);
    applyResolvedTheme(pref);
  };

  // Keep theme synced when set to 'auto'
  useEffect(() => {
    applyResolvedTheme(themePreference);
    if (themePreference !== 'auto' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemThemeChange = () => applyResolvedTheme('auto');
    mq.addEventListener?.('change', onSystemThemeChange);
    return () => mq.removeEventListener?.('change', onSystemThemeChange);
  }, [themePreference]);

  // Load initial local data
  useEffect(() => {
    const runFullBlockSync = async (phoneVal: string) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      await flushPendingCloudSyncs();
      await syncRemoteBlacklist();
      await checkRemoteDeviceBlocked(phoneVal, getDeviceId());
      checkBlockStatus(phoneVal);
    };

    const handleOnline = () => {
      setIsOnline(true);
      void runFullBlockSync(localStorage.getItem('userPhone') || '');
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Load saved theme preference (defaults to crisp pure-white 'light')
    const savedPref = localStorage.getItem('app_theme_pref_v2') as ThemePreference | null;
    if (savedPref === 'auto' || savedPref === 'light' || savedPref === 'dark') {
      setThemePreference(savedPref);
    } else {
      setThemePreference('light');
    }

    const savedStatus = localStorage.getItem('appStatus') as AppStatus | null;
    const savedName = localStorage.getItem('uName') || '';
    const savedPhone = localStorage.getItem('userPhone') || '';

    if (savedName) setUserName(savedName);
    if (savedPhone) setUserPhone(savedPhone);

    checkBlockStatus(savedPhone);
    const initialSyncTimer = window.setTimeout(() => {
      if (navigator.onLine) {
        void runFullBlockSync(savedPhone);
      }
    }, 1500);
    const syncTimer = window.setInterval(() => {
      if (navigator.onLine) {
        void runFullBlockSync(localStorage.getItem('userPhone') || '');
      }
    }, 5 * 60 * 1000);

    if (savedStatus === 'unlocked') {
      setStatus('unlocked');
    } else if (savedStatus === 'locked' || savedStatus === ('pending_otp' as unknown as AppStatus)) {
      setStatus('locked');
    } else {
      setStatus('register');
    }

    // Load shop profile
    try {
      const savedProfile = localStorage.getItem('shop_profile');
      if (savedProfile) {
        setShopProfile(JSON.parse(savedProfile));
      }
    } catch {
      // fallback
    }

    // Load registered users log
    try {
      const savedUsers = localStorage.getItem('registered_users');
      if (savedUsers) {
        setRegisteredUsers(JSON.parse(savedUsers));
      }
    } catch {
      // fallback
    }

    // Load calculator data
    try {
      const calcData = localStorage.getItem('calculatorData');
      if (calcData) {
        const parsed = JSON.parse(calcData);
        if (typeof parsed.activeTab === 'number') setActiveTab(parsed.activeTab);
        if (parsed.quantities) setQuantities(parsed.quantities);
        if (parsed.fotwariRateUpper) setFotwariRateUpper(parsed.fotwariRateUpper);
        else if (parsed.fotwariRate) setFotwariRateUpper(parsed.fotwariRate);
        if (parsed.hundredRateUpper) setHundredRateUpper(parsed.hundredRateUpper);
        else if (parsed.hundredRate) setHundredRateUpper(parsed.hundredRate);
        if (parsed.fotwariRateLower) setFotwariRateLower(parsed.fotwariRateLower);
        if (parsed.hundredRateLower) setHundredRateLower(parsed.hundredRateLower);
        if (parsed.customerName) setCustomerName(parsed.customerName);
        if (parsed.customerPhone) setCustomerPhone(parsed.customerPhone);
      }

      const savedBillsJson = localStorage.getItem('savedBills');
      if (savedBillsJson) {
        setSavedBills(JSON.parse(savedBillsJson));
      }
      // Load and merge lifetime IndexedDB bill vault (handles thousands of bills safely)
      void loadLifetimeBills().then((merged) => {
        if (merged.length > 0) {
          setSavedBills(merged);
        }
      });

      const counter = localStorage.getItem('billCounter');
      if (counter) {
        setBillCounter(parseInt(counter, 10) || 1);
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearTimeout(initialSyncTimer);
      window.clearInterval(syncTimer);
    };
  }, []);

  // Auto-save calculator data (including customerName & customerPhone so refresh keeps active bill)
  useEffect(() => {
    if (status !== 'unlocked') return;
    try {
      localStorage.setItem(
        'calculatorData',
        JSON.stringify({
          activeTab,
          quantities,
          fotwariRateUpper,
          hundredRateUpper,
          fotwariRateLower,
          hundredRateLower,
          customerName,
          customerPhone,
        })
      );
    } catch {
      // ignore
    }
  }, [activeTab, quantities, fotwariRateUpper, hundredRateUpper, fotwariRateLower, hundredRateLower, customerName, customerPhone, status]);

  const handleRefreshApp = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setPullDistance(56);
    setToastMessage('🔄 ایپ ریفریش ہو رہی ہے...');
    setTimeout(() => {
      window.location.reload();
    }, 450);
  };

  const anyModalOpen =
    isAPKModalOpen ||
    isAdminModalOpen ||
    isShopSettingsModalOpen ||
    isSavedBillsModalOpen ||
    isPrintModalOpen ||
    isResetConfirmOpen;

  const touchStartXRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (anyModalOpen || isRefreshing) return;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    if (scrollTop <= 1 && e.touches.length === 1) {
      touchStartYRef.current = e.touches[0].clientY;
      touchStartXRef.current = e.touches[0].clientX;
      isPullingRef.current = true;
    } else {
      touchStartYRef.current = null;
      touchStartXRef.current = null;
      isPullingRef.current = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isPullingRef.current || touchStartYRef.current === null || isRefreshing) return;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    const dx = touchStartXRef.current !== null ? Math.abs(e.touches[0].clientX - touchStartXRef.current) : 0;

    // Immediately cancel pull tracking if scrolling down (dy <= 0) or page is scrolled
    if (scrollTop > 2 || dy <= 0 || dx > dy) {
      isPullingRef.current = false;
      touchStartYRef.current = null;
      touchStartXRef.current = null;
      setPullDistance((prev) => (prev === 0 ? 0 : 0));
      return;
    }

    if (dy > 20) {
      const elastic = Math.min((dy - 20) * 0.45, 76);
      setPullDistance(elastic);
    }
  };

  const handleTouchEnd = () => {
    if (!isPullingRef.current) return;
    isPullingRef.current = false;
    touchStartYRef.current = null;
    touchStartXRef.current = null;

    if (pullDistance >= 52 && !isRefreshing) {
      handleRefreshApp();
    } else {
      setPullDistance(0);
    }
  };

  const safeStorageSet = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Prevent crashes if device storage is full while offline
    }
  };

  const handleRegister = (name: string, phone: string) => {
    const deviceId = getDeviceId();
    if (isUserBlocked(phone, deviceId)) {
      setIsBlocked(true);
      return;
    }
    setUserName(name);
    setUserPhone(phone);
    setStatus('locked');
    safeStorageSet('uName', name);
    safeStorageSet('userPhone', phone);
    safeStorageSet('appStatus', 'locked');

    // Record pending registration without generating or exposing any code client-side
    const newEntry: RegisteredUser = {
      name,
      phone,
      deviceId,
      registeredAt: new Date().toLocaleDateString('ur-PK') + ' ' + new Date().toLocaleTimeString(),
      couponCode: '',
      status: 'pending',
    };
    const updatedUsers = [newEntry, ...registeredUsers.filter((u) => u.phone !== phone)];
    setRegisteredUsers(updatedUsers);
    safeStorageSet('registered_users', JSON.stringify(updatedUsers));
    void submitCustomerRegistrationToCloud({ name, phone, deviceId });
  };

  const handleUnlock = () => {
    setStatus('unlocked');
    safeStorageSet('appStatus', 'unlocked');
  };

  const handleExistingCustomerUnlock = (phone: string, name?: string) => {
    const deviceId = getDeviceId();
    if (isUserBlocked(phone, deviceId)) {
      setIsBlocked(true);
      return;
    }
    const existingMatch = registeredUsers.find((u) => u.phone === phone);
    const resolvedName = (name && name.trim()) || existingMatch?.name || userName || 'کسٹمر';
    setUserName(resolvedName);
    setUserPhone(phone);
    setStatus('unlocked');
    safeStorageSet('uName', resolvedName);
    safeStorageSet('userPhone', phone);
    safeStorageSet('appStatus', 'unlocked');
    setToastMessage('✅ خوش آمدید! آپ کا لائسنس تصدیق ہو گیا، ایپ کھل گئی ہے۔');
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleLock = () => {
    setStatus('locked');
    safeStorageSet('appStatus', 'locked');
    setToastMessage('🔒 ایپ لاک کر دی گئی ہے۔');
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleReset = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmAndExecuteReset = () => {
    try {
      localStorage.removeItem('appStatus');
      localStorage.removeItem('uName');
      localStorage.removeItem('userPhone');
      localStorage.removeItem('calculatorData');
    } catch {
      // ignore
    }
    setStatus('register');
    setUserName('');
    setUserPhone('');
    setQuantities({});
    setCustomerName('');
    setCustomerPhone('');
    setFotwariRateUpper('');
    setHundredRateUpper('');
    setFotwariRateLower('');
    setHundredRateLower('');
    setIsResetConfirmOpen(false);
    setToastMessage('✅ تمام ڈیٹا اور رجسٹریشن کامیابی سے ری سیٹ ہو گیا!');
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleSaveShopProfile = (newProfile: ShopProfile) => {
    setShopProfile(newProfile);
    safeStorageSet('shop_profile', JSON.stringify(newProfile));
  };

  const handleQuantityChange = (index: number, val: string) => {
    setQuantities((prev) => ({
      ...prev,
      [index]: val,
    }));
  };

  const executeNewCalculation = () => {
    // Clear all calculations, customer details, and rates
    setQuantities({});
    setCustomerName('');
    setCustomerPhone('');
    setFotwariRateUpper('');
    setHundredRateUpper('');
    setFotwariRateLower('');
    setHundredRateLower('');
    setEditingBillId(null);
    setIsNewCalcConfirmOpen(false);

    // Advance bill number
    const nextBill = billCounter + 1;
    setBillCounter(nextBill);
    localStorage.setItem('billCounter', String(nextBill));

    // Clear saved calculator state
    localStorage.removeItem('calculatorData');

    // Show instant non-blocking notification
    setToastMessage(`✅ پرانا حساب صاف! نیا حساب (بل #${String(nextBill).padStart(6, '0')}) تیار ہے۔`);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleNewCalculation = () => {
    const hasActiveEntries =
      Object.values(quantities).some((val) => (parseFloat(val || '0') || 0) > 0) ||
      customerName.trim() !== '' ||
      customerPhone.trim() !== '' ||
      (parseFloat(fotwariRateUpper || '0') || 0) > 0 ||
      (parseFloat(hundredRateUpper || '0') || 0) > 0 ||
      (parseFloat(fotwariRateLower || '0') || 0) > 0 ||
      (parseFloat(hundredRateLower || '0') || 0) > 0;

    if (hasActiveEntries) {
      setIsNewCalcConfirmOpen(true);
      return;
    }
    executeNewCalculation();
  };

  const getActiveBillData = (): SavedBill => {
    const currentConfig = CHAK_CONFIGS[activeTab] || CHAK_CONFIGS[0];
    let upperTotal = 0;
    let lowerTotal = 0;

    const items = currentConfig.data.map(([size, cut], index) => {
      const q = parseFloat(quantities[index] || '0') || 0;
      const rowTotal = size * cut * q;
      const hundred = rowTotal / 100;
      if (size >= 12) {
        upperTotal += rowTotal;
      } else {
        lowerTotal += rowTotal;
      }
      return {
        size,
        cut,
        qty: q,
        rowTotal,
        hundred,
      };
    });

    const upperHundred = upperTotal / 100;
    const lowerHundred = lowerTotal / 100;
    const grandTotal = upperTotal + lowerTotal;
    const grandHundred = grandTotal / 100;

    const fRateUpper = parseFloat(fotwariRateUpper) || 0;
    const hRateUpper = parseFloat(hundredRateUpper) || 0;
    const fRateLower = parseFloat(fotwariRateLower) || 0;
    const hRateLower = parseFloat(hundredRateLower) || 0;

    const fAmountUpper = upperTotal * fRateUpper;
    const hAmountUpper = upperHundred * hRateUpper;
    const fAmountLower = lowerTotal * fRateLower;
    const hAmountLower = lowerHundred * hRateLower;

    const upperSectionTotal = computeSectionSubtotal(upperTotal, upperHundred, fRateUpper, hRateUpper);
    const lowerSectionTotal = computeSectionSubtotal(lowerTotal, lowerHundred, fRateLower, hRateLower);

    const fAmount = fAmountUpper + fAmountLower;
    const hAmount = hAmountUpper + hAmountLower;
    const totalBillAmount = upperSectionTotal + lowerSectionTotal;

    const now = new Date();
    const formattedBillNo = String(billCounter).padStart(6, '0');

    return {
      id: Date.now().toString(),
      billNo: formattedBillNo,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      date: now.toLocaleDateString('ur-PK'),
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
      chakName: currentConfig.urduName,
      items,
      grandTotal,
      grandHundred,
      fotwariRate: fRateUpper || fRateLower,
      hundredRate: hRateUpper || hRateLower,
      fotwariAmount: fAmount,
      hundredAmount: hAmount,
      upperTotal,
      upperHundred,
      lowerTotal,
      lowerHundred,
      fotwariRateUpper: fRateUpper,
      hundredRateUpper: hRateUpper,
      fotwariAmountUpper: fAmountUpper,
      hundredAmountUpper: hAmountUpper,
      fotwariRateLower: fRateLower,
      hundredRateLower: hRateLower,
      fotwariAmountLower: fAmountLower,
      hundredAmountLower: hAmountLower,
      totalBillAmount,
      createdAt: Date.now(),
      shopProfile: shopProfile,
    };
  };

  const handleSaveBill = () => {
    const newBill = getActiveBillData();

    if (editingBillId) {
      const existing = savedBills.find((b) => b.id === editingBillId);
      if (existing) {
        const updatedBill: SavedBill = {
          ...newBill,
          id: existing.id,
          billNo: existing.billNo,
          createdAt: existing.createdAt,
          updatedAt: Date.now(),
          isSent: existing.isSent,
          sentAt: existing.sentAt,
          pdfSaved: false,
        };
        const updated = savedBills.map((b) => (b.id === existing.id ? updatedBill : b));
        setSavedBills(updated);
        void persistBillLifetime(updatedBill, updated);
        setEditingBillId(null);
        setCurrentPrintBill(updatedBill);
        setIsPrintModalOpen(true);
        setToastMessage(
          updatedBill.customerName
            ? `✅ "${updatedBill.customerName}" کا بل #${updatedBill.billNo} اپڈیٹ کر کے محفوظ کر لیا گیا۔`
            : `✅ بل #${updatedBill.billNo} اپڈیٹ کر کے محفوظ کر لیا گیا۔`
        );
        setTimeout(() => setToastMessage(''), 4000);
        return;
      }
      setEditingBillId(null);
    }

    const updated = [newBill, ...savedBills];
    setSavedBills(updated);
    void persistBillLifetime(newBill, updated);

    const nextCounter = billCounter + 1;
    setBillCounter(nextCounter);
    safeStorageSet('billCounter', String(nextCounter));

    // Open A4 PDF immediately so the user can save it to phone memory or share on WhatsApp
    setCurrentPrintBill(newBill);
    setIsPrintModalOpen(true);

    setToastMessage(
      newBill.customerName
        ? `✅ "${newBill.customerName}" کا بل #${newBill.billNo} محفوظ ہو گیا — اب PDF محفوظ یا شیئر کریں۔`
        : `✅ بل #${newBill.billNo} محفوظ ہو گیا — اب PDF محفوظ یا شیئر کریں۔`
    );
    setTimeout(() => setToastMessage(''), 4500);
  };

  const handleEditSavedBill = (bill: SavedBill) => {
    const tabIdx = Math.max(
      0,
      CHAK_CONFIGS.findIndex((c) => c.urduName === bill.chakName)
    );
    const config = CHAK_CONFIGS[tabIdx] || CHAK_CONFIGS[0];
    const nextQuantities: Record<number, string> = {};
    config.data.forEach(([size], idx) => {
      const matched = bill.items.find((item) => item.size === size);
      if (matched && matched.qty > 0) {
        nextQuantities[idx] = String(matched.qty);
      }
    });

    setActiveTab(tabIdx);
    setQuantities(nextQuantities);
    setCustomerName(bill.customerName || '');
    setCustomerPhone(bill.customerPhone || '');
    setFotwariRateUpper(
      bill.fotwariRateUpper ? String(bill.fotwariRateUpper) : ''
    );
    setHundredRateUpper(
      bill.hundredRateUpper ? String(bill.hundredRateUpper) : ''
    );
    setFotwariRateLower(
      bill.fotwariRateLower ? String(bill.fotwariRateLower) : ''
    );
    setHundredRateLower(
      bill.hundredRateLower ? String(bill.hundredRateLower) : ''
    );
    setEditingBillId(bill.id);
    setToastMessage(`✏️ بل #${bill.billNo} ترمیم کے لیے کیلکولیٹر میں کھل گیا ہے۔`);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleMarkBillPdfSaved = (billId: string) => {
    setSavedBills((prev) => {
      const updated = prev.map((b) =>
        b.id === billId ? { ...b, pdfSaved: true } : b
      );
      const changed = updated.find((b) => b.id === billId);
      if (changed) void persistBillLifetime(changed, updated);
      return updated;
    });
  };

  const handleMarkBillSent = (billId: string) => {
    setSavedBills((prev) => {
      const updated = prev.map((b) =>
        b.id === billId ? { ...b, isSent: true, sentAt: Date.now() } : b
      );
      const changed = updated.find((b) => b.id === billId);
      if (changed) void persistBillLifetime(changed, updated);
      return updated;
    });
  };

  const handleToggleBillSent = (billId: string) => {
    setSavedBills((prev) => {
      const updated = prev.map((b) =>
        b.id === billId
          ? { ...b, isSent: !b.isSent, sentAt: !b.isSent ? Date.now() : undefined }
          : b
      );
      const changed = updated.find((b) => b.id === billId);
      if (changed) void persistBillLifetime(changed, updated);
      return updated;
    });
  };

  const handleOpenCurrentPrint = () => {
    const currentBill = getActiveBillData();
    setCurrentPrintBill(currentBill);
    setIsPrintModalOpen(true);
  };

  const handleSelectSavedForPrint = (bill: SavedBill) => {
    setCurrentPrintBill(bill);
    setIsPrintModalOpen(true);
  };

  const isDark = theme === 'dark';

  // Robust Blocked View
  if (isBlocked) {
    const deviceId = getDeviceId();
    return (
      <div 
        className={`min-h-screen flex flex-col items-center justify-center p-4 text-center font-sans ${
          isDark ? 'bg-[#051a12] text-white' : 'bg-slate-100 text-slate-900'
        }`} 
        dir="rtl"
      >
        <div className="max-w-md w-full bg-white dark:bg-black/90 border-4 border-red-600 rounded-3xl p-6 sm:p-8 space-y-4 shadow-2xl text-slate-900 dark:text-white">
          <div
            onClick={(e) => {
              if (e.detail >= 5) setIsAdminModalOpen(true);
            }}
            className="text-red-600 flex justify-center cursor-default"
          >
            <ShieldAlert className="w-20 h-20 animate-bounce" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-red-600">
            آپ کا اکاؤنٹ بلاک ہے!
          </h1>

          <div className="bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 p-3 rounded-2xl text-xs sm:text-sm text-red-900 dark:text-red-200 leading-relaxed font-semibold">
            محترم کسٹمر! آپ کی رجسٹریشن فیس (500 روپے) جمع نہ ہونے یا غیر مجاز ڈیوائس کی وجہ سے آپ کی رسائی عارضی معطل کر دی گئی ہے۔
          </div>

          {/* Blocked Credentials box */}
          <div className="bg-slate-100 dark:bg-black/50 p-3 rounded-2xl text-xs space-y-1 font-mono text-center border border-gray-300 dark:border-gray-700">
            <div>موبائل نمبر: <strong className="text-red-600" dir="ltr">{userPhone || 'نامعلوم'}</strong></div>
            <div>ڈیوائس آئی ڈی: <strong className="text-amber-600">{deviceId}</strong></div>
            <div className="text-[10px] text-gray-500 font-sans mt-1">حالت: بلاک شدہ (فیس ادا کر کے فوری بحال کروائیں)</div>
          </div>

          {/* EasyPaisa Box */}
          <div className="bg-emerald-900 text-white p-3.5 rounded-2xl space-y-1 shadow">
            <p className="text-[#00ffcc] font-black text-xs sm:text-sm">
              ایزی پیسہ اکاونٹ برائے فیس بحالی (EasyPaisa):
            </p>
            <p className="text-xl font-black tracking-widest font-mono text-[#ffd700]" dir="ltr">
              03329106002
            </p>
            <p className="text-xs text-white/90">
              اکاؤنٹ ہولڈر: <strong>Qudrat Ullah Khan</strong>
            </p>
          </div>

          <a
            href={`https://wa.me/923329106002?text=محترم%20قدرت%20اللہ%20بھائی!%20میرا%20اکاؤنٹ%20بلاک%20ہے%2C%20میں%20نے%20فیس%20ادا%20کر%20دی%20ہے%2C%20براہ%20کرم%20بحال%20کر%20دیں۔%0Aموبائل:%20${userPhone}%0Aڈیوائس:%20${deviceId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-2xl shadow-xl flex items-center justify-center gap-2 transition active:scale-95"
          >
            <MessageCircle className="w-5 h-5 fill-current" />
            <span>فیس ادا کر کے واٹس ایپ پر بحال کروائیں</span>
          </a>
        </div>

        <AdminPanelModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          registeredUsers={registeredUsers}
          onBlacklistUpdated={() => checkBlockStatus()}
          theme={theme}
        />
      </div>
    );
  }

  return (
    <div 
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`min-h-screen p-2.5 sm:p-4 select-none transition-colors duration-200 relative w-full max-w-full overflow-x-clip ${
        isDark
          ? 'app-backdrop-dark text-white'
          : 'app-backdrop-light text-slate-900'
      }`}
    >
      {/* Native App Pull-to-Refresh Indicator */}
      {(pullDistance > 0 || isRefreshing) && (
        <div
          style={{ height: `${Math.max(pullDistance, isRefreshing ? 52 : 0)}px` }}
          className="flex items-center justify-center overflow-hidden transition-all duration-150 no-print"
          dir="rtl"
        >
          <div
            className={`px-3.5 py-1.5 rounded-full border text-xs font-black flex items-center gap-2 shadow-lg ${
              pullDistance >= 52 || isRefreshing
                ? 'bg-[#ffd700] text-black border-white'
                : 'bg-black/80 text-[#00ffcc] border-[#00ffcc]/50'
            }`}
          >
            {isRefreshing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>ایپ ریفریش ہو رہی ہے...</span>
              </>
            ) : pullDistance >= 52 ? (
              <>
                <RefreshCw className="w-4 h-4 rotate-180 transition-transform" />
                <span>چھوڑ دیں — ریفریش ہو جائے گی</span>
              </>
            ) : (
              <>
                <ArrowDown className="w-3.5 h-3.5" />
                <span>ریفریش کرنے کیلیے نیچے کھینچیں</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div 
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[92%] p-3 rounded-2xl bg-gradient-to-r from-emerald-950 to-emerald-900 border-2 border-[#00ffcc] text-white text-xs sm:text-sm font-black text-center shadow-2xl animate-in fade-in slide-in-from-top-3 duration-200" 
          dir="rtl"
        >
          {toastMessage}
        </div>
      )}

      <div className="max-w-md sm:max-w-xl mx-auto space-y-2.5">
        {/* Main Application Header (Top Bar + 3-Line Menu) */}
        <Header
          userName={userName}
          userPhone={userPhone}
          isUnlocked={status === 'unlocked'}
          theme={theme}
          themePreference={themePreference}
          onChangeThemePreference={handleChangeThemePreference}
          onOpenAPKModal={() => setIsAPKModalOpen(true)}
          onOpenAdminModal={() => setIsAdminModalOpen(true)}
          onOpenShopSettings={() => setIsShopSettingsModalOpen(true)}
          onShowSavedBills={() => setIsSavedBillsModalOpen(true)}
          onOpenMoreApps={() => setIsMoreAppsModalOpen(true)}
          onLockApp={handleLock}
          onResetApp={handleReset}
          onNewCalculation={handleNewCalculation}
          isOnline={isOnline}
        />

        {/* Content based on status */}
        {status === 'register' && (
          <RegistrationCard
            onRegister={handleRegister}
            onExistingUnlock={handleExistingCustomerUnlock}
            theme={theme}
          />
        )}

        {status === 'locked' && (
          <SecurityLockCard
            userName={userName}
            userPhone={userPhone}
            onUnlock={handleUnlock}
            onReset={handleReset}
            onOpenAPKModal={() => setIsAPKModalOpen(true)}
            theme={theme}
          />
        )}

        {status === 'unlocked' && (
          <div className="space-y-2.5">
            {editingBillId && (
              <div
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border text-xs font-semibold shadow-md shadow-black/20 ${
                  isDark
                    ? 'bg-slate-900/95 border-sky-500/60 text-sky-200'
                    : 'bg-sky-50 border-sky-200 text-sky-950'
                }`}
              >
                <span>
                  ترمیم موڈ: بل #{savedBills.find((b) => b.id === editingBillId)?.billNo || ''} — تبدیلی کر کے "بل محفوظ کریں" دبائیں
                </span>
                <button
                  type="button"
                  onClick={() => setEditingBillId(null)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                    isDark ? 'bg-sky-700 text-white' : 'bg-sky-600 text-white hover:bg-sky-700'
                  }`}
                >
                  منسوخ
                </button>
              </div>
            )}

            {/* Customer Details & Header with Contractor's Shop Name */}
            <CustomerHeader
              customerName={customerName}
              customerPhone={customerPhone}
              onCustomerNameChange={setCustomerName}
              onCustomerPhoneChange={setCustomerPhone}
              billNo={
                editingBillId
                  ? savedBills.find((b) => b.id === editingBillId)?.billNo || String(billCounter).padStart(6, '0')
                  : String(billCounter).padStart(6, '0')
              }
              shopProfile={shopProfile}
              onOpenShopSettings={() => setIsShopSettingsModalOpen(true)}
              theme={theme}
            />

            {/* Interactive Calculator Table */}
            <CalculatorTable
              activeTab={activeTab}
              onTabChange={setActiveTab}
              quantities={quantities}
              onQuantityChange={handleQuantityChange}
              fotwariRateUpper={fotwariRateUpper}
              onFotwariRateUpperChange={setFotwariRateUpper}
              hundredRateUpper={hundredRateUpper}
              onHundredRateUpperChange={setHundredRateUpper}
              fotwariRateLower={fotwariRateLower}
              onFotwariRateLowerChange={setFotwariRateLower}
              hundredRateLower={hundredRateLower}
              onHundredRateLowerChange={setHundredRateLower}
              onSaveBill={handleSaveBill}
              onShowSavedBills={() => setIsSavedBillsModalOpen(true)}
              onOpenPDFModal={handleOpenCurrentPrint}
              theme={theme}
            />
          </div>
        )}

        {/* Footer */}
        <footer className="pt-3 pb-6 text-center text-xs space-y-1.5 no-print text-sky-100/90 drop-shadow-sm" dir="rtl">
          <div className="flex items-center justify-center text-[11px]">
            <a
              href="https://wa.me/923329106002?text=محترم%20ابوحماد%20گرافکس%20ڈیزائنر!%20مجھے%20کیلکولیٹر%20کے%20بارے%20میں%20رہنمائی%20%2F%20مشورہ%20چاہیے"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline font-semibold inline-flex items-center gap-1 whitespace-nowrap text-white"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
              <span>رہنمائی و واٹس ایپ رابطہ · ابوحماد گرافکس ڈیزائنر</span>
            </a>
          </div>
          <div className="text-[11px] tracking-wide font-medium text-sky-100/85">
            سافٹ ویئر پرووائیڈر:{' '}
            <span className="text-white font-semibold">
              ابوحماد گرافکس ڈیزائنر
            </span>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <AdminPanelModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        registeredUsers={registeredUsers}
        onBlacklistUpdated={() => checkBlockStatus()}
        theme={theme}
      />

      <ShopSettingsModal
        isOpen={isShopSettingsModalOpen}
        onClose={() => setIsShopSettingsModalOpen(false)}
        shopProfile={shopProfile}
        onSaveProfile={handleSaveShopProfile}
      />

      <InstallPromptModal
        isOpen={isAPKModalOpen}
        onClose={() => setIsAPKModalOpen(false)}
      />

      <MoreAppsModal
        isOpen={isMoreAppsModalOpen}
        onClose={() => setIsMoreAppsModalOpen(false)}
        theme={theme}
      />

      <SavedBillsModal
        isOpen={isSavedBillsModalOpen}
        onClose={() => setIsSavedBillsModalOpen(false)}
        bills={savedBills}
        onSelectForPrint={handleSelectSavedForPrint}
        onEditBill={handleEditSavedBill}
        onToggleSent={handleToggleBillSent}
        currentShopProfile={shopProfile}
      />

      <BillPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        bill={currentPrintBill}
        shopProfile={shopProfile}
        onPdfSaved={handleMarkBillPdfSaved}
        onBillSent={handleMarkBillSent}
      />

      {/* In-App Reset Confirmation Modal - 100% Mobile & Standalone PWA Compatible */}
      {isResetConfirmOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in" 
          dir="rtl"
        >
          <div className="w-full max-w-sm bg-gradient-to-b from-gray-900 to-black border-2 border-rose-500 rounded-3xl p-5 sm:p-6 text-white shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/40">
              <RotateCcw className="w-6 h-6 animate-spin duration-1000" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-rose-400">
                کیا آپ واقعی ری سیٹ کرنا چاہتے ہیں؟
              </h3>
              <p className="text-xs text-gray-300 leading-relaxed font-semibold">
                اس عمل سے موجودہ رجسٹریشن، کسٹمر کی تفصیلات، اور تمام سائز و ریٹس صاف ہو جائیں گے۔
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={confirmAndExecuteReset}
                className="py-3 px-3 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-xs font-black rounded-xl shadow-lg transition cursor-pointer touch-manipulation"
              >
                ہاں، سب ری سیٹ کریں
              </button>
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="py-3 px-3 bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-200 text-xs font-bold rounded-xl transition cursor-pointer touch-manipulation border border-gray-600"
              >
                منسوخ کریں
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Calculation / Clear Old Bill Confirmation Modal */}
      {isNewCalcConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          dir="rtl"
        >
          <div className="w-full max-w-sm bg-gradient-to-b from-[#0f2920] to-black border-2 border-amber-400 rounded-3xl p-5 sm:p-6 text-white shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-400/40">
              <RotateCcw className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-black text-amber-400">
                پرانا حساب صاف کر کے نیا حساب شروع کریں؟
              </h3>
              <p className="text-xs text-gray-300 leading-relaxed font-semibold">
                ری سیٹ دبانے سے موجودہ کسٹمر کا نام، تمام سائز کی تعداد اور ریٹس صاف ہو جائیں گے اور نیا بل نمبر تیار ہو جائے گا۔
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={executeNewCalculation}
                className="py-3 px-3 bg-amber-500 hover:bg-amber-400 active:scale-95 text-black text-xs font-black rounded-xl shadow-lg transition cursor-pointer touch-manipulation"
              >
                ہاں، پرانا حساب صاف کریں
              </button>
              <button
                type="button"
                onClick={() => setIsNewCalcConfirmOpen(false)}
                className="py-3 px-3 bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-200 text-xs font-bold rounded-xl transition cursor-pointer touch-manipulation border border-gray-600"
              >
                منسوخ کریں
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
