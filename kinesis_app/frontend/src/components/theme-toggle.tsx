"use client";

import { Moon, Sun } from "lucide-react";
import { useAppTheme } from "@/components/theme-provider";

export default function ThemeToggle() {
  const { theme, setTheme } = useAppTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Activer le mode ${nextTheme === "dark" ? "sombre" : "clair"}`}
      title={`Activer le mode ${nextTheme === "dark" ? "sombre" : "clair"}`}
      onClick={() => setTheme(nextTheme)}
    >
      {theme === "dark" ? (
        <Sun aria-hidden="true" />
      ) : (
        <Moon aria-hidden="true" />
      )}
    </button>
  );
}
