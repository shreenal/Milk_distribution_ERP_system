import { SidebarTrigger } from "@/shared/components/ui/sidebar";
import AppUserMenu from "@/app/layout/AppUserMenu";
import { SHELL_GUTTER } from "@/shared/layout/grid";
import { cn } from "@/lib/utils";

// The app name is a label, not a heading: every page owns its own <h1>.
// Horizontal padding matches the page content (px-4 / sm:px-6) so the header
// and the page below share one left/right edge.
export default function AppHeader() {
  return (
    <header
      className={cn(
        "flex h-14 w-full items-center justify-between border-b",
        SHELL_GUTTER,
      )}
    >
      <SidebarTrigger />

      <div className="ml-auto">
        <AppUserMenu />
      </div>
    </header>
  );
}
