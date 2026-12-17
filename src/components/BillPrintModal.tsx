import React, { useRef, useState } from 'react';
import { X, Printer, Share2, Image as ImageIcon, Check, Download } from 'lucide-react';
import { toPng } from 'html-to-image';
import { SavedBill, ShopProfile } from '../types';
import { formatWhatsAppPhone, openExternalUrl, computeSectionSubtotal, isLinkedRatePair } from '../utils/calculator';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bill: SavedBill | null;
  shopProfile: ShopProfile;
}

/**
 * 100% Robust HD PNG 2D Canvas Fallback Renderer
 * Crisp 1200px HD lossless PNG output with single-line Lalezar shop title,
 * single-line owner/phone/address bar, and split 18-12 / 11-5 subtotals & rates.
 */
function drawReceiptToCanvas(bill: SavedBill, profile: ShopProfile): string {
  const canvas = document.createElement('canvas');
  const width = 1200; // True HD width for ultra-sharp Urdu text
  const activeItems = bill.items.filter((i) => i.qty > 0);
  const upperItems = activeItems.filter((i) => i.size >= 12);
  const lowerItems = activeItems.filter((i) => i.size <= 11);

  const upperTotal = bill.upperTotal ?? upperItems.reduce((s, i) => s + i.rowTotal, 0);
  const upperHundred = bill.upperHundred ?? upperTotal / 100;
  const lowerTotal = bill.lowerTotal ?? lowerItems.reduce((s, i) => s + i.rowTotal, 0);
  const lowerHundred = bill.lowerHundred ?? lowerTotal / 100;

  const hasUpperRates =
    (bill.fotwariAmountUpper || 0) > 0 || (bill.hundredAmountUpper || 0) > 0;
  const hasLowerRates =
    (bill.fotwariAmountLower || 0) > 0 || (bill.hundredAmountLower || 0) > 0;
  const hasLegacyRates =
    !hasUpperRates && !hasLowerRates && (bill.fotwariAmount > 0 || bill.hundredAmount > 0);

  const showTable1 = upperItems.length > 0 || hasUpperRates;
  const showTable2 = lowerItems.length > 0 || hasLowerRates;

  const rowHeight = 46;
  const headerHeight = profile.businessTagline ? 235 : 180;
  const metaHeight = 110;

  const getRateBoxHeight = (fRate: number | undefined, fAmt: number, hRate: number | undefined, hAmt: number) => {
    const linked = isLinkedRatePair(fRate || 0, hRate || 0);
    let lines = 1; // Subtotal rupee line
    if (linked) {
      lines += 1;
    } else {
      if (fAmt > 0) lines++;
      if (hAmt > 0) lines++;
    }
    return lines * 38 + 26;
  };

  let bodyHeight = 0;
  if (activeItems.length === 0) {
    bodyHeight += 110;
  } else {
    if (showTable1) {
      // Section header (42) + Table header (50) + rows + Table1 footer (48) + gap (12)
      bodyHeight += 42 + 50 + Math.max(upperItems.length, 1) * rowHeight + 48 + 12;
      if (hasUpperRates) {
        bodyHeight += getRateBoxHeight(bill.fotwariRateUpper, bill.fotwariAmountUpper || 0, bill.hundredRateUpper, bill.hundredAmountUpper || 0) + 16;
      }
    }
    if (showTable2) {
      bodyHeight += 42 + 50 + Math.max(lowerItems.length, 1) * rowHeight + 48 + 12;
      if (hasLowerRates) {
        bodyHeight += getRateBoxHeight(bill.fotwariRateLower, bill.fotwariAmountLower || 0, bill.hundredRateLower, bill.hundredAmountLower || 0) + 16;
      }
    }
  }

  // Grand total box height
  let grandLines = 1; // Totals row
  if (hasLegacyRates) {
    if (bill.fotwariAmount > 0) grandLines++;
    if (bill.hundredAmount > 0) grandLines++;
  }
  const upperComputedSubtotal = computeSectionSubtotal(upperTotal, upperHundred, bill.fotwariRateUpper || 0, bill.hundredRateUpper || 0);
  const lowerComputedSubtotal = computeSectionSubtotal(lowerTotal, lowerHundred, bill.fotwariRateLower || 0, bill.hundredRateLower || 0);
  const totalBillAmount =
    bill.totalBillAmount ??
    (hasUpperRates || hasLowerRates
      ? upperComputedSubtotal + lowerComputedSubtotal
      : computeSectionSubtotal(bill.grandTotal, bill.grandHundred, bill.fotwariRate, bill.hundredRate));
  if (totalBillAmount > 0) grandLines++;
  const grandBoxHeight = grandLines * 42 + 34;

  const footerHeight = 95;
  const height = headerHeight + metaHeight + bodyHeight + grandBoxHeight + footerHeight + 25;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Pure crisp white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer Border
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';

  // 1. Shop Name in Lalezar (Compact single line)
  ctx.fillStyle = '#022c22';
  ctx.font = 'normal 44px Lalezar, "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(profile.shopName || 'ابوحماد چک ٹمبر اسٹور', width / 2, 78, width - 90);

  // 2. Owner + Phone + Address in ONE compact line
  const infoParts: string[] = [];
  if (profile.ownerName) infoParts.push(`پروپرائٹر: ${profile.ownerName}`);
  if (profile.phone) infoParts.push(`رابطہ: ${profile.phone}`);
  if (profile.address) infoParts.push(`مقام: ${profile.address}`);
  if (infoParts.length > 0) {
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(infoParts.join('  •  '), width / 2, 118, width - 80);
  }

  // 3. Tagline Box
  let currentY = 145;
  if (profile.businessTagline) {
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(50, currentY, width - 100, 48);
    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 2;
    ctx.strokeRect(50, currentY, width - 100, 48);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(profile.businessTagline, width / 2, currentY + 32, width - 130);
    currentY += 66;
  } else {
    currentY += 15;
  }

  // Divider below header
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, currentY);
  ctx.lineTo(width - 40, currentY);
  ctx.stroke();
  currentY += 18;

  // 4. Bill Meta Box
  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(45, currentY, width - 90, 90);
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 2;
  ctx.strokeRect(45, currentY, width - 90, 90);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 26px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(`بل نمبر: #${bill.billNo}   (${bill.chakName})`, width - 70, currentY + 38);
  ctx.fillText(`گاہک: ${bill.customerName || 'عام گاہک'}   |   موبائل: ${bill.customerPhone || '---'}`, width - 70, currentY + 74);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#4b5563';
  ctx.font = 'bold 22px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(`تاریخ: ${bill.date}  |  ${bill.time}`, 70, currentY + 38);

  currentY += 110;
  const colX = [1155, 955, 755, 535, 300, 45];

  const drawSplitTable = (
    title: string,
    titleBg: string,
    titleColor: string,
    items: SavedBill['items'],
    subTotal: number,
    subHundred: number,
    footerLabel: string,
    footerBg: string,
    footerColor: string
  ) => {
    // Section banner
    ctx.fillStyle = titleBg;
    ctx.fillRect(45, currentY, width - 90, 40);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(45, currentY, width - 90, 40);
    ctx.fillStyle = titleColor;
    ctx.font = 'bold 23px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, width / 2, currentY + 28);
    currentY += 42;

    // Table header
    ctx.fillStyle = '#000000';
    ctx.fillRect(45, currentY, width - 90, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText('سائز', (colX[0] + colX[1]) / 2, currentY + 34);
    ctx.fillText('کٹنگ', (colX[1] + colX[2]) / 2, currentY + 34);
    ctx.fillText('تعداد', (colX[2] + colX[3]) / 2, currentY + 34);
    ctx.fillText('فٹواری', (colX[3] + colX[4]) / 2, currentY + 34);
    ctx.fillText('سینکڑے', (colX[4] + colX[5]) / 2, currentY + 34);
    currentY += 50;

    if (items.length === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(45, currentY, width - 90, rowHeight);
      ctx.strokeStyle = '#d1d5db';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(45, currentY, width - 90, rowHeight);
      ctx.fillStyle = '#6b7280';
      ctx.font = 'bold 22px "Noto Sans Arabic", sans-serif';
      ctx.fillText('اس گروپ میں کوئی آئٹم نہیں', width / 2, currentY + 31);
      currentY += rowHeight;
    } else {
      items.forEach((item, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f9fafb';
        ctx.fillRect(45, currentY, width - 90, rowHeight);
        ctx.strokeStyle = '#d1d5db';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(45, currentY, width - 90, rowHeight);

        ctx.fillStyle = '#000000';
        ctx.font = 'bold 24px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(item.size), (colX[0] + colX[1]) / 2, currentY + 32);
        ctx.fillText(String(item.cut), (colX[1] + colX[2]) / 2, currentY + 32);
        ctx.fillText(String(item.qty), (colX[2] + colX[3]) / 2, currentY + 32);
        ctx.fillText(item.rowTotal.toLocaleString(), (colX[3] + colX[4]) / 2, currentY + 32);
        ctx.fillText(item.hundred.toFixed(2), (colX[4] + colX[5]) / 2, currentY + 32);
        currentY += rowHeight;
      });
    }

    // Table footer row
    ctx.fillStyle = footerBg;
    ctx.fillRect(45, currentY, width - 90, 48);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(45, currentY, width - 90, 48);

    ctx.fillStyle = footerColor;
    ctx.font = 'bold 23px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(footerLabel, colX[2] - 20, currentY + 32);

    ctx.textAlign = 'center';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(subTotal.toLocaleString(), (colX[3] + colX[4]) / 2, currentY + 32);
    ctx.fillText(subHundred.toFixed(2), (colX[4] + colX[5]) / 2, currentY + 32);
    currentY += 60;
  };

  const drawGroupRateBox = (
    groupLabel: string,
    totalFotwariVal: number,
    totalHundredVal: number,
    fRate: number | undefined,
    fAmt: number,
    hRate: number | undefined,
    hAmt: number,
    bgHex: string,
    borderHex: string,
    accentHex: string
  ) => {
    const linked = isLinkedRatePair(fRate || 0, hRate || 0);
    const sectionSubtotal = computeSectionSubtotal(totalFotwariVal, totalHundredVal, fRate || 0, hRate || 0);
    const boxH = getRateBoxHeight(fRate, fAmt, hRate, hAmt);
    ctx.fillStyle = bgHex;
    ctx.fillRect(45, currentY, width - 90, boxH);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(45, currentY, width - 90, boxH);

    let lineY = currentY + 34;
    ctx.textAlign = 'right';
    ctx.font = 'bold 22px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillStyle = '#111827';

    if (linked) {
      ctx.fillText(
        `فٹواری ریٹ (${fRate || 0})  |  سینکڑے ریٹ (${hRate || 0}):   ${sectionSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
        width - 70,
        lineY
      );
      lineY += 38;
    } else {
      if (fAmt > 0) {
        ctx.fillText(
          `فٹواری ریٹ (${fRate || 0}):   ${fAmt.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
          width - 70,
          lineY
        );
        lineY += 38;
      }
      if (hAmt > 0) {
        ctx.fillText(
          `سینکڑے ریٹ (${hRate || 0}):   ${hAmt.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
          width - 70,
          lineY
        );
        lineY += 38;
      }
    }

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 24px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(
      `${groupLabel}:   ${sectionSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
      width - 70,
      lineY
    );

    currentY += boxH + 16;
  };

  if (activeItems.length === 0) {
    ctx.fillStyle = '#f9fafb';
    ctx.fillRect(45, currentY, width - 90, 90);
    ctx.strokeStyle = '#d1d5db';
    ctx.strokeRect(45, currentY, width - 90, 90);
    ctx.fillStyle = '#6b7280';
    ctx.font = 'bold 24px "Noto Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('کوئی آئٹم درج نہیں', width / 2, currentY + 54);
    currentY += 110;
  } else {
    if (showTable1) {
      drawSplitTable(
        'ٹیبل 1: سائز 18 تا 12 تک',
        '#064e3b',
        '#ffffff',
        upperItems,
        upperTotal,
        upperHundred,
        'ٹوٹل (18 تا 12):',
        '#d1fae5',
        '#022c22'
      );
      if (hasUpperRates) {
        drawGroupRateBox(
          'کل رقم (سائز 18 تا 12)',
          upperTotal,
          upperHundred,
          bill.fotwariRateUpper,
          bill.fotwariAmountUpper || 0,
          bill.hundredRateUpper,
          bill.hundredAmountUpper || 0,
          '#ecfdf5',
          '#059669',
          '#065f46'
        );
      }
    }

    if (showTable2) {
      drawSplitTable(
        'ٹیبل 2: سائز 11 تا 5 تک',
        '#92400e',
        '#ffffff',
        lowerItems,
        lowerTotal,
        lowerHundred,
        'ٹوٹل (11 تا 5):',
        '#fef3c7',
        '#451a03'
      );
      if (hasLowerRates) {
        drawGroupRateBox(
          'کل رقم (سائز 11 تا 5)',
          lowerTotal,
          lowerHundred,
          bill.fotwariRateLower,
          bill.fotwariAmountLower || 0,
          bill.hundredRateLower,
          bill.hundredAmountLower || 0,
          '#fffbeb',
          '#d97706',
          '#92400e'
        );
      }
    }
  }

  // Grand Total Summary Box
  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(45, currentY, width - 90, grandBoxHeight);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.strokeRect(45, currentY, width - 90, grandBoxHeight);

  let gLineY = currentY + 38;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 25px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(
    `مجموعی فٹواری: ${bill.grandTotal.toLocaleString()}   |   مجموعی سینکڑے: ${bill.grandHundred.toFixed(2)}`,
    width - 70,
    gLineY
  );
  gLineY += 42;

  if (hasLegacyRates) {
    ctx.font = 'bold 23px "Noto Sans Arabic", "Segoe UI", sans-serif';
    if (bill.fotwariAmount > 0) {
      ctx.fillText(
        `فٹواری ریٹ (${bill.fotwariRate}):   ${bill.fotwariAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
        width - 70,
        gLineY
      );
      gLineY += 42;
    }
    if (bill.hundredAmount > 0) {
      ctx.fillText(
        `سینکڑے ریٹ (${bill.hundredRate}):   ${bill.hundredAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
        width - 70,
        gLineY
      );
      gLineY += 42;
    }
  }

  if (totalBillAmount > 0) {
    ctx.fillStyle = '#022c22';
    ctx.font = 'bold 28px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(
      `مجموعی کل بل رقم:   ${totalBillAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
      width - 70,
      gLineY
    );
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#4b5563';
  ctx.font = 'bold 20px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText('سافٹ وئیر سسٹم: ابوحماد گرافکس ڈیزائنر (03329106002)', width / 2, height - 56);
  ctx.font = '18px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText('آپ کے تشریف لانے کا شکریہ!', width / 2, height - 30);

  return canvas.toDataURL('image/png');
}

export const BillPrintModal: React.FC<Props> = ({ isOpen, onClose, bill, shopProfile }) => {
  const receiptRef = useRef<HTMLDivElement>(null);
  const [isGeneratingImg, setIsGeneratingImg] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [statusToast, setStatusToast] = useState('');
  const [generatedImgUrl, setGeneratedImgUrl] = useState<string | null>(null);

  if (!isOpen || !bill) return null;

  // Use shop profile from bill if saved, or current active profile
  const profile = bill.shopProfile || shopProfile;

  // Compute split items cleanly (supports both old and new saved bills)
  const activeItems = bill.items.filter((i) => i.qty > 0);
  const upperItems = activeItems.filter((i) => i.size >= 12);
  const lowerItems = activeItems.filter((i) => i.size <= 11);

  const upperTotal = bill.upperTotal ?? upperItems.reduce((sum, i) => sum + i.rowTotal, 0);
  const upperHundred = bill.upperHundred ?? upperTotal / 100;
  const lowerTotal = bill.lowerTotal ?? lowerItems.reduce((sum, i) => sum + i.rowTotal, 0);
  const lowerHundred = bill.lowerHundred ?? lowerTotal / 100;

  const hasSplitRates =
    (bill.fotwariAmountUpper || 0) > 0 ||
    (bill.hundredAmountUpper || 0) > 0 ||
    (bill.fotwariAmountLower || 0) > 0 ||
    (bill.hundredAmountLower || 0) > 0;

  const upperComputedSubtotal = computeSectionSubtotal(upperTotal, upperHundred, bill.fotwariRateUpper || 0, bill.hundredRateUpper || 0);
  const lowerComputedSubtotal = computeSectionSubtotal(lowerTotal, lowerHundred, bill.fotwariRateLower || 0, bill.hundredRateLower || 0);

  const totalBillAmount =
    bill.totalBillAmount ??
    (hasSplitRates
      ? upperComputedSubtotal + lowerComputedSubtotal
      : computeSectionSubtotal(bill.grandTotal, bill.grandHundred, bill.fotwariRate, bill.hundredRate));

  // Build single-line owner + phone + address items
  const singleLineSubheader = [
    profile.ownerName ? `پروپرائٹر: ${profile.ownerName}` : '',
    profile.phone ? `رابطہ: ${profile.phone}` : '',
    profile.address ? `مقام: ${profile.address}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  // Trigger clean file download
  const triggerDownload = (dataUrl: string, filename: string) => {
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        try {
          document.body.removeChild(link);
        } catch {
          // ignore
        }
      }, 1500);
      return true;
    } catch (err) {
      console.error('Download error:', err);
      return false;
    }
  };

  // Generate Ultra-Crisp HD PNG with dual engine (3x html-to-image + HD 1200px 2D Canvas fallback)
  const getReceiptPngDataUrl = async (): Promise<string> => {
    if (receiptRef.current) {
      try {
        if (document.fonts) {
          try {
            await document.fonts.ready;
          } catch {
            // ignore
          }
        }
        const dataUrl = await toPng(receiptRef.current, {
          pixelRatio: 3, // True HD 3x crisp lossless PNG
          backgroundColor: '#ffffff',
          cacheBust: true,
        });
        if (dataUrl && dataUrl.startsWith('data:image')) {
          return dataUrl;
        }
      } catch (err) {
        console.warn('html-to-image PNG fallback triggered:', err);
      }
    }
    return drawReceiptToCanvas(bill, profile);
  };

  // 1. Direct Print Method
  const handlePrint = () => {
    window.print();
  };

  // 2. Lossless HD PNG Save Method
  const handleDownloadPNG = async () => {
    try {
      setIsGeneratingImg(true);
      setStatusToast('رسید کی HD PNG تصویر تیار ہو رہی ہے...');

      const dataUrl = await getReceiptPngDataUrl();
      setGeneratedImgUrl(dataUrl);

      const filename = `Bill_${bill.billNo}_${(bill.customerName || 'Customer').replace(/\s+/g, '_')}.png`;
      triggerDownload(dataUrl, filename);

      setIsGeneratingImg(false);
      setDownloadSuccess(true);
      setStatusToast('✅ HD PNG تصویر تیار ہے! گیلری میں محفوظ کرنے کیلیے نیچے بٹن بھی استعمال کر سکتے ہیں');
      setTimeout(() => setStatusToast(''), 5000);
      setTimeout(() => setDownloadSuccess(false), 3000);
    } catch (err) {
      console.error('Error saving PNG:', err);
      setIsGeneratingImg(false);
      setStatusToast('تصویر بنانے میں خرابی۔ براہ کرم دوبارہ کوشش فرمائیں۔');
      setTimeout(() => setStatusToast(''), 3000);
    }
  };

  // 3. Share HD PNG Image Directly to WhatsApp
  const handleShareWhatsAppPNG = async () => {
    try {
      setIsGeneratingImg(true);
      setStatusToast('واٹس ایپ کیلیے HD PNG تصویر تیار ہو رہی ہے...');

      const dataUrl = await getReceiptPngDataUrl();
      setGeneratedImgUrl(dataUrl);

      const filename = `Bill_${bill.billNo}.png`;
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const imageFile = new File([blob], filename, { type: 'image/png' });

      const shareText = `*${profile.shopName}*\nبل رسید نمبر: #${bill.billNo}\nگاہک: ${bill.customerName || 'محترم گاہک'}\nچک: ${bill.chakName}\nکل فٹواری: ${bill.grandTotal.toLocaleString()}\nسینکڑے: ${bill.grandHundred.toFixed(2)}\nمجموعی رقم: ${totalBillAmount.toLocaleString()} روپے`;

      if (navigator.canShare && navigator.canShare({ files: [imageFile] })) {
        try {
          await navigator.share({
            files: [imageFile],
            title: `بل رسید #${bill.billNo} - ${profile.shopName}`,
            text: shareText,
          });
          setIsGeneratingImg(false);
          setStatusToast('✅ HD PNG تصویر واٹس ایپ پر کامیابی سے بھیج دی گئی!');
          setTimeout(() => setStatusToast(''), 3500);
          return;
        } catch (err: unknown) {
          if ((err as Error)?.name === 'AbortError') {
            setIsGeneratingImg(false);
            setStatusToast('');
            return;
          }
        }
      }

      // Fallback: Save PNG & open WhatsApp
      triggerDownload(dataUrl, filename);

      const text = `*${profile.shopName}*%0A` +
        (singleLineSubheader ? `${singleLineSubheader}%0A` : '') +
        `--------------------%0A` +
        `*بل رسید نمبر: #${bill.billNo}*%0A` +
        `کسٹمر: ${bill.customerName || 'محترم گاہک'}%0A` +
        `موبائل: ${bill.customerPhone || '---'}%0A` +
        `چک کا نام: ${bill.chakName}%0A` +
        `تاریخ: ${bill.date} | وقت: ${bill.time}%0A` +
        `--------------------%0A` +
        (upperItems.length > 0 ? `سائز 18-12: ${upperTotal.toLocaleString()} فٹ (${upperHundred.toFixed(2)} سینکڑے)%0A` : '') +
        (lowerItems.length > 0 ? `سائز 11-5: ${lowerTotal.toLocaleString()} فٹ (${lowerHundred.toFixed(2)} سینکڑے)%0A` : '') +
        `مجموعی فٹواری: ${bill.grandTotal.toLocaleString()} | سینکڑے: ${bill.grandHundred.toFixed(2)}%0A` +
        (totalBillAmount > 0 ? `*کل بل رقم: ${totalBillAmount.toLocaleString()} روپے*%0A` : '') +
        `--------------------%0A` +
        (profile.businessTagline ? `"${profile.businessTagline}"%0A` : '') +
        `رسید کی HD PNG تصویر ڈاؤنلوڈ ہو چکی ہے۔`;

      const phoneClean = formatWhatsAppPhone(bill.customerPhone);
      const waUrl = phoneClean
        ? `https://wa.me/${phoneClean}?text=${text}`
        : `https://wa.me/?text=${text}`;

      openExternalUrl(waUrl);
      setIsGeneratingImg(false);
      setStatusToast('✅ HD PNG تصویر محفوظ ہو گئی اور واٹس ایپ اوپن ہو گیا!');
      setTimeout(() => setStatusToast(''), 4500);
    } catch (err) {
      console.error('Error sharing image to WhatsApp:', err);
      setIsGeneratingImg(false);
      setStatusToast('واٹس ایپ شیئر میں مسئلہ۔ براہ کرم دوبارہ کوشش فرمائیں۔');
      setTimeout(() => setStatusToast(''), 3000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto p-2 sm:p-4 bg-black/85 backdrop-blur-sm flex justify-center items-start print-modal-backdrop" dir="rtl">
      <div className="relative w-full max-w-[430px] my-2 sm:my-4 bg-white text-black rounded-3xl shadow-2xl p-3 sm:p-4 flex flex-col print-modal-box">
        {/* Top Control Bar - EXACTLY IN ONE SINGLE ROW WITH 4 EQUAL COLUMNS */}
        <div className="grid grid-cols-4 gap-1.5 pb-2.5 mb-2 border-b border-gray-200 no-print shrink-0 items-center">
          {/* 1. Print / PDF Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="py-2.5 px-1 bg-purple-700 hover:bg-purple-800 active:scale-95 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation truncate"
            title="پرنٹ یا PDF میں محفوظ کریں"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>پرنٹ</span>
          </button>

          {/* 2. HD PNG Save Button */}
          <button
            type="button"
            onClick={handleDownloadPNG}
            disabled={isGeneratingImg}
            className="py-2.5 px-1 bg-blue-600 hover:bg-blue-700 active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation truncate"
            title="رسید کی HD PNG تصویر محفوظ کریں"
          >
            {downloadSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>محفوظ!</span>
              </>
            ) : (
              <>
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>PNG محفوظ</span>
              </>
            )}
          </button>

          {/* 3. WhatsApp HD PNG Share Button */}
          <button
            type="button"
            onClick={handleShareWhatsAppPNG}
            disabled={isGeneratingImg}
            className="py-2.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation truncate"
            title="واٹس ایپ پر HD PNG رسید تصویر کی صورت میں بھیجیں"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>واٹس ایپ</span>
          </button>

          {/* 4. Close Button */}
          <button
            type="button"
            onClick={onClose}
            title="بند کریں"
            className="py-2.5 px-1 bg-gray-200 hover:bg-gray-300 active:scale-95 text-gray-800 font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation shrink-0"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>بند</span>
          </button>
        </div>

        {/* Status notification toast */}
        {statusToast && (
          <div className="mb-2 p-2 rounded-xl bg-emerald-950 border border-emerald-400 text-emerald-300 text-xs text-center font-bold animate-in fade-in no-print">
            {statusToast}
          </div>
        )}

        {/* Guaranteed Visible Mobile Save Card when PNG is generated */}
        {generatedImgUrl && (
          <div className="mb-3 p-2.5 bg-emerald-50 border-2 border-emerald-500 rounded-2xl text-center space-y-2 no-print shadow-md animate-in fade-in">
            <div className="flex items-center justify-center gap-1.5 text-emerald-950 font-black text-xs">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>رسید کی HD PNG تصویر تیار ہے!</span>
            </div>

            <img 
              src={generatedImgUrl} 
              alt="Receipt Preview" 
              className="w-full max-h-48 object-contain mx-auto rounded-xl border border-gray-400 bg-white shadow-inner"
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={generatedImgUrl}
                download={`Bill_${bill.billNo}.png`}
                className="py-2 px-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>HD PNG ڈاؤنلوڈ</span>
              </a>

              <button
                type="button"
                onClick={handleShareWhatsAppPNG}
                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>واٹس ایپ بھیجیں</span>
              </button>
            </div>

            <p className="text-[10px] text-gray-600">
              (موبائل گیلری کیلیے اوپر نیلا بٹن دبائیں یا تصویر پر انگلی دبا کر Save Image منتخب کریں)
            </p>
          </div>
        )}

        {/* Printable / Downloadable Receipt Box */}
        <div 
          ref={receiptRef}
          style={{ backgroundColor: '#ffffff', color: '#000000', borderColor: '#000000' }}
          className="printable-receipt border-2 p-3 sm:p-3.5 rounded-2xl space-y-2 font-sans w-full max-w-[390px] mx-auto shadow-sm"
        >
          {/* Compact Shop / Contractor Header: Single-line Lalezar Shop Title + Single-line Owner/Phone/Address */}
          <div style={{ borderColor: '#000000' }} className="text-center border-b-2 pb-1.5 space-y-0.5">
            <h1
              style={{ color: '#022c22' }}
              className="text-lg sm:text-xl font-normal tracking-wide font-lalezar leading-tight whitespace-nowrap truncate"
            >
              {profile.shopName || 'ابوحماد چک ٹمبر اسٹور'}
            </h1>

            {singleLineSubheader && (
              <p
                style={{ color: '#374151' }}
                className="text-[9px] sm:text-[9.5px] font-bold leading-tight whitespace-nowrap overflow-hidden text-ellipsis"
              >
                {singleLineSubheader}
              </p>
            )}

            {/* Contractor's custom tagline / items available */}
            {profile.businessTagline && (
              <div 
                style={{ backgroundColor: '#fffbeb', borderColor: '#fcd34d', color: '#1f2937' }} 
                className="border px-1.5 py-1 rounded-lg text-[10px] font-semibold leading-snug mt-1"
              >
                {profile.businessTagline}
              </div>
            )}
          </div>

          {/* Bill Meta */}
          <div 
            style={{ backgroundColor: '#f3f4f6', borderColor: '#9ca3af', color: '#000000' }} 
            className="border p-2 rounded-xl text-[11px] space-y-1"
          >
            <div className="flex justify-between items-center font-bold">
              <span>بل نمبر: <strong style={{ backgroundColor: '#000000', color: '#ffffff' }} className="font-mono text-xs px-2 py-0.5 rounded">#{bill.billNo}</strong></span>
              <span style={{ backgroundColor: '#064e3b', color: '#ffffff' }} className="px-2 py-0.5 rounded text-[10.5px] font-bold">{bill.chakName}</span>
            </div>
            <div className="flex justify-between">
              <span>کسٹمر کا نام: <strong>{bill.customerName || 'عام گاہک'}</strong></span>
              <span>موبائل: <strong className="font-mono" dir="ltr">{bill.customerPhone || '---'}</strong></span>
            </div>
            <div style={{ borderColor: '#d1d5db', color: '#4b5563' }} className="flex justify-between text-[10px] pt-0.5 border-t">
              <span>تاریخ: {bill.date}</span>
              <span dir="ltr">وقت: {bill.time}</span>
            </div>
          </div>

          {/* 2 Separate Sizing Tables: Table 1 (18-12) + Intermediate Totals/Rates/Amount + Table 2 (11-5) + Grand Total */}
          {activeItems.length === 0 ? (
            <div style={{ borderColor: '#d1d5db', color: '#6b7280', backgroundColor: '#f9fafb' }} className="border-2 rounded-lg py-3 text-center text-xs font-bold">
              کوئی آئٹم درج نہیں
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* TABLE 1: Sizes 18 down to 12 */}
              {(upperItems.length > 0 || (bill.fotwariAmountUpper || 0) > 0 || (bill.hundredAmountUpper || 0) > 0) && (
                <div className="space-y-1.5">
                  <div style={{ borderColor: '#000000' }} className="border-2 overflow-hidden rounded-lg">
                    <div style={{ backgroundColor: '#064e3b', color: '#ffffff' }} className="text-center py-0.5 text-[10.5px] font-black">
                      ٹیبل 1: سائز 18 تا 12 تک
                    </div>
                    <table className="w-full text-center border-collapse text-[11px] sm:text-xs font-bold">
                      <thead>
                        <tr style={{ backgroundColor: '#000000', color: '#ffffff' }}>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">سائز</th>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">کٹنگ</th>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">تعداد</th>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">فٹواری</th>
                          <th className="py-1 px-1">سینکڑے</th>
                        </tr>
                      </thead>
                      <tbody style={{ borderColor: '#d1d5db' }} className="divide-y">
                        {upperItems.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ color: '#6b7280' }} className="py-2 text-center text-[10.5px]">
                              کوئی آئٹم درج نہیں
                            </td>
                          </tr>
                        ) : (
                          upperItems.map((item, idx) => (
                            <tr key={`u-${idx}`} style={{ borderColor: '#d1d5db' }} className="divide-x">
                              <td className="py-1 px-1 font-mono">{item.size}</td>
                              <td className="py-1 px-1 font-mono">{item.cut}</td>
                              <td className="py-1 px-1 font-mono font-black">{item.qty}</td>
                              <td className="py-1 px-1 font-mono">{item.rowTotal.toLocaleString()}</td>
                              <td className="py-1 px-1 font-mono">{item.hundred.toFixed(2)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      <tfoot>
                        <tr style={{ backgroundColor: '#d1fae5', borderColor: '#047857', color: '#022c22' }} className="border-t-2 font-black text-[10.5px]">
                          <td colSpan={3} className="py-1 px-2 text-right">ٹوٹل (18 تا 12):</td>
                          <td className="py-1 px-1 font-mono">{upperTotal.toLocaleString()}</td>
                          <td className="py-1 px-1 font-mono">{upperHundred.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Intermediate Summary Right Between Table 1 & Table 2: Rates, Fotwari, Hundred & Amount for Size 18-12 */}
                  {((bill.fotwariAmountUpper || 0) > 0 || (bill.hundredAmountUpper || 0) > 0) && (
                    <div style={{ backgroundColor: '#ecfdf5', borderColor: '#059669', color: '#022c22' }} className="border rounded-lg p-1.5 space-y-0.5 text-[10.5px]">
                      {isLinkedRatePair(bill.fotwariRateUpper || 0, bill.hundredRateUpper || 0) ? (
                        <div className="flex justify-between font-bold">
                          <span>فٹواری ریٹ ({bill.fotwariRateUpper || 0}) | سینکڑے ({bill.hundredRateUpper || 0}):</span>
                          <span className="font-mono">{upperComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                        </div>
                      ) : (
                        <>
                          {(bill.fotwariAmountUpper || 0) > 0 && (
                            <div className="flex justify-between font-bold">
                              <span>فٹواری ریٹ 18-12 ({bill.fotwariRateUpper || 0}):</span>
                              <span className="font-mono">{(bill.fotwariAmountUpper || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                            </div>
                          )}
                          {(bill.hundredAmountUpper || 0) > 0 && (
                            <div className="flex justify-between font-bold">
                              <span>سینکڑے ریٹ 18-12 ({bill.hundredRateUpper || 0}):</span>
                              <span className="font-mono">{(bill.hundredAmountUpper || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                            </div>
                          )}
                        </>
                      )}
                      <div style={{ borderColor: '#34d399', color: '#065f46' }} className="flex justify-between font-black text-[11px] pt-0.5 border-t">
                        <span>کل رقم (سائز 18 تا 12):</span>
                        <span className="font-mono">{upperComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TABLE 2: Sizes 11 down to 5 */}
              {(lowerItems.length > 0 || (bill.fotwariAmountLower || 0) > 0 || (bill.hundredAmountLower || 0) > 0) && (
                <div className="space-y-1.5">
                  <div style={{ borderColor: '#000000' }} className="border-2 overflow-hidden rounded-lg">
                    <div style={{ backgroundColor: '#92400e', color: '#ffffff' }} className="text-center py-0.5 text-[10.5px] font-black">
                      ٹیبل 2: سائز 11 تا 5 تک
                    </div>
                    <table className="w-full text-center border-collapse text-[11px] sm:text-xs font-bold">
                      <thead>
                        <tr style={{ backgroundColor: '#000000', color: '#ffffff' }}>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">سائز</th>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">کٹنگ</th>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">تعداد</th>
                          <th style={{ borderColor: '#4b5563' }} className="py-1 px-1 border-l">فٹواری</th>
                          <th className="py-1 px-1">سینکڑے</th>
                        </tr>
                      </thead>
                      <tbody style={{ borderColor: '#d1d5db' }} className="divide-y">
                        {lowerItems.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ color: '#6b7280' }} className="py-2 text-center text-[10.5px]">
                              کوئی آئٹم درج نہیں
                            </td>
                          </tr>
                        ) : (
                          lowerItems.map((item, idx) => (
                            <tr key={`l-${idx}`} style={{ borderColor: '#d1d5db' }} className="divide-x">
                              <td className="py-1 px-1 font-mono">{item.size}</td>
                              <td className="py-1 px-1 font-mono">{item.cut}</td>
                              <td className="py-1 px-1 font-mono font-black">{item.qty}</td>
                              <td className="py-1 px-1 font-mono">{item.rowTotal.toLocaleString()}</td>
                              <td className="py-1 px-1 font-mono">{item.hundred.toFixed(2)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      <tfoot>
                        <tr style={{ backgroundColor: '#fef3c7', borderColor: '#b45309', color: '#451a03' }} className="border-t-2 font-black text-[10.5px]">
                          <td colSpan={3} className="py-1 px-2 text-right">ٹوٹل (11 تا 5):</td>
                          <td className="py-1 px-1 font-mono">{lowerTotal.toLocaleString()}</td>
                          <td className="py-1 px-1 font-mono">{lowerHundred.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Table 2 Summary: Rates & Amount for Size 11-5 */}
                  {((bill.fotwariAmountLower || 0) > 0 || (bill.hundredAmountLower || 0) > 0) && (
                    <div style={{ backgroundColor: '#fffbeb', borderColor: '#d97706', color: '#451a03' }} className="border rounded-lg p-1.5 space-y-0.5 text-[10.5px]">
                      {isLinkedRatePair(bill.fotwariRateLower || 0, bill.hundredRateLower || 0) ? (
                        <div className="flex justify-between font-bold">
                          <span>فٹواری ریٹ ({bill.fotwariRateLower || 0}) | سینکڑے ({bill.hundredRateLower || 0}):</span>
                          <span className="font-mono">{lowerComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                        </div>
                      ) : (
                        <>
                          {(bill.fotwariAmountLower || 0) > 0 && (
                            <div className="flex justify-between font-bold">
                              <span>فٹواری ریٹ 11-5 ({bill.fotwariRateLower || 0}):</span>
                              <span className="font-mono">{(bill.fotwariAmountLower || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                            </div>
                          )}
                          {(bill.hundredAmountLower || 0) > 0 && (
                            <div className="flex justify-between font-bold">
                              <span>سینکڑے ریٹ 11-5 ({bill.hundredRateLower || 0}):</span>
                              <span className="font-mono">{(bill.hundredAmountLower || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                            </div>
                          )}
                        </>
                      )}
                      <div style={{ borderColor: '#fbbf24', color: '#92400e' }} className="flex justify-between font-black text-[11px] pt-0.5 border-t">
                        <span>کل رقم (سائز 11 تا 5):</span>
                        <span className="font-mono">{lowerComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Combined Grand Total Summary Box */}
          <div style={{ backgroundColor: '#f3f4f6', borderColor: '#000000', color: '#000000' }} className="border-2 p-2 rounded-lg space-y-1 text-[11px]">
            <div className="flex justify-between font-black">
              <span>مجموعی فٹواری: <span className="font-mono">{bill.grandTotal.toLocaleString()}</span></span>
              <span>مجموعی سینکڑے: <span className="font-mono">{bill.grandHundred.toFixed(2)}</span></span>
            </div>

            {!hasSplitRates && (bill.fotwariAmount > 0 || bill.hundredAmount > 0) && (
              <>
                {bill.fotwariAmount > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>فٹواری ریٹ ({bill.fotwariRate}):</span>
                    <span className="font-mono">{bill.fotwariAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                  </div>
                )}
                {bill.hundredAmount > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>سینکڑے ریٹ ({bill.hundredRate}):</span>
                    <span className="font-mono">{bill.hundredAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
                  </div>
                )}
              </>
            )}

            {totalBillAmount > 0 && (
              <div style={{ borderColor: '#9ca3af', color: '#022c22' }} className="flex justify-between font-black text-xs pt-1 border-t">
                <span>مجموعی کل بل رقم:</span>
                <span className="font-mono text-sm">{totalBillAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے</span>
              </div>
            )}
          </div>

          {/* Footer Signature */}
          <div style={{ borderColor: '#9ca3af', color: '#4b5563' }} className="pt-1.5 border-t border-dashed text-center text-[9.5px] space-y-0.5">
            <p className="font-bold">سافٹ وئیر سسٹم: ابوحماد گرافکس ڈیزائنر (03329106002)</p>
            <p>آپ کے تشریف لانے کا شکریہ!</p>
          </div>
        </div>

        {/* Bottom Close (Hidden in Print) */}
        <div className="mt-2.5 text-center no-print">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 bg-gray-800 text-white rounded-xl text-xs font-bold hover:bg-black transition cursor-pointer"
          >
            بند کریں (Close)
          </button>
        </div>
      </div>
    </div>
  );
};
