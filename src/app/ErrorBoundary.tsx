import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Icon } from '@/components/ui';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Last line of defence: a render error anywhere below this boundary shows a
 * recoverable screen instead of a blank page. Reloading is offered rather than
 * a silent reset, because the failing state is persisted and a re-render alone
 * would likely fail again.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Stands in for a real reporter (Sentry et al.).
    console.error('Unhandled UI error', error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-canvas p-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-danger/10 text-danger">
          <Icon name="alert" className="text-2xl" />
        </span>

        <h1 className="text-lg font-semibold text-fg">Something went wrong</h1>
        <p className="max-w-md text-sm text-fg-muted">
          The interface hit an unexpected error. Your board is stored locally, so nothing has been
          lost.
        </p>

        <pre className="max-w-md overflow-x-auto rounded-lg bg-surface p-3 text-left text-xs text-fg-subtle">
          {error.message}
        </pre>

        <Button className="mt-2" leftIcon="refresh" onClick={() => window.location.reload()}>
          Reload SprintDesk
        </Button>
      </div>
    );
  }
}
