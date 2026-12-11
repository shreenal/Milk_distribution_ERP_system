import type { ReactNode } from "react";

interface MasterDetailFieldProps {
  label: string;
  children: ReactNode;
  className?: string;
}

export function MasterDetailField({
  label,
  children,
  className,
}: MasterDetailFieldProps) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>

      <div className={`font-medium ${className ?? ""}`}>{children}</div>
    </div>
  );
}
