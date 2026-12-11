import { useCallback, useEffect, useState } from "react";

export type AdminForm = "reopen" | "revert" | "dismiss" | "void";

export type AdminFormController = {
  active: AdminForm | null;
  reason: string;
  open: (form: AdminForm) => void;
  setReason: (reason: string) => void;
  close: () => void;
};

// Which admin override form is open on the Daily Paper page, and the reason
// typed into it. Closes when the paper (or its status) changes; it stays open,
// with the reason kept, when a request fails.
export function useAdminForm(resetKey: string): AdminFormController {
  const [active, setActive] = useState<AdminForm | null>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    setActive(null);
    setReason("");
  }, [resetKey]);

  const open = useCallback((form: AdminForm) => setActive(form), []);

  const close = useCallback(() => {
    setActive(null);
    setReason("");
  }, []);

  return { active, reason, open, setReason, close };
}
