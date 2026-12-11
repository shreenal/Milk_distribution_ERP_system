import { Moon, Sun } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

import { useTheme } from "../providers/ThemeProvider";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  const label = `Switch to ${theme === "dark" ? "light" : "dark"} theme`;

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
    >
      {theme === "dark" ? (
        <Sun className="size-4" aria-hidden="true" />
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </Button>
  );
}
