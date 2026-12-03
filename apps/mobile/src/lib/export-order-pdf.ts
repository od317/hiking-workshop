import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { OrderDetail } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { tokenStorage } from "@/lib/token-storage";

function sanitizePdfFileName(
  title?: string | null,
  note?: string | null,
  fallback = "order",
): string {
  const source = (title?.trim() || note?.trim() || fallback)
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  const base = source || fallback;
  return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await tokenStorage.getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function refreshTokenIfPossible(): Promise<string | null> {
  const refreshToken = await tokenStorage.getRefreshToken();
  if (!refreshToken) return null;

  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    await tokenStorage.clear();
    return null;
  }

  const data = (await res.json()) as {
    accessToken: string;
    refreshToken: string;
  };
  await tokenStorage.setTokens(data.accessToken, data.refreshToken);
  return data.accessToken;
}

export async function exportOrderToPdf(orderId: string): Promise<void> {
  const pdfUrl = `${API_URL}/orders/${orderId}/pdf`;

  const orderMeta = await apiFetch<
    Pick<OrderDetail, "id" | "orderNumber" | "title" | "note">
  >(`/orders/${orderId}`).catch(() => null);

  const fileName = sanitizePdfFileName(
    orderMeta?.title,
    orderMeta?.note,
    orderMeta?.orderNumber || orderId,
  );

  if (Platform.OS === "web") {
    let headers = await getAuthHeaders();
    let res = await fetch(pdfUrl, { headers });

    if (res.status === 401) {
      const nextToken = await refreshTokenIfPossible();
      if (nextToken) {
        headers = { Authorization: `Bearer ${nextToken}` };
        res = await fetch(pdfUrl, { headers });
      }
    }

    if (!res.ok) {
      throw new ApiError(res.status, `تعذر تحميل ملف PDF (${res.status})`);
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(objectUrl);
    return;
  }

  const destDir = new Directory(Paths.cache, "order-pdfs");
  if (!destDir.exists) {
    destDir.create({ intermediates: true });
  }

  const targetFile = new File(destDir, fileName);
  if (targetFile.exists) {
    targetFile.delete();
  }

  let headers = await getAuthHeaders();
  let downloaded: File;

  try {
    downloaded = await File.downloadFileAsync(pdfUrl, targetFile, { headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("status: 401")) {
      const nextToken = await refreshTokenIfPossible();
      if (nextToken) {
        if (targetFile.exists) targetFile.delete();
        headers = { Authorization: `Bearer ${nextToken}` };
        downloaded = await File.downloadFileAsync(pdfUrl, targetFile, {
          headers,
        });
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }

  if (!downloaded.exists || (downloaded.size ?? 0) === 0) {
    throw new Error("ملف PDF المحمّل فارغ أو غير موجود");
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(downloaded.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: fileName,
    });
  } else {
    await Print.printAsync({ uri: downloaded.uri });
  }
}
