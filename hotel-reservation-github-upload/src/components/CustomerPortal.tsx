import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Search,
  CheckCircle2,
  XCircle,
  Wrench,
  BedDouble,
  Users,
  Maximize2,
  Receipt,
  CreditCard,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { Reservation, Room } from '../types';
import { RoomVisual } from './RoomVisual';
import { BookingModal } from './BookingModal';
import { formatINR } from '../utils/currency';

function offsetIso(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface CustomerPortalProps {
  onDatabaseChanged: () => void;
}

export function CustomerPortal({ onDatabaseChanged }: CustomerPortalProps) {
  const [checkIn, setCheckIn] = useState(() => offsetIso(1));
  const [checkOut, setCheckOut] = useState(() => offsetIso(3));
  const [roomType, setRoomType] = useState('All');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [bookingRoom, setBookingRoom] = useState<Room | null>(null);

  // My Reservations lookup state
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<Reservation[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const loadRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const data = await api.getRooms({ checkIn, checkOut, roomType });
      setRooms(data.rooms);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingRooms(false);
    }
  }, [checkIn, checkOut, roomType]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    const q = lookupQuery.trim();
    if (!q) return;

    setLookupLoading(true);
    try {
      const isNumeric = /^\d+$/.test(q);
      const data = await api.getReservations(
        isNumeric ? { reservationId: q } : { email: q }
      );
      setLookupResults(data.reservations);
    } catch (err) {
      setLookupError((err as Error).message);
    } finally {
      setLookupLoading(false);
    }
  }

  async function handlePayBalance(res: Reservation) {
    if (res.Balance_Due <= 0) return;
    await api.createPayment({
      Reservation_ID: res.Reservation_ID,
      Amount: res.Balance_Due,
      Payment_Status: 'Paid',
    });
    // Refresh lookup results & rooms
    const data = await api.getReservations(
      /^\d+$/.test(lookupQuery.trim())
        ? { reservationId: lookupQuery.trim() }
        : { email: lookupQuery.trim() }
    );
    setLookupResults(data.reservations);
    onDatabaseChanged();
  }

  async function handleCancelBooking(reservationId: number) {
    await api.cancelReservation(reservationId);
    if (lookupResults) {
      setLookupResults(lookupResults.filter((r) => r.Reservation_ID !== reservationId));
    }
    loadRooms();
    onDatabaseChanged();
  }

  const availableCount = rooms.filter((r) => r.availableForDates).length;

  return (
    <div className="space-y-12 pb-16">
      {/* Hero & Live Availability Search */}
      <section className="relative overflow-hidden bg-obsidian text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #DDC07E 0%, transparent 45%), radial-gradient(circle at 85% 80%, #9A6822 0%, transparent 40%)',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-gold-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-gold-300">
              Centralized Relational Hospitality
            </span>
            <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-white sm:text-6xl">
              Effortless stays, backed by real-time availability.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-slate-300 sm:text-lg">
              Check live room availability across date ranges, prevent overlapping reservations,
              calculate stay totals automatically, and manage payments in one unified system.
            </p>
          </div>

          {/* Search Bar */}
          <div className="mt-10 rounded-2xl border border-white/10 bg-white/95 p-4 text-slate-900 shadow-2xl backdrop-blur-md sm:p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-gold-600" />
                  Check-In Date
                </label>
                <input
                  type="date"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                />
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-gold-600" />
                  Check-Out Date
                </label>
                <input
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                />
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <BedDouble className="h-3.5 w-3.5 text-gold-600" />
                  Room Type
                </label>
                <select
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
                >
                  <option value="All">All Room Types</option>
                  <option value="Single">Single</option>
                  <option value="Double">Double</option>
                  <option value="Deluxe">Deluxe</option>
                  <option value="Suite">Suite</option>
                  <option value="Penthouse">Penthouse</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={loadRooms}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-obsidian px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  <Search className="h-4 w-4 text-gold-300" />
                  Check Availability ({availableCount})
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Rooms Grid */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-gold-600">
              ROOM Table · Live Date-Range Availability
            </span>
            <h2 className="mt-1 font-display text-3xl font-bold text-obsidian">
              Residences & Suites
            </h2>
          </div>
          <div className="text-sm text-slate-500">
            Showing <span className="font-semibold text-obsidian">{availableCount}</span> available of{' '}
            <span className="font-semibold text-obsidian">{rooms.length}</span> rooms for{' '}
            <span className="font-mono text-xs font-medium text-obsidian">
              {checkIn} → {checkOut}
            </span>
          </div>
        </div>

        {loadingRooms ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => {
              const isMaint = room.Status === 'Maintenance';
              const isAvailable = room.availableForDates;

              return (
                <div
                  key={room.Room_ID}
                  className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg ${
                    isAvailable ? 'border-slate-200' : 'border-slate-200/70 opacity-90'
                  }`}
                >
                  <RoomVisual roomType={room.Room_Type} roomId={room.Room_ID} />

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-2xl font-bold text-obsidian">
                          {room.meta.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                          {room.meta.description}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-bold text-obsidian">
                          {formatINR(Number(room.Price), true)}
                        </div>
                        <div className="text-[11px] text-slate-400">per night</div>
                      </div>
                    </div>

                    {/* Specs */}
                    <div className="mt-4 flex flex-wrap items-center gap-3 border-y border-slate-100 py-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-gold-600" />
                        Up to {room.meta.capacity}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Maximize2 className="h-3.5 w-3.5 text-gold-600" />
                        {room.meta.sizeSqFt} sq ft
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <BedDouble className="h-3.5 w-3.5 text-gold-600" />
                        {room.meta.bed}
                      </span>
                    </div>

                    {/* Amenities */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {room.meta.amenities.map((a) => (
                        <span
                          key={a}
                          className="rounded-md bg-ivory px-2 py-0.5 text-[11px] font-medium text-slate-600"
                        >
                          {a}
                        </span>
                      ))}
                    </div>

                    {/* Availability Status + CTA */}
                    <div className="mt-auto pt-5">
                      <div className="mb-3 flex items-center justify-between text-xs">
                        {isMaint ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">
                            <Wrench className="h-3.5 w-3.5" />
                            Under Maintenance
                          </span>
                        ) : isAvailable ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Available for Dates
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
                            <XCircle className="h-3.5 w-3.5" />
                            Reserved ({room.conflicts[0]?.Check_In} → {room.conflicts[0]?.Check_Out})
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-400">
                          DB: {room.Status}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={isMaint}
                        onClick={() => setBookingRoom(room)}
                        className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                          isMaint
                            ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                            : isAvailable
                            ? 'bg-obsidian text-white hover:bg-slate-800'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {isMaint
                          ? 'Unavailable'
                          : isAvailable
                          ? 'Reserve This Room'
                          : 'Test Overlap / Pick Other Dates'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* My Reservations Lookup */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-gold-600">
                Customer Self-Service
              </span>
              <h2 className="mt-1 font-display text-3xl font-bold text-obsidian">
                Manage Your Reservation
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Look up bookings by Reservation ID (e.g. <code className="font-mono text-xs">1001</code>) or
                Email (e.g. <code className="font-mono text-xs">aarav.mehta@example.com</code>).
              </p>
            </div>

            <form onSubmit={handleLookup} className="flex w-full max-w-md gap-2">
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Email or Reservation ID (e.g. 1003)"
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="rounded-xl bg-obsidian px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                {lookupLoading ? 'Searching...' : 'Find'}
              </button>
            </form>
          </div>

          {lookupError && (
            <div className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{lookupError}</div>
          )}

          {lookupResults && (
            <div className="mt-6 space-y-4">
              {lookupResults.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  No reservations matched your query. Try <code className="font-mono">1001</code>,{' '}
                  <code className="font-mono">1003</code>, or{' '}
                  <code className="font-mono">aarav.mehta@example.com</code>.
                </div>
              ) : (
                lookupResults.map((res) => (
                  <div
                    key={res.Reservation_ID}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-ivory/60 p-5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-obsidian px-2 py-0.5 font-mono text-xs font-semibold text-gold-300">
                          <Receipt className="h-3 w-3" />#{res.Reservation_ID}
                        </span>
                        <span className="font-semibold text-obsidian">
                          Room #{res.Room_ID} ({res.Room_Type})
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            res.Payment_Status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : res.Payment_Status === 'Partial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {res.Payment_Status}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600">
                        Guest: <span className="font-medium text-obsidian">{res.Customer_Name}</span> ·{' '}
                        {res.Check_In} → {res.Check_Out} ({res.Nights} nights)
                      </div>
                      <div className="text-xs text-slate-500">
                        Total: <span className="font-semibold text-obsidian">{formatINR(res.Total_Amount)}</span> ·
                        Paid: <span className="font-semibold text-emerald-700">{formatINR(res.Amount_Paid)}</span> ·
                        Balance Due:{' '}
                        <span className="font-semibold text-rose-700">{formatINR(res.Balance_Due)}</span> (
                        {res.Payment_Count} payment record{res.Payment_Count === 1 ? '' : 's'})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {res.Balance_Due > 0 && (
                        <button
                          type="button"
                          onClick={() => handlePayBalance(res)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pay Balance ({formatINR(res.Balance_Due)})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(res.Reservation_ID)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Cancel Booking
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>

      {bookingRoom && (
        <BookingModal
          room={bookingRoom}
          defaultCheckIn={checkIn}
          defaultCheckOut={checkOut}
          onClose={() => setBookingRoom(null)}
          onSuccess={() => {
            loadRooms();
            onDatabaseChanged();
          }}
        />
      )}
    </div>
  );
}
