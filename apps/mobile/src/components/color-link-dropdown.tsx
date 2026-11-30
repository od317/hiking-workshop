import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { styles } from "@/styles/color-link-dropdown.styles";
import { colors } from "@/styles/theme";

export interface ColorLinkOption {
  id: string;
  label: string;
  meta?: string | null;
}

export interface ColorLinkGroup {
  id: string;
  title: string;
  options: ColorLinkOption[];
}

interface ColorLinkDropdownProps {
  title: string;
  groups: ColorLinkGroup[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  defaultExpanded?: boolean;
}

export function ColorLinkDropdown({
  title,
  groups,
  selectedIds,
  onToggle,
  onRemove,
  defaultExpanded = false,
}: ColorLinkDropdownProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);

  const nonEmptyGroups = groups.filter((g) => g.options.length > 0);
  if (nonEmptyGroups.length === 0) return null;

  // Deduplicate selected options for display chips
  const selectedChips: Array<{ id: string; label: string }> = [];
  const seenChipIds = new Set<string>();
  for (const g of nonEmptyGroups) {
    for (const opt of g.options) {
      if (selectedIds.includes(opt.id) && !seenChipIds.has(opt.id)) {
        seenChipIds.add(opt.id);
        selectedChips.push({
          id: opt.id,
          label: `${g.title} — ${opt.label}`,
        });
      }
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable
        style={styles.header}
        onPress={() => setExpanded((prev) => !prev)}
      >
        <View style={styles.headerTitleRow}>
          <Ionicons
            name="warning-outline"
            size={15}
            color={colors.warning.icon}
          />
          <Text style={styles.headerTitle}>{title}</Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-down" : "chevron-back"}
          size={14}
          color={colors.warning.title}
          style={styles.chevron}
        />
      </Pressable>

      {/* Chosen options with one-tap remove */}
      {selectedChips.length > 0 ? (
        <View style={styles.selectedWrap}>
          {selectedChips.map((chip) => (
            <View key={chip.id} style={styles.selectedChip}>
              <View style={styles.dot} />
              <Text style={styles.selectedChipText}>{chip.label}</Text>
              <Pressable onPress={() => onRemove(chip.id)} hitSlop={6}>
                <Ionicons name="close" size={13} color={colors.remove} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {/* Level 1: Material groups -> tap one to expand its colors */}
      {expanded ? (
        <View style={styles.groupList}>
          {nonEmptyGroups.map((group) => {
            const isGroupOpen = openGroupId === group.id;
            const selectedInGroup = group.options.filter((o) =>
              selectedIds.includes(o.id),
            ).length;

            return (
              <View key={group.id} style={styles.groupBlock}>
                <Pressable
                  style={styles.groupRow}
                  onPress={() =>
                    setOpenGroupId((curr) =>
                      curr === group.id ? null : group.id,
                    )
                  }
                >
                  <View style={styles.groupRight}>
                    <View style={styles.dot} />
                    <Text style={styles.groupTitle}>{group.title}</Text>
                    <Text style={styles.groupCount}>
                      ({group.options.length}
                      {selectedInGroup > 0 ? ` • محدد ${selectedInGroup}` : ""})
                    </Text>
                  </View>
                  <Ionicons
                    name={isGroupOpen ? "chevron-down" : "chevron-back"}
                    size={14}
                    color={colors.warning.title}
                    style={styles.chevron}
                  />
                </Pressable>

                {/* Level 2: Colors under this material */}
                {isGroupOpen ? (
                  <View style={styles.colorsList}>
                    {group.options.map((opt) => {
                      const isSelected = selectedIds.includes(opt.id);
                      return (
                        <Pressable
                          key={`${group.id}-${opt.id}`}
                          style={[
                            styles.optionRow,
                            isSelected && styles.optionRowActive,
                          ]}
                          onPress={() => onToggle(opt.id)}
                        >
                          <View style={styles.optionRight}>
                            <View style={styles.dot} />
                            <Text
                              style={[
                                styles.optionLabel,
                                isSelected && styles.optionLabelActive,
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </View>

                          {opt.meta ? (
                            <Text style={styles.optionMeta}>{opt.meta}</Text>
                          ) : isSelected ? (
                            <Ionicons
                              name="checkmark"
                              size={14}
                              color={colors.warning.action}
                            />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
