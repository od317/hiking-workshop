const STEP_AR: Record<string, string> = {
  PATTERN: 'الباترون',
  SAMPLE: 'المسطرة',
  ACCESSORIES: 'الإكسسوارات',
  CLOTH: 'القماش',
  CUTTING: 'القص',
  WORKSHOP: 'الخياطة والتجميع',
  IRONING: 'الكوي والامبلاج',
  ACCESSORY_FITTING: 'تركيب الإكسسوارات',
  FINAL_CHECK: 'الفحص النهائي',
  DELIVERY: 'التسليم والمرتجع',
};

const STEP_STATUS_AR: Record<string, string> = {
  NOT_STARTED: 'لم تبدأ',
  IN_PROGRESS: 'قيد العمل',
  DONE: 'مكتمل',
  BLOCKED: 'متوقف',
  SKIPPED: 'متجاوز',
};

const MATERIAL_KIND_AR: Record<string, string> = {
  FABRIC: 'قماش',
  ACCESSORY: 'إكسسوار',
  ACCESSORY_ASSEMBLY: 'طقم إكسسوار',
};

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'refreshToken',
  'accessToken',
]);

export interface FormattedActivity {
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'STEP_CHANGE' | 'STATUS_CHANGE';
  entityType: string;
  entityId: string | null;
  summary: string;
  meta: Record<string, unknown> | null;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function pickStr(
  obj: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return null;
}

function pickNum(
  obj: Record<string, unknown>,
  ...keys: string[]
): number | null {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return null;
}

function sanitizeMeta(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (SENSITIVE_KEYS.has(k) || v === undefined) continue;
    if (
      typeof v === 'string' ||
      typeof v === 'number' ||
      typeof v === 'boolean'
    ) {
      out[k] =
        typeof v === 'string' && v.length > 160 ? `${v.slice(0, 160)}…` : v;
    } else if (Array.isArray(v)) {
      out[k] = `[${v.length} عنصر]`;
    }
  }
  return out;
}

function extractQty(
  body: Record<string, unknown>,
  res: Record<string, unknown>,
): number | null {
  const direct = pickNum(
    body,
    'quantity',
    'sentQty',
    'readyQty',
    'passedQty',
    'orderedQty',
  );
  if (direct !== null) return direct;
  if (Array.isArray(body.items)) {
    const sum = body.items.reduce((acc, it) => {
      const q = pickNum(
        asRecord(it),
        'quantity',
        'sentQty',
        'readyQty',
        'passedQty',
      );
      return acc + (q ?? 0);
    }, 0);
    if (sum > 0) return sum;
    return body.items.length;
  }
  if (Array.isArray(body.lines)) return body.lines.length;
  if (Array.isArray(body.breakdowns)) return body.breakdowns.length;
  return pickNum(res, 'quantity', 'sentQty', 'readyQty');
}

export function formatActivity(
  method: string,
  rawPath: string,
  rawBody: unknown,
  rawResponse: unknown,
): FormattedActivity {
  const cleanPath = rawPath.split('?')[0].replace(/\/+$/, '') || '/';
  const segments = cleanPath.split('/').filter(Boolean);
  const root = (segments[0] ?? '').toLowerCase();
  const body = asRecord(rawBody);
  const res = asRecord(rawResponse);

  const entityId =
    pickStr(res, 'id') ??
    segments.find((s) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
    ) ??
    null;

  const qty = extractQty(body, res);
  const defaultAction: FormattedActivity['action'] =
    method === 'POST' ? 'CREATE' : method === 'DELETE' ? 'DELETE' : 'UPDATE';

  const meta: Record<string, unknown> = {
    ...sanitizeMeta(body),
    ...(qty !== null ? { qty } : {}),
  };

  // ── Orders & Steps ────────────────────────────────────────
  if (root === 'orders') {
    const orderLabel =
      pickStr(res, 'orderNumber') ??
      pickStr(asRecord(res.order), 'orderNumber') ??
      pickStr(res, 'title') ??
      pickStr(body, 'title');

    // Step status change: PATCH /orders/:id/steps/:stepType
    if (segments[2] === 'steps' && segments[3] && segments[3] !== 'reorder') {
      const stepType = segments[3].toUpperCase();
      const stepAr = STEP_AR[stepType] ?? stepType;
      meta.stepType = stepType;

      if (segments[4] === 'note') {
        return {
          action: 'UPDATE',
          entityType: 'ORDER_STEP',
          entityId,
          summary: `عدّل ملاحظة مرحلة ${stepAr}`,
          meta,
        };
      }

      const status = pickStr(body, 'status') ?? pickStr(res, 'status');
      const statusAr = status
        ? (STEP_STATUS_AR[status] ?? status)
        : 'حالة جديدة';
      return {
        action: 'STEP_CHANGE',
        entityType: 'ORDER_STEP',
        entityId,
        summary: `نقل مرحلة ${stepAr} إلى "${statusAr}"`,
        meta,
      };
    }

    if (segments[2] === 'steps' && segments[3] === 'reorder') {
      return {
        action: 'STEP_CHANGE',
        entityType: 'ORDER_STEP',
        entityId,
        summary: 'أعاد ترتيب مراحل الموديل',
        meta,
      };
    }

    if (segments[2] === 'backfill') {
      return {
        action: method === 'DELETE' ? 'DELETE' : 'STEP_CHANGE',
        entityType: 'ORDER_STEP',
        entityId,
        summary:
          method === 'DELETE'
            ? 'تراجع عن تعبئة مراحل سابقة'
            : 'نفّذ تعبئة تلقائية لمراحل سابقة',
        meta,
      };
    }

    if (method === 'POST' && segments.length === 1) {
      return {
        action: 'CREATE',
        entityType: 'ORDER',
        entityId,
        summary: `أنشأ موديل/طلب جديد${orderLabel ? ` (${orderLabel})` : ''}`,
        meta,
      };
    }

    if (method === 'PATCH') {
      return {
        action: 'UPDATE',
        entityType: 'ORDER',
        entityId,
        summary: `عدّل بيانات الطلب${orderLabel ? ` (${orderLabel})` : ''}`,
        meta,
      };
    }

    if (method === 'DELETE') {
      return {
        action: 'DELETE',
        entityType: 'ORDER',
        entityId,
        summary: `حذف طلب${orderLabel ? ` (${orderLabel})` : ''}`,
        meta,
      };
    }
  }

  // ── Materials / Cloth / Accessories / Stock ───────────────
  if (root === 'materials' || cleanPath.includes('/materials')) {
    const kind = pickStr(body, 'kind') ?? pickStr(res, 'kind');
    const kindAr = kind ? (MATERIAL_KIND_AR[kind] ?? 'مادة') : 'القماش/المواد';
    const name =
      pickStr(res, 'name', 'customName') ?? pickStr(body, 'name', 'customName');

    if (cleanPath.includes('adjust')) {
      return {
        action: 'UPDATE',
        entityType: 'MATERIAL',
        entityId,
        summary: `سجّل تسوية مخزون${name ? ` (${name})` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('movement') || cleanPath.includes('stock')) {
      return {
        action: 'CREATE',
        entityType: 'STOCK',
        entityId,
        summary: `سجّل حركة مخزون${qty !== null ? ` (${qty})` : ''}${name ? ` - ${name}` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('variant')) {
      const color = pickStr(body, 'color') ?? pickStr(res, 'color');
      const verb =
        method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
      return {
        action: defaultAction,
        entityType: 'MATERIAL',
        entityId,
        summary: `${verb} لون ${kindAr}${color ? ` (${color})` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('prep')) {
      return {
        action: defaultAction,
        entityType: 'ACCESSORIES',
        entityId,
        summary: `حدّث تجهيز الإكسسوارات${qty !== null ? ` (${qty})` : ''}`,
        meta,
      };
    }

    const verb =
      method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'MATERIAL',
      entityId,
      summary: `${verb} ${kindAr}${name ? `: ${name}` : ''}${qty !== null && method === 'POST' ? ` (${qty})` : ''}`,
      meta,
    };
  }

  // ── Production (cutting, ironing, packaging, fitting, qc, holds) ──
  if (
    root === 'production' ||
    cleanPath.includes('cutting') ||
    cleanPath.includes('ironing') ||
    cleanPath.includes('packaging') ||
    cleanPath.includes('fitting') ||
    cleanPath.includes('quality') ||
    cleanPath.includes('hold')
  ) {
    if (cleanPath.includes('cutting')) {
      return {
        action: defaultAction,
        entityType: 'CUTTING',
        entityId,
        summary:
          method === 'DELETE'
            ? 'حذف سجل قص'
            : `سجّل قص${qty !== null ? ` ${qty} قطعة` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('packaging')) {
      return {
        action: defaultAction,
        entityType: 'IRONING',
        entityId,
        summary: `سجّل امبلاج${qty !== null ? ` ${qty} قطعة` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('ironing')) {
      return {
        action: defaultAction,
        entityType: 'IRONING',
        entityId,
        summary: `سجّل كوي${qty !== null ? ` ${qty} قطعة` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('fitting')) {
      return {
        action: defaultAction,
        entityType: 'ACCESSORY_FITTING',
        entityId,
        summary: `سجّل تركيب إكسسوارات${qty !== null ? ` ${qty} قطعة` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('quality') || cleanPath.includes('qc')) {
      const passed = pickNum(body, 'passedQty');
      const rejected = pickNum(body, 'rejectedQty');
      return {
        action: defaultAction,
        entityType: 'FINAL_CHECK',
        entityId,
        summary: `سجّل فحص نهائي${passed !== null ? ` (ناجح ${passed}${rejected ? ` / مرفوض ${rejected}` : ''})` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('hold')) {
      const resolved = cleanPath.includes('resolve');
      return {
        action: resolved ? 'STATUS_CHANGE' : defaultAction,
        entityType: 'HOLD',
        entityId,
        summary: resolved
          ? 'أغلق تعليق/تعديل'
          : `أضاف تعليق/تعديل${qty !== null ? ` (${qty} قطعة)` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('lines')) {
      const verb =
        method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
      return {
        action: defaultAction,
        entityType: 'ORDER_LINE',
        entityId,
        summary: `${verb} بنود إنتاج${qty !== null ? ` (${qty})` : ''}`,
        meta,
      };
    }
  }

  // ── Workshops ─────────────────────────────────────────────
  if (root === 'workshops' || cleanPath.includes('workshop')) {
    const wsName = pickStr(res, 'name') ?? pickStr(body, 'name');
    if (cleanPath.includes('receipt')) {
      return {
        action: 'CREATE',
        entityType: 'WORKSHOP',
        entityId,
        summary: `استلم دفعة من مشغل${qty !== null ? ` (${qty} قطعة)` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('batch')) {
      return {
        action: defaultAction,
        entityType: 'WORKSHOP',
        entityId,
        summary: `أرسل دفعة إلى مشغل${qty !== null ? ` (${qty} قطعة)` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('transfer')) {
      return {
        action: 'STEP_CHANGE',
        entityType: 'WORKSHOP',
        entityId,
        summary: `حوّل قطع بين مراحل المشاغل${qty !== null ? ` (${qty} قطعة)` : ''}`,
        meta,
      };
    }
    if (cleanPath.includes('ledger') || cleanPath.includes('payment')) {
      return {
        action: defaultAction,
        entityType: 'FINANCE',
        entityId,
        summary: 'سجّل قيد/دفعة مالية لمشغل',
        meta,
      };
    }
    const verb =
      method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'WORKSHOP',
      entityId,
      summary: `${verb} مشغل${wsName ? `: ${wsName}` : ''}`,
      meta,
    };
  }

  // ── Design (Patterns & Samples) ───────────────────────────
  if (
    root === 'design' ||
    cleanPath.includes('pattern') ||
    cleanPath.includes('sample')
  ) {
    if (cleanPath.includes('sample')) {
      const decision = pickStr(body, 'status');
      if (decision) {
        return {
          action: 'STATUS_CHANGE',
          entityType: 'SAMPLE',
          entityId,
          summary: `حدّث حالة المسطرة إلى ${decision === 'APPROVED' ? 'مقبولة' : decision === 'REJECTED' ? 'مرفوضة' : decision}`,
          meta,
        };
      }
      const verb =
        method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
      return {
        action: defaultAction,
        entityType: 'SAMPLE',
        entityId,
        summary: `${verb} مسطرة/عينة`,
        meta,
      };
    }
    const verb =
      method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'PATTERN',
      entityId,
      summary: `${verb} باترون`,
      meta,
    };
  }

  // ── Delivery & Returns ────────────────────────────────────
  if (
    root === 'delivery' ||
    cleanPath.includes('deliver') ||
    cleanPath.includes('return')
  ) {
    const isReturn = cleanPath.includes('return');
    return {
      action: defaultAction,
      entityType: 'DELIVERY',
      entityId,
      summary: isReturn
        ? `سجّل مرتجع${qty !== null ? ` (${qty} قطعة)` : ''}`
        : `سجّل تسليم${qty !== null ? ` (${qty} قطعة)` : ''}`,
      meta,
    };
  }

  // ── Customers / Finance / Notes / Attachments / Users ─────
  if (root === 'customers') {
    const name = pickStr(res, 'name') ?? pickStr(body, 'name');
    const verb =
      method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'CUSTOMER',
      entityId,
      summary: `${verb} زبون${name ? `: ${name}` : ''}`,
      meta,
    };
  }

  if (root === 'finance') {
    const verb =
      method === 'POST' ? 'سجّل' : method === 'DELETE' ? 'حذف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'FINANCE',
      entityId,
      summary: `${verb} حركة مالية`,
      meta,
    };
  }

  if (root === 'notes') {
    const verb =
      method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'NOTE',
      entityId,
      summary: `${verb} ملاحظة عامة`,
      meta,
    };
  }

  if (root === 'attachments') {
    return {
      action: defaultAction,
      entityType: 'ATTACHMENT',
      entityId,
      summary: method === 'DELETE' ? 'حذف مرفق/صورة' : 'رفع مرفق/صورة',
      meta,
    };
  }

  if (root === 'users') {
    const name =
      pickStr(res, 'fullName', 'username') ??
      pickStr(body, 'fullName', 'username');
    const verb =
      method === 'POST' ? 'أضاف' : method === 'DELETE' ? 'حذف/أوقف' : 'عدّل';
    return {
      action: defaultAction,
      entityType: 'USER',
      entityId,
      summary: `${verb} موظف${name ? `: ${name}` : ''}`,
      meta,
    };
  }

  // ── Generic fallback so nothing is ever missed ────────────
  const verb =
    method === 'POST' ? 'إضافة' : method === 'DELETE' ? 'حذف' : 'تعديل';
  return {
    action: defaultAction,
    entityType: root ? root.toUpperCase() : 'SYSTEM',
    entityId,
    summary: `${verb} في ${cleanPath}`,
    meta,
  };
}
