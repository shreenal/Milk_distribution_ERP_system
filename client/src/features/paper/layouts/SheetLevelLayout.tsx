import { Outlet } from "react-router-dom";

import { SheetSelector } from "../components";

export default function SheetLevelLayout() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b pb-3">
        <SheetSelector />
      </div>

      {/* A div, not <main>: RootLayout already provides the page landmark. */}
      <div className="min-h-0 flex-1 pt-6">
        <Outlet />
      </div>
    </div>
  );
}
