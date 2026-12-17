import type { PluginTheme } from "@getpaseo/plugin";
import { TextInput } from "@getpaseo/plugin/client/ui";
import React from "react";
import { Platform } from "react-native";
import { fontSizes, leading, radius, spacing } from "./theme.ts";

const MONOSPACE = Platform.select({ ios: "Menlo", default: "monospace" });

export function JsonBox({
  theme,
  value,
  onChangeText,
  placeholder,
}: {
  theme: PluginTheme;
  value: string;
  /** Leave out for a read-only box. */
  onChangeText?: (text: string) => void;
  placeholder?: string;
}) {
  const { code } = fontSizes(theme);
  return (
    <TextInput
      multiline
      value={value}
      editable={onChangeText !== undefined}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.foregroundMuted}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      accessibilityLabel={placeholder ?? "Exported settings"}
      style={{
        minHeight: 160,
        maxHeight: 360,
        padding: spacing[3],
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: radius.lg,
        backgroundColor: theme.colors.surface1,
        color: theme.colors.foreground,
        fontFamily: MONOSPACE,
        fontSize: code,
        lineHeight: leading(code),
        textAlignVertical: "top",
      }}
    />
  );
}
