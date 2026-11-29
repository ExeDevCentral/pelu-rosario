import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCalendarIcs,
  buildWhatsAppBookingUrl,
  buildWhatsAppCartUrl,
  calculateComboEstimate,
  calculateDeposit,
  estimateFinishTime,
  formatArs,
  formatDuration,
  generateQrMatrix,
  getFirstBookableDayIndex,
  isSlotOccupied,
  parseDurationMinutes,
} from '../src/domain/booking.ts'
import type { CartItem, Reservation, Service } from '../src/types/index.ts'

const SAMPLE_SERVICES: Service[] = [
  {
    id: 's1',
    name: 'Corte Tradición Rosarina',
    price: 4500,
    depositPct: 0.5,
    duration: '45 min',
    desc: 'Lavado y corte clásico.',
  },
  {
    id: 's2',
    name: 'Afeitado Tradicional a Navaja',
    price: 3800,
    depositPct: 0.5,
    duration: '40 min',
    desc: 'Ritual de toallas calientes.',
  },
  {
    id: 's4',
    name: 'Tratamiento Capilar con Carbón',
    price: 5500,
    depositPct: 0.5,
    duration: '60 min',
    desc: 'Exfoliación capilar.',
  },
]

const SAMPLE_RESERVATION: Reservation = {
  id: 'PUB-123456',
  serviceName: 'Corte Tradición Rosarina',
  barberName: 'Don Carlos Méndez',
  customerName: 'Juan Pérez',
  customerPhone: '3415551234',
  dateDisplay: 'MAR 24 NOV',
  dateStr: '2026-11-24',
  time: '10:45',
  totalPrice: 4500,
  depositPaid: 2250,
  haircutName: 'Pompadour Noir',
  qrCodeSeed: 'PELU-ROSARIO-PUB-123456-2026-11-24-10:45',
  paymentMethod: 'mercadopago',
}

describe('Pelu Rosario — Booking & Pricing Domain', () => {
  it('parses and formats durations accurately', () => {
    assert.equal(parseDurationMinutes('45 min'), 45)
    assert.equal(parseDurationMinutes('75 min'), 75)
    assert.equal(parseDurationMinutes('1 h 25 min'), 85)
    assert.equal(parseDurationMinutes('2 h'), 120)
    assert.equal(parseDurationMinutes('invalid'), 45)

    assert.equal(formatDuration(45), '45 min')
    assert.equal(formatDuration(60), '1 h')
    assert.equal(formatDuration(85), '1 h 25 min')
  })

  it('formats ARS currency consistently', () => {
    assert.equal(formatArs(4500), '$ 4.500')
    assert.equal(formatArs(0), '$ 0')
    assert.equal(formatArs(Number.NaN), '$ 0')
  })

  it('calculates deposit and remaining balance cleanly', () => {
    const res = calculateDeposit(4500, 0.5)
    assert.deepEqual(res, { total: 4500, deposit: 2250, remaining: 2250 })

    const odd = calculateDeposit(3755, 0.5)
    assert.equal(odd.deposit + odd.remaining, 3755)
  })

  it('estimates appointment finish time across hour boundaries', () => {
    assert.equal(estimateFinishTime('10:45', 45), '11:30')
    assert.equal(estimateFinishTime('10:45', 75), '12:00')
    assert.equal(estimateFinishTime('18:00', 85), '19:25')
  })

  it('computes single and multi-ritual combo estimates with 10% house discount', () => {
    const empty = calculateComboEstimate([])
    assert.equal(empty.count, 0)
    assert.equal(empty.combinedService, null)

    const single = calculateComboEstimate([SAMPLE_SERVICES[0]])
    assert.equal(single.discountApplied, false)
    assert.equal(single.finalPrice, 4500)
    assert.equal(single.durationLabel, '45 min')
    assert.equal(single.combinedService?.id, 's1')

    const combo = calculateComboEstimate([SAMPLE_SERVICES[0], SAMPLE_SERVICES[1]])
    assert.equal(combo.count, 2)
    assert.equal(combo.subtotal, 8300)
    assert.equal(combo.discountApplied, true)
    assert.equal(combo.discountAmount, 830)
    assert.equal(combo.finalPrice, 7470)
    assert.equal(combo.deposit, 3735)
    assert.equal(combo.remaining, 3735)
    assert.equal(combo.totalMinutes, 85)
    assert.equal(combo.durationLabel, '1 h 25 min')
    assert.ok(combo.combinedService?.name.includes('Ritual a Medida'))
  })

  it('detects occupied slots and skips Sundays for initial bookable day', () => {
    assert.equal(
      isSlotOccupied([SAMPLE_RESERVATION], 'Don Carlos Méndez', '2026-11-24', '10:45'),
      true,
    )
    assert.equal(
      isSlotOccupied([SAMPLE_RESERVATION], 'Facundo Reyes', '2026-11-24', '10:45'),
      false,
    )

    assert.equal(
      getFirstBookableDayIndex([{ isSunday: true }, { isSunday: false }, { isSunday: false }]),
      1,
    )
    assert.equal(getFirstBookableDayIndex([{ isSunday: false }, { isSunday: true }]), 0)
  })

  it('builds valid WhatsApp URLs for bookings and boutique cart', () => {
    const bookingUrl = buildWhatsAppBookingUrl(SAMPLE_RESERVATION)
    assert.ok(bookingUrl.startsWith('https://wa.me/5493410000000?text='))
    const decodedBooking = decodeURIComponent(bookingUrl.split('?text=')[1])
    assert.ok(decodedBooking.includes('PUB-123456'))
    assert.ok(decodedBooking.includes('Pompadour Noir'))
    assert.ok(decodedBooking.includes('Don Carlos Méndez'))

    assert.equal(buildWhatsAppCartUrl([]), null)

    const items: CartItem[] = [
      { id: 'pomada_noir', name: 'Pomada Fuerte Noir Búho', price: 3200, qty: 2 },
    ]
    const cartUrl = buildWhatsAppCartUrl(items)
    assert.ok(cartUrl !== null)
    const decodedCart = decodeURIComponent(cartUrl!.split('?text=')[1])
    assert.ok(decodedCart.includes('Pomada Fuerte Noir Búho x2'))
    assert.ok(decodedCart.includes('$ 6.400'))
  })

  it('builds RFC 5545 .ics calendar payload for confirmed appointments', () => {
    const ics = buildCalendarIcs(SAMPLE_RESERVATION, 45)
    assert.ok(ics.includes('BEGIN:VCALENDAR'))
    assert.ok(ics.includes('UID:PUB-123456@pelu-rosario.vercel.app'))
    assert.ok(ics.includes('DTSTART;TZID=America/Argentina/Buenos_Aires:20261124T104500'))
    assert.ok(ics.includes('DTEND;TZID=America/Argentina/Buenos_Aires:20261124T113000'))
    assert.ok(ics.includes('Calle Urquiza 1315'))
  })

  it('generates a deterministic QR matrix with finder corners', () => {
    const m1 = generateQrMatrix(SAMPLE_RESERVATION.qrCodeSeed, 15)
    const m2 = generateQrMatrix(SAMPLE_RESERVATION.qrCodeSeed, 15)
    assert.deepEqual(m1, m2)
    assert.equal(m1.length, 15)
    assert.equal(m1[0].length, 15)
    // Top-left finder corner center & border
    assert.equal(m1[0][0], true)
    assert.equal(m1[2][2], true)
    assert.equal(m1[1][1], false)
  })
})
