import { ArrowLeft } from "lucide-react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import { Button } from "@/shared/components/ui/button";
import { cn } from "@/lib/utils";
import { HOME_MEASURE, SHELL_GUTTER } from "@/shared/layout/grid";

import {
  PaperError,
  PaperHeader,
  PaperSelector,
  PaperStatus,
} from "../components";
import type { PaperErrorScope } from "../context/PaperContext";

// Errors that belong to a control on the Daily Paper home are shown next to
// that control by the page. Anywhere else (the module pages, which have no such
// host) every error is shown here, as before.
const ALL_SCOPES: PaperErrorScope[] = [
  "page",
  "workflow",
  "routes",
  "propagation",
  "create",
];
const PAGE_SCOPES: PaperErrorScope[] = ["page"];

// The shell's grid is SHELL_GUTTER (shared with AppHeader). The identity of the
// paper on screen (date + status, left) and how to switch papers (right) form
// one context bar; on the home page it is a full-bleed sticky band so its rule
// spans the window like the header's does, while its content sits on the same
// column as the page below.
export default function PaperLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  const isPaperHome = location.pathname === "/paper";

  const contextBar = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <PaperHeader />
        <PaperStatus />
      </div>

      <PaperSelector />
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isPaperHome && (
        <div className="sticky top-0 z-10 border-b bg-background">
          <div className={cn("py-3", SHELL_GUTTER, HOME_MEASURE)}>
            {contextBar}
          </div>
        </div>
      )}

      <div
        className={cn(
          "flex min-h-0 w-full flex-1 flex-col gap-6 py-6",
          SHELL_GUTTER,
          isPaperHome && HOME_MEASURE,
        )}
      >
        {!isPaperHome && (
          <>
            <div>
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2.5"
                onClick={() => navigate("/paper")}
              >
                <ArrowLeft />
                Daily paper
              </Button>
            </div>

            {contextBar}
          </>
        )}

        <PaperError scopes={isPaperHome ? PAGE_SCOPES : ALL_SCOPES} />

        {/* A div, not <main>: RootLayout already provides the page landmark. */}
        <div className="min-h-0 flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
