import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/lib/utils";

type Tone = "info" | "success" | "warning" | "error";

// Alert has only default / destructive; the other tones tint it. The tone
// colour sits on the Alert itself so the icon and title follow it, while the
// body text stays at full foreground contrast.
const TONES: Record<Tone, { className: string; Icon: typeof Info }> = {
  info: { className: "bg-muted/40", Icon: Info },
  success: {
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    Icon: CircleCheck,
  },
  warning: {
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    Icon: TriangleAlert,
  },
  error: {
    className: "border-destructive/30 bg-destructive/5",
    Icon: CircleAlert,
  },
};

type InlineNoticeProps = {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  onDismiss?: () => void;
  className?: string;
};

// A message that sits next to what it is about (instead of floating red text).
export default function InlineNotice({
  tone = "info",
  title,
  children,
  onDismiss,
  className,
}: InlineNoticeProps) {
  const { className: toneClassName, Icon } = TONES[tone];

  return (
    <Alert
      variant={tone === "error" ? "destructive" : "default"}
      role={tone === "error" ? "alert" : "status"}
      className={cn(toneClassName, onDismiss && "pr-10", className)}
    >
      <Icon aria-hidden="true" />

      {title && <AlertTitle>{title}</AlertTitle>}

      {children && (
        <AlertDescription
          className={cn("space-y-1", tone !== "error" && "text-foreground")}
        >
          {children}
        </AlertDescription>
      )}

      {onDismiss && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Dismiss"
          className="absolute top-2 right-2"
          onClick={onDismiss}
        >
          <X />
        </Button>
      )}
    </Alert>
  );
}
