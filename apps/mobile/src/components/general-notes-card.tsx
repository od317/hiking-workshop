import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { confirmDialog } from "@/components/confirm-modal";
import { GeneralNote } from "@/lib/api";
import { ApiError, apiFetch } from "@/lib/api-client";
import { colors, fonts, radius, rtl, spacing } from "@/styles/theme";

export const GENERAL_NOTES_QUERY_KEY = ["general-notes"] as const;

const MAX_LENGTH = 500;
const pad = (n: number) => String(n).padStart(2, "0");

function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function GeneralNotesCard() {
  const qc = useQueryClient();
  const [composerOpen, setComposerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [draft, setDraft] = useState("");

  const { data: notes = [], isLoading } = useQuery({
    queryKey: GENERAL_NOTES_QUERY_KEY,
    queryFn: () => apiFetch<GeneralNote[]>("/notes"),
  });

  const createNote = useMutation({
    mutationFn: (content: string) =>
      apiFetch<GeneralNote>("/notes", {
        method: "POST",
        body: { content },
      }),
    onSuccess: (created) => {
      qc.setQueryData<GeneralNote[]>(GENERAL_NOTES_QUERY_KEY, (prev = []) => [
        created,
        ...prev,
      ]);
      setDraft("");
      setComposerOpen(false);
      setCollapsed(false);
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الحفظ",
        err instanceof ApiError ? err.message : "حدث خطأ أثناء إضافة الملاحظة",
      );
    },
  });

  const removeNote = useMutation({
    mutationFn: (noteId: string) =>
      apiFetch(`/notes/${noteId}`, { method: "DELETE" }),
    onSuccess: (_data, noteId) => {
      qc.setQueryData<GeneralNote[]>(GENERAL_NOTES_QUERY_KEY, (prev = []) =>
        prev.filter((n) => n.id !== noteId),
      );
    },
    onError: (err) => {
      Alert.alert(
        "تعذر الإزالة",
        err instanceof ApiError ? err.message : "حدث خطأ أثناء إزالة الملاحظة",
      );
    },
  });

  const handleSave = () => {
    const clean = draft.trim();
    if (!clean || createNote.isPending) return;
    createNote.mutate(clean);
  };

  const handleMarkDone = (note: GeneralNote) => {
    void confirmDialog({
      title: "إنهاء الملاحظة",
      message: `هل انتهيت من هذه الملاحظة وتريد إزالتها؟\n\n"${note.content}"`,
      confirmText: "تم، إزالة",
      cancelText: "تراجع",
      tone: "primary",
      iconName: "checkmark-circle",
      onConfirm: async () => {
        await removeNote.mutateAsync(note.id).catch(() => {});
      },
    });
  };

  const canSave = draft.trim().length > 0 && !createNote.isPending;

  return (
    <View style={s.card}>
      {/* Header */}
      <View style={s.header}>
        <Pressable
          style={s.titleGroup}
          onPress={() => notes.length > 0 && setCollapsed((v) => !v)}
        >
          <View style={s.iconWrap}>
            <Ionicons
              name="document-text-outline"
              size={16}
              color={colors.primary}
            />
          </View>
          <Text style={s.title}>ملاحظات عامة</Text>
          {notes.length > 0 ? (
            <View style={s.countPill}>
              <Text style={s.countText}>{notes.length}</Text>
            </View>
          ) : null}
          {notes.length > 0 ? (
            <Ionicons
              name={collapsed ? "chevron-down" : "chevron-up"}
              size={16}
              color={colors.textMuted}
            />
          ) : null}
        </Pressable>

        <Pressable
          style={[s.addBtn, composerOpen && s.addBtnActive]}
          onPress={() => {
            setComposerOpen((v) => !v);
            setCollapsed(false);
          }}
        >
          <Ionicons
            name={composerOpen ? "close" : "add"}
            size={15}
            color={composerOpen ? colors.textSecondary : colors.primary}
          />
          <Text style={[s.addBtnText, composerOpen && s.addBtnTextActive]}>
            {composerOpen ? "إلغاء" : "إضافة"}
          </Text>
        </Pressable>
      </View>

      {/* Inline Add Composer */}
      {composerOpen ? (
        <View style={s.composerBox}>
          <TextInput
            style={s.input}
            placeholder="اكتب ملاحظة سريعة للورشة..."
            placeholderTextColor={colors.textMuted}
            value={draft}
            onChangeText={(t) => setDraft(t.slice(0, MAX_LENGTH))}
            multiline
            maxLength={MAX_LENGTH}
            textAlign="right"
            autoFocus
          />

          <View style={s.composerFooter}>
            <Text style={s.counter}>
              {draft.length} / {MAX_LENGTH}
            </Text>

            <Pressable
              style={[s.saveBtn, !canSave && s.saveBtnDisabled]}
              disabled={!canSave}
              onPress={handleSave}
            >
              {createNote.isPending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                  <Text style={s.saveBtnText}>حفظ</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Notes List */}
      {isLoading ? (
        <ActivityIndicator
          style={{ marginVertical: 12 }}
          size="small"
          color={colors.primary}
        />
      ) : notes.length === 0 ? (
        !composerOpen ? (
          <Text style={s.emptyText}>
            لا توجد ملاحظات حالياً — اضغط "إضافة" لتسجيل ملاحظة
          </Text>
        ) : null
      ) : collapsed ? null : (
        <View style={s.list}>
          {notes.map((note) => (
            <View key={note.id} style={s.noteRow}>
              <View style={s.noteMain}>
                <Text style={s.noteContent}>{note.content}</Text>
                <Text style={s.noteMeta}>
                  {note.createdBy.fullName} · {formatShortDate(note.createdAt)}
                </Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  s.doneBtn,
                  pressed && { opacity: 0.75 },
                ]}
                hitSlop={6}
                disabled={removeNote.isPending}
                onPress={() => handleMarkDone(note)}
              >
                <Text style={s.doneBtnText}>إتمام</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.60)",
    padding: 14,
    gap: 10,
    boxShadow: "0px 2px 12px 0px rgba(58, 48, 42, 0.04)",
  },
  header: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  titleGroup: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  countPill: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.primary,
  },
  addBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#DBEAFE",
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.22)",
  },
  addBtnActive: {
    backgroundColor: "#F5F6F6",
    borderColor: colors.border,
  },
  addBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.primary,
  },
  addBtnTextActive: {
    color: colors.textSecondary,
  },

  composerBox: {
    backgroundColor: "#F7F9FC",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.22)",
    padding: 10,
    gap: 8,
  },
  input: {
    minHeight: 62,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textBody,
    textAlignVertical: "top",
    writingDirection: "rtl",
  },
  composerFooter: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
  },
  counter: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
  },
  saveBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: "#FFFFFF",
  },

  list: {
    gap: 8,
  },
  noteRow: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: "#F7F9FC",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E3E8EF",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noteMain: {
    flex: 1,
    minWidth: 0,
    alignItems: rtl.alignStart,
    gap: 4,
  },
  noteContent: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  noteMeta: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
    writingDirection: "rtl",
  },
  doneBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "rgba(15, 157, 88, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(15, 157, 88, 0.25)",
    flexShrink: 0,
  },
  doneBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.ok,
  },

  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: 6,
    writingDirection: "rtl",
  },
});
