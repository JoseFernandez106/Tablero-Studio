import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado en la interfaz.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed.error) {
          friendly = `Error de sincronización (${parsed.operationType || 'datos'}): ${parsed.error}`;
        }
      } catch {
        // plain string
      }

      return (
        <div className="min-h-screen bg-[#161512] text-[#F3F1EC] flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#211F1C] border border-[#33302B] p-6 space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-[#CA3431]/15 border border-[#CA3431]/35 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-[#CA3431]" />
            </div>
            <h2 className="font-display text-xl font-bold text-[#F3F1EC]">
              Algo interrumpió la partida
            </h2>
            <p className="text-xs text-[#A8A39B] leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] text-[#11150D] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar Ajedrez
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
