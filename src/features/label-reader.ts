import type { Worker } from 'tesseract.js';

export type ProteinBasis = 'per100' | 'perServing';
export interface LabelDraft {
  text: string;
  servingG: number | null;
  protein: number | null;
  basis: ProteinBasis | null;
}

// Only suggest values when the amount, unit and column have one clear interpretation.
export function parseNutritionLabel(text: string): LabelDraft {
  const cleaned = text.replace(/\u00a0/g, ' ').replace(/[–—]/g, '-');
  const number = (value: string) => Number(value.replace(',', '.'));
  const servingSizes = Array.from(
    cleaned.matchAll(/\bserving\s+size\b[^\n]{0,32}?(?<![\d.,-])(\d+(?:[.,]\d+)?)\s*(?:grams?|gms?|g)\b/gi),
  );
  const weight = servingSizes.length === 1 ? number(servingSizes[0][1]) : 0;
  const servingG = weight > 0 ? weight : null;
  const per100 = /(?:\bper|\beach|\/)\s*100\s*(?:grams?|gms?|g)\b/i;
  const perServing = /(?:\bper|\beach|\/)\s*serv(?:e|ing)\b/i;
  const rows = cleaned.split(/\r?\n/).filter((row) => /^\s*(?:total\s+)?protein\b/i.test(row));
  const empty: LabelDraft = { text: cleaned.trim(), servingG, protein: null, basis: null };
  if (rows.length !== 1) return empty;
  const row = rows[0];
  const appliesTo = per100.test(row) || perServing.test(row) ? row : cleaned;
  const isPer100 = per100.test(appliesTo);
  const isPerServing = perServing.test(appliesTo);
  if (isPer100 === isPerServing || /\bper\s*100\s*ml\b/i.test(appliesTo)) return empty;
  // Do not assign the first number from a multi-column, percentage-only or threshold value.
  const valueRow = row
    .replace(per100, '')
    .replace(perServing, '')
    .replace(/[()|:]/g, ' ')
    .replace(/\s+\d+(?:[.,]\d+)?\s*%\s*$/, '')
    .trim();
  const value = valueRow.match(
    /^(?:total\s+)?protein\s*(?:(grams?|gms?|g)\.?\s*)?=?\s*(\d+(?:[.,]\d+)?)\s*(grams?|gms?|g)?\s*$/i,
  );
  if (!value || (!value[1] && !value[3])) return empty;
  const protein = number(value[2]);
  if (protein > (isPer100 ? 100 : (servingG ?? Infinity))) return empty;
  return { ...empty, protein, basis: isPer100 ? 'per100' : 'perServing' };
}

const allowedImages = new Set(['image/jpeg', 'image/png', 'image/webp']);
const aborted = () => new DOMException('Label reading cancelled.', 'AbortError');

async function prepareImage(file: File, signal: AbortSignal) {
  if (!allowedImages.has(file.type)) throw new Error('Choose a JPEG, PNG or WebP photo.');
  if (!file.size || file.size > 16 * 1024 * 1024) throw new Error('Choose a photo smaller than 16 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('The photo could not be opened. Try another image or enter the figures yourself.');
    }
    if (signal.aborted) throw aborted();
    const scale = Math.min(1, 2600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot read a label photo. Enter the figures below.');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readNutritionLabel(
  file: File,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<LabelDraft> {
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
      rejectReading(new Error('Reading took too long. Try a smaller crop or enter the figures yourself.')),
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
        if (!signal.aborted && !finished && message.status === 'recognizing text')
          onProgress(Math.round(message.progress * 100));
      },
      errorHandler: () =>
        rejectReading(
          new Error('The label reader could not finish. Try a clearer crop or enter the figures below.'),
        ),
    });
    if (signal.aborted || finished) {
      await localWorker.terminate();
      throw aborted();
    }
    worker = localWorker;
    const result = await worker.recognize(canvas);
    return parseNutritionLabel(result.data.text);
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
