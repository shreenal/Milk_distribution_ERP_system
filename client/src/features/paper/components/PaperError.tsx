import { useEffect, useState } from "react";

import { usePaperContext, type PaperErrorScope } from "../context/PaperContext";
import InlineNotice from "./InlineNotice";

type PaperErrorProps = {
  // Only an error that belongs to one of these parts of the page is shown.
  scopes: PaperErrorScope[];
  className?: string;
};

// The context owns one `error` and clears it when the next action starts. This
// shows it next to whatever caused it (each host passes its own scope) instead
// of in a banner at the top of the page. A dismissal only hides the message
// that is on screen now.
export default function PaperError({ scopes, className }: PaperErrorProps) {
  const { error, errorScope } = usePaperContext();

  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (error === null) {
      setDismissed(null);
    }
  }, [error]);

  if (
    error === null ||
    errorScope === null ||
    !scopes.includes(errorScope) ||
    error === dismissed
  ) {
    return null;
  }

  return (
    <InlineNotice
      tone="error"
      className={className}
      onDismiss={() => setDismissed(error)}
    >
      <p className="whitespace-pre-line">{error}</p>
    </InlineNotice>
  );
}
