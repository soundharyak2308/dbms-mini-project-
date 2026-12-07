import { useState, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  CreditCard,
  User,
  Terminal,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';
import type { BookingConfirmation, Room } from '../types';
import { formatINR } from '../utils/currency';

interface BookingModalProps {
  room: Room;
  defaultCheckIn: string;
  defaultCheckOut: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function BookingModal({
  room,
  defaultCheckIn,
  defaultCheckOut,
  onClose,
  onSuccess,
}: BookingModalProps) {
  const [selectedRoom, setSelectedRoom] = useState<Room>(room);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [paymentMode, setPaymentMode] = useState<'Paid' | 'Partial' | 'Pending'>('Paid');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<
    { Room_ID: number; Room_Type: string; Price: number; Status: string }[]
  >([]);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);

  const nights = useMemo(() => {
    const start = new Date(`${checkIn}T00:00:00Z`);
    const end = new Date(`${checkOut}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
    return Math.max(0, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  }, [checkIn, checkOut]);

  const totalAmount = nights * Number(selectedRoom.Price);
  const payableNow =
    paymentMode === 'Paid' ? totalAmount : paymentMode === 'Partial' ? totalAmount * 0.5 : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setAlternatives([]);

    if (nights <= 0) {
      setErrorMsg('Check-out date must be at least 1 night after check-in date.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.createReservation({
        Customer_Name: customerName,
        Phone: phone,
        Email: email,
        Room_ID: selectedRoom.Room_ID,
        Check_In: checkIn,
        Check_Out: checkOut,
        Payment_Status: paymentMode,
        Payment_Amount: paymentMode === 'Partial' ? Number((totalAmount * 0.5).toFixed(2)) : undefined,
      });
      setConfirmation(result);
      onSuccess();
    } catch (err) {
      const eObj = err as Error & { details?: { alternatives?: typeof alternatives } };
      setErrorMsg(eObj.message);
      if (eObj.details?.alternatives) {
        setAlternatives(eObj.details.alternatives);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/65 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-600">
              {confirmation ? 'Step 7 · Booking Confirmed' : '7-Step Booking Algorithm'}
            </span>
            <h2 className="font-display text-2xl font-bold text-obsidian">
              {confirmation
                ? `Reservation #${confirmation.confirmation.reservation.Reservation_ID}`
                : `Reserve Room #${selectedRoom.Room_ID} — ${selectedRoom.Room_Type}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {confirmation ? (
          <div className="space-y-6 p-6">
            <div className="flex items-start gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <h3 className="font-sans text-base font-bold text-emerald-950">
                  Reservation Confirmed & Saved to SQLite
                </h3>
                <p className="mt-1 text-sm text-emerald-800">
                  Guest <span className="font-semibold">{confirmation.confirmation.customer.Customer_Name}</span>{' '}
                  (Customer #{confirmation.confirmation.customer.Customer_ID}) is booked into Room #
                  {confirmation.confirmation.room.Room_ID} ({confirmation.confirmation.room.Room_Type}) for{' '}
                  {confirmation.confirmation.nights} night(s).
                </p>
              </div>
            </div>

            {/* Confirmation Summary Grid */}
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-3">
              <div>
                <div className="text-xs text-slate-500">Reservation ID</div>
                <div className="font-mono font-semibold text-obsidian">
                  #{confirmation.confirmation.reservation.Reservation_ID}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Check-In / Check-Out</div>
                <div className="font-semibold text-obsidian">
                  {confirmation.confirmation.reservation.Check_In} →{' '}
                  {confirmation.confirmation.reservation.Check_Out}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total Amount</div>
                <div className="font-semibold text-obsidian">
                  {formatINR(Number(confirmation.confirmation.reservation.Total_Amount))}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Payment ID</div>
                <div className="font-mono font-semibold text-obsidian">
                  #{confirmation.confirmation.payment.Payment_ID}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Recorded Payment</div>
                <div className="font-semibold text-obsidian">
                  {formatINR(Number(confirmation.confirmation.payment.Amount))}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Payment Status</div>
                <span className="inline-block rounded-full bg-gold-100 px-2.5 py-0.5 text-xs font-semibold text-gold-700">
                  {confirmation.confirmation.payment.Payment_Status}
                </span>
              </div>
            </div>

            {/* SQL Transaction Trace */}
            <div className="rounded-xl border border-slate-200 bg-obsidian p-4 text-slate-100">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold-300">
                <Terminal className="h-4 w-4" />
                Executed Relational SQL Transaction
              </div>
              <div className="space-y-2.5">
                {confirmation.sqlTrace.map((item, idx) => (
                  <div key={idx} className="rounded-lg bg-slate-900/90 p-2.5 text-xs">
                    <div className="mb-1 font-semibold text-gold-200">
                      {idx + 1}. {item.step}
                    </div>
                    <code className="block font-mono text-[11px] text-emerald-300 break-all">
                      {item.sql}
                    </code>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-obsidian px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 p-6">
            {/* Step 1: Customer Details */}
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <User className="h-4 w-4 text-gold-600" />
                Step 1 · Guest Details (CUSTOMER Table)
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Full Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g., Maya Sharma"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Phone *</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Email *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="maya@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                  />
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Returning emails automatically link to your existing Customer_ID to prevent duplicate records.
              </p>
            </div>

            {/* Step 2 & 3: Stay Dates */}
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Calendar className="h-4 w-4 text-gold-600" />
                Step 2–3 · Stay Dates & Availability Check
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Check-In</label>
                  <input
                    required
                    type="date"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Check-Out</label>
                  <input
                    required
                    type="date"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                  />
                </div>
              </div>
            </div>

            {/* Step 4: Conflict Warning + Alternative Rooms */}
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <div className="font-semibold">Step 4 · Room Unavailable for Selected Dates</div>
                    <p className="mt-0.5 text-rose-800">{errorMsg}</p>
                  </div>
                </div>
                {alternatives.length > 0 && (
                  <div className="mt-3 border-t border-rose-200/70 pt-3">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-rose-700">
                      Available Alternatives for {checkIn} → {checkOut}:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {alternatives.slice(0, 4).map((alt) => (
                        <button
                          key={alt.Room_ID}
                          type="button"
                          onClick={() => {
                            setSelectedRoom({
                              ...selectedRoom,
                              Room_ID: alt.Room_ID,
                              Room_Type: alt.Room_Type,
                              Price: alt.Price,
                              Status: alt.Status,
                            });
                            setErrorMsg(null);
                            setAlternatives([]);
                          }}
                          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-obsidian transition hover:border-gold-500 hover:bg-gold-50"
                        >
                          Switch to Room #{alt.Room_ID} ({alt.Room_Type} · {formatINR(alt.Price, true)}/nt)
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 5 & 6: Calculation & Payment */}
            <div className="rounded-xl border border-slate-200 bg-ivory p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <CreditCard className="h-4 w-4 text-gold-600" />
                Step 5–6 · Booking Calculation & Payment Record
              </div>

              <div className="mb-4 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'Paid', label: 'Pay Full Now', sub: '100% Paid' },
                    { id: 'Partial', label: '50% Deposit', sub: 'Partial Paid' },
                    { id: 'Pending', label: 'Pay at Desk', sub: 'Pending' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentMode(opt.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      paymentMode === opt.id
                        ? 'border-obsidian bg-obsidian text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div
                      className={`text-[11px] ${
                        paymentMode === opt.id ? 'text-gold-300' : 'text-slate-400'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 border-t border-slate-200/80 pt-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>
                    Room #{selectedRoom.Room_ID} ({selectedRoom.Room_Type}) × {nights} night(s)
                  </span>
                  <span>
                    {formatINR(Number(selectedRoom.Price))} × {nights}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-obsidian">
                  <span>Total Reservation Amount</span>
                  <span>{formatINR(totalAmount)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Initial Payment Recorded</span>
                  <span className="font-semibold text-gold-700">
                    {paymentMode === 'Pending'
                      ? `${formatINR(totalAmount)} (Status: Pending)`
                      : `${formatINR(payableNow)} (Status: ${paymentMode})`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-obsidian px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4 text-gold-300" />
                {submitting ? 'Processing SQL Transaction...' : 'Confirm & Book Room'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
