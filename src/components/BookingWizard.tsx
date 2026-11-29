import React, { useState, useEffect, useMemo, memo } from 'react'
import { SERVICES, BARBERS, TIME_SLOTS, getThisWeekDays, MP_ALIAS, MP_TITULAR } from '../data/mockData'
import { Service, Barber, HairStyle, Reservation } from '../types'
import { sendBookingNotifications } from '../services/api_email'
import {
  buildCalendarIcs,
  buildWhatsAppBookingUrl,
  calculateDeposit,
  estimateFinishTime,
  formatArs,
  generateQrMatrix,
  getFirstBookableDayIndex,
  isSlotOccupied,
  parseDurationMinutes,
} from '../domain/booking'
import { HeraldicOwlIcon } from './icons/CustomIcons'

interface BookingWizardProps {
  preselectedService?: Service | null
  preselectedStyle?: HairStyle | null
  existingReservations: Reservation[]
  onSaveReservation: (reservation: Reservation) => void
  onAddToast: (msg: string, type?: 'success' | 'info' | 'gold') => void
}

const BookingWizard: React.FC<BookingWizardProps> = memo(({
  preselectedService,
  preselectedStyle,
  existingReservations,
  onSaveReservation,
  onAddToast,
}) => {
  const weekDays = useMemo(() => getThisWeekDays(), [])
  const initialDayIdx = useMemo(() => getFirstBookableDayIndex(weekDays), [weekDays])

  // Wizard state
  const [step, setStep] = useState<number>(1)
  const [selectedService, setSelectedService] = useState<Service>(preselectedService || SERVICES[0])
  const [selectedBarber, setSelectedBarber] = useState<Barber>(BARBERS[0])
  const [selectedDay, setSelectedDay] = useState(weekDays[initialDayIdx])
  const [selectedTime, setSelectedTime] = useState<string>(TIME_SLOTS[0])
  
  // Customer details
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'mercadopago' | 'efectivo' | 'whatsapp'>('mercadopago')
  const [createdVoucher, setCreatedVoucher] = useState<Reservation | null>(null)
  const [createdDurationMins, setCreatedDurationMins] = useState<number>(45)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Sync external service preselection (from ServicesSection, Combo Estimator, or HaircutCatalog)
  useEffect(() => {
    if (preselectedService) {
      setSelectedService(preselectedService)
      if (step === 4) {
        setStep(1)
        setCreatedVoucher(null)
      }
    }
  }, [preselectedService])

  // Include custom combo service in selectable list if active
  const availableServices = useMemo(() => {
    const isStandard = SERVICES.some((s) => s.id === selectedService.id)
    return isStandard ? SERVICES : [selectedService, ...SERVICES]
  }, [selectedService])

  const durationMinutes = parseDurationMinutes(selectedService.duration)
  const estimatedFinish = estimateFinishTime(selectedTime, durationMinutes)
  const { deposit: depositAmount, remaining: remainingAmount } = calculateDeposit(
    selectedService.price,
    selectedService.depositPct,
  )

  const qrMatrix = useMemo(
    () => (createdVoucher ? generateQrMatrix(createdVoucher.qrCodeSeed, 15) : []),
    [createdVoucher],
  )

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customerName.trim() || !customerPhone.trim()) {
      onAddToast('Por favor completá tu nombre y teléfono para continuar.', 'info')
      return
    }

    setIsSubmitting(true)

    const voucherId = `PUB-${Math.floor(100000 + Math.random() * 900000)}`
    const qrSeed = `PELU-ROSARIO-${voucherId}-${selectedDay.dateStr}-${selectedTime}`

    const newReservation: Reservation = {
      id: voucherId,
      serviceName: selectedService.name,
      barberName: selectedBarber.name,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim(),
      dateDisplay: `${selectedDay.dayName} ${selectedDay.dayNum} ${selectedDay.monthName}`,
      dateStr: selectedDay.dateStr,
      time: selectedTime,
      totalPrice: selectedService.price,
      depositPaid: depositAmount,
      haircutName: preselectedStyle?.name || null,
      qrCodeSeed: qrSeed,
      paymentMethod,
    }

    // Save locally
    onSaveReservation(newReservation)
    setCreatedVoucher(newReservation)
    setCreatedDurationMins(durationMinutes)
    setStep(4)

    // Send notifications in background
    sendBookingNotifications({
      voucherId,
      serviceName: selectedService.name,
      barberName: selectedBarber.name,
      customerName: newReservation.customerName || '',
      customerEmail: newReservation.customerEmail || '',
      customerPhone: newReservation.customerPhone || '',
      dateDisplay: newReservation.dateDisplay,
      timeSlot: selectedTime,
      totalPrice: selectedService.price,
      depositPaid: depositAmount,
      qrCodeSeed: qrSeed,
    }).catch(err => console.warn('Notification error:', err))

    setIsSubmitting(false)
    onAddToast('¡Turno reservado exitosamente! Tu boleto fue generado.', 'gold')
  }

  const handleCopyAlias = () => {
    navigator.clipboard.writeText(MP_ALIAS)
    onAddToast(`Alias "${MP_ALIAS}" copiado al portapapeles.`, 'success')
  }

  const handleShareWhatsApp = () => {
    if (!createdVoucher) return
    const url = buildWhatsAppBookingUrl(createdVoucher)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleDownloadCalendar = () => {
    if (!createdVoucher) return
    const icsContent = buildCalendarIcs(createdVoucher, createdDurationMins)
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `turno-pelu-rosario-${createdVoucher.id}.ics`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    onAddToast('Evento de calendario (.ics) descargado.', 'success')
  }

  const voucherFinishTime = createdVoucher
    ? estimateFinishTime(createdVoucher.time, createdDurationMins)
    : ''

  return (
    <section id="booking" aria-labelledby="booking-heading" className="py-14 bg-[var(--surface-30)] border-t border-white/10">
      <div className="max-w-4xl mx-auto px-6">
        
        {/* Header */}
        <div className="text-center mb-12 no-print">
          <div className="text-xs font-extrabold tracking-[0.25em] text-[#d4af67] uppercase mb-2">
            RESERVA DE TURNOS EN LÍNEA
          </div>
          <h2 id="booking-heading" className="font-['Playfair_Display'] text-3xl sm:text-4xl font-extrabold text-[#f2e6cc] mb-3">
            Asegurá Tu Lugar
          </h2>
          <p className="text-sm text-[#f2e6cc]/75 max-w-xl mx-auto">
            Proceso de 3 sencillos pasos. Seleccioná tu servicio, tu barbero de confianza y congelá tu turno.
          </p>
        </div>

        {/* Wizard Steps Indicator */}
        <ol
          aria-label="Pasos de la reserva"
          className="flex items-center justify-between max-w-md mx-auto mb-10 text-xs font-bold no-print"
        >
          <li aria-current={step === 1 ? 'step' : undefined} className={`flex items-center gap-2 ${step >= 1 ? 'text-[#d4af67]' : 'text-[#b5a792]'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center border ${step >= 1 ? 'border-[#d4af67] bg-[#d4af67]/20' : 'border-[#b5a792]/40'}`}>1</span>
            <span>Servicio & Barbero</span>
          </li>
          <li aria-hidden="true" className="h-0.5 flex-1 bg-[#d4af67]/25 mx-3" />
          <li aria-current={step === 2 ? 'step' : undefined} className={`flex items-center gap-2 ${step >= 2 ? 'text-[#d4af67]' : 'text-[#b5a792]'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center border ${step >= 2 ? 'border-[#d4af67] bg-[#d4af67]/20' : 'border-[#b5a792]/40'}`}>2</span>
            <span>Fecha & Hora</span>
          </li>
          <li aria-hidden="true" className="h-0.5 flex-1 bg-[#d4af67]/25 mx-3" />
          <li aria-current={step === 3 ? 'step' : undefined} className={`flex items-center gap-2 ${step >= 3 ? 'text-[#d4af67]' : 'text-[#b5a792]'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center border ${step >= 3 ? 'border-[#d4af67] bg-[#d4af67]/20' : 'border-[#b5a792]/40'}`}>3</span>
            <span>Confirmación</span>
          </li>
        </ol>

        {/* STEP 1: SERVICE & BARBER */}
        {step === 1 && (
          <div className="wizard-body bg-[#0d0b08] p-8 rounded-lg border border-[#d4af67]/30 space-y-8 animate-fadeIn">
            
            {preselectedStyle && (
              <div className="px-4 py-3 rounded-lg bg-[#18130d] border border-[#d4af67]/40 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[#d4af67] font-bold uppercase tracking-wider text-[10px] block">
                    Estilo de Referencia Adjunto
                  </span>
                  <span className="text-[#f5ebd7] font-semibold">
                    {preselectedStyle.name} — {preselectedStyle.subtitle}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#d4af67]/15 text-[#d4af67] border border-[#d4af67]/30">
                  {preselectedStyle.tag}
                </span>
              </div>
            )}

            {/* Service Select */}
            <fieldset>
              <legend className="block text-xs font-extrabold text-[#d4af67] uppercase tracking-widest mb-4">
                1. Seleccioná el Servicio
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableServices.map(srv => {
                  const isSelected = selectedService.id === srv.id
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedService(srv)}
                      className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#d4af67]/15 border-[#d4af67] text-[#f2e6cc]'
                          : 'bg-[#161210] border-[#d4af67]/15 text-[#f2e6cc]/80 hover:border-[#d4af67]/50'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2 mb-1">
                        <span className="font-bold text-sm">{srv.name}</span>
                        <span className="text-xs text-[#d4af67] font-mono font-bold shrink-0">{formatArs(srv.price)}</span>
                      </div>
                      <div className="text-[11px] text-[#b5a792]">{srv.duration}</div>
                    </button>
                  )
                })}
              </div>
            </fieldset>

            {/* Barber Select */}
            <fieldset>
              <legend className="block text-xs font-extrabold text-[#d4af67] uppercase tracking-widest mb-4">
                2. Seleccioná tu Barbero
              </legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {BARBERS.map(b => {
                  const isSelected = selectedBarber.id === b.id
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedBarber(b)}
                      className={`barber-card p-3 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center ${
                        isSelected
                          ? 'bg-[#d4af67]/15 border-[#d4af67] text-[#f2e6cc]'
                          : 'bg-[#161210] border-[#d4af67]/15 text-[#f2e6cc]/80 hover:border-[#d4af67]/50'
                      }`}
                    >
                      <img src={b.avatar} alt={b.name} className="w-14 h-14 rounded-full object-cover mb-2 border border-[#d4af67]/35" />
                      <div className="text-xs font-bold leading-tight">{b.name}</div>
                      <div className="text-[10px] text-[#d4af67] mt-1">{b.rating.toFixed(1)} ★</div>
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-4 bg-[#c4943a] hover:bg-[#e5b657] text-[#0d0b08] font-extrabold text-sm uppercase tracking-wider rounded-lg transition-all cursor-pointer shadow"
            >
              Continuar Seleccionando Horario →
            </button>
          </div>
        )}

        {/* STEP 2: DATE & TIME */}
        {step === 2 && (
          <div className="wizard-body bg-[#0d0b08] p-8 rounded-lg border border-[#d4af67]/30 space-y-8 animate-fadeIn">
            
            {/* Days Horizontal Picker */}
            <fieldset>
              <legend className="block text-xs font-extrabold text-[#d4af67] uppercase tracking-widest mb-4">
                1. Seleccioná la Fecha
              </legend>
              <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                {weekDays.map((day) => {
                  const isSelected = selectedDay.dateStr === day.dateStr
                  return (
                    <button
                      key={day.dateStr}
                      type="button"
                      disabled={day.isSunday}
                      aria-disabled={day.isSunday}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedDay(day)}
                      className={`min-w-[78px] p-3 rounded-lg border text-center transition-all cursor-pointer ${
                        day.isSunday
                          ? 'opacity-40 border-gray-800 bg-gray-900 cursor-not-allowed'
                          : isSelected
                          ? 'bg-[#c4943a] border-[#c4943a] text-[#0d0b08] font-extrabold'
                          : 'bg-[#161210] border-[#d4af67]/20 text-[#f2e6cc] hover:border-[#d4af67]'
                      }`}
                    >
                      <div className="text-[10px] uppercase">{day.dayName}</div>
                      <div className="text-lg font-bold my-0.5 tabular-nums">{day.dayNum}</div>
                      <div className="text-[9px] uppercase">{day.isSunday ? 'Cerrado' : day.monthName}</div>
                    </button>
                  )
                })}
              </div>
            </fieldset>

            {/* Slots Grid */}
            <fieldset>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <legend className="text-xs font-extrabold text-[#d4af67] uppercase tracking-widest">
                  2. Seleccioná la Hora Libre
                </legend>
                <span className="text-[11px] text-[#b5a792]">
                  Sesión estimada: <strong className="text-[#f5ebd7]">{selectedTime} – {estimatedFinish} hs</strong> ({selectedService.duration})
                </span>
              </div>
              <div className="slots-grid grid grid-cols-3 sm:grid-cols-4 gap-3">
                {TIME_SLOTS.map((slot) => {
                  const booked = isSlotOccupied(
                    existingReservations,
                    selectedBarber.name,
                    selectedDay.dateStr,
                    slot,
                  )
                  const isSelected = selectedTime === slot

                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={booked}
                      aria-disabled={booked}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedTime(slot)}
                      className={`py-3 rounded-lg border text-center text-xs font-bold transition-all cursor-pointer tabular-nums ${
                        booked
                          ? 'bg-red-950/30 border-red-900/40 text-red-300 opacity-60 cursor-not-allowed line-through'
                          : isSelected
                          ? 'bg-[#c4943a] border-[#c4943a] text-[#0d0b08]'
                          : 'bg-[#161210] border-[#d4af67]/20 text-[#f2e6cc] hover:border-[#d4af67]'
                      }`}
                    >
                      {slot} hs {booked && '(Ocupado)'}
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="py-4 px-6 bg-[#161210] border border-[#d4af67]/30 text-[#f2e6cc] text-xs font-bold rounded-lg uppercase cursor-pointer"
              >
                ← Volver
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex-1 py-4 bg-[#c4943a] hover:bg-[#e5b657] text-[#0d0b08] font-extrabold text-sm uppercase tracking-wider rounded-lg transition-all cursor-pointer shadow"
              >
                Continuar a Confirmación →
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: CONFIRMATION FORM */}
        {step === 3 && (
          <form onSubmit={handleConfirmBooking} className="wizard-body bg-[#0d0b08] p-8 rounded-lg border border-[#d4af67]/30 space-y-6 animate-fadeIn">
            
            {/* Booking Summary Box */}
            <div className="bg-[#161210] p-4 rounded-lg border border-[#d4af67]/30 text-xs space-y-2">
              <div className="flex justify-between gap-4">
                <span className="text-[#b5a792] uppercase font-bold">Servicio:</span>
                <span className="text-[#f2e6cc] font-bold text-right">{selectedService.name} ({formatArs(selectedService.price)})</span>
              </div>
              {preselectedStyle && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#b5a792] uppercase font-bold">Estilo:</span>
                  <span className="text-[#ead098] font-bold">{preselectedStyle.name}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#b5a792] uppercase font-bold">Barbero:</span>
                <span className="text-[#f2e6cc] font-bold">{selectedBarber.name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#b5a792] uppercase font-bold">Fecha & Horario:</span>
                <span className="text-[#d4af67] font-bold text-right">
                  {selectedDay.dayName} {selectedDay.dayNum} {selectedDay.monthName} • {selectedTime} – {estimatedFinish} hs
                </span>
              </div>
              <div className="pt-2 border-t border-[#d4af67]/20 flex justify-between font-bold text-sm text-[#d4af67]">
                <span>Seña 50% a Abonar Ahora:</span>
                <span className="tabular-nums">{formatArs(depositAmount)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-[#b5a792]">
                <span>Saldo en local al finalizar:</span>
                <span className="tabular-nums font-semibold text-[#f5ebd7]">{formatArs(remainingAmount)}</span>
              </div>
            </div>

            {/* Customer Details Inputs */}
            <div className="space-y-4">
              <div>
                <label htmlFor="booking-customer-name" className="block text-xs font-bold text-[#d4af67] uppercase mb-1">
                  Nombre Completo *
                </label>
                <input
                  id="booking-customer-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="Ej: Juan Pérez"
                  className="w-full p-3 bg-[#161210] border border-[#d4af67]/30 rounded-lg text-sm text-[#f2e6cc] focus:border-[#d4af67]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="booking-customer-phone" className="block text-xs font-bold text-[#d4af67] uppercase mb-1">
                    Teléfono WhatsApp *
                  </label>
                  <input
                    id="booking-customer-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={e => setCustomerPhone(e.target.value)}
                    placeholder="Ej: 341 1234567"
                    className="w-full p-3 bg-[#161210] border border-[#d4af67]/30 rounded-lg text-sm text-[#f2e6cc] focus:border-[#d4af67]"
                  />
                </div>

                <div>
                  <label htmlFor="booking-customer-email" className="block text-xs font-bold text-[#d4af67] uppercase mb-1">
                    Email (Opcional)
                  </label>
                  <input
                    id="booking-customer-email"
                    type="email"
                    autoComplete="email"
                    value={customerEmail}
                    onChange={e => setCustomerEmail(e.target.value)}
                    placeholder="ejemplo@email.com"
                    className="w-full p-3 bg-[#161210] border border-[#d4af67]/30 rounded-lg text-sm text-[#f2e6cc] focus:border-[#d4af67]"
                  />
                </div>
              </div>
            </div>

            {/* Payment Options */}
            <fieldset>
              <legend className="block text-xs font-bold text-[#d4af67] uppercase mb-3">
                Medio de Pago para la Seña
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'mercadopago'}
                  onClick={() => setPaymentMethod('mercadopago')}
                  className={`p-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                    paymentMethod === 'mercadopago' ? 'bg-[#d4af67]/20 border-[#d4af67] text-[#ead098]' : 'bg-[#161210] border-[#d4af67]/20 text-[#f2e6cc]/75'
                  }`}
                >
                  Mercado Pago / Alias
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'efectivo'}
                  onClick={() => setPaymentMethod('efectivo')}
                  className={`p-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                    paymentMethod === 'efectivo' ? 'bg-[#d4af67]/20 border-[#d4af67] text-[#ead098]' : 'bg-[#161210] border-[#d4af67]/20 text-[#f2e6cc]/75'
                  }`}
                >
                  Efectivo en Local
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'whatsapp'}
                  onClick={() => setPaymentMethod('whatsapp')}
                  className={`p-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                    paymentMethod === 'whatsapp' ? 'bg-[#d4af67]/20 border-[#d4af67] text-[#ead098]' : 'bg-[#161210] border-[#d4af67]/20 text-[#f2e6cc]/75'
                  }`}
                >
                  Coordinar vía WhatsApp
                </button>
              </div>
            </fieldset>

            {/* Mercado Pago Alias Copy Box */}
            {paymentMethod === 'mercadopago' && (
              <div className="bg-[#161210] p-4 rounded-lg border border-[#d4af67]/40 text-xs flex items-center justify-between gap-3">
                <div>
                  <div className="text-[#b5a792] uppercase font-bold text-[10px]">Alias Mercado Pago:</div>
                  <div className="text-sm font-mono font-bold text-[#d4af67]">{MP_ALIAS}</div>
                  <div className="text-[11px] text-[#f2e6cc]/70">{MP_TITULAR}</div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAlias}
                  className="px-3.5 py-2 bg-[#c4943a] text-[#0d0b08] font-bold rounded-md text-[11px] hover:bg-[#e5b657] cursor-pointer"
                >
                  Copiar Alias
                </button>
              </div>
            )}

            <div className="flex gap-4 pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="py-4 px-6 bg-[#161210] border border-[#d4af67]/30 text-[#f2e6cc] text-xs font-bold rounded-lg uppercase cursor-pointer"
              >
                ← Volver
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 py-4 bg-[#c4943a] hover:bg-[#e5b657] text-[#0d0b08] font-extrabold text-sm uppercase tracking-wider rounded-lg transition-all cursor-pointer shadow disabled:opacity-50"
              >
                {isSubmitting ? 'Procesando Reserva...' : `Confirmar & Reservar por ${formatArs(depositAmount)}`}
              </button>
            </div>

          </form>
        )}

        {/* STEP 4: TACTILE PERFORATED BARBER TICKET */}
        {step === 4 && createdVoucher && (
          <div className="bg-[#0d0b08] p-6 sm:p-8 rounded-xl border border-[#d4af67]/45 space-y-6 text-center animate-fadeIn shadow-2xl">
            
            <div className="no-print space-y-2">
              <div className="text-xs font-bold text-[#d4af67] uppercase tracking-[0.25em]">
                ¡TURNO CONFIRMADO EN EL BÚHO DORADO!
              </div>
              <h3 className="font-['Playfair_Display'] text-2xl sm:text-3xl font-bold text-[#f2e6cc]">
                Boleto de Turno #{createdVoucher.id}
              </h3>
            </div>

            {/* Perforated Vintage Ticket */}
            <article
              aria-label={`Comprobante de reserva número ${createdVoucher.id}`}
              className="barber-ticket max-w-lg mx-auto rounded-xl border border-[#d4af67]/50 p-6 text-left shadow-[0_24px_48px_rgba(0,0,0,0.65)] overflow-hidden"
            >
              {/* Top Emblem Header */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#d4af67]/25">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md border border-[#d4af67]/50 bg-[#1a1510] flex items-center justify-center text-[#d4af67]" aria-hidden="true">
                    <HeraldicOwlIcon size={20} />
                  </div>
                  <div>
                    <div className="font-['Playfair_Display'] text-base font-bold text-[#f5ebd7] leading-tight">
                      PELU ROSARIO
                    </div>
                    <div className="text-[9px] tracking-[0.22em] text-[#d4af67] uppercase font-bold">
                      El Búho Dorado • Calle Urquiza 1315
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded bg-[#d4af67]/15 border border-[#d4af67]/40 text-[#ead098]">
                  #{createdVoucher.id}
                </span>
              </div>

              {/* Ticket Body */}
              <div className="py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#b5a792] block">Caballero</span>
                  <span className="font-bold text-sm text-[#f5ebd7]">{createdVoucher.customerName}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#b5a792] block">Maestro Barbero</span>
                  <span className="font-bold text-sm text-[#f5ebd7]">{createdVoucher.barberName}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] uppercase tracking-wider text-[#b5a792] block">Servicio / Ritual</span>
                  <span className="font-bold text-sm text-[#ead098]">{createdVoucher.serviceName}</span>
                  {createdVoucher.haircutName && (
                    <span className="block text-[11px] text-[#b5a792] mt-0.5">
                      Estilo de referencia: {createdVoucher.haircutName}
                    </span>
                  )}
                </div>
                <div className="sm:col-span-2 p-3 rounded-lg bg-[#0a0806]/80 border border-[#d4af67]/25 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[#b5a792] block">Fecha & Turno</span>
                    <span className="font-bold text-sm text-[#d4af67]">
                      {createdVoucher.dateDisplay} • {createdVoucher.time} – {voucherFinishTime} hs
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-[#25d366]/15 text-[#4ade80] border border-[#25d366]/30">
                    Confirmado
                  </span>
                </div>
              </div>

              {/* Perforated Tear Line + Financial & QR Stub */}
              <div className="barber-ticket-tear pt-5 mt-1 flex items-center justify-between gap-4">
                <div className="space-y-2 text-xs flex-1">
                  <div className="flex justify-between">
                    <span className="text-[#b5a792]">Seña Registrada:</span>
                    <span className="font-bold text-[#4ade80] tabular-nums">{formatArs(createdVoucher.depositPaid)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-[#f5ebd7]">
                    <span>Saldo en Local:</span>
                    <span className="tabular-nums text-[#ead098]">
                      {formatArs(createdVoucher.totalPrice - createdVoucher.depositPaid)}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#b5a792] pt-1">
                    Presentá este boleto al llegar. Bebida de cortesía incluida.
                  </p>
                </div>

                {/* Deterministic SVG Verification Seal */}
                <div
                  className="p-2 rounded-lg bg-[#f5eee1] border border-[#d4af67] shrink-0"
                  aria-label={`Sello de verificación ${createdVoucher.id}`}
                >
                  <svg
                    width="64"
                    height="64"
                    viewBox="0 0 15 15"
                    shapeRendering="crispEdges"
                    role="img"
                    aria-hidden="true"
                  >
                    <rect width="15" height="15" fill="#f5eee1" />
                    {qrMatrix.map((row, y) =>
                      row.map((cell, x) =>
                        cell ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0d0b08" /> : null,
                      ),
                    )}
                  </svg>
                </div>
              </div>
            </article>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-3 max-w-lg mx-auto no-print">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="px-5 py-3 bg-[#10b981] hover:bg-[#059669] text-[#0b0a08] font-black text-xs uppercase tracking-wider rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow"
              >
                <span>Enviar por WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCalendar}
                className="px-5 py-3 bg-[#d4af67] hover:bg-[#ead098] text-[#0b0a08] font-extrabold text-xs uppercase tracking-wider rounded-lg cursor-pointer shadow"
              >
                <span>Agregar al Calendario (.ics)</span>
              </button>
              
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-3 bg-[#161210] hover:bg-[#1a1410] border border-[#d4af67]/40 text-[#f5ebd7] font-bold text-xs uppercase tracking-wider rounded-lg cursor-pointer"
              >
                <span>Imprimir Boleto</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setStep(1)
                setCreatedVoucher(null)
              }}
              className="text-xs text-[#d4af67] underline font-bold cursor-pointer no-print"
            >
              + Reservar Otro Turno
            </button>

          </div>
        )}

      </div>
    </section>
  )
})

export default BookingWizard
