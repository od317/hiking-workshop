import { API_URL } from "@/lib/api-client";

/**
 * Public URL of an attachment.
 *
 * The API serves uploaded files statically at /uploads/<key> (main.ts), and
 * attachments nested inside other responses (e.g. order-material breakdowns)
 * are raw rows with `key` but no `url`. Returns null when there is nothing to
 * show, so callers can render a fallback instead of a broken image.
 */
export function getAttachmentUrl(
  att?: { id?: string; key?: string; url?: string } | null,
): string | null {
  if (!att) return null;
  if (att.url) {
    return att.url.startsWith("http") ? att.url : `${API_URL}${att.url}`;
  }
  if (att.key) return `${API_URL}/uploads/${att.key}`;
  return null;
}
