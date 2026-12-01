import { Pressable, Text, View } from "react-native";

import { styles } from "@/styles/edit-delete-actions.styles";

interface EditDeleteActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  disabled?: boolean;
  showDivider?: boolean;
}

export function EditDeleteActions({
  onEdit,
  onDelete,
  editLabel = "تعديل",
  deleteLabel = "حذف",
  disabled = false,
  showDivider = true,
}: EditDeleteActionsProps) {
  return (
    <View style={showDivider ? styles.wrapper : undefined}>
      <View style={styles.row}>
        {onEdit ? (
          <Pressable
            style={[styles.editBtn, disabled && styles.disabled]}
            disabled={disabled}
            onPress={onEdit}
          >
            <Text style={styles.editBtnText}>{editLabel}</Text>
          </Pressable>
        ) : null}

        {onDelete ? (
          <Pressable
            style={[styles.deleteBtn, disabled && styles.disabled]}
            disabled={disabled}
            onPress={onDelete}
          >
            <Text style={styles.deleteBtnText}>{deleteLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
