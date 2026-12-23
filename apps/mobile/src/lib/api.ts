export interface MaterialReconciliationSnapshot {
  rollsCount: number;
  meters: number | null;
  weight: number | null;
}

export interface MaterialAdjustmentRow {
  id: string;
  variant: { id: string; color: string };
  rollsDelta: number | null;
  rollsDeltaLabel: string | null;
  rollsCountBefore: number | null;
  rollsCountAfter: number | null;
  metersBefore: number | null;
  metersAfter: number | null;
  weightBefore: number | null;
  weightAfter: number | null;
  note: string | null;
  createdByName: string;
  createdAt: string;
}

export type OrderStepType =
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

export type OrderStepStatus =
  "NOT_STARTED" | "IN_PROGRESS" | "DONE" | "BLOCKED" | "SKIPPED";

export interface Customer {
  id: string;
  name: string;
  phone?: string | null;
  note?: string | null;
}

export interface SourceOrderRef {
  id: string;
  orderNumber: string;
  title?: string | null;
}

export interface OrderStep {
  id: string;
  orderId: string;
  type: OrderStepType;
  status: OrderStepStatus;
  sortOrder: number;
  note?: string | null;
}

export interface SourceOrderRef {
  id: string;
  orderNumber: string;
  title?: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  title?: string | null;
  season?: string | null;
  note?: string | null;
  repeatNote?: string | null;
  repeatCount?: number | null;
  repeatLabel?: string | null;
  sourceOrder?: SourceOrderRef | null;
  imageUrl?: string | null;
  createdAt: string;
  customer: Pick<Customer, "id" | "name" | "phone">;
  steps: OrderStep[];
}

export interface OrderDetail extends OrderSummary {
  customer: Customer;
  patterns: Pattern[];
  season?: string | null;
  samples: Array<{
    id: string;
    attemptNum: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
    performedBy?: string | null;
    sampleDate?: string | null;
    note?: string | null;
    decisionNote?: string | null;
    createdAt: string;
  }>;
  tracking?: OrderTracking;
}

export type MaterialKind = "FABRIC" | "ACCESSORY" | "ACCESSORY_ASSEMBLY";

export interface Material {
  id: string;
  kind: MaterialKind;
  name: string;
  color?: string | null;
  unit: string;
  rolls?: number[] | null;
  components?: AssemblyComponent[] | null;
  unitCostMinor?: number | null;
  supplier?: string | null;
  attachmentId?: string | null;
  attachment?: Attachment | null;
  note?: string | null;
  currentStock: number;
  variants?: MaterialVariant[];
}

export interface OrderMaterial {
  id: string;
  orderId: string;
  kind: MaterialKind;
  materialId?: string | null;
  material?: Pick<Material, "id" | "name" | "color" | "unit"> | null;
  customName?: string | null;
  customColor?: string | null;
  quantity: string | number;
  unit: string;
  note?: string | null;
}

export interface ProductionLine {
  id: string;
  orderId: string;
  color: string;
  size: string;
  orderedQty: number;
  cutQty: number;
  remainingToCut: number;
  openHoldQty: number;
}

export interface ProductionHold {
  id: string;
  orderId: string;
  orderLineId: string;
  fromStage?: OrderStepType | null;
  stage: OrderStepType;
  quantity: number;
  reason: string;
  status: "OPEN" | "RESOLVED";
  orderLine: { color: string; size: string };
  createdBy?: { fullName: string } | null;
  createdAt: string;
}

export interface ProductionBoard {
  orderId: string;
  orderNumber: string;
  totals: {
    orderedQty: number;
    cutQty: number;
    openHoldQty: number;
  };
  lines: ProductionLine[];
  openHolds: ProductionHold[];
}

export interface WorkshopActiveStep {
  key: string;
  label: string;
  remainingQty: number;
  batchCount: number;
}

export interface Workshop {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  note?: string | null;
  balanceMinor: number;
  activeSteps?: WorkshopActiveStep[];
  activeBatchesCount?: number;
  activeRemainingQty?: number;
}

export interface WorkshopBatch {
  id: string;
  orderId: string;
  orderLineId: string;
  workshopId: string;
  sentQty: number;
  receivedQty: number;
  remainingQty: number;
  ratePerPieceMinor: number;
  note?: string | null;
  workshop: { id: string; name: string };
  orderLine: { id: string; color: string; size: string };
  receipts: Array<{
    id: string;
    quantity: number;
    note?: string | null;
    createdAt: string;
    checkResults?: WorkshopReceiptCheckResult[];
  }>;
}

export interface WorkshopCheckItem {
  id: string;
  name: string;
  sortOrder: number;
}

export interface WorkshopReceiptCheckResult {
  id: string;
  checkItemId?: string | null;
  itemName: string;
  passedAll: boolean;
  needsFixQty: number;
  note?: string | null;
}

export interface WorkshopLedgerEntry {
  id: string;
  workshopId: string;
  type: "CHARGE" | "PAYMENT" | "ADJUST";
  amountMinor: number;
  batchId?: string | null;
  accessoryPrepBatchId?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface WorkshopDetailBatch extends WorkshopBatch {
  section?: WorkshopSection;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    title?: string | null;
  };
}

export interface WorkshopDetailAccessoryBatch {
  id: string;
  orderId: string;
  orderMaterialId: string;
  accessoryName: string;
  accessoryColor: string;
  clothColor: string | null;
  unit: string;
  processName: string;
  sentQty: number;
  receivedReadyQty: number;
  receivedNeedsFixQty: number;
  receivedQty: number;
  remainingQty: number;
  ratePerPieceMinor: number;
  note?: string | null;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    title?: string | null;
  };
  receipts: Array<{
    id: string;
    readyQty: number;
    needsFixQty: number;
    note?: string | null;
    createdAt: string;
  }>;
}

export interface WorkshopDetail extends Workshop {
  ledgerEntries: WorkshopLedgerEntry[];
  batches: WorkshopDetailBatch[];
  accessoryPrepBatches?: WorkshopDetailAccessoryBatch[];
}

export interface FulfillmentLine {
  id: string;
  color: string;
  size: string;
  orderedQty: number;
  workshopOutputQty: number;
  ironedQty: number;
  packagedQty?: number;
  fittedQty: number;
  availableForIroningQty?: number;
  availableForPackagingQty?: number;
  availableForFittingQty?: number;
  readyForQcQty: number;
  qcPassedQty: number;
  qcRejectedQty: number;
  readyToDeliverQty: number;
  deliveredQty: number;
  returnedQty: number;
}

export interface FulfillmentSummary {
  orderId: string;
  steps: Array<{ type: OrderStepType; status: OrderStepStatus }>;
  lines: FulfillmentLine[];
}

export interface OrderInvoice {
  id: string;
  totalMinor: number;
  status: "ISSUED" | "PARTIALLY_PAID" | "PAID" | "VOID";
  note?: string | null;
  payments: Array<{
    id: string;
    amountMinor: number;
    method?: string | null;
    note?: string | null;
    createdAt: string;
  }>;
}

export interface OrderFinance {
  orderId: string;
  orderNumber: string;
  revenue: {
    totalInvoicedMinor: number;
    totalPaidMinor: number;
    customerBalanceDueMinor: number;
  };
  costs: {
    materialCostMinor: number;
    workshopCostMinor: number;
    otherExpensesMinor: number;
    totalCostMinor: number;
  };
  profitMinor: number;
  invoices: OrderInvoice[];
  expenses: Array<{
    id: string;
    category: string;
    amountMinor: number;
    note?: string | null;
    createdAt: string;
  }>;
}

export type AttachmentEntityType =
  "ORDER" | "PATTERN" | "SAMPLE" | "MATERIAL" | "ORDER_MATERIAL" | "ORDER_STEP";
export type WorkshopSection = "SEWING" | "BUTTONHOLES";
export type WorkshopTransferTarget = "SEWING" | "BUTTONHOLES" | "NEXT_STEP";

export interface WorkshopSectionStats {
  availableToSend: number;
  atWorkshop: number;
  ready: number;
  sent: number;
  received: number;
}

export interface WorkshopSummaryLine {
  id: string;
  color: string;
  size: string;
  orderedQty: number;
  checkItems?: WorkshopCheckItem[];
  sewing: WorkshopSectionStats;
  buttonholes: WorkshopSectionStats;
  sentToNextStep: number;
}

export interface WorkshopSummary {
  orderId: string;
  lines: WorkshopSummaryLine[];
  batches: Array<WorkshopBatch & { section: WorkshopSection }>;
  transfers: Array<{
    id: string;
    orderLineId: string;
    fromSection: WorkshopSection;
    toTarget: WorkshopTransferTarget;
    quantity: number;
    note?: string | null;
    createdAt: string;
    orderLine: { id: string; color: string; size: string };
  }>;
  openHolds?: Array<{
    id: string;
    orderLineId: string;
    quantity: number;
    reason: string;
    createdAt: string;
    orderLine: { id: string; color: string; size: string };
  }>;
}

export interface AssemblyComponent {
  materialId: string;
  variantId?: string | null;
  color?: string | null;
  quantity: number;
  unit?: string | null;
}

export interface Attachment {
  id: string;
  url: string; // e.g. "/uploads/<uuid>.jpg"
  mimeType: string;
  createdAt: string;
}

export interface TrackingPendingItem {
  step: OrderStepType;
  type: "STEP_INCOMPLETE" | "HOLD" | "UNCUT" | "AT_WORKSHOP" | "UNINSPECTED";
  qty?: number;
  message: string;
}

export interface OrderTracking {
  currentStep: OrderStepType | null;
  currentStatus: "IN_PROGRESS" | "BLOCKED" | "NOT_STARTED" | "COMPLETED";
  hasPendingFromPrevious: boolean;
  pendingCount: number;
  pendingItems: TrackingPendingItem[];
}
export interface Pattern {
  id: string;
  orderId?: string;
  versionNum: number;
  designerName?: string | null;
  receivedAt?: string | null;
  stepDate?: string | null;
  spreadingLocation?: string | null;
  spreadingDate?: string | null;
  length?: number | string | null;
  width?: number | string | null;
  size?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface OrderMaterialBreakdown {
  id: string;
  color: string;
  colorNum?: number | null;
  size?: string | null;
  width?: number | string | null;
  height?: number | string | null;
  edgeSpace?: number | string | null;
  pieceCount?: number | null;
  clothColor?: string | null;
  clothColors?: string[];
  qtyPerPiece?: string | number | null;
  quantity: string | number;
  attachmentId?: string | null;
  attachment?: { id: string; key: string; url?: string } | null;
  materialVariantId?: string | null;
  materialVariant?: MaterialVariant | null;
  stockUsedQty?: number | string | null;
}

export interface OrderMaterial {
  id: string;
  orderId: string;
  kind: MaterialKind;
  materialId?: string | null;
  clothMaterialId?: string | null;
  material?: Pick<Material, "id" | "name" | "color" | "unit"> | null;
  customName?: string | null;
  customColor?: string | null;
  quantity: string | number;
  unit: string;
  note?: string | null;
  breakdowns?: OrderMaterialBreakdown[];
}

export interface OrderMaterialBreakdown {
  id: string;
  color: string;
  size?: string | null;
  clothColor?: string | null;
  qtyPerPiece?: string | number | null;
  quantity: string | number;
  attachmentId?: string | null;
  attachment?: { id: string; key: string; url?: string } | null;
}

export interface MaterialVariant {
  id: string;
  materialId: string;
  color: string;
  colorNum?: number | null;
  width?: number | string | null;
  height?: number | string | null;
  edgeSpace?: number | string | null;
  pieceCount?: number | null;
  rolls?: number[] | null;
  unitCostMinor?: number | null;
  attachmentId?: string | null;
  attachment?: Attachment | null;
  currentStock: number;
  reservedOrderCount?: number;
  reservedTotalQty?: number;
  cutTotalQty?: number;
  originalRollsCount?: number | null;
  originalMeters?: number | null;
  originalWeight?: number | null;
  currentRollsCount?: number | null;
  currentMeters?: number | null;
  currentWeight?: number | null;
}

export interface MaterialReservation {
  orderId: string;
  orderNumber: string;
  orderTitle: string | null;
  customerName: string;
  variantId: string | null;
  color: string;
  reservedQty: number;
  cutConsumedQty: number;
  orderedPieces: number;
  cutPieces: number;
  cutStatus: "NOT_CUT" | "PARTIAL" | "CUT";
}

export interface MaterialMovementItem {
  id: string;
  type: "IN" | "OUT" | "ADJUST";
  quantity: number;
  note: string | null;
  createdAt: string;
  variant: { id: string; color: string } | null;
  order: { id: string; orderNumber: string; title: string | null } | null;
  createdByName: string;
}

export interface MaterialActivity {
  material: {
    id: string;
    name: string;
    unit: string;
    kind: MaterialKind;
    shrinkageWidthPct?: number | string | null;
    shrinkageLengthPct?: number | string | null;
  };
  reservations: MaterialReservation[];
  movements: MaterialMovementItem[];
  reconciliation?: {
    original: MaterialReconciliationSnapshot;
    current: MaterialReconciliationSnapshot;
  } | null;
  adjustments?: MaterialAdjustmentRow[];
}

export type AccessoryPrepSourcePool = "NOT_SENT" | "NEEDS_FIX";

export interface AccessoryPrepRecordItem {
  id: string;
  quantity: number;
  processName: string;
  sourcePool: AccessoryPrepSourcePool;
  note: string | null;
  createdByName: string;
  createdAt: string;
}

export interface AccessoryPrepReceiptItem {
  id: string;
  readyQty: number;
  needsFixQty: number;
  note: string | null;
  createdByName: string;
  createdAt: string;
}

export interface AccessoryPrepBatchItem {
  id: string;
  orderMaterialId: string;
  accessoryColor: string;
  clothColor: string | null;
  workshop: { id: string; name: string };
  processName: string;
  sourcePool: AccessoryPrepSourcePool;
  sentQty: number;
  receivedReadyQty: number;
  receivedNeedsFixQty: number;
  receivedTotalQty: number;
  remainingQty: number;
  ratePerPieceMinor: number;
  note: string | null;
  createdByName: string;
  createdAt: string;
  receipts: AccessoryPrepReceiptItem[];
}

export interface OrderAccessoryPrepItem {
  key: string;
  orderMaterialId: string;
  accessoryName: string;
  unit: string;
  accessoryColor: string;
  clothColor: string | null;
  neededQty: number;
  qtyPerPiece: number | null;
  note?: string | null;
  attachment: Attachment | null;
  notSentQty: number;
  inPrepQty: number;
  readyQty: number;
  needsFixQty: number;
  records: AccessoryPrepRecordItem[];
  batches: AccessoryPrepBatchItem[];
}

export interface OrderAccessoryPrepSummary {
  totals: {
    neededQty: number;
    notSentQty: number;
    inPrepQty: number;
    readyQty: number;
    needsFixQty: number;
  };
  items: OrderAccessoryPrepItem[];
}

export interface ModelSummary {
  id: string;
  orderNumber: string;
  title?: string | null;
  season?: string | null;
  note?: string | null;
  createdAt: string;
  customer: Pick<Customer, "id" | "name" | "phone">;
  imageUrl?: string | null;
  images: string[];
  colors: string[];
  fabricNames: string[];
  accessoryCount: number;
  patternCount: number;
  sampleCount: number;
  totalOrderedPieces: number;
  totalCutPieces: number;
  totalDeliveredPieces: number;
  doneStepsCount: number;
  totalStepsCount: number;
  repeatCount: number;
  totalRuns: number;
  lastRunAt: string;
  lastRunNumber: string;
  latestRepeatSeason?: string | null;
}

export interface ModelsResponse {
  seasons: string[];
  models: ModelSummary[];
}

export interface ModelDetailMaterial {
  id: string;
  kind: MaterialKind;
  name: string;
  unit: string;
  quantity: number;
  note?: string | null;
  imageUrl?: string | null;
  breakdowns: Array<{
    id: string;
    color: string;
    size?: string | null;
    quantity: number;
    qtyPerPiece?: number | null;
    clothColors: string[];
  }>;
}

export interface ModelDetailRun {
  id: string;
  orderNumber: string;
  title?: string | null;
  season?: string | null;
  note?: string | null;
  repeatNote?: string | null;
  repeatIndex: number | null;
  sourceOrder?: SourceOrderRef | null;
  customer: Pick<Customer, "id" | "name" | "phone">;
  createdAt: string;
  images: string[];
  imageUrl?: string | null;
  orderedQty: number;
  cutQty: number;
  deliveredQty: number;
  returnedQty: number;
  colors: string[];
  sizes: string[];
  doneStepsCount: number;
  totalStepsCount: number;
  steps: Array<{
    id: string;
    type: OrderStepType;
    status: OrderStepStatus;
    sortOrder: number;
    note?: string | null;
  }>;
  patterns: Array<{
    id: string;
    versionNum: number;
    designerName?: string | null;
    receivedAt?: string | null;
    stepDate?: string | null;
    spreadingLocation?: string | null;
    spreadingDate?: string | null;
    length?: number | null;
    width?: number | null;
    size?: string | null;
    note?: string | null;
    attachmentCount: number;
  }>;
  samples: Array<{
    id: string;
    attemptNum: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
    performedBy?: string | null;
    sampleDate?: string | null;
    note?: string | null;
    decisionNote?: string | null;
    createdAt: string;
  }>;
  materials: ModelDetailMaterial[];
}

export interface ModelDetailResponse {
  baseModel: ModelDetailRun;
  repeats: ModelDetailRun[];
  totals: {
    totalRuns: number;
    repeatCount: number;
    totalOrderedAllRuns: number;
    totalCutAllRuns: number;
    totalDeliveredAllRuns: number;
    distinctCustomers: Array<{ id: string; name: string }>;
    distinctSeasons: string[];
  };
}

export interface ReportDateRange {
  from: string;
  to: string;
}

export interface StepReportModelRow {
  orderId: string;
  orderNumber: string;
  title?: string | null;
  customerName: string;
  primaryQty: number;
  secondaryQty: number;
  tertiaryQty: number;
  recordsCount: number;
  stepDoneInRange: boolean;
  summary?: string | null;
}

export interface StepReportItem {
  step: OrderStepType;
  label: string;
  unitLabel: string;
  kind: "task" | "qty";
  primaryTotal: number;
  secondaryTotal: number;
  secondaryLabel?: string | null;
  tertiaryTotal: number;
  tertiaryLabel?: string | null;
  stepsCompletedCount: number;
  modelsCount: number;
  models: StepReportModelRow[];
}

export interface ReportsOverviewResponse {
  range: ReportDateRange;
  selectedSteps: OrderStepType[];
  kpis: {
    activeModelsCount: number;
    stepsCompletedCount: number;
    cutPieces: number;
    workshopReceivedPieces: number;
    ironedAndPackagedPieces: number;
    deliveredPieces: number;
  };
  steps: StepReportItem[];
}

export interface FabricReportColorRow {
  color: string;
  consumedQty: number;
  cutQty: number;
  workshopReceivedQty: number;
  ironedQty: number;
  packagedQty: number;
  fittedQty: number;
  qcPassedQty: number;
  deliveredQty: number;
}

export interface FabricReportModelRow {
  orderId: string;
  orderNumber: string;
  title?: string | null;
  customerName: string;
  consumedQty: number;
  cutQty: number;
  workshopReceivedQty: number;
  ironedQty: number;
  packagedQty: number;
  fittedQty: number;
  qcPassedQty: number;
  deliveredQty: number;
  colors: string[];
}

export interface FabricReportItem {
  fabricKey: string;
  materialId?: string | null;
  name: string;
  unit: string;
  supplier?: string | null;
  consumedQty: number;
  cutQty: number;
  workshopReceivedQty: number;
  ironedQty: number;
  packagedQty: number;
  fittedQty: number;
  qcPassedQty: number;
  deliveredQty: number;
  modelsCount: number;
  colors: FabricReportColorRow[];
  models: FabricReportModelRow[];
}

export interface FabricsReportResponse {
  range: ReportDateRange;
  selectedSteps: OrderStepType[];
  totals: {
    fabricsCount: number;
    totalCutPieces: number;
    totalWorkshopReceived: number;
    totalDelivered: number;
  };
  fabrics: FabricReportItem[];
}

export interface WorkshopReportActivityLine {
  key: string;
  stage: "SEWING" | "BUTTONHOLES" | "ACCESSORY_PREP";
  stageLabel: string;
  itemLabel: string;
  unit: string;
  sentQty: number;
  receivedQty: number;
  needsFixQty: number;
}

export interface WorkshopReportModelRow {
  orderId: string;
  orderNumber: string;
  title?: string | null;
  customerName: string;
  sewingSent: number;
  sewingReceived: number;
  buttonholesSent: number;
  buttonholesReceived: number;
  accessorySent: number;
  accessoryReady: number;
  accessoryNeedsFix: number;
  lines: WorkshopReportActivityLine[];
}

export interface WorkshopReportItem {
  workshopId: string;
  name: string;
  phone?: string | null;
  sewingSent: number;
  sewingReceived: number;
  buttonholesSent: number;
  buttonholesReceived: number;
  accessorySent: number;
  accessoryReady: number;
  accessoryNeedsFix: number;
  totalGarmentSent: number;
  totalGarmentReceived: number;
  batchesCount: number;
  receiptsCount: number;
  modelsCount: number;
  models: WorkshopReportModelRow[];
}

export interface WorkshopsReportResponse {
  range: ReportDateRange;
  selectedSteps: OrderStepType[];
  totals: {
    workshopsCount: number;
    totalGarmentSent: number;
    totalGarmentReceived: number;
    totalAccessoryReady: number;
  };
  workshops: WorkshopReportItem[];
}

export interface GeneralNote {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    id: string;
    fullName: string;
  };
}
