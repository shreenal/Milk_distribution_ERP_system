import { RouterProvider } from "react-router-dom";

import { router } from "./router/routes";
import { ThemeProvider } from "./providers/ThemeProvider";
import { QueryProvider } from "./providers/QueryProvider";
import { AuthProvider } from "./providers/AuthProvider";
import { Toaster } from "@/shared/components/ui/toast";

export default function App() {
  return (
    <ThemeProvider>
      <QueryProvider>
        <AuthProvider>
          <Toaster>
            <RouterProvider router={router} />
          </Toaster>
        </AuthProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
