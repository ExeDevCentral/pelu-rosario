import React, { Component, ErrorInfo, ReactNode } from 'react'
import { HeraldicOwlIcon } from './icons/CustomIcons'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocurrió un inconveniente inesperado.',
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[PeluRosario ErrorBoundary]', error, errorInfo)
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' })
  }

  private handleReload = () => {
    window.location.reload()
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen bg-[#070605] text-[#f5ebd7] flex items-center justify-center px-6 py-12"
        >
          <div className="max-w-md w-full bg-[#12100d] border border-[#d4af67]/40 rounded-xl p-8 text-center shadow-2xl space-y-6">
            <div className="w-14 h-14 mx-auto rounded-lg border border-[#d4af67]/50 bg-[#1a1510] flex items-center justify-center text-[#d4af67]">
              <HeraldicOwlIcon size={28} />
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-bold tracking-[0.28em] uppercase text-[#d4af67]">
                Pelu Rosario • El Búho Dorado
              </p>
              <h1 className="font-['Playfair_Display'] text-2xl font-bold text-[#f5ebd7]">
                Un instante, estamos afilando las navajas
              </h1>
              <p className="text-xs text-[#b5a792] leading-relaxed">
                Hubo un problema al mostrar esta sección. Tus turnos y productos guardados siguen intactos.
              </p>
            </div>

            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-[#d4af67]/80 bg-[#0a0806] border border-[#d4af67]/20 rounded px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-5 py-3 rounded-md bg-[#d4af67] hover:bg-[#ead098] text-[#0b0a08] font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="px-5 py-3 rounded-md bg-[#1a1510] hover:bg-[#231c15] border border-[#d4af67]/35 text-[#f5ebd7] font-semibold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                Recargar Página
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
