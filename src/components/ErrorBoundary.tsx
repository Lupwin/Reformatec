import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F5F6F7] px-5 py-16">
          <div className="max-w-md border border-[#14263D]/15 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-[#14263D]">Ha ocurrido un problema inesperado</h1>
            <p className="mt-3 text-sm leading-relaxed text-[#5a6470]">
              Recarga la página para volver a intentarlo. Si el error continúa, puedes escribirnos
              directamente por correo o WhatsApp.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 cursor-pointer bg-[#14263D] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
