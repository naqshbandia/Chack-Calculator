import React, { useEffect, useRef, useState } from 'react';
import { X, Share2, FileText, Check, Download, MessageCircle } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { SavedBill, ShopProfile } from '../types';
import {
  formatWhatsAppPhone,
  openExternalUrl,
  computeSectionSubtotal,
  isLinkedRatePair,
} from '../utils/calculator';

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
): { dataUrl: string; width: number; height: number } {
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
  if (!ctx) return { dataUrl: '', width, height };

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
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width,
    height,
  };
}

/**
 * Draws a sleek SINGLE-LINE clickable WhatsApp business promotion strip (1200 x 96 px)
 * for the bottom of the A4 PDF (with NO App Download button).
 */
function drawSingleLineWhatsAppFooterCanvas(): {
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
    return { dataUrl: '', pxWidth, pxHeight };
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
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    pxWidth,
    pxHeight,
  };
}

export const BillPrintModal: React.FC<Props> = ({ isOpen, onClose, bill, shopProfile }) => {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [statusToast, setStatusToast] = useState('');
  const [generatedPdfUrl, setGeneratedPdfUrl] = useState<string | null>(null);
  const [generatedPdfFilename, setGeneratedPdfFilename] = useState<string>('');
  const activeUrlRef = useRef<string | null>(null);
  const pdfBlobRef = useRef<Blob | null>(null);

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
      scheduleRevokeUrl(activeUrlRef.current, 5000);
      activeUrlRef.current = null;
      pdfBlobRef.current = null;
    };
  }, []);

  // Reset cached PDF whenever modal closes or bill changes
  useEffect(() => {
    if (!isOpen && activeUrlRef.current) {
      scheduleRevokeUrl(activeUrlRef.current, 5000);
      activeUrlRef.current = null;
      pdfBlobRef.current = null;
      setGeneratedPdfUrl(null);
      setGeneratedPdfFilename('');
      setStatusToast('');
    }
  }, [isOpen]);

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

  const generateA4PdfBlob = async (): Promise<{ blob: Blob; filename: string; url: string }> => {
    if (document.fonts) {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      } catch {
        // ignore
      }
    }

    const bodyCanvas = drawA4ReceiptBodyToCanvas(bill, profile);
    const footerInfo = drawSingleLineWhatsAppFooterCanvas();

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
    const usableW = pageW - marginX * 2; // 194mm full A4 width

    // Single-line clickable WhatsApp footer banner (~15.5mm tall across full 194mm A4 width)
    const footerW = usableW;
    const mmPerFooterPx = footerW / footerInfo.pxWidth;
    const footerH = footerInfo.pxHeight * mmPerFooterPx;
    const footerY = pageH - marginY - footerH;

    // Max space available above footer with clean 3.5mm gap
    const maxBodyH = footerY - marginY - 3.5;

    // Fill full A4 page edge-to-edge cleanly
    let drawW = usableW;
    let drawH = (bodyCanvas.height * drawW) / Math.max(1, bodyCanvas.width);
    if (drawH > maxBodyH) {
      drawH = maxBodyH;
      drawW = (bodyCanvas.width * drawH) / Math.max(1, bodyCanvas.height);
    }
    const drawX = (pageW - drawW) / 2;

    if (bodyCanvas.dataUrl) {
      pdf.addImage(bodyCanvas.dataUrl, 'JPEG', drawX, marginY, drawW, drawH, undefined, 'FAST');
    }

    // Anchor single-line clickable WhatsApp banner neatly at bottom of A4
    const placedFooterY = Math.min(footerY, marginY + drawH + 3.5);
    if (footerInfo.dataUrl) {
      pdf.addImage(footerInfo.dataUrl, 'JPEG', marginX, placedFooterY, footerW, footerH, undefined, 'FAST');
      // Entire single-line footer bar is clickable inside the PDF -> opens WhatsApp directly!
      pdf.link(marginX, placedFooterY, footerW, footerH, { url: DESIGNER_WHATSAPP_URL });
    }

    const safeCustomer = (bill.customerName || 'Customer').replace(/[^\w\u0600-\u06FF]+/g, '_');
    const filename = `Bill_${bill.billNo}_${safeCustomer}.pdf`;
    const blob = pdf.output('blob');

    let url = '';
    try {
      url = URL.createObjectURL(blob);
    } catch {
      url = pdf.output('datauristring');
    }

    const prevUrl = activeUrlRef.current;
    activeUrlRef.current = url;
    pdfBlobRef.current = blob;
    if (prevUrl && prevUrl !== url) {
      scheduleRevokeUrl(prevUrl, 15000);
    }

    setGeneratedPdfUrl(url);
    setGeneratedPdfFilename(filename);

    return { blob, filename, url };
  };

  const triggerPdfDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {
        // ignore
      }
    }, 5000);
  };

  // 1. Auto-Generate & Download A4 PDF (works 100% offline with fallback save/share)
  const handleSaveA4PDF = async () => {
    try {
      setIsGeneratingPdf(true);
      setStatusToast('A4 سائز PDF بل تیار ہو رہا ہے...');

      const { url, filename } = await generateA4PdfBlob();
      triggerPdfDownload(url, filename);

      setIsGeneratingPdf(false);
      setDownloadSuccess(true);
      setStatusToast(
        '✅ A4 PDF بل تیار اور ڈاؤن لوڈ ہو گیا! اگر فون میں خودکار سیو نہ ہو تو نیچے "فون میموری / شیئر" بٹن دبائیں۔'
      );
      window.setTimeout(() => setDownloadSuccess(false), 3500);
      window.setTimeout(() => setStatusToast(''), 6500);
    } catch (err) {
      console.error('Error creating PDF:', err);
      setIsGeneratingPdf(false);
      setStatusToast('PDF بنانے میں خرابی۔ براہ کرم دوبارہ کوشش کریں۔');
      window.setTimeout(() => setStatusToast(''), 3500);
    }
  };

  // 2. Share A4 PDF File Directly to WhatsApp
  const handleShareWhatsAppPDF = async () => {
    try {
      setIsGeneratingPdf(true);
      setStatusToast('واٹس ایپ کیلیے A4 PDF بل تیار ہو رہا ہے...');

      const { blob, filename, url } = await generateA4PdfBlob();
      const pdfFile = new File([blob], filename, { type: 'application/pdf' });

      const shareText =
        `*${profile.shopName}*\n` +
        `بل رسید نمبر: #${bill.billNo}\n` +
        `گاہک: ${bill.customerName || 'محترم گاہک'}\n` +
        `چک: ${bill.chakName}\n` +
        `کل فٹواری: ${bill.grandTotal.toLocaleString()} | سینکڑے: ${bill.grandHundred.toFixed(2)}\n` +
        (totalBillAmount > 0 ? `مجموعی رقم: ${totalBillAmount.toLocaleString()} روپے` : '');

      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            files: [pdfFile],
            title: `بل رسید #${bill.billNo} - ${profile.shopName}`,
            text: shareText,
          });
          setIsGeneratingPdf(false);
          setStatusToast('✅ A4 PDF بل واٹس ایپ پر شیئر کر دیا گیا!');
          window.setTimeout(() => setStatusToast(''), 4000);
          return;
        } catch (err: unknown) {
          if ((err as Error)?.name === 'AbortError') {
            setIsGeneratingPdf(false);
            setStatusToast('');
            return;
          }
        }
      }

      // Desktop / fallback: Download PDF and open customer WhatsApp chat
      triggerPdfDownload(url, filename);
      const phoneClean = formatWhatsAppPhone(bill.customerPhone);
      const encodedText = encodeURIComponent(
        `${shareText}\n\n(A4 PDF بل فائل ڈاؤنلوڈ ہو چکی ہے)`
      );
      const waUrl = phoneClean
        ? `https://api.whatsapp.com/send?phone=${phoneClean}&text=${encodedText}`
        : `https://api.whatsapp.com/send?text=${encodedText}`;

      openExternalUrl(waUrl);
      setIsGeneratingPdf(false);
      setStatusToast('✅ A4 PDF بل محفوظ ہو گیا اور واٹس ایپ کھل گیا!');
      window.setTimeout(() => setStatusToast(''), 4500);
    } catch (err) {
      console.error('Error sharing PDF:', err);
      setIsGeneratingPdf(false);
      setStatusToast('PDF شیئر میں مسئلہ۔ براہ کرم دوبارہ کوشش کریں۔');
      window.setTimeout(() => setStatusToast(''), 3500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto p-2 sm:p-4 bg-black/85 backdrop-blur-sm flex justify-center items-start"
      dir="rtl"
    >
      <div className="relative w-full max-w-[430px] my-2 sm:my-4 bg-white text-black rounded-3xl shadow-2xl p-3 sm:p-4 flex flex-col">
        {/* Top Control Bar: Save A4 PDF + Share PDF WhatsApp + Close */}
        <div className="grid grid-cols-5 gap-1.5 pb-2.5 mb-2 border-b border-gray-200 shrink-0 items-center">
          {/* 1. Auto Save A4 PDF */}
          <button
            type="button"
            onClick={handleSaveA4PDF}
            disabled={isGeneratingPdf}
            className="col-span-2 py-2.5 px-2 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation truncate"
            title="A4 سائز PDF بل خودکار محفوظ کریں"
          >
            {downloadSuccess ? (
              <>
                <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>PDF محفوظ!</span>
              </>
            ) : (
              <>
                <FileText className="w-4 h-4 shrink-0" />
                <span>PDF محفوظ (A4)</span>
              </>
            )}
          </button>

          {/* 2. Share A4 PDF to WhatsApp */}
          <button
            type="button"
            onClick={handleShareWhatsAppPDF}
            disabled={isGeneratingPdf}
            className="col-span-2 py-2.5 px-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:bg-gray-400 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation truncate"
            title="واٹس ایپ پر A4 PDF بل بھیجیں"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>واٹس ایپ PDF</span>
          </button>

          {/* 3. Close */}
          <button
            type="button"
            onClick={onClose}
            title="بند کریں"
            className="col-span-1 py-2.5 px-1 bg-gray-200 hover:bg-gray-300 active:scale-95 text-gray-800 font-black text-xs rounded-xl shadow flex items-center justify-center gap-1 cursor-pointer touch-manipulation shrink-0"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>بند</span>
          </button>
        </div>

        {/* Status Toast */}
        {statusToast && (
          <div className="mb-2 p-2.5 rounded-xl bg-emerald-950 border border-emerald-400 text-emerald-300 text-xs text-center font-bold animate-in fade-in">
            {statusToast}
          </div>
        )}

        {/* Ready A4 PDF Download & Share Card */}
        {generatedPdfUrl && (
          <div className="mb-3 p-3 bg-purple-50 border-2 border-purple-500 rounded-2xl text-center space-y-2 shadow-md animate-in fade-in">
            <div className="flex items-center justify-center gap-1.5 text-purple-950 font-black text-xs">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>A4 سائز PDF بل تیار ہے ({generatedPdfFilename})</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={generatedPdfUrl}
                download={generatedPdfFilename || `Bill_${bill.billNo}.pdf`}
                className="py-2 px-2 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>A4 PDF ڈاؤنلوڈ</span>
              </a>

              <button
                type="button"
                onClick={handleShareWhatsAppPDF}
                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>فون میموری / شیئر</span>
              </button>
            </div>

            <p className="text-[10px] text-purple-900 font-semibold leading-snug">
              آف لائن میں بھی <strong>A4 PDF ڈاؤنلوڈ</strong> یا <strong>فون میموری / شیئر</strong> سے براہِ راست اپنے فون کے Files / Downloads میں محفوظ کریں۔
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
