import type { OcrScan } from "../ocr/types";

const key = "scanify.history.v1";
const maxItems = 8;

export type HistoryItem = OcrScan & {
  id: string;
  title: string;
};

export const loadHistory = (): HistoryItem[] => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveHistoryItem = (scan: OcrScan) => {
  const title = scan.lines[0]?.text ?? "Untitled scan";
  const item: HistoryItem = {
    ...scan,
    id: crypto.randomUUID(),
    title: title.slice(0, 60),
  };
  const next = [item, ...loadHistory()].slice(0, maxItems);
  localStorage.setItem(key, JSON.stringify(next));
  return next;
};

export const clearHistory = () => {
  localStorage.removeItem(key);
};
