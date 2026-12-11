import { Outlet } from "react-router-dom";

import { PaperProvider } from "@/features/paper/context";

export default function PaperProviderLayout() {
  return (
    <PaperProvider>
      <Outlet />
    </PaperProvider>
  );
}
