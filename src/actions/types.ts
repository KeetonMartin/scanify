import type { LucideIcon } from "lucide-react";

export type QuickActionKind =
  | "url"
  | "email"
  | "phone"
  | "date"
  | "address"
  | "tracking"
  | "code"
  | "wifi"
  | "copy"
  | "search";

export type QuickAction = {
  id: string;
  kind: QuickActionKind;
  label: string;
  value: string;
  href?: string;
  icon: LucideIcon;
};
