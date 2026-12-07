import type { Worker } from 'tesseract.js';
import type { Category } from '../types';

export interface PaymentDraft {
  text: string;
  amountPaise: number | null;
  title: string | null;
  date: string | null;
  category: Category;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function parseRupeeToken(raw: string): number | null {
  const normalized = raw.replace(/,/g, '').trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, dec = ''] = normalized.split('.');
  const paise = Number(whole) * 100 + Number(dec.padEnd(2, '0'));
  return paise > 0 && paise <= 1_000_000_000 ? paise : null;
}

function validIsoDate(year: number, month: number, day: number, today?: string): string | null {
  if (year < 2000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const check = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(check.getTime()) || check.toISOString().slice(0, 10) !== iso) return null;
  if (today && iso > today) return null;
  return iso;
}

function extractDate(text: string, today?: string): string | null {
  // 1) DD-MM-YYYY or DD/MM/YY or DD-MMM-YY(YY)
  const dmyNum = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (dmyNum) {
    const day = Number(dmyNum[1]);
    const month = Number(dmyNum[2]);
    const rawYear = Number(dmyNum[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const iso = validIsoDate(year, month, day, today);
    if (iso) return iso;
  }
  // 2) 6 Dec 2026 / 06-Dec-26 / 6 Dec
  const dMon = text.match(
    /\b(\d{1,2})[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*[\s,-]*(\d{2,4})?\b/i,
  );
  if (dMon) {
    const day = Number(dMon[1]);
    const month = MONTHS[dMon[2].toLowerCase().slice(0, 3)];
    const fallbackYear = today ? Number(today.slice(0, 4)) : new Date().getUTCFullYear();
    const rawYear = dMon[3] ? Number(dMon[3]) : fallbackYear;
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const iso = validIsoDate(year, month, day, today);
    if (iso) return iso;
  }
  // 3) Dec 6, 2026
  const monD = text.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:,\s*(\d{4}))?\b/i,
  );
  if (monD) {
    const month = MONTHS[monD[1].toLowerCase().slice(0, 3)];
    const day = Number(monD[2]);
    const fallbackYear = today ? Number(today.slice(0, 4)) : new Date().getUTCFullYear();
    const year = monD[3] ? Number(monD[3]) : fallbackYear;
    const iso = validIsoDate(year, month, day, today);
    if (iso) return iso;
  }
  return null;
}

function cleanMerchant(raw: string): string | null {
  const trimmed = raw
    .replace(/\b(?:via|using|through|on|ref|utr|upi|txn|transaction|a\/c|acct|account)\b.*$/i, '')
    .replace(/[()[\]|*•]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-:.\s]+|[-:.\s]+$/g, '')
    .trim();
  if (!trimmed || trimmed.length < 2) return null;
  if (/^\d+$/.test(trimmed)) return null;
  // Convert UPI handle like thirdwave.coffee@okicici -> Thirdwave Coffee
  if (trimmed.includes('@')) {
    const handle = trimmed.split('@')[0].replace(/[._-]+/g, ' ').replace(/\d{4,}$/, '').trim();
    if (handle.length < 2) return null;
    return handle
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ')
      .slice(0, 80);
  }
  return trimmed.slice(0, 80);
}

function extractMerchant(text: string): string | null {
  const patterns = [
    /\b(?:paid|sent|transferred)\s+(?:(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?to\s+(?:vpa\s+)?([^\n,;]{2,64})/i,
    /\bto\s+vpa\s+([^\s,;()]{3,64})/i,
    /\bspent\b[^\n]{0,40}?\bat\s+([^\n,;]{2,64})/i,
    /\bmerchant\s*[:\-]\s*([^\n,;]{2,64})/i,
    /\bpayee\s*[:\-]\s*([^\n,;]{2,64})/i,
    /\bto\s+([A-Za-z][A-Za-z0-9 &'.@-]{1,50}?)(?:\s+(?:on|via|for|ref|upi|\()|$|\n)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const cleaned = cleanMerchant(match[1]);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

function extractAmount(text: string): number | null {
  // Strip balance clauses so available account balances are never mistaken for the transaction amount.
  const withoutBalance = text.replace(
    /\b(?:avl\.?\s*bal(?:ance)?|available\s+bal(?:ance)?|bal(?:ance)?|closing\s+bal(?:ance)?)\s*(?:is|:|-)?\s*(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d{1,2})?/gi,
    ' ',
  );
  // Prefer explicit currency-tagged amounts first.
  const currencyMatches = Array.from(
    withoutBalance.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi),
  );
  if (currencyMatches.length === 1) {
    return parseRupeeToken(currencyMatches[0][1]);
  }
  if (currencyMatches.length > 1) {
    // Prefer an amount immediately near debit/paid/total keywords.
    const prioritized = withoutBalance.match(
      /\b(?:debited(?:\s+by)?|paid|sent|spent|grand\s+total|total(?:\s+paid)?|amount(?:\s+paid)?)\s*(?:is|of|:|-)?\s*(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (prioritized?.[1]) return parseRupeeToken(prioritized[1]);
    return parseRupeeToken(currencyMatches[0][1]);
  }
  // OCR sometimes drops the rupee glyph on clean GPay/PhonePe screens ("Paid 650 to MTR").
  const contextual = withoutBalance.match(
    /\b(?:paid|sent|debited(?:\s+by)?|grand\s+total|total\s+paid)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)\b/i,
  );
  if (contextual?.[1]) return parseRupeeToken(contextual[1]);
  return null;
}

export function inferCategory(text: string): Category {
  const lower = text.toLowerCase();
  if (
    /\b(swiggy|zomato|blinkit|zepto|instamart|bigbasket|dmart|cafe|coffee|chai|tea|bakery|biryani|pizza|burger|restaurant|hotel|mtr|third\s*wave|starbucks|dominos|kfc|mcdonald|eatsure|dairy|fresh|grocer|supermarket|mess|canteen|lunch|dinner|breakfast)\b/.test(
      lower,
    )
  ) {
    return 'food';
  }
  if (
    /\b(uber|ola|rapido|metro|bmrc|dmrc|irctc|indigo|air\s*india|vistara|akasa|petrol|diesel|fuel|hpcl|iocl|bpcl|fastag|toll|auto|cab|bus|train|flight|redbus|makemytrip|goibibo)\b/.test(
      lower,
    )
  ) {
    return 'travel';
  }
  if (
    /\b(rent|bescom|electricity|power|water\s+bill|broadband|act\s+fibernet|jiofiber|airtel|jio|vi\b|postpaid|prepaid|recharge|netflix|spotify|youtube\s+premium|amazon\s+prime|icloud|apple\s+one|gym|insurance|emi|sip|mutual\s+fund|maintenance|wifi|wi-fi)\b/.test(
      lower,
    )
  ) {
    return 'bills';
  }
  if (
    /\b(myntra|ajio|nykaa|flipkart|amazon|zara|uniqlo|h&m|nike|adidas|decathlon|bookmyshow|pvr|inox|concert|movie|cinema|steam|playstation|croma|apple\s+store|ikea|westside|zudio)\b/.test(
      lower,
    )
  ) {
    return 'shopping';
  }
  return 'other';
}

/**
 * Deterministically extracts amount, merchant, date and suggested category from a UPI SMS,
 * bank alert or OCR'd payment screenshot. Always keep unparsed fields null for user review.
 */
export function parsePaymentText(rawText: string, today?: string): PaymentDraft {
  const cleaned = rawText.slice(0, 8000).replace(/\u00a0/g, ' ').replace(/[–—]/g, '-').trim();
  const amountPaise = extractAmount(cleaned);
  const title = extractMerchant(cleaned);
  const date = extractDate(cleaned, today);
  const category = inferCategory((title ?? '') + ' ' + cleaned);
  return { text: cleaned, amountPaise, title, date, category };
}

const allowedImages = new Set(['image/jpeg', 'image/png', 'image/webp']);
const aborted = () => new DOMException('Receipt reading cancelled.', 'AbortError');

async function prepareImage(file: File, signal: AbortSignal) {
  if (!allowedImages.has(file.type)) throw new Error('Choose a JPEG, PNG or WebP screenshot.');
  if (!file.size || file.size > 16 * 1024 * 1024) throw new Error('Choose an image smaller than 16 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('The image could not be opened. Try another screenshot or enter the expense manually.');
    }
    if (signal.aborted) throw aborted();
    if (
      !image.naturalWidth ||
      !image.naturalHeight ||
      image.naturalWidth > 10_000 ||
      image.naturalHeight > 10_000 ||
      image.naturalWidth * image.naturalHeight > 40_000_000
    ) {
      throw new Error('This screenshot is too large to process safely. Crop or resize it first.');
    }
    const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot read screenshots locally. Enter the details below.');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readPaymentScreenshot(
  file: File,
  today: string,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<PaymentDraft> {
  if (signal.aborted) throw aborted();
  const canvas = await prepareImage(file, signal);
  const { createWorker, OEM } = await import('tesseract.js');
  if (signal.aborted) throw aborted();
  let worker: Worker | undefined;
  let rejectReading: (error: Error) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    rejectReading = reject;
  });
  const stop = () => rejectReading(aborted());
  signal.addEventListener('abort', stop, { once: true });
  const timeout = setTimeout(
    () =>
      rejectReading(new Error('Reading took too long. Try a clearer crop or enter the details below.')),
    60_000,
  );
  let finished = false;
  const recognize = async () => {
    const localWorker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr',
      workerBlobURL: false,
      logger: (message) => {
        if (!signal.aborted && !finished && message.status === 'recognizing text') {
          onProgress(Math.round(message.progress * 100));
        }
      },
      errorHandler: () =>
        rejectReading(new Error('The receipt reader could not finish. Enter the expense manually.')),
    });
    if (signal.aborted || finished) {
      await localWorker.terminate();
      throw aborted();
    }
    worker = localWorker;
    const result = await worker.recognize(canvas);
    return parsePaymentText(result.data.text, today);
  };
  try {
    return await Promise.race([recognize(), interrupted]);
  } finally {
    finished = true;
    clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
    if (worker) await worker.terminate();
    canvas.width = 0;
    canvas.height = 0;
  }
}
