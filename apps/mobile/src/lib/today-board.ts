import { OrderSummary } from "@/lib/api";

export type StationKey =
  | "PATTERN"
  | "SAMPLE"
  | "ACCESSORIES"
  | "CLOTH"
  | "CUTTING"
  | "WORKSHOP"
  | "IRONING"
  | "ACCESSORY_FITTING"
  | "FINAL_CHECK"
  | "DELIVERY";

export type StationKind = "task" | "qty";
export type RowState = "todo" | "doing" | "done" | "hold" | "late";
export type StationState = "empty" | "ok" | "warn" | "idle";

export interface TodayRowInput {
  orderId: string;
  orderNumber: string;
  title: string;
  note?: string | null;
  status?: "todo" | "doing" | "done";
  total?: number;
  done?: number;
  due?: string | null;
  late?: boolean;
  hold?: string | null;
  who?: string | null;
  imageUrl?: string | null;
}

export interface TodayStationInput {
  key: StationKey;
  name: string;
  kind: StationKind;
  verb?: string;
  rows: TodayRowInput[];
}

export interface TodayRow extends TodayRowInput {
  total: number;
  done: number;
  left: number;
  isDone: boolean;
  flag: "hold" | "late" | null;
  state: RowState;
}

export interface TodayStation {
  key: StationKey;
  name: string;
  kind: StationKind;
  verb?: string;
  rows: TodayRow[];
  total: number;
  done: number;
  pendingCount: number;
  alertCount: number;
  state: StationState;
}

export const STATION_DEFS: ReadonlyArray<{
  key: StationKey;
  name: string;
  kind: StationKind;
  verb?: string;
  defaultNote?: string;
}> = [
  {
    key: "PATTERN",
    name: "الباترون",
    kind: "task",
    defaultNote: "تجهيز الباترون",
  },
  {
    key: "SAMPLE",
    name: "العينة",
    kind: "task",
    defaultNote: "مراجعة واعتماد العينة",
  },
  {
    key: "ACCESSORIES",
    name: "الإكسسوارات",
    kind: "task",
    defaultNote: "تجهيز الإكسسوارات",
  },
  {
    key: "CLOTH",
    name: "القماش",
    kind: "task",
    defaultNote: "تحديد الألوان والمقاسات",
  },
  { key: "CUTTING", name: "القص", kind: "qty", verb: "للقص" },
  { key: "WORKSHOP", name: "المشغل", kind: "qty", verb: "للاستلام" },
  { key: "IRONING", name: "الكوي", kind: "qty", verb: "للكوي" },
  {
    key: "ACCESSORY_FITTING",
    name: "تركيب الإكسسوارات",
    kind: "qty",
    verb: "للتركيب",
  },
  { key: "FINAL_CHECK", name: "الفحص النهائي", kind: "qty", verb: "للفحص" },
  { key: "DELIVERY", name: "التسليم", kind: "qty", verb: "للتسليم" },
];

export function arCount(n: number, one: string, two: string, few: string) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${few}`;
}

export function formatArabicToday(date = new Date()) {
  const days = [
    "الأحد",
    "الاثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
  ];
  const months = [
    "يناير",
    "فبراير",
    "مارس",
    "أبريل",
    "مايو",
    "يونيو",
    "يوليو",
    "أغسطس",
    "سبتمبر",
    "أكتوبر",
    "نوفمبر",
    "ديسمبر",
  ];
  return `${days[date.getDay()]}، ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function normalizeStations(inputs: TodayStationInput[]): TodayStation[] {
  return inputs.map((s) => {
    const rows: TodayRow[] = s.rows.map((r) => {
      const total = s.kind === "task" ? 1 : Math.max(0, r.total ?? 0);
      const done =
        s.kind === "task"
          ? r.status === "done"
            ? 1
            : 0
          : Math.max(0, r.done ?? 0);
      const isDone = total > 0 ? done >= total : r.status === "done";
      const left = Math.max(0, total - done);
      const flag: "hold" | "late" | null = r.hold
        ? "hold"
        : r.late
          ? "late"
          : null;
      const state: RowState = isDone
        ? "done"
        : (flag ?? (done > 0 || r.status === "doing" ? "doing" : "todo"));

      return { ...r, total, done, left, isDone, flag, state };
    });

    const total = rows.reduce((acc, r) => acc + r.total, 0);
    const done = rows.reduce((acc, r) => acc + r.done, 0);
    const pendingCount = rows.filter((r) => !r.isDone).length;
    const alertCount = rows.filter((r) => r.flag && !r.isDone).length;
    const state: StationState =
      rows.length === 0
        ? "empty"
        : pendingCount === 0
          ? "ok"
          : alertCount > 0
            ? "warn"
            : "idle";

    return {
      key: s.key,
      name: s.name,
      kind: s.kind,
      verb: s.verb,
      rows,
      total,
      done,
      pendingCount,
      alertCount,
      state,
    };
  });
}

export function stationMetaText(s: TodayStation) {
  if (s.state === "empty") return "لا يوجد عمل اليوم";
  if (s.pendingCount === 0) return "اكتمل كل العمل";
  return s.kind === "qty"
    ? `${arCount(s.pendingCount, "طلب واحد", "طلبان", "طلبات")} · باقي ${Math.max(0, s.total - s.done)} قطعة`
    : `${arCount(s.pendingCount, "مهمة واحدة", "مهمتان", "مهام")} متبقية`;
}

/**
 * Fallback builder from GET /orders when GET /orders/today is not yet enabled.
 * Maps each order's active or completed steps into the 10 stations.
 */
export function buildStationsFromOrders(
  orders: OrderSummary[],
): TodayStation[] {
  const buckets = new Map<StationKey, TodayRowInput[]>();
  for (const def of STATION_DEFS) buckets.set(def.key, []);

  for (const order of orders) {
    const label = order.title || order.customer?.name || "";
    for (const step of order.steps ?? []) {
      const def = STATION_DEFS.find((d) => d.key === step.type);
      if (!def || step.status === "SKIPPED") continue;

      if (
        step.status === "IN_PROGRESS" ||
        step.status === "BLOCKED" ||
        step.status === "DONE"
      ) {
        buckets.get(def.key)!.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          title: label,
          imageUrl: order.imageUrl,
          note: def.defaultNote,
          status:
            step.status === "DONE"
              ? "done"
              : step.status === "IN_PROGRESS"
                ? "doing"
                : "todo",
          hold: step.status === "BLOCKED" ? "المرحلة متوقفة" : null,
          total: 1,
          done: step.status === "DONE" ? 1 : 0,
        });
      }
    }
  }

  return normalizeStations(
    STATION_DEFS.map((def) => ({
      key: def.key,
      name: def.name,
      kind: def.kind,
      verb: def.verb,
      rows: buckets.get(def.key) ?? [],
    })),
  );
}
