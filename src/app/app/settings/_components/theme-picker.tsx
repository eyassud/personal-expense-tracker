"use client";

import { Display, Moon, Sun } from "@gravity-ui/icons";
import { ToggleButton, ToggleButtonGroup, type Key } from "@heroui/react";
import { useTheme } from "next-themes";
import { use } from "react";
import { browser } from "react-dom";

const THEMES = ["light", "system", "dark"] as const;
type ThemeChoice = (typeof THEMES)[number];

function isThemeChoice(key: Key | undefined): key is ThemeChoice {
  return THEMES.includes(key as ThemeChoice);
}

/**
 * Light / System / Dark (docs/UI.md §2.3, §4.7). Applies immediately; next-themes
 * keeps the choice in this browser. The saved theme is unknown on the server, so
 * this renders only in the browser: wrap it in <Suspense> with a Skeleton.
 */
export function ThemePicker() {
  use(browser("The theme choice is stored in the browser."));
  const { theme, setTheme } = useTheme();
  const selected: ThemeChoice = isThemeChoice(theme) ? theme : "system";

  return (
    <ToggleButtonGroup
      aria-label="Theme"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[selected]}
      onSelectionChange={(keys) => {
        const [key] = keys;
        if (isThemeChoice(key)) setTheme(key);
      }}
    >
      <ToggleButton id="light">
        <Sun aria-hidden />
        Light
      </ToggleButton>
      <ToggleButton id="system">
        <ToggleButtonGroup.Separator />
        <Display aria-hidden />
        System
      </ToggleButton>
      <ToggleButton id="dark">
        <ToggleButtonGroup.Separator />
        <Moon aria-hidden />
        Dark
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
