import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

import type { OrderPaperStatus } from "../types/paper.types";
import { LIFECYCLE_STEPS, getCompletedSteps } from "../utils/paperStatus";

// Night -> morning -> finalization. This is a real sequence, so the steps are
// numbered. On narrow screens only the current step keeps a visible label.
export default function PaperStepper({
  status,
  className,
}: {
  status: OrderPaperStatus;
  className?: string;
}) {
  const completed = getCompletedSteps(status);

  return (
    <ol
      className={cn("flex items-center gap-2", className)}
      aria-label="Paper progress"
    >
      {LIFECYCLE_STEPS.map((step, index) => {
        const done = index < completed;
        const current = index === completed;
        const isLast = index === LIFECYCLE_STEPS.length - 1;

        return (
          <li
            key={step.key}
            aria-current={current ? "step" : undefined}
            className={cn("flex items-center gap-2", !isLast && "flex-1")}
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
                done && "border-primary bg-primary text-primary-foreground",
                current && "border-primary ring-3 ring-primary/20",
                !done && !current && "text-muted-foreground",
              )}
            >
              {done ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                index + 1
              )}
            </span>

            <span
              className={cn(
                "text-sm whitespace-nowrap",
                current ? "font-medium" : "text-muted-foreground",
                !current && "max-sm:sr-only",
              )}
            >
              {step.label}
              {done && <span className="sr-only"> (done)</span>}
              {current && <span className="sr-only"> (current)</span>}
            </span>

            {!isLast && (
              <span
                aria-hidden="true"
                className={cn(
                  "h-px min-w-4 flex-1",
                  done ? "bg-primary" : "bg-border",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
