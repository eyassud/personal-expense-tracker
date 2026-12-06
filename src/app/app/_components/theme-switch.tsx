"use client";

import { Moon, Sun } from "@gravity-ui/icons";
import { Switch } from "@heroui/react";
import { useTheme } from "next-themes";
import { use } from "react";
import { browser } from "react-dom";

/**
 * Header dark-mode switch (docs/UI.md §2.3, §3.1). On when the page is dark,
 * including dark via System; flipping it sets an explicit Light or Dark. System
 * is chosen on Settings. The theme in effect is unknown on the server, so this
 * renders only in the browser: wrap it in <Suspense> with a Skeleton.
 */
export function ThemeSwitch() {
  use(browser("The theme in effect is only known in the browser."));
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Switch
      aria-label="Dark mode"
      isSelected={isDark}
      onChange={(on) => setTheme(on ? "dark" : "light")}
    >
      {/* Switch.Content is the clickable part: the control must sit inside it. */}
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb>
            <Switch.Icon>{isDark ? <Moon aria-hidden /> : <Sun aria-hidden />}</Switch.Icon>
          </Switch.Thumb>
        </Switch.Control>
      </Switch.Content>
    </Switch>
  );
}
