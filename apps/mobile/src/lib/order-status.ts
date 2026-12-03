import type { OrderSummary } from "@/lib/api";
import { colors } from "@/styles/theme";

export type OrderStatus = "IN_PROGRESS" | "COMPLETED" | "STOPPED";

/**
 * Derived from the order's steps:
 *  - any BLOCKED step            -> متوقف
 *  - every step DONE or SKIPPED  -> مكتمل
 *  - otherwise                   -> قيد التنفيذ
 */
export function getOrderStatus(steps: OrderSummary["steps"]): OrderStatus {
  if (steps.some((s) => s.status === "BLOCKED")) return "STOPPED";
  const allFinished =
    steps.length > 0 &&
    steps.every((s) => s.status === "DONE" || s.status === "SKIPPED");
  return allFinished ? "COMPLETED" : "IN_PROGRESS";
}

export const STATUS_META: Record<
  OrderStatus,
  { label: string; bg: string; border: string; text: string; dot: string }
> = {
  COMPLETED: { label: "مكتمل", ...colors.status.completed },
  IN_PROGRESS: { label: "قيد التنفيذ", ...colors.status.inProgress },
  STOPPED: { label: "متوقف", ...colors.status.stopped },
};

const THUMBS = [
  { emoji: "👗", bg: colors.thumbBlue },
  { emoji: "🌸", bg: colors.thumbYellow },
  { emoji: "🏢", bg: colors.thumbMint },
  { emoji: "👔", bg: colors.thumbBlue },
  { emoji: "🧵", bg: colors.thumbYellow },
];

/** Stable emoji tile per order until real order photos are wired in. */
export function getOrderThumb(key: string) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return THUMBS[hash % THUMBS.length];
}

/** Formats order codes such as "ORD-0004" into one letter + 4 digits ("O-0004"). */
export function formatOrderNumber(num?: string | null): string {
  if (!num) return "—";
  const trimmed = num.trim();

  const codeMatch = trimmed.match(/^([A-Za-z])-(\d+)$/);
  if (codeMatch) {
    return `${codeMatch[1]}-${codeMatch[2].slice(-4).padStart(4, "0")}`;
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits) {
    return `o-${digits.slice(-4).padStart(4, "0")}`;
  }

  return trimmed;
}

/** Visual style of one production step row, keyed by the step's status. */
export const STEP_STATUS_UI: Record<
  OrderSummary["steps"][number]["status"],
  {
    dot: string;
    pillBg: string;
    pillText: string;
    rowBg: string;
    chevron: string;
  }
> = {
  DONE: colors.step.done,
  IN_PROGRESS: colors.step.inProgress,
  NOT_STARTED: colors.step.notStarted,
  SKIPPED: colors.step.skipped,
  BLOCKED: colors.step.blocked,
};
