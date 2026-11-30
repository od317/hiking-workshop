import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { palette, styles } from "@/styles/color-link-dropdown.styles";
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

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const toArabic = (n: number) =>
  String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);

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

  const firstWithOptions = groups.find((g) => g.options.length > 0);
  if (!firstWithOptions) return null;

  // The first group with options is selected until the user picks another
  const activeId = openGroupId ?? firstWithOptions.id;
  const activeGroup = groups.find((g) => g.id === activeId) ?? firstWithOptions;

  // Deduplicate selected options for the chips
  const selectedChips: Array<{ id: string; label: string }> = [];
  const seen = new Set<string>();
  for (const g of groups) {
    for (const opt of g.options) {
      if (selectedIds.includes(opt.id) && !seen.has(opt.id)) {
        seen.add(opt.id);
        selectedChips.push({ id: opt.id, label: `${g.title} — ${opt.label}` });
      }
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.header} onPress={() => setExpanded((p) => !p)}>
        <Text style={styles.headerTitle}>{title}</Text>
        <Ionicons
          name={expanded ? "chevron-down" : "chevron-back"}
          size={14}
          color={palette.accent}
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

      {expanded ? (
        <>
          {/* Tabs: material groups */}
          <View style={styles.tabsRow}>
            {groups.map((group) => {
              const isActive = group.id === activeGroup.id;
              const isEmpty = group.options.length === 0;
              return (
                <Pressable
                  key={group.id}
                  disabled={isEmpty}
                  onPress={() => setOpenGroupId(group.id)}
                  style={[
                    styles.tab,
                    isActive && styles.tabActive,
                    isEmpty && styles.tabDisabled,
                  ]}
                >
                  <Text
                    style={[styles.tabText, isActive && styles.tabTextActive]}
                  >
                    {group.title}
                  </Text>
                  <View style={[styles.badge, isActive && styles.badgeActive]}>
                    <Text
                      style={[
                        styles.badgeText,
                        isActive && styles.badgeTextActive,
                      ]}
                    >
                      {isEmpty ? "-" : toArabic(group.options.length)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Options of the active tab */}
          <View style={styles.optionsList}>
            {activeGroup.options.map((opt) => {
              const isSelected = selectedIds.includes(opt.id);
              return (
                <Pressable
                  key={`${activeGroup.id}-${opt.id}`}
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
                      color={palette.accent}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}
