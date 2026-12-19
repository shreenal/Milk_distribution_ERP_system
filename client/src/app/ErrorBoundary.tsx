import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/shared/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
  // Shown above the reload button. Lets a nested boundary name its scope.
  title?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

// A desktop window has no address bar, so a render error must never leave a
// blank screen: show the message and a way to reload.
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[render]", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    const { children, title = "This screen could not be shown" } = this.props;

    if (error === null) {
      return children;
    }

    return (
      <div
        role="alert"
        className="flex min-h-svh flex-col items-center justify-center gap-3 p-8 text-center"
      >
        <h1 className="text-lg font-semibold">{title}</h1>

        <p className="max-w-md text-sm text-muted-foreground">
          {error.message || "An unexpected error occurred."}
        </p>

        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}
