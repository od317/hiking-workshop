import { apiFetch } from "./api-client";

export type UserRole = "admin" | "employee";

export interface EmployeeSummary {
  id: string;
  username: string;
  fullName: string;
  role: UserRole | string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  totalActivities: number;
  todayActivities: number;
  lastActivityAt: string | null;
}

export interface EmployeeDetail extends EmployeeSummary {
  breakdown: Array<{ entityType: string; count: number }>;
}

export interface ActivityLogItem {
  id: string;
  userId: string;
  action:
    "CREATE" | "UPDATE" | "DELETE" | "STEP_CHANGE" | "STATUS_CHANGE" | string;
  method: string;
  path: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  meta: Record<string, unknown> | null;
  createdAt: string;
  user: {
    id: string;
    username: string;
    fullName: string;
    role: string;
  };
}

export interface ActivityListResponse {
  items: ActivityLogItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateEmployeePayload {
  username: string;
  password: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
}

export interface UpdateEmployeePayload {
  username?: string;
  password?: string;
  fullName?: string;
  role?: UserRole;
  isActive?: boolean;
}

export interface ActivityFilterParams {
  from?: string;
  to?: string;
  entityType?: string;
  action?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

function toQueryString(params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && String(v).trim() !== "") {
      sp.set(k, String(v).trim());
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const employeesApi = {
  list: (search?: string) =>
    apiFetch<EmployeeSummary[]>(`/users${toQueryString({ search })}`),

  getOne: (id: string) => apiFetch<EmployeeDetail>(`/users/${id}`),

  create: (body: CreateEmployeePayload) =>
    apiFetch<EmployeeSummary>("/users", { method: "POST", body }),

  update: (id: string, body: UpdateEmployeePayload) =>
    apiFetch<EmployeeSummary>(`/users/${id}`, { method: "PATCH", body }),

  remove: (id: string) =>
    apiFetch<{ deleted: boolean; deactivated: boolean; message?: string }>(
      `/users/${id}`,
      { method: "DELETE" },
    ),

  listAllActivities: (params: ActivityFilterParams = {}) =>
    apiFetch<ActivityListResponse>(
      `/users/activities${toQueryString({ ...params })}`,
    ),

  listUserActivities: (userId: string, params: ActivityFilterParams = {}) =>
    apiFetch<ActivityListResponse>(
      `/users/${userId}/activities${toQueryString({ ...params })}`,
    ),
};

export const ENTITY_LABELS_AR: Record<string, string> = {
  ORDER: "الطلبات",
  ORDER_STEP: "المراحل",
  ORDER_LINE: "بنود الإنتاج",
  MATERIAL: "القماش والمواد",
  STOCK: "المخزون",
  ACCESSORIES: "الإكسسوارات",
  CUTTING: "القص",
  WORKSHOP: "المشاغل",
  IRONING: "الكوي والامبلاج",
  ACCESSORY_FITTING: "تركيب الإكسسوارات",
  FINAL_CHECK: "الفحص النهائي",
  HOLD: "التعليقات",
  DELIVERY: "التسليم والمرتجع",
  PATTERN: "الباترون",
  SAMPLE: "المسطرة",
  CUSTOMER: "الزبائن",
  FINANCE: "المالية",
  NOTE: "الملاحظات",
  ATTACHMENT: "المرفقات",
  USER: "الموظفون",
};

export const ACTION_META: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  CREATE: { label: "إضافة", bg: "#DCFCE7", color: "#15803D" },
  UPDATE: { label: "تعديل", bg: "#DBEAFE", color: "#1D4ED8" },
  DELETE: { label: "حذف", bg: "#FEE2E2", color: "#DC2626" },
  STEP_CHANGE: { label: "نقل مرحلة", bg: "#FEF3C7", color: "#B45309" },
  STATUS_CHANGE: { label: "تغيير حالة", bg: "#EDE9FE", color: "#6D28D9" },
};

export function formatActivityDateTime(iso?: string | null): string {
  if (!iso) return "لا يوجد نشاط بعد";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}
