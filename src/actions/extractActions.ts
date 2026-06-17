import {
  AtSign,
  CalendarPlus,
  Copy,
  ExternalLink,
  MapPin,
  PackageSearch,
  Phone,
  Search,
  TicketPercent,
  Wifi,
} from "lucide-react";
import type { OcrLine } from "../ocr/types";
import type { QuickAction } from "./types";

const urlPattern = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?)/gi;
const emailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const phonePattern = /(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b/g;
const datePattern =
  /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,\s*\d{2,4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/gi;
const addressPattern =
  /\b\d{2,6}\s+[A-Z0-9][A-Z0-9 .'-]{2,}\s+(?:st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|way|pl|place)\b\.?/gi;
const trackingPattern = /\b(?:1Z[0-9A-Z]{16}|(?:\d{12}|\d{15}|\d{20,22}))\b/g;
const codePattern = /\b[A-Z0-9][A-Z0-9-]{5,24}\b/g;

export const extractActions = (lines: OcrLine[]): QuickAction[] => {
  const text = lines.map((line) => line.text).join("\n");
  const actions: QuickAction[] = [];

  for (const value of uniqueMatches(text, urlPattern)) {
    const href = value.startsWith("http") ? value : `https://${value}`;
    actions.push({
      id: `url-${value}`,
      kind: "url",
      label: "Open link",
      value,
      href,
      icon: ExternalLink,
    });
  }

  for (const value of uniqueMatches(text, emailPattern)) {
    actions.push({
      id: `email-${value}`,
      kind: "email",
      label: "Email",
      value,
      href: `mailto:${value}`,
      icon: AtSign,
    });
  }

  for (const value of uniqueMatches(text, phonePattern)) {
    actions.push({
      id: `phone-${value}`,
      kind: "phone",
      label: "Call",
      value,
      href: `tel:${value.replace(/[^\d+]/g, "")}`,
      icon: Phone,
    });
  }

  for (const value of uniqueMatches(text, datePattern)) {
    actions.push({
      id: `date-${value}`,
      kind: "date",
      label: "Add date",
      value,
      href: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
        value,
      )}`,
      icon: CalendarPlus,
    });
  }

  for (const value of uniqueMatches(text, addressPattern)) {
    actions.push({
      id: `address-${value}`,
      kind: "address",
      label: "Map",
      value,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`,
      icon: MapPin,
    });
  }

  for (const value of uniqueMatches(text, trackingPattern)) {
    actions.push({
      id: `tracking-${value}`,
      kind: "tracking",
      label: "Track",
      value,
      href: `https://www.google.com/search?q=${encodeURIComponent(`${value} tracking`)}`,
      icon: PackageSearch,
    });
  }

  for (const value of extractCodes(text)) {
    actions.push({
      id: `code-${value}`,
      kind: "code",
      label: "Copy code",
      value,
      icon: TicketPercent,
    });
  }

  const wifi = extractWifi(text);
  if (wifi) {
    actions.push({
      id: `wifi-${wifi}`,
      kind: "wifi",
      label: "Copy Wi-Fi",
      value: wifi,
      icon: Wifi,
    });
  }

  if (text.trim()) {
    actions.push({
      id: "copy-all",
      kind: "copy",
      label: "Copy text",
      value: text.trim(),
      icon: Copy,
    });
    actions.push({
      id: "search-all",
      kind: "search",
      label: "Search",
      value: text.trim(),
      href: `https://www.google.com/search?q=${encodeURIComponent(text.trim().slice(0, 180))}`,
      icon: Search,
    });
  }

  return dedupeActions(actions).slice(0, 14);
};

const uniqueMatches = (text: string, pattern: RegExp) => {
  pattern.lastIndex = 0;
  return Array.from(text.matchAll(pattern), ([match]) => match.trim()).filter(Boolean);
};

const extractCodes = (text: string) => {
  const hasCodeContext = /\b(?:code|coupon|promo|serial|model|sku|pin|passcode)\b/i.test(text);
  if (!hasCodeContext) {
    return [];
  }

  return uniqueMatches(text, codePattern).filter((value) => {
    return /[A-Z]/.test(value) && /\d/.test(value);
  });
};

const extractWifi = (text: string) => {
  const ssid = text.match(/\b(?:ssid|network)\s*[:#-]?\s*([^\n]+)/i)?.[1]?.trim();
  const password = text.match(/\b(?:password|pass|key)\s*[:#-]?\s*([^\n]+)/i)?.[1]?.trim();

  if (!ssid && !password) {
    return null;
  }

  return [`SSID: ${ssid ?? ""}`, `Password: ${password ?? ""}`].join("\n");
};

const dedupeActions = (actions: QuickAction[]) => {
  const seen = new Set<string>();
  return actions.filter((action) => {
    const key = `${action.kind}:${action.value.toLowerCase()}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};
