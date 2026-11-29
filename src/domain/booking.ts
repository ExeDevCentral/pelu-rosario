import type { CartItem, Reservation, Service } from '../types/index.ts'

export const DEFAULT_SALON_WHATSAPP = '5493410000000'
export const COMBO_DISCOUNT_PCT = 0.1
export const DEFAULT_DEPOSIT_PCT = 0.5

export interface DepositBreakdown {
  total: number
  deposit: number
  remaining: number
}

export interface ComboEstimate {
  serviceIds: string[]
  count: number
  totalMinutes: number
  durationLabel: string
  subtotal: number
  discountAmount: number
  discountApplied: boolean
  finalPrice: number
  deposit: number
  remaining: number
  combinedService: Service | null
}

/**
 * Formats an ARS amount using es-AR thousands separator, e.g. "$ 4.500".
 */
export function formatArs(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0
  return `$ ${safe.toLocaleString('es-AR')}`
}

/**
 * Parses a Spanish duration string like "45 min", "75 min", or "1 h 15 min" into minutes.
 */
export function parseDurationMinutes(duration: string): number {
  const normalized = duration.toLowerCase().trim()
  const hoursMatch = normalized.match(/(\d+)\s*h/)
  const minsMatch = normalized.match(/(\d+)\s*min/)
  const hours = hoursMatch ? Number.parseInt(hoursMatch[1], 10) : 0
  const mins = minsMatch ? Number.parseInt(minsMatch[1], 10) : 0

  if (hours > 0 || mins > 0) {
    return hours * 60 + mins
  }

  const fallback = Number.parseInt(normalized, 10)
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 45
}

/**
 * Formats total minutes into a human-friendly Spanish label ("45 min" or "1 h 25 min").
 */
export function formatDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  if (safe < 60) {
    return `${safe} min`
  }
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  return mins === 0 ? `${hours} h` : `${hours} h ${mins} min`
}

/**
 * Computes deposit and remaining balance rounded to whole pesos.
 */
export function calculateDeposit(
  totalPrice: number,
  depositPct: number = DEFAULT_DEPOSIT_PCT,
): DepositBreakdown {
  const safeTotal = Math.max(0, Math.round(totalPrice))
  const clampedPct = Math.min(1, Math.max(0, depositPct))
  const deposit = Math.round(safeTotal * clampedPct)
  return {
    total: safeTotal,
    deposit,
    remaining: safeTotal - deposit,
  }
}

/**
 * Estimates finish time (HH:MM) given a start slot ("10:45") and duration in minutes.
 */
export function estimateFinishTime(startTime: string, durationMinutes: number): string {
  const match = startTime.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return startTime
  const startHours = Number.parseInt(match[1], 10)
  const startMins = Number.parseInt(match[2], 10)
  const totalMins = (startHours * 60 + startMins + Math.max(0, Math.round(durationMinutes))) % (24 * 60)
  const endHours = Math.floor(totalMins / 60)
  const endMins = totalMins % 60
  return `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`
}

/**
 * Calculates a bespoke multi-ritual combo estimate.
 * Selecting 2+ services automatically applies the house 10% courtesy discount.
 */
export function calculateComboEstimate(
  selectedServices: Service[],
  discountPct: number = COMBO_DISCOUNT_PCT,
): ComboEstimate {
  if (selectedServices.length === 0) {
    return {
      serviceIds: [],
      count: 0,
      totalMinutes: 0,
      durationLabel: '0 min',
      subtotal: 0,
      discountAmount: 0,
      discountApplied: false,
      finalPrice: 0,
      deposit: 0,
      remaining: 0,
      combinedService: null,
    }
  }

  const totalMinutes = selectedServices.reduce(
    (sum, srv) => sum + parseDurationMinutes(srv.duration),
    0,
  )
  const subtotal = selectedServices.reduce((sum, srv) => sum + srv.price, 0)
  const discountApplied = selectedServices.length >= 2
  const discountAmount = discountApplied ? Math.round(subtotal * discountPct) : 0
  const finalPrice = subtotal - discountAmount
  const { deposit, remaining } = calculateDeposit(finalPrice, DEFAULT_DEPOSIT_PCT)
  const durationLabel = formatDuration(totalMinutes)

  const combinedService: Service =
    selectedServices.length === 1
      ? selectedServices[0]
      : {
          id: `combo_${selectedServices.map((s) => s.id).join('_')}`,
          name: `Ritual a Medida (${selectedServices.map((s) => s.name).join(' + ')})`,
          price: finalPrice,
          depositPct: DEFAULT_DEPOSIT_PCT,
          duration: durationLabel,
          desc: `Sesión combinada de ${selectedServices.length} rituales con ${Math.round(discountPct * 100)}% de cortesía de la casa.`,
        }

  return {
    serviceIds: selectedServices.map((s) => s.id),
    count: selectedServices.length,
    totalMinutes,
    durationLabel,
    subtotal,
    discountAmount,
    discountApplied,
    finalPrice,
    deposit,
    remaining,
    combinedService,
  }
}

/**
 * Checks whether a time slot is already reserved for a barber on a specific date.
 */
export function isSlotOccupied(
  reservations: Pick<Reservation, 'barberName' | 'dateStr' | 'time'>[],
  barberName: string,
  dateStr: string,
  timeSlot: string,
): boolean {
  return reservations.some(
    (r) => r.barberName === barberName && r.dateStr === dateStr && r.time === timeSlot,
  )
}

/**
 * Returns the index of the first non-Sunday bookable day (fallback 0).
 */
export function getFirstBookableDayIndex(days: { isSunday: boolean }[]): number {
  const idx = days.findIndex((d) => !d.isSunday)
  return idx >= 0 ? idx : 0
}

/**
 * Builds the WhatsApp confirmation link for a completed reservation.
 */
export function buildWhatsAppBookingUrl(
  reservation: Reservation,
  phone: string = DEFAULT_SALON_WHATSAPP,
): string {
  const styleLine = reservation.haircutName ? ` | Estilo: ${reservation.haircutName}` : ''
  const text =
    `💈 Hola Pelu Rosario, reservé el turno ID: ${reservation.id} ` +
    `para ${reservation.serviceName}${styleLine} con ${reservation.barberName} ` +
    `el día ${reservation.dateDisplay} a las ${reservation.time} hs. ` +
    `Nombre: ${reservation.customerName || 'Cliente'}`
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
}

/**
 * Builds the WhatsApp checkout link for boutique cart items.
 */
export function buildWhatsAppCartUrl(
  items: CartItem[],
  phone: string = DEFAULT_SALON_WHATSAPP,
): string | null {
  if (items.length === 0) return null
  const textLines = items.map((i) => `• ${i.name} x${i.qty} (${formatArs(i.price * i.qty)})`)
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const message =
    `💈 *PEDIDO BOUTIQUE CAPILAR - PELU ROSARIO*\n\n` +
    `${textLines.join('\n')}\n\n` +
    `*Total Estimado:* ${formatArs(total)}\n\n` +
    `Hola, me gustaría coordinar el retiro/envío de estos productos.`
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

/**
 * Builds an RFC 5545 .ics calendar event for a confirmed reservation (Argentina ART UTC-3).
 */
export function buildCalendarIcs(reservation: Reservation, durationMinutes: number = 45): string {
  const dateCompact = reservation.dateStr.replace(/-/g, '')
  const [startH = '10', startM = '00'] = reservation.time.split(':')
  const finishTime = estimateFinishTime(reservation.time, durationMinutes)
  const [endH = '10', endM = '45'] = finishTime.split(':')

  const dtStart = `${dateCompact}T${startH.padStart(2, '0')}${startM.padStart(2, '0')}00`
  const dtEnd = `${dateCompact}T${endH.padStart(2, '0')}${endM.padStart(2, '0')}00`
  const summary = `Pelu Rosario — ${reservation.serviceName}`
  const description =
    `Turno #${reservation.id} con ${reservation.barberName}. ` +
    `Seña: ${formatArs(reservation.depositPaid)} | ` +
    `Saldo en local: ${formatArs(reservation.totalPrice - reservation.depositPaid)}.`

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pelu Rosario//El Buho Dorado//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${reservation.id}@pelu-rosario.vercel.app`,
    `DTSTART;TZID=America/Argentina/Buenos_Aires:${dtStart}`,
    `DTEND;TZID=America/Argentina/Buenos_Aires:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'LOCATION:Calle Urquiza 1315\\, Rosario\\, Santa Fe\\, Argentina',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}

/**
 * Generates a deterministic QR-style square matrix from a voucher seed for visual ticket verification.
 */
export function generateQrMatrix(seed: string, size: number = 15): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  // Draw 3x3 finder corners (top-left, top-right, bottom-left)
  const drawFinder = (ox: number, oy: number) => {
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const isBorder = x === 0 || y === 0 || x === 4 || y === 4
        const isCenter = x === 2 && y === 2
        if (oy + y < size && ox + x < size) {
          grid[oy + y][ox + x] = isBorder || isCenter
        }
      }
    }
  }

  drawFinder(0, 0)
  drawFinder(size - 5, 0)
  drawFinder(0, size - 5)

  // Deterministic FNV-1a style hash stream for data cells
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inFinder =
        (x < 6 && y < 6) ||
        (x >= size - 6 && y < 6) ||
        (x < 6 && y >= size - 6)
      if (inFinder) continue

      hash ^= (x + 1) * 31 + (y + 1) * 17
      hash = Math.imul(hash, 16777619)
      grid[y][x] = (hash >>> 0) % 2 === 0
    }
  }

  return grid
}
