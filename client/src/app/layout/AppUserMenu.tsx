import { useAuthStore } from "../../features/auth/store/authStore";
import { LogOut } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import ThemeToggle from "./ThemeToggle";

export default function AppUserMenu() {
  const { user, logout } = useAuthStore();
  return (
    <div className="flex items-center gap-3">
      <div className="text-right text-sm">
        <p className="font-medium">{user?.username}</p>
        <p className="text-xs text-muted-foreground">{user?.role}</p>
      </div>

      <div className="flex gap-1">
        {/* <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          title={themeLabel}
          aria-label={themeLabel}
        >
          {theme === "dark" ? (
            <Sun className="size-4" aria-hidden="true" />
          ) : (
            <Moon className="size-4" aria-hidden="true" />
          )}
        </Button> */}
        <ThemeToggle />
        <Button
          variant="ghost"
          size="icon"
          onClick={logout}
          title="Log out"
          aria-label="Log out"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
