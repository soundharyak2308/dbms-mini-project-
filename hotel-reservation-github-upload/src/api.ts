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
import { browserDb } from './browserDb';

let backendModePromise: Promise<'server' | 'browser'> | null = null;

async function getMode(): Promise<'server' | 'browser'> {
  if (!backendModePromise) {
    backendModePromise = (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const res = await fetch('/api/health', { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return 'browser';
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return 'browser';
        const json = await res.json();
        return json?.ok ? 'server' : 'browser';
      } catch {
        return 'browser';
      }
    })();
  }
  return backendModePromise;
}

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
  health: async () => {
    if ((await getMode()) === 'browser') return browserDb.health();
    return request<{
      ok: boolean;
      database: string;
      foreignKeys: boolean;
      counts: { rooms: number; customers: number; reservations: number; payments: number };
    }>('/api/health');
  },

  getRooms: async (params?: {
    checkIn?: string;
    checkOut?: string;
    roomType?: string;
    status?: string;
  }) => {
    if ((await getMode()) === 'browser') return browserDb.getRooms(params);
    const qs = new URLSearchParams();
    if (params?.checkIn) qs.set('checkIn', params.checkIn);
    if (params?.checkOut) qs.set('checkOut', params.checkOut);
    if (params?.roomType && params.roomType !== 'All') qs.set('roomType', params.roomType);
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ rooms: Room[]; dateRangeApplied: boolean }>(`/api/rooms${suffix}`);
  },

  createRoom: async (payload: {
    Room_ID: number;
    Room_Type: string;
    Price: number;
    Status: string;
  }) => {
    if ((await getMode()) === 'browser') return browserDb.createRoom(payload);
    return request<{ room: Room }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRoom: async (
    id: number,
    payload: Partial<{ Room_Type: string; Price: number; Status: string }>
  ) => {
    if ((await getMode()) === 'browser') return browserDb.updateRoom(id, payload);
    return request<{ room: Room }>(`/api/rooms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getCustomers: async () => {
    if ((await getMode()) === 'browser') return browserDb.getCustomers();
    return request<{ customers: Customer[] }>('/api/customers');
  },

  createCustomer: async (payload: { Customer_Name: string; Phone: string; Email: string }) => {
    if ((await getMode()) === 'browser') return browserDb.createCustomer(payload);
    return request<{ customer: Customer }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getReservations: async (params?: {
    email?: string;
    reservationId?: string;
    customerId?: number;
  }) => {
    if ((await getMode()) === 'browser') return browserDb.getReservations(params);
    const qs = new URLSearchParams();
    if (params?.email) qs.set('email', params.email);
    if (params?.reservationId) qs.set('reservationId', params.reservationId);
    if (params?.customerId) qs.set('customerId', String(params.customerId));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ reservations: Reservation[] }>(`/api/reservations${suffix}`);
  },

  createReservation: async (payload: {
    Customer_ID?: number;
    Customer_Name: string;
    Phone: string;
    Email: string;
    Room_ID: number;
    Check_In: string;
    Check_Out: string;
    Payment_Status: 'Paid' | 'Partial' | 'Pending';
    Payment_Amount?: number;
  }) => {
    if ((await getMode()) === 'browser') return browserDb.createReservation(payload);
    return request<BookingConfirmation>('/api/reservations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  cancelReservation: async (id: number) => {
    if ((await getMode()) === 'browser') return browserDb.cancelReservation(id);
    return request<{ deleted: boolean; reservationId: number }>(`/api/reservations/${id}`, {
      method: 'DELETE',
    });
  },

  getPayments: async () => {
    if ((await getMode()) === 'browser') return browserDb.getPayments();
    return request<{ payments: Payment[] }>('/api/payments');
  },

  createPayment: async (payload: {
    Reservation_ID: number;
    Amount: number;
    Payment_Status: string;
    Payment_Date?: string;
  }) => {
    if ((await getMode()) === 'browser') return browserDb.createPayment(payload);
    return request<{ payment: Payment }>('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updatePayment: async (id: number, payload: { Payment_Status: string }) => {
    if ((await getMode()) === 'browser') return browserDb.updatePayment(id, payload);
    return request<{ payment: Payment }>(`/api/payments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getOverview: async () => {
    if ((await getMode()) === 'browser') return browserDb.getOverview();
    return request<OverviewData>('/api/admin/overview');
  },

  getSchema: async () => {
    if ((await getMode()) === 'browser') return browserDb.getSchema();
    return request<{ schema: SchemaTable[] }>('/api/sql/schema');
  },

  getAuditLog: async () => {
    if ((await getMode()) === 'browser') return browserDb.getAuditLog();
    return request<{ logs: SqlAuditEntry[] }>('/api/sql/audit');
  },

  runSqlQuery: async (sql: string) => {
    if ((await getMode()) === 'browser') return browserDb.runSqlQuery(sql);
    return request<{
      columns: string[];
      rows: Record<string, unknown>[];
      rowCount: number;
      elapsedMs: number;
    }>('/api/sql/query', {
      method: 'POST',
      body: JSON.stringify({ sql }),
    });
  },

  resetDatabase: async () => {
    if ((await getMode()) === 'browser') return browserDb.resetDatabase();
    return request<{ reset: boolean }>('/api/sql/reset', { method: 'POST' });
  },
};
