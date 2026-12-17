import type { PluginSurfaceProps, SettingsState } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput, SettingsSection, SettingsSelect } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { Text } from "react-native";
import * as contracts from "../shared/contracts.ts";
import { PLUGIN_ID } from "../shared/identity.ts";
import { settingsDocument } from "../shared/settings.ts";
import { GuideAgentSettings } from "./guide-agent-settings.tsx";
import { fontSizes, leading, spacing } from "./theme.ts";

type Saved = Extract<SettingsState<typeof settingsDocument.schema>, { status: "ready" }>;

export function GuidedReviewSettings({ theme }: PluginSurfaceProps) {
  const settings = useSettings(settingsDocument);

  if (settings.status === "loading") {
    return <Note theme={theme} color={theme.colors.foregroundMuted}>Reading the settings…</Note>;
  }
  if (settings.status !== "ready") {
    return (
      <SettingsSection title="Settings">
        <Note theme={theme} color={theme.colors.statusDanger}>{settings.error}</Note>
        <SettingsCard>
          <SettingsAction label="Read them again" actionLabel="Reload" onPress={() => void settings.reload()} />
          {settings.status === "invalid" ? (
            <SettingsAction label="Restore the defaults" actionLabel="Reset" onPress={() => void settings.reset()} />
          ) : null}
        </SettingsCard>
      </SettingsSection>
    );
  }
  return (
    <>
      <ForgeClis theme={theme} settings={settings} />
      <GuideAgentSettings theme={theme} settings={settings} />
      <SyntaxThemeSetting theme={theme} settings={settings} />
    </>
  );
}

/**
 * A path is saved as typed: the store cannot tell whether it runs, and a start that cannot run it
 * says so in a sentence naming this setting.
 */
function ForgeClis({ theme, settings }: { theme: PluginSurfaceProps["theme"]; settings: Saved }) {
  const saved = settings.values.ghPath;
  // Held here and saved on purpose rather than on every keystroke, each of which would be a document.
  const [typed, setTyped] = useState(saved);
  const savedGlab = settings.values.glabPath;
  const [typedGlab, setTypedGlab] = useState(savedGlab);
  // One save error for the document, shown under the path whose save failed.
  const [lastSaved, setLastSaved] = useState<"gh" | "glab">("gh");

  return (
    <SettingsSection title="Forge CLIs">
      <SettingsCard>
        <SettingsInput
          label="gh path"
          hint="A command on the daemon's PATH, or an absolute path"
          error={lastSaved === "gh" ? settings.saveError : null}
          initialValue={saved}
          placeholder="gh"
          disabled={settings.saving}
          onChangeText={setTyped}
        />
        <SettingsAction
          label="Use this gh"
          actionLabel={settings.saving ? "Saving…" : "Save"}
          disabled={settings.saving || typed === saved}
          onPress={() => {
            setLastSaved("gh");
            void settings.save({ ...settings.values, ghPath: typed }, settings.revision);
          }}
        />
        <SettingsInput
          label="glab path"
          hint="A command on the daemon's PATH, or an absolute path"
          error={lastSaved === "glab" ? settings.saveError : null}
          initialValue={savedGlab}
          placeholder="glab"
          disabled={settings.saving}
          onChangeText={setTypedGlab}
        />
        <SettingsAction
          label="Use this glab"
          actionLabel={settings.saving ? "Saving…" : "Save"}
          disabled={settings.saving || typedGlab === savedGlab}
          onPress={() => {
            setLastSaved("glab");
            void settings.save({ ...settings.values, glabPath: typedGlab }, settings.revision);
          }}
        />
      </SettingsCard>
      <Note theme={theme} color={theme.colors.foregroundMuted}>
        The daemon runs gh and glab with its own PATH, which is often shorter than your shell's. If a start says one
        could not run, put the output of `command -v gh` or `command -v glab` here. Both use the logins you already
        have.
      </Note>
    </SettingsSection>
  );
}

function Note({ theme, color, children }: { theme: PluginSurfaceProps["theme"]; color: string; children: React.ReactNode }) {
  const fontSize = fontSizes(theme);
  return (
    <Text style={{ color, fontSize: fontSize.sm, lineHeight: leading(fontSize.sm), marginTop: spacing[2] }}>{children}</Text>
  );
}

/** Paseo's syntax themes, which the server lists, since the client bundle cannot take the package that has them. */
function SyntaxThemeSetting({ theme, settings }: { theme: PluginSurfaceProps["theme"]; settings: Saved }) {
  const listSyntaxThemes = useRpc(contracts.listSyntaxThemes);
  const themes = useQuery({
    queryKey: [PLUGIN_ID, "syntax-themes"],
    queryFn: () => listSyntaxThemes({}),
    staleTime: Number.POSITIVE_INFINITY,
  });
  return (
    <SettingsSection title="Diffs">
      {themes.isError ? <Note theme={theme} color={theme.colors.statusDanger}>{themes.error instanceof Error ? themes.error.message : String(themes.error)}</Note> : null}
      <SettingsCard>
        <SettingsSelect
          label="Syntax theme"
          hint="The one picked under Appearance in Paseo's settings, which plugins cannot read"
          value={settings.values.syntaxTheme}
          options={(themes.data?.themes ?? []).map(({ id, label }) => ({ value: id, label }))}
          disabled={settings.saving || themes.data === undefined}
          onValueChange={(syntaxTheme) => void settings.save({ ...settings.values, syntaxTheme }, settings.revision)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
