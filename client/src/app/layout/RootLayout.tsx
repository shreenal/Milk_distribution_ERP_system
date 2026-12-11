import { Outlet } from "react-router-dom";

import AppHeader from "./AppHeader";
import AppSidebar from "./AppSidebar";

import { SidebarInset, SidebarProvider } from "@/shared/components/ui/sidebar";
import { ScrollArea } from "@/shared/components/ui/scroll-area";

export default function RootLayout() {
  return (
    <SidebarProvider className="h-svh min-h-0 overflow-hidden">
      <AppSidebar />

      <SidebarInset className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        <AppHeader />

        <main className="min-h-0 min-w-0 flex-1">
          <ScrollArea className="h-full">
            <Outlet />
          </ScrollArea>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
