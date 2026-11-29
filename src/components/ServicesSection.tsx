import React, { memo, useMemo, useState } from 'react'
import { SERVICES } from '../data/mockData'
import { Service } from '../types'
import { calculateComboEstimate, calculateDeposit, formatArs } from '../domain/booking'

interface ServicesSectionProps {
  embedded?: boolean
  onSelectService: (service: Service) => void
}

const ServicesSection: React.FC<ServicesSectionProps> = memo(({ embedded = false, onSelectService }) => {
  const [comboIds, setComboIds] = useState<string[]>([])

  const toggleComboService = (serviceId: string) => {
    setComboIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    )
  }

  const comboEstimate = useMemo(() => {
    const selected = SERVICES.filter((s) => comboIds.includes(s.id))
    return calculateComboEstimate(selected)
  }, [comboIds])

  const handleBookCombo = () => {
    if (!comboEstimate.combinedService) return
    onSelectService(comboEstimate.combinedService)
  }

  const content = (
    <>
      {!embedded && (
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="text-xs font-extrabold tracking-[0.25em] text-[#c4943a] uppercase mb-3">
            RITUALES & CUIDADO PERSONAL
          </div>
          <h2 className="font-['Playfair_Display'] text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#f2e6cc] mb-4">
            Nuestros Servicios
          </h2>
          <p className="text-sm sm:text-base text-[#f2e6cc]/75">
            Cada servicio incluye bebida de cortesía (café expreso o cerveza artesanal), asesoría de visagismo y aplicación de productos premium.
          </p>
        </div>
      )}

      {/* Editorial Combo Hint Strip */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#14110d] border border-[#d4af67]/25">
        <div className="flex items-center gap-2.5 text-xs text-[#f5ebd7]/85">
          <span className="inline-block w-2 h-2 rounded-full bg-[#d4af67]" aria-hidden="true" />
          <span>
            <strong className="text-[#d4af67]">Armá Tu Ritual a Medida:</strong> combiná 2 o más servicios y obtené{' '}
            <strong className="text-[#ead098]">10% de cortesía de la casa</strong> con duración total calculada al instante.
          </span>
        </div>
        {comboIds.length > 0 && (
          <button
            type="button"
            onClick={() => setComboIds([])}
            className="text-[11px] font-bold uppercase tracking-wider text-[#b5a792] hover:text-[#f5ebd7] underline self-start sm:self-auto cursor-pointer"
          >
            Limpiar selección ({comboIds.length})
          </button>
        )}
      </div>

      {/* Services Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SERVICES.map((srv) => {
          const { deposit } = calculateDeposit(srv.price, srv.depositPct)
          const isInCombo = comboIds.includes(srv.id)

          return (
            <article
              key={srv.id}
              className={`service-card p-7 sm:p-8 rounded-lg bg-[#161210] border transition-all flex flex-col justify-between relative ${
                isInCombo
                  ? 'border-[#d4af67] ring-1 ring-[#d4af67]/40 shadow-lg shadow-[#d4af67]/15'
                  : srv.popular
                  ? 'border-[#c4943a]/70 shadow-lg shadow-[#c4943a]/10'
                  : 'border-[#c4943a]/20 hover:border-[#c4943a]/50'
              }`}
            >
              {srv.popular && (
                <span className="absolute -top-3 right-6 bg-[#c4943a] text-[#0d0b08] text-[10px] font-black tracking-widest px-3 py-1 rounded uppercase">
                  MÁS SOLICITADO
                </span>
              )}

              <div>
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <h3 className="font-['Playfair_Display'] text-2xl font-bold text-[#f2e6cc] mb-1">
                      {srv.name}
                    </h3>
                    <div className="text-xs text-[#d4af67] font-semibold">
                      Duración estimada: {srv.duration}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-['Playfair_Display'] text-3xl font-extrabold text-[#d4af67] tabular-nums">
                      {formatArs(srv.price)}
                    </div>
                    <div className="text-[11px] text-[#b5a792] uppercase font-bold tracking-wide">
                      Seña online: {formatArs(deposit)}
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#f2e6cc]/80 leading-relaxed mb-6">
                  {srv.desc}
                </p>
              </div>

              <div className="pt-5 border-t border-[#c4943a]/15 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  aria-pressed={isInCombo}
                  onClick={() => toggleComboService(srv.id)}
                  className={`px-3.5 py-2 rounded text-[11px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                    isInCombo
                      ? 'bg-[#d4af67]/20 border-[#d4af67] text-[#ead098]'
                      : 'bg-[#0e0c09] border-[#d4af67]/25 text-[#b5a792] hover:border-[#d4af67]/60 hover:text-[#f5ebd7]'
                  }`}
                >
                  {isInCombo ? '✓ En tu Ritual' : '+ Sumar al Combo'}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectService(srv)}
                  className="px-5 py-2.5 bg-[#c4943a] hover:bg-[#e5b657] text-[#0d0b08] font-extrabold text-xs uppercase tracking-wider rounded transition-all shadow cursor-pointer"
                >
                  Reservar Servicio
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* Live Bespoke Combo Ledger Bar */}
      {comboEstimate.count > 0 && (
        <div
          aria-live="polite"
          className="mt-8 p-6 rounded-xl bg-gradient-to-r from-[#17120c] via-[#1c160f] to-[#14100b] border border-[#d4af67]/60 shadow-[0_18px_40px_rgba(0,0,0,0.55)] flex flex-col lg:flex-row lg:items-center justify-between gap-6 animate-[fadeIn_0.25s_ease-out]"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black tracking-[0.22em] uppercase text-[#d4af67]">
                TU RITUAL EN EL BÚHO DORADO
              </span>
              {comboEstimate.discountApplied ? (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-[#25d366]/15 text-[#4ade80] border border-[#25d366]/35">
                  10% Cortesía Aplicada (-{formatArs(comboEstimate.discountAmount)})
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#b5a792]">
                  Sumá 1 servicio más para desbloquear 10% OFF
                </span>
              )}
            </div>

            <div className="font-['Playfair_Display'] text-lg sm:text-xl font-bold text-[#f5ebd7]">
              {comboEstimate.count === 1
                ? comboEstimate.combinedService?.name
                : `${comboEstimate.count} Rituales Combinados • ${comboEstimate.durationLabel}`}
            </div>

            <div className="text-xs text-[#b5a792] flex flex-wrap gap-x-4 gap-y-1">
              <span>Tiempo total en sillón: <strong className="text-[#f5ebd7]">{comboEstimate.durationLabel}</strong></span>
              <span>Seña 50% online: <strong className="text-[#d4af67]">{formatArs(comboEstimate.deposit)}</strong></span>
              <span>Saldo en local: <strong className="text-[#f5ebd7]">{formatArs(comboEstimate.remaining)}</strong></span>
            </div>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-5 shrink-0">
            <div className="text-left lg:text-right">
              {comboEstimate.discountApplied && (
                <div className="text-xs text-[#b5a792] line-through tabular-nums">
                  {formatArs(comboEstimate.subtotal)}
                </div>
              )}
              <div className="font-['Playfair_Display'] text-2xl sm:text-3xl font-extrabold text-[#d4af67] tabular-nums leading-none">
                {formatArs(comboEstimate.finalPrice)}
              </div>
            </div>

            <button
              type="button"
              onClick={handleBookCombo}
              className="px-6 py-3.5 rounded-lg bg-gradient-to-b from-[#e5c682] to-[#c69d4b] hover:brightness-105 text-[#0b0a08] font-extrabold text-xs uppercase tracking-wider shadow-lg cursor-pointer transition-all"
            >
              {comboEstimate.count > 1 ? 'Reservar Combo →' : 'Continuar a Turno →'}
            </button>
          </div>
        </div>
      )}
    </>
  )

  if (embedded) return content

  return (
    <section id="services" className="py-24 bg-[#0d0b08] relative cvis">
      <div className="max-w-7xl mx-auto px-6">{content}</div>
    </section>
  )
})

export default ServicesSection
