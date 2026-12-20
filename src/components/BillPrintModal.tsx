import React, { useEffect, useRef, useState } from 'react';
import { X, Share2, FileText, Check, Download, MessageCircle, Image as ImageIcon } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { SavedBill, ShopProfile } from '../types';
import {
  formatWhatsAppPhone,
  openExternalUrl,
  computeSectionSubtotal,
  isLinkedRatePair,
} from '../utils/calculator';
import {
  isNativeAndroidApp,
  saveBillFileNative,
  shareBillFileNative,
} from '../utils/nativeBillFiles';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bill: SavedBill | null;
  shopProfile: ShopProfile;
}

const DESIGNER_WHATSAPP_URL =
  'https://api.whatsapp.com/send?phone=923329106002&text=' +
  encodeURIComponent(
    'السلام علیکم! میں نے آپ کا بنایا ہوا PDF بل دیکھا، مجھے بھی اپنے کاروبار کو بڑھانے کے لیے ایسا جدید ایپ اور بلنگ سسٹم بنوانا ہے۔'
  );

/**
 * Rounded rectangle helper for Canvas 2D
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Full-Page Executive A4 (1200 x >=1635 px) Receipt Body Renderer:
 * Fills the entire A4 sheet gracefully top-to-bottom with zero empty bottom void,
 * placing Table 1 (18-12) and Table 2 (11-5) side-by-side, total piece counts,
 * highlighted Grand Total banner, and a crisp Signature & Stamp strip.
 */
function drawA4ReceiptBodyToCanvas(
  bill: SavedBill,
  profile: ShopProfile
): { canvas: HTMLCanvasElement; dataUrl: string; width: number; height: number } {
  const canvas = document.createElement('canvas');
  const width = 1200;
  const activeItems = bill.items.filter((i) => i.qty > 0);
  const upperItems = activeItems.filter((i) => i.size >= 12);
  const lowerItems = activeItems.filter((i) => i.size <= 11);

  const upperQty = upperItems.reduce((s, i) => s + i.qty, 0);
  const lowerQty = lowerItems.reduce((s, i) => s + i.qty, 0);
  const totalQty = upperQty + lowerQty;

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
  const sideBySide = showTable1 && showTable2;

  const maxRows = Math.max(upperItems.length, lowerItems.length, 1);
  // Generous row height when standard 1-10 rows so numbers are super clear and page looks full
  const rowHeight = maxRows <= 8 ? 58 : maxRows <= 12 ? 48 : 42;

  const headerBannerH = 166;
  const taglineH = profile.businessTagline ? 64 : 12;
  const metaH = 136;

  const getRateBoxHeight = (
    fRate: number | undefined,
    fAmt: number,
    hRate: number | undefined,
    hAmt: number
  ) => {
    const linked = isLinkedRatePair(fRate || 0, hRate || 0);
    let lines = 1;
    if (linked) {
      lines += 1;
    } else {
      if (fAmt > 0) lines++;
      if (hAmt > 0) lines++;
    }
    return lines * 42 + 26;
  };

  const getColumnHeight = (
    itemsCount: number,
    hasRates: boolean,
    fRate?: number,
    fAmt?: number,
    hRate?: number,
    hAmt?: number
  ) => {
    let h = 50 + 52 + Math.max(itemsCount, 1) * rowHeight + 54 + 16;
    if (hasRates) {
      h += getRateBoxHeight(fRate, fAmt || 0, hRate, hAmt || 0) + 16;
    }
    return h;
  };

  let tablesHeight = 0;
  if (activeItems.length === 0 && !showTable1 && !showTable2) {
    tablesHeight = 140;
  } else if (sideBySide) {
    const col1H = getColumnHeight(
      upperItems.length,
      hasUpperRates,
      bill.fotwariRateUpper,
      bill.fotwariAmountUpper,
      bill.hundredRateUpper,
      bill.hundredAmountUpper
    );
    const col2H = getColumnHeight(
      lowerItems.length,
      hasLowerRates,
      bill.fotwariRateLower,
      bill.fotwariAmountLower,
      bill.hundredRateLower,
      bill.hundredAmountLower
    );
    tablesHeight = Math.max(col1H, col2H);
  } else {
    if (showTable1) {
      tablesHeight += getColumnHeight(
        upperItems.length,
        hasUpperRates,
        bill.fotwariRateUpper,
        bill.fotwariAmountUpper,
        bill.hundredRateUpper,
        bill.hundredAmountUpper
      );
    }
    if (showTable2) {
      tablesHeight += getColumnHeight(
        lowerItems.length,
        hasLowerRates,
        bill.fotwariRateLower,
        bill.fotwariAmountLower,
        bill.hundredRateLower,
        bill.hundredAmountLower
      );
    }
  }

  const upperComputedSubtotal = computeSectionSubtotal(
    upperTotal,
    upperHundred,
    bill.fotwariRateUpper || 0,
    bill.hundredRateUpper || 0
  );
  const lowerComputedSubtotal = computeSectionSubtotal(
    lowerTotal,
    lowerHundred,
    bill.fotwariRateLower || 0,
    bill.hundredRateLower || 0
  );
  const totalBillAmount =
    bill.totalBillAmount ??
    (hasUpperRates || hasLowerRates
      ? upperComputedSubtotal + lowerComputedSubtotal
      : computeSectionSubtotal(bill.grandTotal, bill.grandHundred, bill.fotwariRate, bill.hundredRate));

  let grandSectionH = 112; // 3-card stat row
  if (hasLegacyRates) {
    if (bill.fotwariAmount > 0) grandSectionH += 44;
    if (bill.hundredAmount > 0) grandSectionH += 44;
  }
  if (totalBillAmount > 0) grandSectionH += 88; // Bold payable banner

  const signatureStripH = 175;
  const naturalHeight =
    24 + headerBannerH + taglineH + metaH + tablesHeight + grandSectionH + signatureStripH + 60;

  // Target true A4 aspect ratio height (~1638px above the 96px WhatsApp footer bar)
  const targetA4BodyH = 1638;
  const height = Math.max(naturalHeight, targetA4BodyH);

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, dataUrl: '', width, height };

  // Clean White Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Executive Double Frame
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 5;
  traceRoundedRect(ctx, 14, 14, width - 28, height - 28, 20);
  ctx.stroke();

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, 23, 23, width - 46, height - 46, 14);
  ctx.stroke();

  // 1. Deep Emerald Executive Header Banner
  const hdrGrad = ctx.createLinearGradient(34, 34, width - 34, 34);
  hdrGrad.addColorStop(0, '#022c22');
  hdrGrad.addColorStop(0.5, '#064e3b');
  hdrGrad.addColorStop(1, '#022c22');
  ctx.fillStyle = hdrGrad;
  traceRoundedRect(ctx, 34, 34, width - 68, headerBannerH - 14, 14);
  ctx.fill();

  // Gold bottom accent strip inside header
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(54, 34 + headerBannerH - 22, width - 108, 4);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';

  // Shop Name
  ctx.fillStyle = '#ffffff';
  ctx.font = 'normal 54px Lalezar, "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(profile.shopName || 'ابوحماد چک ٹمبر اسٹور', width / 2, 102, width - 120);

  // Owner + Phone + Address
  const infoParts: string[] = [];
  if (profile.ownerName) infoParts.push(`پروپرائٹر: ${profile.ownerName}`);
  if (profile.phone) infoParts.push(`رابطہ: ${profile.phone}`);
  if (profile.address) infoParts.push(`مقام: ${profile.address}`);
  if (infoParts.length > 0) {
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 23px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(infoParts.join('   •   '), width / 2, 148, width - 110);
  }

  let currentY = 34 + headerBannerH;

  // 2. Tagline Banner
  if (profile.businessTagline) {
    ctx.fillStyle = '#fffbeb';
    traceRoundedRect(ctx, 38, currentY, width - 76, 48, 10);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    traceRoundedRect(ctx, 38, currentY, width - 76, 48, 10);
    ctx.stroke();

    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 22px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(profile.businessTagline, width / 2, currentY + 32, width - 120);
    currentY += 64;
  } else {
    currentY += 12;
  }

  // 3. Structured Bill Meta Card
  ctx.fillStyle = '#f8fafc';
  traceRoundedRect(ctx, 38, currentY, width - 76, 116, 12);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, 38, currentY, width - 76, 116, 12);
  ctx.stroke();

  // Horizontal divider inside Meta Card
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(56, currentY + 58);
  ctx.lineTo(width - 56, currentY + 58);
  ctx.stroke();

  // Row 1 Right: Bill # badge + Chak badge
  ctx.fillStyle = '#0f172a';
  traceRoundedRect(ctx, width - 266, currentY + 12, 206, 36, 8);
  ctx.fill();
  ctx.direction = 'rtl';
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'right';
  ctx.font = 'bold 20px "Noto Sans Arabic", sans-serif';
  ctx.fillText('بل نمبر:', width - 74, currentY + 37);
  ctx.direction = 'ltr';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px monospace, sans-serif';
  ctx.fillText(`#${bill.billNo}`, width - 252, currentY + 37);
  ctx.direction = 'rtl';

  ctx.fillStyle = '#064e3b';
  traceRoundedRect(ctx, width - 486, currentY + 12, 206, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(bill.chakName || 'چک', width - 383, currentY + 37, 190);

  // Row 1 Left: Date & Time (LTR safe rendering)
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 21px monospace, "Noto Sans Arabic", sans-serif';
  ctx.fillText(`${bill.date}  |  ${bill.time}`, 60, currentY + 37);

  // Row 2 Right: Customer Name
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 23px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(`کسٹمر کا نام:  ${bill.customerName || 'عام گاہک'}`, width - 60, currentY + 95, 620);

  // Row 2 Left: Customer Mobile
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px monospace, "Noto Sans Arabic", sans-serif';
  ctx.fillText(`Mob: ${bill.customerPhone || '---'}`, 60, currentY + 95);
  ctx.direction = 'rtl';

  currentY += 136;

  // Compute extra vertical breathing room if natural height < targetA4BodyH
  const extraSpace = Math.max(0, height - naturalHeight);
  // Distribute small share of extra space cleanly before & after tables
  const preTablePad = Math.min(26, Math.round(extraSpace * 0.14));
  const postTablePad = Math.min(34, Math.round(extraSpace * 0.22));
  currentY += preTablePad;

  const drawTableColumn = (
    xStart: number,
    colTotalW: number,
    yStart: number,
    title: string,
    titleBg: string,
    items: typeof activeItems,
    sectionQty: number,
    totalFotwari: number,
    totalHundred: number,
    footerBg: string,
    footerText: string,
    hasRates: boolean,
    fRate: number,
    fAmt: number,
    hRate: number,
    hAmt: number,
    rateBg: string,
    rateBorder: string,
    rateAccent: string,
    rateLabelPrefix: string,
    subtotalLabel: string
  ) => {
    let y = yStart;
    const colW = colTotalW / 5;
    const colCenters = [
      xStart + colTotalW - colW * 0.5,
      xStart + colTotalW - colW * 1.5,
      xStart + colTotalW - colW * 2.5,
      xStart + colTotalW - colW * 3.5,
      xStart + colTotalW - colW * 4.5,
    ];
    const headers = ['سائز', 'کٹنگ', 'تعداد', 'فٹواری', 'سینکڑے'];

    // Section Title Bar
    ctx.fillStyle = titleBg;
    traceRoundedRect(ctx, xStart, y, colTotalW, 50, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(title, xStart + colTotalW / 2, y + 34);
    y += 50;

    // Column Header Row
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(xStart, y, colTotalW, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Noto Sans Arabic", "Segoe UI", sans-serif';
    headers.forEach((h, i) => ctx.fillText(h, colCenters[i], y + 35));
    y += 52;

    // Data Rows
    if (items.length === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(xStart, y, colTotalW, rowHeight);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(xStart, y, colTotalW, rowHeight);
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
      ctx.fillText('کوئی آئٹم درج نہیں', xStart + colTotalW / 2, y + rowHeight / 2 + 7);
      y += rowHeight;
    } else {
      items.forEach((item, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        ctx.fillRect(xStart, y, colTotalW, rowHeight);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(xStart, y, colTotalW, rowHeight);

        for (let c = 1; c < 5; c++) {
          ctx.beginPath();
          ctx.moveTo(xStart + colW * c, y);
          ctx.lineTo(xStart + colW * c, y + rowHeight);
          ctx.stroke();
        }

        const textY = y + rowHeight / 2 + 8;
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.font = 'bold 23px monospace, "Noto Sans Arabic", sans-serif';
        ctx.fillText(String(item.size), colCenters[0], textY);
        ctx.fillText(String(item.cut), colCenters[1], textY);
        ctx.fillText(String(item.qty), colCenters[2], textY);
        ctx.fillText(item.rowTotal.toLocaleString(), colCenters[3], textY);
        ctx.fillText(item.hundred.toFixed(2), colCenters[4], textY);
        y += rowHeight;
      });
    }

    // Section Footer Totals Row (includes Total Qty + Total Fotwari + Total Hundred!)
    ctx.fillStyle = footerBg;
    ctx.fillRect(xStart, y, colTotalW, 54);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(xStart, y, colTotalW, 54);

    // Subtle cell dividers in footer row for Qty, Fotwari, Hundred
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
    ctx.lineWidth = 1.5;
    for (let c = 1; c <= 3; c++) {
      ctx.beginPath();
      ctx.moveTo(xStart + colW * c, y);
      ctx.lineTo(xStart + colW * c, y + 54);
      ctx.stroke();
    }

    ctx.fillStyle = footerText;
    ctx.font = 'bold 22px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('کل ٹوٹل:', (colCenters[0] + colCenters[1]) / 2, y + 36);
    ctx.font = 'bold 22px monospace, "Noto Sans Arabic", sans-serif';
    ctx.fillText(sectionQty.toLocaleString(), colCenters[2], y + 36, colW - 8);
    ctx.fillText(totalFotwari.toLocaleString(), colCenters[3], y + 36, colW - 8);
    ctx.fillText(totalHundred.toFixed(2), colCenters[4], y + 36, colW - 8);
    y += 68;

    // Rate & Subtotal Box
    if (hasRates) {
      const boxH = getRateBoxHeight(fRate, fAmt, hRate, hAmt);
      ctx.fillStyle = rateBg;
      traceRoundedRect(ctx, xStart, y, colTotalW, boxH, 10);
      ctx.fill();
      ctx.strokeStyle = rateBorder;
      ctx.lineWidth = 2;
      traceRoundedRect(ctx, xStart, y, colTotalW, boxH, 10);
      ctx.stroke();

      let lineY = y + 36;
      const linked = isLinkedRatePair(fRate, hRate);
      const sub = computeSectionSubtotal(totalFotwari, totalHundred, fRate, hRate);
      const maxLabelW = colTotalW * 0.54;
      const maxValW = colTotalW * 0.4;

      ctx.fillStyle = footerText;
      ctx.font = 'bold 20px "Noto Sans Arabic", "Segoe UI", sans-serif';

      if (linked) {
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        ctx.fillText(
          `فٹواری (${fRate}) | سینکڑے (${hRate})`,
          xStart + colTotalW - 16,
          lineY,
          maxLabelW
        );
        ctx.textAlign = 'left';
        ctx.font = 'bold 20px monospace, "Noto Sans Arabic", sans-serif';
        ctx.fillText(
          `${sub.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
          xStart + 16,
          lineY,
          maxValW
        );
        lineY += 42;
      } else {
        if (fAmt > 0) {
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
          ctx.fillText(
            `فٹواری ریٹ ${rateLabelPrefix} (${fRate}):`,
            xStart + colTotalW - 16,
            lineY,
            maxLabelW
          );
          ctx.textAlign = 'left';
          ctx.fillText(
            `${fAmt.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
            xStart + 16,
            lineY,
            maxValW
          );
          lineY += 42;
        }
        if (hAmt > 0) {
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
          ctx.fillText(
            `سینکڑے ریٹ ${rateLabelPrefix} (${hRate}):`,
            xStart + colTotalW - 16,
            lineY,
            maxLabelW
          );
          ctx.textAlign = 'left';
          ctx.fillText(
            `${hAmt.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
            xStart + 16,
            lineY,
            maxValW
          );
          lineY += 42;
        }
      }

      ctx.direction = 'rtl';
      ctx.fillStyle = rateAccent;
      ctx.textAlign = 'right';
      ctx.font = 'bold 22px "Noto Sans Arabic", "Segoe UI", sans-serif';
      ctx.fillText(`${subtotalLabel}:`, xStart + colTotalW - 16, lineY, maxLabelW);
      ctx.textAlign = 'left';
      ctx.font = 'bold 23px monospace, "Noto Sans Arabic", sans-serif';
      ctx.fillText(
        `${sub.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
        xStart + 16,
        lineY,
        maxValW
      );
      y += boxH + 16;
    }

    return y;
  };

  if (activeItems.length === 0 && !showTable1 && !showTable2) {
    ctx.fillStyle = '#f8fafc';
    traceRoundedRect(ctx, 38, currentY, width - 76, 110, 12);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    traceRoundedRect(ctx, 38, currentY, width - 76, 110, 12);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 25px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText('کوئی آئٹم درج نہیں', width / 2, currentY + 64);
    currentY += 130;
  } else if (sideBySide) {
    const yRightEnd = drawTableColumn(
      614,
      548,
      currentY,
      'ٹیبل 1: سائز 18 تا 12 تک',
      '#064e3b',
      upperItems,
      upperQty,
      upperTotal,
      upperHundred,
      '#d1fae5',
      '#022c22',
      hasUpperRates,
      bill.fotwariRateUpper || 0,
      bill.fotwariAmountUpper || 0,
      bill.hundredRateUpper || 0,
      bill.hundredAmountUpper || 0,
      '#ecfdf5',
      '#059669',
      '#065f46',
      '18-12',
      'کل رقم (سائز 18 تا 12)'
    );
    const yLeftEnd = drawTableColumn(
      38,
      548,
      currentY,
      'ٹیبل 2: سائز 11 تا 5 تک',
      '#92400e',
      lowerItems,
      lowerQty,
      lowerTotal,
      lowerHundred,
      '#fef3c7',
      '#451a03',
      hasLowerRates,
      bill.fotwariRateLower || 0,
      bill.fotwariAmountLower || 0,
      bill.hundredRateLower || 0,
      bill.hundredAmountLower || 0,
      '#fffbeb',
      '#d97706',
      '#92400e',
      '11-5',
      'کل رقم (سائز 11 تا 5)'
    );
    currentY = Math.max(yRightEnd, yLeftEnd);
  } else {
    if (showTable1) {
      currentY = drawTableColumn(
        38,
        1124,
        currentY,
        'ٹیبل 1: سائز 18 تا 12 تک',
        '#064e3b',
        upperItems,
        upperQty,
        upperTotal,
        upperHundred,
        '#d1fae5',
        '#022c22',
        hasUpperRates,
        bill.fotwariRateUpper || 0,
        bill.fotwariAmountUpper || 0,
        bill.hundredRateUpper || 0,
        bill.hundredAmountUpper || 0,
        '#ecfdf5',
        '#059669',
        '#065f46',
        '18-12',
        'کل رقم (سائز 18 تا 12)'
      );
    }
    if (showTable2) {
      currentY = drawTableColumn(
        38,
        1124,
        currentY,
        'ٹیبل 2: سائز 11 تا 5 تک',
        '#92400e',
        lowerItems,
        lowerQty,
        lowerTotal,
        lowerHundred,
        '#fef3c7',
        '#451a03',
        hasLowerRates,
        bill.fotwariRateLower || 0,
        bill.fotwariAmountLower || 0,
        bill.hundredRateLower || 0,
        bill.hundredAmountLower || 0,
        '#fffbeb',
        '#d97706',
        '#92400e',
        '11-5',
        'کل رقم (سائز 11 تا 5)'
      );
    }
  }

  currentY += postTablePad;

  // 4. Grand Summary Showcase (3 Crisp Stat Cards + Emerald & Gold Grand Payable Bar)
  const cardGap = 18;
  const cardW = (width - 76 - cardGap * 2) / 3;
  const stats = [
    {
      label: 'مجموعی سینکڑے',
      value: bill.grandHundred.toFixed(2),
      bg: '#fffbeb',
      border: '#d97706',
      accent: '#92400e',
    },
    {
      label: 'مجموعی فٹواری',
      value: bill.grandTotal.toLocaleString(),
      bg: '#ecfdf5',
      border: '#059669',
      accent: '#065f46',
    },
    {
      label: 'مجموعی تعداد (نگ)',
      value: totalQty.toLocaleString(),
      bg: '#f1f5f9',
      border: '#475569',
      accent: '#0f172a',
    },
  ];

  stats.forEach((st, i) => {
    const sx = 38 + i * (cardW + cardGap);
    ctx.fillStyle = st.bg;
    traceRoundedRect(ctx, sx, currentY, cardW, 96, 12);
    ctx.fill();
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 2;
    traceRoundedRect(ctx, sx, currentY, cardW, 96, 12);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = st.accent;
    ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText(st.label, sx + cardW / 2, currentY + 34);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 31px monospace, "Noto Sans Arabic", sans-serif';
    ctx.fillText(st.value, sx + cardW / 2, currentY + 76);
  });

  currentY += 114;

  // Optional Legacy Single-Rate Summary Lines
  if (hasLegacyRates) {
    if (bill.fotwariAmount > 0) {
      ctx.fillStyle = '#f8fafc';
      traceRoundedRect(ctx, 38, currentY, width - 76, 42, 8);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      traceRoundedRect(ctx, 38, currentY, width - 76, 42, 8);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'right';
      ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
      ctx.fillText(`فٹواری ریٹ (${bill.fotwariRate}):`, width - 60, currentY + 29);
      ctx.textAlign = 'left';
      ctx.fillText(
        `${bill.fotwariAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
        60,
        currentY + 29
      );
      currentY += 50;
    }
    if (bill.hundredAmount > 0) {
      ctx.fillStyle = '#f8fafc';
      traceRoundedRect(ctx, 38, currentY, width - 76, 42, 8);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      traceRoundedRect(ctx, 38, currentY, width - 76, 42, 8);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'right';
      ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
      ctx.fillText(`سینکڑے ریٹ (${bill.hundredRate}):`, width - 60, currentY + 29);
      ctx.textAlign = 'left';
      ctx.fillText(
        `${bill.hundredAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
        60,
        currentY + 29
      );
      currentY += 50;
    }
  }

  // Prominent Emerald & Gold Grand Payable Total Banner
  if (totalBillAmount > 0) {
    const gtGrad = ctx.createLinearGradient(38, currentY, width - 38, currentY);
    gtGrad.addColorStop(0, '#022c22');
    gtGrad.addColorStop(0.5, '#064e3b');
    gtGrad.addColorStop(1, '#022c22');
    ctx.fillStyle = gtGrad;
    traceRoundedRect(ctx, 38, currentY, width - 76, 84, 14);
    ctx.fill();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    traceRoundedRect(ctx, 38, currentY, width - 76, 84, 14);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 28px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText('مجموعی کل بل رقم (قابلِ ادائیگی):', width - 64, currentY + 52);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px monospace, "Noto Sans Arabic", sans-serif';
    ctx.fillText(
      `${totalBillAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے`,
      64,
      currentY + 53
    );
    currentY += 98;
  }

  // 5. Lower Page Anchor: Signature / Stamp & Thank-You Note anchored cleanly at the bottom of the frame!
  const sigTopY = Math.max(currentY + 18, height - 200);
  const sigBoxH = 160;

  // Subtle decorative horizontal separator above signature block if there is breathing room
  if (sigTopY - currentY > 56) {
    const midY = currentY + (sigTopY - currentY) / 2;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(70, midY);
    ctx.lineTo(width - 70, midY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(width / 2 - 210, midY - 18, 420, 36);
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 19px "Noto Sans Arabic", "Segoe UI", sans-serif';
    ctx.fillText('مصدقہ کمپیوٹرائزڈ بل رسید  •  اعتماد اور معیار کی ضمانت', width / 2, midY + 7);
  }

  // Signature & Terms Card
  ctx.fillStyle = '#f8fafc';
  traceRoundedRect(ctx, 38, sigTopY, width - 76, sigBoxH, 12);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, 38, sigTopY, width - 76, sigBoxH, 12);
  ctx.stroke();

  // Right Box: Thank you & Business Terms
  ctx.textAlign = 'right';
  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 23px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText('ہمارے ہاں تشریف لانے اور کاروبار کرنے کا تہہ دل سے شکریہ!', width - 64, sigTopY + 44);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 19px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText('•  براہ کرم مال کی گنتی، سائز اور پیمائش موقع پر تسلی سے چیک فرما لیں۔', width - 64, sigTopY + 84);
  ctx.fillText('•  یہ کمپیوٹرائزڈ رسید تاریخ اور وقت کے ریکارڈ کے ساتھ جاری کی گئی ہے۔', width - 64, sigTopY + 118);

  // Left Box: Proprietor Stamp / Signature Area
  ctx.fillStyle = '#ffffff';
  traceRoundedRect(ctx, 58, sigTopY + 18, 310, 124, 10);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  traceRoundedRect(ctx, 58, sigTopY + 18, 310, 124, 10);
  ctx.stroke();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(86, sigTopY + 100);
  ctx.lineTo(340, sigTopY + 100);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 19px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText('دستخط و مہر پروپرائٹر', 213, sigTopY + 128);

  return {
    canvas,
    dataUrl: canvas.toDataURL('image/jpeg', 0.94),
    width,
    height,
  };
}

/**
 * Draws a sleek SINGLE-LINE clickable WhatsApp business promotion strip (1200 x 96 px)
 * for the bottom of the A4 PDF (with NO App Download button).
 */
function drawSingleLineWhatsAppFooterCanvas(): {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  pxWidth: number;
  pxHeight: number;
} {
  const pxWidth = 1200;
  const pxHeight = 96;
  const canvas = document.createElement('canvas');
  canvas.width = pxWidth;
  canvas.height = pxHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, dataUrl: '', pxWidth, pxHeight };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pxWidth, pxHeight);

  // Full single-line emerald banner
  const grad = ctx.createLinearGradient(0, 0, pxWidth, 0);
  grad.addColorStop(0, '#042f24');
  grad.addColorStop(0.5, '#064e3b');
  grad.addColorStop(1, '#022018');
  ctx.fillStyle = grad;
  traceRoundedRect(ctx, 4, 4, pxWidth - 8, pxHeight - 8, 18);
  ctx.fill();

  ctx.strokeStyle = '#ffd700';
  ctx.lineWidth = 3;
  traceRoundedRect(ctx, 4, 4, pxWidth - 8, pxHeight - 8, 18);
  ctx.stroke();

  // Far-Right small AH Logo Badge
  ctx.fillStyle = '#ffd700';
  traceRoundedRect(ctx, 1126, 20, 56, 56, 14);
  ctx.fill();
  ctx.fillStyle = '#022c22';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('AH', 1154, 57);

  // Left-side Clickable WhatsApp Pill Button
  ctx.fillStyle = '#25D366';
  traceRoundedRect(ctx, 20, 18, 250, 60, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, 20, 18, 250, 60, 14);
  ctx.stroke();

  ctx.fillStyle = '#022c22';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText('واٹس ایپ رابطہ ↗', 145, 56);

  // Single-Line Business Promotion Message (RTL aligned cleanly between badge and WhatsApp pill)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "Noto Sans Arabic", "Segoe UI", sans-serif';
  ctx.fillText(
    'ابوحماد گرافکس • اپنے کاروبار کو بڑھانے کیلئے ایسا جدید ایپ سسٹم بنوانے کے لیے رابطہ کریں',
    1110,
    56,
    820
  );

  return {
    canvas,
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    pxWidth,
    pxHeight,
  };
}

/**
 * Composes a true A4 HD JPG (1654 x 2339 px ~200 DPI) directly from source canvases
 * with crisp white margins and zero double-JPEG degradation.
 */
function buildHdA4JpgCanvas(
  bodyCanvas: HTMLCanvasElement,
  footerCanvas: HTMLCanvasElement,
  bodyW: number,
  bodyH: number,
  footerW: number,
  footerH: number
): HTMLCanvasElement {
  const pageW = 1654;
  const pageH = 2339;
  const marginX = 56;
  const marginY = 56;
  const usableW = pageW - marginX * 2;
  const gapPx = 26;

  const out = document.createElement('canvas');
  out.width = pageW;
  out.height = pageH;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pageW, pageH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const drawFooterW = usableW;
  const drawFooterH = (footerH * drawFooterW) / Math.max(1, footerW);
  const footerY = pageH - marginY - drawFooterH;
  const maxBodyH = footerY - marginY - gapPx;

  let drawBodyW = usableW;
  let drawBodyH = (bodyH * drawBodyW) / Math.max(1, bodyW);
  if (drawBodyH > maxBodyH) {
    drawBodyH = maxBodyH;
    drawBodyW = (bodyW * drawBodyH) / Math.max(1, bodyH);
  }
  const drawBodyX = (pageW - drawBodyW) / 2;

  ctx.drawImage(bodyCanvas, drawBodyX, marginY, drawBodyW, drawBodyH);

  const placedFooterY = Math.min(footerY, marginY + drawBodyH + gapPx);
  ctx.drawImage(footerCanvas, marginX, placedFooterY, drawFooterW, drawFooterH);

  return out;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.94): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            // Fallback via dataURL conversion for older Android WebViews
            try {
              const dataUrl = canvas.toDataURL('image/jpeg', quality);
              const base64 = dataUrl.split(',')[1] || '';
              const binary = atob(base64);
              const bytes = new Uint8Array(binary.length);
              for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
              resolve(new Blob([bytes], { type: 'image/jpeg' }));
            } catch (e) {
              reject(e);
            }
          }
        },
        'image/jpeg',
        quality
      );
    } catch (err) {
      reject(err);
    }
  });
}

function makeAsciiBillFilename(billNo: string, customerName: string, ext: 'jpg' | 'pdf'): string {
  const cleanNo = (billNo || '000000').replace(/[^A-Za-z0-9_-]+/g, '') || '000000';
  const asciiName = (customerName || '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  const base = asciiName ? `Bill_${cleanNo}_${asciiName}` : `Bill_${cleanNo}`;
  return ext === 'jpg' ? `${base}_A4.jpg` : `${base}.pdf`;
}

export const BillPrintModal: React.FC<Props> = ({ isOpen, onClose, bill, shopProfile }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [jpgSavedSuccess, setJpgSavedSuccess] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [statusToast, setStatusToast] = useState('');
  const [generatedPdfUrl, setGeneratedPdfUrl] = useState<string | null>(null);
  const [generatedPdfFilename, setGeneratedPdfFilename] = useState<string>('');
  const [generatedJpgUrl, setGeneratedJpgUrl] = useState<string | null>(null);
  const [generatedJpgDataUrl, setGeneratedJpgDataUrl] = useState<string>('');
  const [generatedJpgFilename, setGeneratedJpgFilename] = useState<string>('');

  const activePdfUrlRef = useRef<string | null>(null);
  const activeJpgUrlRef = useRef<string | null>(null);
  const activeJpgDataUrlRef = useRef<string>('');
  const pdfInstanceRef = useRef<jsPDF | null>(null);
  const pdfFileRef = useRef<File | null>(null);
  const jpgFileRef = useRef<File | null>(null);
  const buildKeyRef = useRef<string>('');

  const scheduleRevokeUrl = (urlToRevoke: string | null, delayMs = 15000) => {
    if (!urlToRevoke || !urlToRevoke.startsWith('blob:')) return;
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(urlToRevoke);
      } catch {
        // ignore
      }
    }, delayMs);
  };

  useEffect(() => {
    return () => {
      scheduleRevokeUrl(activePdfUrlRef.current, 5000);
      scheduleRevokeUrl(activeJpgUrlRef.current, 5000);
      activePdfUrlRef.current = null;
      activeJpgUrlRef.current = null;
      activeJpgDataUrlRef.current = '';
      pdfInstanceRef.current = null;
      pdfFileRef.current = null;
      jpgFileRef.current = null;
    };
  }, []);

  // Build both HD A4 JPG and A4 PDF assets immediately when modal opens so WhatsApp share stays synchronous!
  useEffect(() => {
    if (!isOpen || !bill) {
      if (activePdfUrlRef.current) scheduleRevokeUrl(activePdfUrlRef.current, 5000);
      if (activeJpgUrlRef.current) scheduleRevokeUrl(activeJpgUrlRef.current, 5000);
      activePdfUrlRef.current = null;
      activeJpgUrlRef.current = null;
      activeJpgDataUrlRef.current = '';
      pdfInstanceRef.current = null;
      pdfFileRef.current = null;
      jpgFileRef.current = null;
      buildKeyRef.current = '';
      setGeneratedPdfUrl(null);
      setGeneratedPdfFilename('');
      setGeneratedJpgUrl(null);
      setGeneratedJpgDataUrl('');
      setGeneratedJpgFilename('');
      setIsReady(false);
      setStatusToast('');
      return;
    }

    const activeProfile = bill.shopProfile || shopProfile;
    const key = `${bill.id}_${bill.billNo}_${activeProfile.shopName}_${bill.grandTotal}`;
    if (buildKeyRef.current === key && jpgFileRef.current && pdfFileRef.current) {
      return;
    }

    let cancelled = false;
    const prepareAssets = async () => {
      try {
        setIsGenerating(true);
        if (document.fonts) {
          try {
            await Promise.race([
              document.fonts.ready,
              new Promise<void>((resolve) => window.setTimeout(resolve, 700)),
            ]);
          } catch {
            // offline fallback fonts
          }
        }
        if (cancelled) return;

        const bodyInfo = drawA4ReceiptBodyToCanvas(bill, activeProfile);
        const footerInfo = drawSingleLineWhatsAppFooterCanvas();

        // 1. Build HD A4 JPG (1654 x 2339 px)
        const hdJpgCanvas = buildHdA4JpgCanvas(
          bodyInfo.canvas,
          footerInfo.canvas,
          bodyInfo.width,
          bodyInfo.height,
          footerInfo.pxWidth,
          footerInfo.pxHeight
        );
        const jpgBlob = await canvasToJpegBlob(hdJpgCanvas, 0.94);
        if (cancelled) return;

        const jpgFilename = makeAsciiBillFilename(bill.billNo, bill.customerName, 'jpg');
        const jpgFile = new File([jpgBlob], jpgFilename, { type: 'image/jpeg' });
        let jpgUrl = '';
        let jpgDataUrl = '';
        try {
          jpgDataUrl = hdJpgCanvas.toDataURL('image/jpeg', 0.94);
        } catch {
          jpgDataUrl = '';
        }
        try {
          jpgUrl = URL.createObjectURL(jpgBlob);
        } catch {
          jpgUrl = jpgDataUrl;
        }

        // 2. Build A4 PDF
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
          compress: true,
        });
        const pageW = 210;
        const pageH = 297;
        const marginX = 8;
        const marginY = 8;
        const usableW = pageW - marginX * 2;
        const fW = usableW;
        const mmPerFooterPx = fW / footerInfo.pxWidth;
        const fH = footerInfo.pxHeight * mmPerFooterPx;
        const fY = pageH - marginY - fH;
        const maxBodyH = fY - marginY - 3.5;

        let drawW = usableW;
        let drawH = (bodyInfo.height * drawW) / Math.max(1, bodyInfo.width);
        if (drawH > maxBodyH) {
          drawH = maxBodyH;
          drawW = (bodyInfo.width * drawH) / Math.max(1, bodyInfo.height);
        }
        const drawX = (pageW - drawW) / 2;

        if (bodyInfo.dataUrl) {
          pdf.addImage(bodyInfo.dataUrl, 'JPEG', drawX, marginY, drawW, drawH, undefined, 'FAST');
        }
        const placedFooterY = Math.min(fY, marginY + drawH + 3.5);
        if (footerInfo.dataUrl) {
          pdf.addImage(footerInfo.dataUrl, 'JPEG', marginX, placedFooterY, fW, fH, undefined, 'FAST');
          pdf.link(marginX, placedFooterY, fW, fH, { url: DESIGNER_WHATSAPP_URL });
        }

        const pdfFilename = makeAsciiBillFilename(bill.billNo, bill.customerName, 'pdf');
        const pdfBlob = pdf.output('blob');
        const pdfFile = new File([pdfBlob], pdfFilename, { type: 'application/pdf' });
        let pdfUrl = '';
        try {
          pdfUrl = URL.createObjectURL(pdfBlob);
        } catch {
          pdfUrl = pdf.output('datauristring');
        }

        if (cancelled) {
          scheduleRevokeUrl(jpgUrl, 1000);
          scheduleRevokeUrl(pdfUrl, 1000);
          return;
        }

        if (activeJpgUrlRef.current && activeJpgUrlRef.current !== jpgUrl) {
          scheduleRevokeUrl(activeJpgUrlRef.current, 15000);
        }
        if (activePdfUrlRef.current && activePdfUrlRef.current !== pdfUrl) {
          scheduleRevokeUrl(activePdfUrlRef.current, 15000);
        }

        activeJpgUrlRef.current = jpgUrl;
        activeJpgDataUrlRef.current = jpgDataUrl;
        activePdfUrlRef.current = pdfUrl;
        pdfInstanceRef.current = pdf;
        jpgFileRef.current = jpgFile;
        pdfFileRef.current = pdfFile;
        buildKeyRef.current = key;

        setGeneratedJpgUrl(jpgUrl);
        setGeneratedJpgDataUrl(jpgDataUrl);
        setGeneratedJpgFilename(jpgFilename);
        setGeneratedPdfUrl(pdfUrl);
        setGeneratedPdfFilename(pdfFilename);
        setIsReady(true);
      } catch (err) {
        console.error('Failed to pre-build bill files:', err);
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    };

    void prepareAssets();
    return () => {
      cancelled = true;
    };
  }, [isOpen, bill, shopProfile]);

  if (!isOpen || !bill) return null;

  const profile = bill.shopProfile || shopProfile;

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

  const upperComputedSubtotal = computeSectionSubtotal(
    upperTotal,
    upperHundred,
    bill.fotwariRateUpper || 0,
    bill.hundredRateUpper || 0
  );
  const lowerComputedSubtotal = computeSectionSubtotal(
    lowerTotal,
    lowerHundred,
    bill.fotwariRateLower || 0,
    bill.hundredRateLower || 0
  );

  const totalBillAmount =
    bill.totalBillAmount ??
    (hasSplitRates
      ? upperComputedSubtotal + lowerComputedSubtotal
      : computeSectionSubtotal(bill.grandTotal, bill.grandHundred, bill.fotwariRate, bill.hundredRate));

  const singleLineSubheader = [
    profile.ownerName ? `پروپرائٹر: ${profile.ownerName}` : '',
    profile.phone ? `رابطہ: ${profile.phone}` : '',
    profile.address ? `مقام: ${profile.address}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  const triggerFileDownload = (url: string, filename: string, dataUrlFallback?: string) => {
    const attemptClick = (targetUrl: string) => {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        try {
          document.body.removeChild(link);
        } catch {
          // ignore
        }
      }, 1000);
    };

    try {
      attemptClick(url);
    } catch {
      if (dataUrlFallback && dataUrlFallback !== url) {
        try {
          attemptClick(dataUrlFallback);
        } catch {
          // ignore
        }
      }
    }
  };

  const buildFreshFilesSync = (): {
    jpgFile: File;
    jpgUrl: string;
    jpgDataUrl: string;
    jpgFilename: string;
    pdfFile: File;
    pdfUrl: string;
    pdfFilename: string;
    pdfInstance: jsPDF;
  } => {
    const bodyInfo = drawA4ReceiptBodyToCanvas(bill, profile);
    const footerInfo = drawSingleLineWhatsAppFooterCanvas();

    const hdJpgCanvas = buildHdA4JpgCanvas(
      bodyInfo.canvas,
      footerInfo.canvas,
      bodyInfo.width,
      bodyInfo.height,
      footerInfo.pxWidth,
      footerInfo.pxHeight
    );
    const jpgDataUrl = hdJpgCanvas.toDataURL('image/jpeg', 0.94);
    const base64 = jpgDataUrl.split(',')[1] || '';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const jpgBlob = new Blob([bytes], { type: 'image/jpeg' });
    const jpgFilename = makeAsciiBillFilename(bill.billNo, bill.customerName, 'jpg');
    const jpgFile = new File([jpgBlob], jpgFilename, { type: 'image/jpeg' });
    let jpgUrl = jpgDataUrl;
    try {
      jpgUrl = URL.createObjectURL(jpgBlob);
    } catch {
      jpgUrl = jpgDataUrl;
    }

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const pageW = 210;
    const pageH = 297;
    const marginX = 8;
    const marginY = 8;
    const usableW = pageW - marginX * 2;
    const fW = usableW;
    const mmPerFooterPx = fW / footerInfo.pxWidth;
    const fH = footerInfo.pxHeight * mmPerFooterPx;
    const fY = pageH - marginY - fH;
    const maxBodyH = fY - marginY - 3.5;

    let drawW = usableW;
    let drawH = (bodyInfo.height * drawW) / Math.max(1, bodyInfo.width);
    if (drawH > maxBodyH) {
      drawH = maxBodyH;
      drawW = (bodyInfo.width * drawH) / Math.max(1, bodyInfo.height);
    }
    const drawX = (pageW - drawW) / 2;
    if (bodyInfo.dataUrl) {
      pdf.addImage(bodyInfo.dataUrl, 'JPEG', drawX, marginY, drawW, drawH, undefined, 'FAST');
    }
    const placedFooterY = Math.min(fY, marginY + drawH + 3.5);
    if (footerInfo.dataUrl) {
      pdf.addImage(footerInfo.dataUrl, 'JPEG', marginX, placedFooterY, fW, fH, undefined, 'FAST');
      pdf.link(marginX, placedFooterY, fW, fH, { url: DESIGNER_WHATSAPP_URL });
    }
    const pdfFilename = makeAsciiBillFilename(bill.billNo, bill.customerName, 'pdf');
    const pdfBlob = pdf.output('blob');
    const pdfFile = new File([pdfBlob], pdfFilename, { type: 'application/pdf' });
    let pdfUrl = '';
    try {
      pdfUrl = URL.createObjectURL(pdfBlob);
    } catch {
      pdfUrl = pdf.output('datauristring');
    }

    activeJpgUrlRef.current = jpgUrl;
    activeJpgDataUrlRef.current = jpgDataUrl;
    activePdfUrlRef.current = pdfUrl;
    pdfInstanceRef.current = pdf;
    jpgFileRef.current = jpgFile;
    pdfFileRef.current = pdfFile;
    setGeneratedJpgUrl(jpgUrl);
    setGeneratedJpgDataUrl(jpgDataUrl);
    setGeneratedJpgFilename(jpgFilename);
    setGeneratedPdfUrl(pdfUrl);
    setGeneratedPdfFilename(pdfFilename);
    setIsReady(true);

    return {
      jpgFile,
      jpgUrl,
      jpgDataUrl,
      jpgFilename,
      pdfFile,
      pdfUrl,
      pdfFilename,
      pdfInstance: pdf,
    };
  };

  const ensureReadyFilesSync = () => {
    if (
      jpgFileRef.current &&
      pdfFileRef.current &&
      activeJpgUrlRef.current &&
      activePdfUrlRef.current &&
      pdfInstanceRef.current
    ) {
      return {
        jpgFile: jpgFileRef.current,
        jpgUrl: activeJpgUrlRef.current,
        jpgDataUrl: activeJpgDataUrlRef.current || generatedJpgDataUrl,
        jpgFilename: generatedJpgFilename || jpgFileRef.current.name,
        pdfFile: pdfFileRef.current,
        pdfUrl: activePdfUrlRef.current,
        pdfFilename: generatedPdfFilename || pdfFileRef.current.name,
        pdfInstance: pdfInstanceRef.current,
      };
    }
    return buildFreshFilesSync();
  };

  // 1. Save HD A4 JPG Image (Native Android Gallery/MediaStore + Filesystem + Web Download)
  const handleSaveHdJpg = async () => {
    try {
      const files = ensureReadyFilesSync();
      if (isNativeAndroidApp()) {
        const nativeRes = await saveBillFileNative(files.jpgFile, files.jpgFilename, 'image/jpeg');
        if (nativeRes.saved) {
          setJpgSavedSuccess(true);
          setStatusToast(`✅ HD A4 تصویر محفوظ ہو گئی!\nمقام: ${nativeRes.path}`);
          window.setTimeout(() => setJpgSavedSuccess(false), 3500);
          window.setTimeout(() => setStatusToast(''), 6500);
          return;
        }
        // If saving to gallery somehow failed on a restricted device, open native share sheet directly
        const sharedRes = await shareBillFileNative(
          files.jpgFile,
          files.jpgFilename,
          `Bill #${bill.billNo} - ${profile.shopName}`
        );
        if (sharedRes.shared) {
          setJpgSavedSuccess(true);
          setStatusToast('✅ تصویر شیئر/محفوظ مینو میں کھول دی گئی!');
          window.setTimeout(() => setJpgSavedSuccess(false), 3500);
          window.setTimeout(() => setStatusToast(''), 5000);
          return;
        }
        setStatusToast(
          `تصویر محفوظ نہیں ہو سکی (${nativeRes.error || 'اسٹوریج ایرر'})۔ براہ کرم نیچے تصویر پر انگلی دبا کر Save کریں۔`
        );
        window.setTimeout(() => setStatusToast(''), 6500);
        return;
      }

      // Trigger download immediately in the same user gesture (blob URL, data URL fallback)
      triggerFileDownload(files.jpgUrl, files.jpgFilename, files.jpgDataUrl);
      setJpgSavedSuccess(true);
      setStatusToast(
        '✅ HD A4 تصویر (JPG) ڈاؤنلوڈ شروع ہو گئی! اگر خودکار محفوظ نہ ہو تو نیچے تصویر پر انگلی دبا کر Save Image کریں یا Chrome / نئے APK میں کھولیں۔'
      );
      window.setTimeout(() => setJpgSavedSuccess(false), 3500);
      window.setTimeout(() => setStatusToast(''), 6500);
    } catch (err) {
      console.error('Error saving HD JPG:', err);
      setStatusToast('JPG تصویر بنانے میں مسئلہ۔ براہ کرم دوبارہ کوشش کریں۔');
      window.setTimeout(() => setStatusToast(''), 3500);
    }
  };

  // 2. Save A4 PDF File (Native Android Downloads/MediaStore + Filesystem + jsPDF native .save())
  const handleSaveA4PDF = async () => {
    try {
      const files = ensureReadyFilesSync();
      if (isNativeAndroidApp()) {
        const nativeRes = await saveBillFileNative(
          files.pdfFile,
          files.pdfFilename,
          'application/pdf'
        );
        if (nativeRes.saved) {
          setDownloadSuccess(true);
          setStatusToast(`✅ A4 PDF بل محفوظ ہو گیا!\nمقام: ${nativeRes.path}`);
          window.setTimeout(() => setDownloadSuccess(false), 3500);
          window.setTimeout(() => setStatusToast(''), 6500);
          return;
        }
        const sharedRes = await shareBillFileNative(
          files.pdfFile,
          files.pdfFilename,
          `Bill #${bill.billNo} - ${profile.shopName}`
        );
        if (sharedRes.shared) {
          setDownloadSuccess(true);
          setStatusToast('✅ A4 PDF بل شیئر/محفوظ مینو میں کھول دیا گیا!');
          window.setTimeout(() => setDownloadSuccess(false), 3500);
          window.setTimeout(() => setStatusToast(''), 5000);
          return;
        }
        setStatusToast(
          `PDF محفوظ نہیں ہو سکا (${nativeRes.error || 'اسٹوریج ایرر'})۔ براہ کرم "PDF شیئر" بٹن آزمائیں۔`
        );
        window.setTimeout(() => setStatusToast(''), 6500);
        return;
      }

      // Primary web save path: jsPDF's built-in .save() (matches earlier reliable behavior)
      try {
        files.pdfInstance.save(files.pdfFilename);
      } catch {
        triggerFileDownload(files.pdfUrl, files.pdfFilename);
      }
      setDownloadSuccess(true);
      setStatusToast(
        '✅ A4 PDF بل ڈاؤنلوڈ شروع ہو گیا! اگر خودکار محفوظ نہ ہو تو "PDF شیئر" دبائیں یا نیچے HD A4 تصویر کو دبا کر Save کریں۔'
      );
      window.setTimeout(() => setDownloadSuccess(false), 3500);
      window.setTimeout(() => setStatusToast(''), 6500);
    } catch (err) {
      console.error('Error creating PDF:', err);
      setStatusToast('PDF بنانے میں خرابی۔ براہ کرم دوبارہ کوشش کریں۔');
      window.setTimeout(() => setStatusToast(''), 3500);
    }
  };

  // 3. Share REAL FILE (HD A4 JPG or A4 PDF) via Native Capacitor Share OR Synchronous Web Share!
  const handleShareFile = async (kind: 'jpg' | 'pdf') => {
    try {
      const files = ensureReadyFilesSync();
      const targetFile = kind === 'jpg' ? files.jpgFile : files.pdfFile;
      const targetUrl = kind === 'jpg' ? files.jpgUrl : files.pdfUrl;
      const targetFilename = kind === 'jpg' ? files.jpgFilename : files.pdfFilename;
      const label = kind === 'jpg' ? 'HD A4 تصویر (JPG)' : 'A4 PDF بل';
      const title = `Bill #${bill.billNo} - ${profile.shopName}`;

      // Native APK path (bypasses all WebView restrictions offline & online!)
      if (isNativeAndroidApp()) {
        const res = await shareBillFileNative(targetFile, targetFilename, title);
        if (res.canceled) {
          setStatusToast('');
          return;
        }
        if (res.shared) {
          setStatusToast(`✅ ${label} شیئر مینو میں بھیج دیا گیا!`);
          window.setTimeout(() => setStatusToast(''), 4000);
          return;
        }
        setStatusToast(
          `شیئر مینو نہیں کھل سکا (${res.error || 'خرابی'})۔ براہ کرم "${kind === 'jpg' ? 'JPG محفوظ' : 'PDF محفوظ'}" دبائیں۔`
        );
        window.setTimeout(() => setStatusToast(''), 5500);
        return;
      }

      // Call navigator.share IMMEDIATELY (no await before it!) so Android Chrome never drops file sharing!
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const supportsFiles =
          !navigator.canShare || navigator.canShare({ files: [targetFile] });
        if (supportsFiles) {
          try {
            await navigator.share({
              files: [targetFile],
              title,
            });
            setStatusToast(`✅ ${label} واٹس ایپ / فون میموری پر شیئر کر دیا گیا!`);
            window.setTimeout(() => setStatusToast(''), 4000);
            return;
          } catch (err: unknown) {
            if ((err as Error)?.name === 'AbortError') {
              setStatusToast('');
              return;
            }
            console.warn('File share rejected, trying fallback:', err);
          }
        }
      }

      // If PDF file share isn't supported on this device, automatically try HD A4 JPG file share!
      if (
        kind === 'pdf' &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [files.jpgFile] }))
      ) {
        try {
          await navigator.share({
            files: [files.jpgFile],
            title,
          });
          setStatusToast('✅ HD A4 تصویر (JPG) شیئر کر دی گئی!');
          window.setTimeout(() => setStatusToast(''), 4000);
          return;
        } catch (err: unknown) {
          if ((err as Error)?.name === 'AbortError') return;
        }
      }

      // Last-resort fallback: download the real file directly
      if (kind === 'pdf') {
        try {
          files.pdfInstance.save(files.pdfFilename);
        } catch {
          triggerFileDownload(targetUrl, targetFilename);
        }
      } else {
        triggerFileDownload(targetUrl, targetFilename, files.jpgDataUrl);
      }
      setStatusToast(
        `✅ ${label} تیار ہے! اگر ڈاؤنلوڈ یا شیئر خودکار نہ کھلے تو نیچے موجود HD A4 تصویر کو انگلی سے دبا کر Save Image / Share کریں۔`
      );
      window.setTimeout(() => setStatusToast(''), 6000);
    } catch (err) {
      console.error('Error sharing file:', err);
      setStatusToast('شیئر کرنے میں مسئلہ۔ براہ کرم نیچے موجود تصویر دبا کر محفوظ یا شیئر کریں۔');
      window.setTimeout(() => setStatusToast(''), 4500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto p-2 sm:p-4 bg-black/85 backdrop-blur-sm flex justify-center items-start"
      dir="rtl"
    >
      <div className="relative w-full max-w-[430px] my-2 sm:my-4 bg-white text-black rounded-3xl shadow-2xl p-3 sm:p-4 flex flex-col">
        {/* Top Control Bar: HD A4 JPG + WhatsApp JPG + PDF + Close */}
        <div className="space-y-1.5 pb-2.5 mb-2 border-b border-gray-200 shrink-0">
          <div className="grid grid-cols-2 gap-1.5">
            {/* 1. Save HD A4 JPG */}
            <button
              type="button"
              onClick={() => void handleSaveHdJpg()}
              disabled={isGenerating && !isReady}
              className="py-2.5 px-2.5 bg-gradient-to-l from-[#042f24] to-[#065f46] hover:brightness-110 active:scale-95 disabled:bg-gray-400 text-[#ffd700] font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
              title="HD A4 تصویر (JPG) محفوظ کریں"
            >
              {jpgSavedSuccess ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>JPG محفوظ!</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>JPG محفوظ</span>
                </>
              )}
            </button>

            {/* 2. Share HD A4 JPG directly to WhatsApp */}
            <button
              type="button"
              onClick={() => void handleShareFile('jpg')}
              disabled={isGenerating && !isReady}
              className="py-2.5 px-2.5 bg-[#16a34a] hover:bg-[#15803d] active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
              title="واٹس ایپ پر HD A4 تصویر شیئر کریں"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>واٹس ایپ JPG</span>
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5 items-center">
            {/* 3. Save A4 PDF */}
            <button
              type="button"
              onClick={() => void handleSaveA4PDF()}
              disabled={isGenerating && !isReady}
              className="col-span-2 py-2 px-2 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              title="A4 سائز PDF بل محفوظ کریں"
            >
              {downloadSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>PDF محفوظ!</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>PDF محفوظ</span>
                </>
              )}
            </button>

            {/* 4. Share A4 PDF */}
            <button
              type="button"
              onClick={() => void handleShareFile('pdf')}
              disabled={isGenerating && !isReady}
              className="col-span-2 py-2 px-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              title="A4 PDF فائل واٹس ایپ پر شیئر کریں"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>PDF شیئر</span>
            </button>

            {/* 5. Close */}
            <button
              type="button"
              onClick={onClose}
              title="بند کریں"
              className="col-span-1 py-2 px-1 bg-gray-200 hover:bg-gray-300 active:scale-95 text-gray-800 font-black text-xs rounded-xl shadow flex items-center justify-center gap-0.5 cursor-pointer touch-manipulation shrink-0"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>بند</span>
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusToast && (
          <div className="mb-2 p-2.5 rounded-xl bg-emerald-950 border border-emerald-400 text-emerald-200 text-[11px] text-center font-bold leading-relaxed animate-in fade-in">
            {statusToast}
          </div>
        )}

        {/* Loading indicator while pre-building offline A4 assets */}
        {isGenerating && !isReady && (
          <div className="mb-2 p-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs text-center font-bold">
            HD A4 بل تصویر اور PDF تیار ہو رہا ہے...
          </div>
        )}

        {/* Guaranteed Offline HD A4 JPG Preview & Download Card */}
        {isReady && (generatedJpgDataUrl || generatedJpgUrl) && (
          <div className="mb-3 p-2.5 bg-emerald-50 border-2 border-emerald-500 rounded-2xl text-center space-y-2 shadow-sm">
            <div className="flex items-center justify-center gap-1.5 text-emerald-950 font-black text-xs">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>HD A4 بل تیار ہے</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void handleSaveHdJpg()}
                className="py-2 px-2 bg-[#064e3b] hover:bg-[#042f24] active:scale-95 text-[#ffd700] font-black text-[11.5px] rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>A4 JPG ڈاؤنلوڈ</span>
              </button>

              {generatedPdfUrl && (
                <button
                  type="button"
                  onClick={() => void handleSaveA4PDF()}
                  className="py-2 px-2 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 text-white font-black text-[11.5px] rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>A4 PDF ڈاؤنلوڈ</span>
                </button>
              )}
            </div>

            {/* Direct HD A4 image so long-press Save Image / Share works in EVERY Android WebView offline */}
            <div className="overflow-hidden rounded-xl border border-emerald-300 bg-white shadow-inner">
              <img
                src={generatedJpgDataUrl || generatedJpgUrl || ''}
                alt={`Bill #${bill.billNo} HD A4`}
                className="w-full h-auto block select-auto"
              />
            </div>

            <p className="text-[10px] text-emerald-950 font-bold leading-snug">
              اگر بٹن سے ڈاؤنلوڈ نہ ہو تو اوپر کی <strong>HD A4 تصویر کو انگلی سے دبا کر رکھیں (Save Image / Share)</strong> — یہ طریقہ ہر موبائل میں آن لائن اور آف لائن 100% چلتا ہے۔
            </p>
          </div>
        )}

        {/* Preview Container */}
        <div className="border-2 border-black rounded-2xl p-2.5 sm:p-3 bg-white w-full max-w-[395px] mx-auto shadow-sm space-y-2">
          {/* Captured Receipt Body for A4 PDF */}
          <div
            style={{ backgroundColor: '#ffffff', color: '#000000' }}
            className="space-y-2 font-sans w-full p-1"
          >
            {/* Shop Header */}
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
                <span>
                  بل نمبر:{' '}
                  <strong
                    style={{ backgroundColor: '#000000', color: '#ffffff' }}
                    className="font-mono text-xs px-2 py-0.5 rounded"
                  >
                    #{bill.billNo}
                  </strong>
                </span>
                <span
                  style={{ backgroundColor: '#064e3b', color: '#ffffff' }}
                  className="px-2 py-0.5 rounded text-[10.5px] font-bold"
                >
                  {bill.chakName}
                </span>
              </div>
              <div className="flex justify-between">
                <span>
                  کسٹمر کا نام: <strong>{bill.customerName || 'عام گاہک'}</strong>
                </span>
                <span>
                  موبائل:{' '}
                  <strong className="font-mono" dir="ltr">
                    {bill.customerPhone || '---'}
                  </strong>
                </span>
              </div>
              <div
                style={{ borderColor: '#d1d5db', color: '#4b5563' }}
                className="flex justify-between text-[10px] pt-0.5 border-t"
              >
                <span>تاریخ: {bill.date}</span>
                <span dir="ltr">وقت: {bill.time}</span>
              </div>
            </div>

            {/* Split Sizing Tables */}
            {activeItems.length === 0 ? (
              <div
                style={{ borderColor: '#d1d5db', color: '#6b7280', backgroundColor: '#f9fafb' }}
                className="border-2 rounded-lg py-3 text-center text-xs font-bold"
              >
                کوئی آئٹم درج نہیں
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* TABLE 1: Sizes 18 down to 12 */}
                {(upperItems.length > 0 ||
                  (bill.fotwariAmountUpper || 0) > 0 ||
                  (bill.hundredAmountUpper || 0) > 0) && (
                  <div className="space-y-1.5">
                    <div style={{ borderColor: '#000000' }} className="border-2 overflow-hidden rounded-lg">
                      <div
                        style={{ backgroundColor: '#064e3b', color: '#ffffff' }}
                        className="text-center py-0.5 text-[10.5px] font-black"
                      >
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
                          <tr
                            style={{ backgroundColor: '#d1fae5', borderColor: '#047857', color: '#022c22' }}
                            className="border-t-2 font-black text-[10.5px]"
                          >
                            <td colSpan={3} className="py-1 px-2 text-right">
                              ٹوٹل (18 تا 12):
                            </td>
                            <td className="py-1 px-1 font-mono">{upperTotal.toLocaleString()}</td>
                            <td className="py-1 px-1 font-mono">{upperHundred.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {((bill.fotwariAmountUpper || 0) > 0 || (bill.hundredAmountUpper || 0) > 0) && (
                      <div
                        style={{ backgroundColor: '#ecfdf5', borderColor: '#059669', color: '#022c22' }}
                        className="border rounded-lg p-1.5 space-y-0.5 text-[10.5px]"
                      >
                        {isLinkedRatePair(bill.fotwariRateUpper || 0, bill.hundredRateUpper || 0) ? (
                          <div className="flex justify-between font-bold">
                            <span>
                              فٹواری ریٹ ({bill.fotwariRateUpper || 0}) | سینکڑے ({bill.hundredRateUpper || 0}):
                            </span>
                            <span className="font-mono">
                              {upperComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                            </span>
                          </div>
                        ) : (
                          <>
                            {(bill.fotwariAmountUpper || 0) > 0 && (
                              <div className="flex justify-between font-bold">
                                <span>فٹواری ریٹ 18-12 ({bill.fotwariRateUpper || 0}):</span>
                                <span className="font-mono">
                                  {(bill.fotwariAmountUpper || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                                  روپے
                                </span>
                              </div>
                            )}
                            {(bill.hundredAmountUpper || 0) > 0 && (
                              <div className="flex justify-between font-bold">
                                <span>سینکڑے ریٹ 18-12 ({bill.hundredRateUpper || 0}):</span>
                                <span className="font-mono">
                                  {(bill.hundredAmountUpper || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                                  روپے
                                </span>
                              </div>
                            )}
                          </>
                        )}
                        <div
                          style={{ borderColor: '#34d399', color: '#065f46' }}
                          className="flex justify-between font-black text-[11px] pt-0.5 border-t"
                        >
                          <span>کل رقم (سائز 18 تا 12):</span>
                          <span className="font-mono">
                            {upperComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TABLE 2: Sizes 11 down to 5 */}
                {(lowerItems.length > 0 ||
                  (bill.fotwariAmountLower || 0) > 0 ||
                  (bill.hundredAmountLower || 0) > 0) && (
                  <div className="space-y-1.5">
                    <div style={{ borderColor: '#000000' }} className="border-2 overflow-hidden rounded-lg">
                      <div
                        style={{ backgroundColor: '#92400e', color: '#ffffff' }}
                        className="text-center py-0.5 text-[10.5px] font-black"
                      >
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
                          <tr
                            style={{ backgroundColor: '#fef3c7', borderColor: '#b45309', color: '#451a03' }}
                            className="border-t-2 font-black text-[10.5px]"
                          >
                            <td colSpan={3} className="py-1 px-2 text-right">
                              ٹوٹل (11 تا 5):
                            </td>
                            <td className="py-1 px-1 font-mono">{lowerTotal.toLocaleString()}</td>
                            <td className="py-1 px-1 font-mono">{lowerHundred.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {((bill.fotwariAmountLower || 0) > 0 || (bill.hundredAmountLower || 0) > 0) && (
                      <div
                        style={{ backgroundColor: '#fffbeb', borderColor: '#d97706', color: '#451a03' }}
                        className="border rounded-lg p-1.5 space-y-0.5 text-[10.5px]"
                      >
                        {isLinkedRatePair(bill.fotwariRateLower || 0, bill.hundredRateLower || 0) ? (
                          <div className="flex justify-between font-bold">
                            <span>
                              فٹواری ریٹ ({bill.fotwariRateLower || 0}) | سینکڑے ({bill.hundredRateLower || 0}):
                            </span>
                            <span className="font-mono">
                              {lowerComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                            </span>
                          </div>
                        ) : (
                          <>
                            {(bill.fotwariAmountLower || 0) > 0 && (
                              <div className="flex justify-between font-bold">
                                <span>فٹواری ریٹ 11-5 ({bill.fotwariRateLower || 0}):</span>
                                <span className="font-mono">
                                  {(bill.fotwariAmountLower || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                                  روپے
                                </span>
                              </div>
                            )}
                            {(bill.hundredAmountLower || 0) > 0 && (
                              <div className="flex justify-between font-bold">
                                <span>سینکڑے ریٹ 11-5 ({bill.hundredRateLower || 0}):</span>
                                <span className="font-mono">
                                  {(bill.hundredAmountLower || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                                  روپے
                                </span>
                              </div>
                            )}
                          </>
                        )}
                        <div
                          style={{ borderColor: '#fbbf24', color: '#92400e' }}
                          className="flex justify-between font-black text-[11px] pt-0.5 border-t"
                        >
                          <span>کل رقم (سائز 11 تا 5):</span>
                          <span className="font-mono">
                            {lowerComputedSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Combined Grand Total Summary Box */}
            <div
              style={{ backgroundColor: '#f3f4f6', borderColor: '#000000', color: '#000000' }}
              className="border-2 p-2 rounded-lg space-y-1 text-[11px]"
            >
              <div className="flex justify-between font-black">
                <span>
                  مجموعی فٹواری: <span className="font-mono">{bill.grandTotal.toLocaleString()}</span>
                </span>
                <span>
                  مجموعی سینکڑے: <span className="font-mono">{bill.grandHundred.toFixed(2)}</span>
                </span>
              </div>

              {!hasSplitRates && (bill.fotwariAmount > 0 || bill.hundredAmount > 0) && (
                <>
                  {bill.fotwariAmount > 0 && (
                    <div className="flex justify-between font-bold">
                      <span>فٹواری ریٹ ({bill.fotwariRate}):</span>
                      <span className="font-mono">
                        {bill.fotwariAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                      </span>
                    </div>
                  )}
                  {bill.hundredAmount > 0 && (
                    <div className="flex justify-between font-bold">
                      <span>سینکڑے ریٹ ({bill.hundredRate}):</span>
                      <span className="font-mono">
                        {bill.hundredAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                      </span>
                    </div>
                  )}
                </>
              )}

              {totalBillAmount > 0 && (
                <div
                  style={{ borderColor: '#9ca3af', color: '#022c22' }}
                  className="flex justify-between font-black text-xs pt-1 border-t"
                >
                  <span>مجموعی کل بل رقم:</span>
                  <span className="font-mono text-sm">
                    {totalBillAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Single-Line Clickable WhatsApp Business Inquiry Banner */}
          <a
            href={DESIGNER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-[#042f24] via-[#064e3b] to-[#022018] border-2 border-[#ffd700] px-2.5 py-2 text-white hover:brightness-110 transition"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#ffd700] text-[#022c22] font-black text-[10px] flex items-center justify-center shrink-0">
                AH
              </span>
              <span className="text-[10px] sm:text-[10.5px] font-bold text-white leading-tight truncate">
                ابوحماد گرافکس • کاروباری ایپ بنوانے کیلئے رابطہ کریں
              </span>
            </div>
            <span className="px-2 py-1 rounded-xl bg-[#25D366] text-[#022c22] font-black text-[10px] inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <MessageCircle className="w-3 h-3 fill-current" />
              <span>واٹس ایپ ↗</span>
            </span>
          </a>
        </div>

        {/* Bottom Close */}
        <div className="mt-2.5 text-center">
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
