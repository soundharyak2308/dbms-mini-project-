import { useState, useEffect, useCallback } from 'react';
import {
  BedDouble,
  CalendarCheck,
  IndianRupee,
  Plus,
  Trash2,
  Users,
  CreditCard,
  Search,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api';
import type { Customer, OverviewData, Payment, Reservation, Room } from '../types';
import { formatINR } from '../utils/currency';

type AdminTab = 'reservations' | 'rooms' | 'customers' | 'payments';

interface AdminDashboardProps {
  refreshSignal: number;
  onDatabaseChanged: () => void;
}

export function AdminDashboard({ refreshSignal, onDatabaseChanged }: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('reservations');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  // Add Room inline form
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoomId, setNewRoomId] = useState('');
  const [newRoomType, setNewRoomType] = useState('Deluxe');
  const [newRoomPrice, setNewRoomPrice] = useState('6800');
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // Add Customer inline form
  const [showAddCust, setShowAddCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');

  // Record Payment modal
  const [payTargetRes, setPayTargetRes] = useState<Reservation | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payStatus, setPayStatus] = useState<'Paid' | 'Partial'>('Paid');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, resData, rmData, custData, payData] = await Promise.all([
        api.getOverview(),
        api.getReservations(),
        api.getRooms(),
        api.getCustomers(),
        api.getPayments(),
      ]);
      setOverview(ov);
      setReservations(resData.reservations);
      setRooms(rmData.rooms);
      setCustomers(custData.customers);
      setPayments(payData.payments);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshSignal]);

  async function handleStatusChange(roomId: number, status: string) {
    await api.updateRoom(roomId, { Status: status });
    loadAll();
    onDatabaseChanged();
  }

  async function handleAddRoom(e: React.FormEvent) {
    e.preventDefault();
    setFormMsg(null);
    try {
      await api.createRoom({
        Room_ID: Number(newRoomId),
        Room_Type: newRoomType,
        Price: Number(newRoomPrice),
        Status: 'Available',
      });
      setNewRoomId('');
      setShowAddRoom(false);
      loadAll();
      onDatabaseChanged();
    } catch (err) {
      setFormMsg((err as Error).message);
    }
  }

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    setFormMsg(null);
    try {
      await api.createCustomer({
        Customer_Name: newCustName,
        Phone: newCustPhone,
        Email: newCustEmail,
      });
      setNewCustName('');
      setNewCustPhone('');
      setNewCustEmail('');
      setShowAddCust(false);
      loadAll();
      onDatabaseChanged();
    } catch (err) {
      setFormMsg((err as Error).message);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTargetRes) return;
    await api.createPayment({
      Reservation_ID: payTargetRes.Reservation_ID,
      Amount: Number(payAmount),
      Payment_Status: payStatus,
    });
    setPayTargetRes(null);
    setPayAmount('');
    loadAll();
    onDatabaseChanged();
  }

  async function handleCancelReservation(id: number) {
    await api.cancelReservation(id);
    loadAll();
    onDatabaseChanged();
  }

  async function handlePaymentStatusToggle(p: Payment, nextStatus: string) {
    await api.updatePayment(p.Payment_ID, { Payment_Status: nextStatus });
    loadAll();
    onDatabaseChanged();
  }

  const q = searchTerm.trim().toLowerCase();
  const filteredReservations = reservations.filter(
    (r) =>
      !q ||
      String(r.Reservation_ID).includes(q) ||
      String(r.Room_ID).includes(q) ||
      r.Customer_Name.toLowerCase().includes(q) ||
      r.Email.toLowerCase().includes(q)
  );

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-gold-600">
            Administration & Operations
          </span>
          <h1 className="font-display text-3xl font-bold text-obsidian sm:text-4xl">
            Hotel Management Console
          </h1>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh SQLite State
        </button>
      </div>

      {/* KPI Cards */}
      {overview && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>Room Inventory</span>
              <BedDouble className="h-4 w-4 text-gold-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-obsidian">
              {overview.kpis.availableRooms}{' '}
              <span className="text-base font-normal text-slate-400">
                / {overview.kpis.totalRooms} Available
              </span>
            </div>
            <div className="mt-2 flex gap-3 text-xs text-slate-500">
              <span>Booked: {overview.kpis.bookedRooms}</span>
              <span>Maint: {overview.kpis.maintenanceRooms}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>Reservations</span>
              <CalendarCheck className="h-4 w-4 text-gold-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-obsidian">
              {overview.kpis.reservationCount}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Across {overview.revenueByType.length} room categories
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>Registered Guests</span>
              <Users className="h-4 w-4 text-gold-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-obsidian">
              {overview.kpis.customerCount}
            </div>
            <div className="mt-2 text-xs text-slate-500">Deduplicated in CUSTOMER table</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>Collected Revenue</span>
              <IndianRupee className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-obsidian">
              {formatINR(overview.kpis.collectedRevenue)}
            </div>
            <div className="mt-2 text-xs text-amber-700">
              Pending: {formatINR(overview.kpis.pendingAmount)}
            </div>
          </div>
        </div>
      )}

      {/* Table Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'reservations', label: `RESERVATION (${reservations.length})` },
              { id: 'rooms', label: `ROOM (${rooms.length})` },
              { id: 'customers', label: `CUSTOMER (${customers.length})` },
              { id: 'payments', label: `PAYMENT (${payments.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setFormMsg(null);
              }}
              className={`rounded-xl px-4 py-2 font-mono text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-obsidian text-gold-300 shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'reservations' && (
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search guest, room, or ID..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs outline-none focus:border-gold-500"
            />
          </div>
        )}

        {tab === 'rooms' && (
          <button
            type="button"
            onClick={() => setShowAddRoom((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5 text-gold-300" />
            Add Room
          </button>
        )}

        {tab === 'customers' && (
          <button
            type="button"
            onClick={() => setShowAddCust((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5 text-gold-300" />
            Add Customer
          </button>
        )}
      </div>

      {formMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {formMsg}
        </div>
      )}

      {/* Add Room Form */}
      {tab === 'rooms' && showAddRoom && (
        <form
          onSubmit={handleAddRoom}
          className="grid gap-3 rounded-2xl border border-gold-200 bg-gold-50/50 p-4 sm:grid-cols-4"
        >
          <input
            required
            type="number"
            placeholder="Room_ID (e.g. 303)"
            value={newRoomId}
            onChange={(e) => setNewRoomId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <select
            value={newRoomType}
            onChange={(e) => setNewRoomType(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="Single">Single</option>
            <option value="Double">Double</option>
            <option value="Deluxe">Deluxe</option>
            <option value="Suite">Suite</option>
            <option value="Penthouse">Penthouse</option>
          </select>
          <input
            required
            type="number"
            step="0.01"
            placeholder="Price per night (₹)"
            value={newRoomPrice}
            onChange={(e) => setNewRoomPrice(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-obsidian px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Insert into ROOM
          </button>
        </form>
      )}

      {/* Add Customer Form */}
      {tab === 'customers' && showAddCust && (
        <form
          onSubmit={handleAddCustomer}
          className="grid gap-3 rounded-2xl border border-gold-200 bg-gold-50/50 p-4 sm:grid-cols-4"
        >
          <input
            required
            type="text"
            placeholder="Customer_Name"
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <input
            required
            type="tel"
            placeholder="Phone"
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={newCustEmail}
            onChange={(e) => setNewCustEmail(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-obsidian px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Insert into CUSTOMER
          </button>
        </form>
      )}

      {/* Data Tables */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          {tab === 'reservations' && (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Res ID</th>
                  <th className="px-4 py-3">Customer (FK)</th>
                  <th className="px-4 py-3">Room (FK)</th>
                  <th className="px-4 py-3">Stay Dates</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReservations.map((r) => (
                  <tr key={r.Reservation_ID} className="hover:bg-ivory/50">
                    <td className="px-4 py-3 font-mono font-semibold text-obsidian">
                      #{r.Reservation_ID}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-obsidian">{r.Customer_Name}</div>
                      <div className="text-xs text-slate-400">
                        ID #{r.Customer_ID} · {r.Email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-obsidian">#{r.Room_ID}</span>{' '}
                      <span className="text-xs text-slate-500">({r.Room_Type})</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-obsidian">
                        {r.Check_In} → {r.Check_Out}
                      </div>
                      <div className="text-[11px] text-slate-400">{r.Nights} night(s)</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-obsidian">
                      {formatINR(r.Total_Amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          r.Payment_Status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.Payment_Status === 'Partial'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {r.Payment_Status}
                      </span>
                      {r.Balance_Due > 0 && (
                        <div className="mt-0.5 text-[11px] text-rose-600">
                          Due: {formatINR(r.Balance_Due)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {r.Balance_Due > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTargetRes(r);
                              setPayAmount(String(r.Balance_Due));
                              setPayStatus('Paid');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCancelReservation(r.Reservation_ID)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'rooms' && (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Room_ID (PK)</th>
                  <th className="px-4 py-3">Room_Type</th>
                  <th className="px-4 py-3">Price / Night</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Upcoming Bookings</th>
                  <th className="px-4 py-3 text-right">Update Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rooms.map((rm) => (
                  <tr key={rm.Room_ID} className="hover:bg-ivory/50">
                    <td className="px-4 py-3 font-mono font-semibold text-obsidian">
                      #{rm.Room_ID}
                    </td>
                    <td className="px-4 py-3 font-medium text-obsidian">{rm.Room_Type}</td>
                    <td className="px-4 py-3 font-semibold text-obsidian">
                      {formatINR(Number(rm.Price))}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          rm.Status === 'Available'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rm.Status === 'Booked'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rm.Status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {rm.upcomingReservations.length === 0
                        ? 'No upcoming reservations'
                        : rm.upcomingReservations
                            .map((u) => `#${u.Reservation_ID}: ${u.Check_In}→${u.Check_Out}`)
                            .join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={rm.Status}
                        onChange={(e) => handleStatusChange(rm.Room_ID, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-gold-500"
                      >
                        <option value="Available">Available</option>
                        <option value="Booked">Booked</option>
                        <option value="Maintenance">Maintenance</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'customers' && (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer_ID (PK)</th>
                  <th className="px-4 py-3">Customer_Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Reservations (1:M)</th>
                  <th className="px-4 py-3 text-right">Total Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.Customer_ID} className="hover:bg-ivory/50">
                    <td className="px-4 py-3 font-mono font-semibold text-obsidian">
                      #{c.Customer_ID}
                    </td>
                    <td className="px-4 py-3 font-semibold text-obsidian">{c.Customer_Name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.Phone}</td>
                    <td className="px-4 py-3 text-slate-600">{c.Email}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-obsidian">
                        {c.Reservation_Count ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-obsidian">
                      {formatINR(Number(c.Total_Spent ?? 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'payments' && (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Payment_ID (PK)</th>
                  <th className="px-4 py-3">Reservation_ID (FK)</th>
                  <th className="px-4 py-3">Guest & Room</th>
                  <th className="px-4 py-3">Payment_Date</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3 text-right">Payment_Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.Payment_ID} className="hover:bg-ivory/50">
                    <td className="px-4 py-3 font-mono font-semibold text-obsidian">
                      #{p.Payment_ID}
                    </td>
                    <td className="px-4 py-3 font-mono text-obsidian">#{p.Reservation_ID}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-obsidian">{p.Customer_Name}</div>
                      <div className="text-xs text-slate-400">Room #{p.Room_ID}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.Payment_Date}</td>
                    <td className="px-4 py-3 font-semibold text-obsidian">
                      {formatINR(Number(p.Amount))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={p.Payment_Status}
                        onChange={(e) => handlePaymentStatusToggle(p, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-gold-500"
                      >
                        <option value="Paid">Paid</option>
                        <option value="Partial">Partial</option>
                        <option value="Pending">Pending</option>
                        <option value="Refunded">Refunded</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Record Payment Modal */}
      {payTargetRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h3 className="font-display text-2xl font-bold text-obsidian">
              Record Payment · Reservation #{payTargetRes.Reservation_ID}
            </h3>
            <p className="text-xs text-slate-500">
              Adds a new linked record into the <code className="font-mono">PAYMENT</code> table (1:M
              relationship). Remaining balance: {formatINR(payTargetRes.Balance_Due)}.
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Amount (₹)</label>
              <input
                required
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Payment Status
              </label>
              <select
                value={payStatus}
                onChange={(e) => setPayStatus(e.target.value as 'Paid' | 'Partial')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-gold-500"
              >
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTargetRes(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-obsidian px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
