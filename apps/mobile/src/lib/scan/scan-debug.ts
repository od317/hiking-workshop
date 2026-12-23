type ScanDebugDetails = Record<string, unknown>;

export function scanDebug(event: string, details?: ScanDebugDetails) {
  if (!__DEV__) return;
  console.log(`[sheet-scan] ${event}`, details ?? {});
}

export function scanDebugError(
  event: string,
  error: unknown,
  details?: ScanDebugDetails,
) {
  if (!__DEV__) return;
  const errorDetails =
    error instanceof Error
      ? { name: error.name, message: error.message }
      : { type: typeof error };
  console.error(`[sheet-scan] ${event}`, {
    ...details,
    error: errorDetails,
  });
}
