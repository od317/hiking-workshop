import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { decodePhoto } from "@/lib/scan/decodePhoto";
import { readSheet } from "@/lib/scan/readSheet";
import { scanDebug, scanDebugError } from "@/lib/scan/scan-debug";
import type { ReviewableScanResult } from "@/lib/scan/scan-draft";
import { pickPhoto } from "@/lib/pick-photo";
import { colors } from "@/styles/theme";
import { styles } from "@/styles/order-materials.styles";

export function OrderSheetScanButton({
  onScanResult,
}: {
  onScanResult: (result: ReviewableScanResult) => void;
}) {
  const [scanning, setScanning] = useState(false);

  const scanOrderSheet = async () => {
    const scanStartedAt = Date.now();
    let stage = "photo-selection";
    scanDebug("scan.started");
    setScanning(true);
    try {
      const uri = await pickPhoto();
      if (!uri) {
        scanDebug("scan.cancelled", {
          stage,
          durationMs: Date.now() - scanStartedAt,
        });
        return;
      }

      stage = "image-decode";
      const decodeStartedAt = Date.now();
      const image = await decodePhoto(uri);
      scanDebug("image.decoded", {
        width: image.width,
        height: image.height,
        durationMs: Date.now() - decodeStartedAt,
      });

      stage = "sheet-read";
      const readStartedAt = Date.now();
      const result = readSheet(image);
      const readDetails = {
        verdict: result.verdict,
        durationMs: Date.now() - readStartedAt,
        totalDurationMs: Date.now() - scanStartedAt,
      };
      if (result.verdict === "retake") {
        scanDebug("sheet.retake-required", {
          ...readDetails,
          reason: result.reason,
        });
        Alert.alert(
          "تعذر قراءة الورقة",
          result.reason === "WRONG_SHEET"
            ? "هذه ليست ورقة مواد الطلب المطبوعة بالإصدار v3."
            : "أظهر زوايا الورقة السوداء الأربع كاملة وصوّرها من الأعلى.",
        );
        return;
      }

      scanDebug("sheet.read", {
        ...readDetails,
        markedCount: result.marked.length,
        unsureCount: result.unsure.length,
      });
      stage = "open-review";
      onScanResult(result);
      scanDebug("review.callback-dispatched");
    } catch (error) {
      scanDebugError("scan.failed", error, {
        stage,
        durationMs: Date.now() - scanStartedAt,
      });
      Alert.alert(
        "تعذر مسح الورقة",
        error instanceof Error ? error.message : "حدث خطأ أثناء قراءة الصورة",
      );
    } finally {
      setScanning(false);
    }
  };

  return (
    <Pressable
      style={[styles.scanBtn, scanning && { opacity: 0.6 }]}
      disabled={scanning}
      onPress={scanOrderSheet}
    >
      {scanning ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          <Ionicons name="scan-outline" size={16} color={colors.primary} />
          <Text style={styles.scanBtnText}>مسح ورقة مواد الطلب</Text>
        </>
      )}
    </Pressable>
  );
}
