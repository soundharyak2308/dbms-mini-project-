import type {
  BookingConfirmation,
  Customer,
  OverviewData,
  Payment,
  Reservation,
  Room,
  SchemaTable,
  SqlAuditEntry,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || `Request failed with status ${res.status}`) as Error & {
      status?: number;
      details?: unknown;
    };
    error.status = res.status;
    error.details = data;
    throw error;
  }
  return data as T;
}

export const api = {
  health: () =>
    request<{
      ok: boolean;
      database: string;
      foreignKeys: boolean;
      counts: { rooms: number; customers: number; reservations: number; payments: number };
    }>('/api/health'),

  getRooms: (params?: { checkIn?: string; checkOut?: string; roomType?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.checkIn) qs.set('checkIn', params.checkIn);
    if (params?.checkOut) qs.set('checkOut', params.checkOut);
    if (params?.roomType && params.roomType !== 'All') qs.set('roomType', params.roomType);
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ rooms: Room[]; dateRangeApplied: boolean }>(`/api/rooms${suffix}`);
  },

  createRoom: (payload: { Room_ID: number; Room_Type: string; Price: number; Status: string }) =>
    request<{ room: Room }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRoom: (id: number, payload: Partial<{ Room_Type: string; Price: number; Status: string }>) =>
    request<{ room: Room }>(`/api/rooms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getCustomers: () => request<{ customers: Customer[] }>('/api/customers'),

  createCustomer: (payload: { Customer_Name: string; Phone: string; Email: string }) =>
    request<{ customer: Customer }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReservations: (params?: { email?: string; reservationId?: string; customerId?: number }) => {
    const qs = new URLSearchParams();
    if (params?.email) qs.set('email', params.email);
    if (params?.reservationId) qs.set('reservationId', params.reservationId);
    if (params?.customerId) qs.set('customerId', String(params.customerId));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ reservations: Reservation[] }>(`/api/reservations${suffix}`);
  },

  createReservation: (payload: {
    Customer_ID?: number;
    Customer_Name: string;
    Phone: string;
    Email: string;
    Room_ID: number;
    Check_In: string;
    Check_Out: string;
    Payment_Status: 'Paid' | 'Partial' | 'Pending';
    Payment_Amount?: number;
  }) =>
    request<BookingConfirmation>('/api/reservations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelReservation: (id: number) =>
    request<{ deleted: boolean; reservationId: number }>(`/api/reservations/${id}`, {
      method: 'DELETE',
    }),

  getPayments: () => request<{ payments: Payment[] }>('/api/payments'),

  createPayment: (payload: {
    Reservation_ID: number;
    Amount: number;
    Payment_Status: string;
    Payment_Date?: string;
  }) =>
    request<{ payment: Payment }>('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePayment: (id: number, payload: { Payment_Status: string }) =>
    request<{ payment: Payment }>(`/api/payments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getOverview: () => request<OverviewData>('/api/admin/overview'),

  getSchema: () => request<{ schema: SchemaTable[] }>('/api/sql/schema'),

  getAuditLog: () => request<{ logs: SqlAuditEntry[] }>('/api/sql/audit'),

  runSqlQuery: (sql: string) =>
    request<{ columns: string[]; rows: Record<string, unknown>[]; rowCount: number; elapsedMs: number }>(
      '/api/sql/query',
      {
        method: 'POST',
        body: JSON.stringify({ sql }),
      }
    ),

  resetDatabase: () => request<{ reset: boolean }>('/api/sql/reset', { method: 'POST' }),
};
