import initSqlJs, { type Database } from 'sql.js';
import type {
  BookingConfirmation,
  Customer,
  OverviewData,
  Payment,
  Reservation,
  Room,
  RoomMetadata,
  SchemaColumn,
  SchemaForeignKey,
  SchemaTable,
  SqlAuditEntry,
} from './types';

const STORAGE_KEY = 'aurelia_hotel_sqlite_v2';
const LEGACY_STORAGE_KEY = 'aurelia_hotel_sqlite_v1';
const MAX_AUDIT_LOG = 60;

const ROOM_METADATA: Record<string, RoomMetadata> = {
  Single: {
    title: 'Atelier Single',
    capacity: 1,
    sizeSqFt: 280,
    bed: '1 Queen Bed',
    amenities: ['High-Speed Wi-Fi', 'Work Desk', 'Espresso Bar', 'Rain Shower'],
    description: 'Thoughtfully tailored sanctuary for solo travelers with courtyard views and quiet acoustics.',
  },
  Double: {
    title: 'Signature Double',
    capacity: 2,
    sizeSqFt: 380,
    bed: '1 King or 2 Twin Beds',
    amenities: ['High-Speed Wi-Fi', 'City Terrace', 'Minibar', 'Soaking Tub'],
    description: 'Sunlit residence featuring bespoke oak furnishings, Italian linens, and panoramic city windows.',
  },
  Deluxe: {
    title: 'Grand Deluxe',
    capacity: 3,
    sizeSqFt: 480,
    bed: '1 King Bed + Lounge Daybed',
    amenities: ['Lounge Seating', 'Smart Climate', 'Nespresso Suite', 'Marble Bath'],
    description: 'Elevated corner room with generous living space, tailored lighting, and complimentary breakfast.',
  },
  Suite: {
    title: 'Aurelia Corner Suite',
    capacity: 4,
    sizeSqFt: 720,
    bed: '1 King Bed + Separate Parlor',
    amenities: ['Separate Living Room', 'Private Balcony', 'Butler Pantry', 'Dual Vanity'],
    description: 'Architectural suite pairing a tranquil bedroom wing with an entertaining salon overlooking the skyline.',
  },
  Penthouse: {
    title: 'Royal Skyline Penthouse',
    capacity: 4,
    sizeSqFt: 1180,
    bed: '1 Emperor King + Dining Salon',
    amenities: ['Private Rooftop Deck', 'Chauffeur Transfer', '24/7 Concierge', 'Private Bar'],
    description: 'Top-floor flagship residence with wraparound terrace, curated art collection, and bespoke hospitality.',
  },
};

let dbPromise: Promise<Database> | null = null;
const sqlAuditLog: SqlAuditEntry[] = [];

function logSql(operation: string, sql: string, params: unknown[] = [], note = '') {
  sqlAuditLog.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    operation,
    sql: sql.replace(/\s+/g, ' ').trim(),
    params,
    note,
  });
  if (sqlAuditLog.length > MAX_AUDIT_LOG) {
    sqlAuditLog.length = MAX_AUDIT_LOG;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function saveDb(db: Database) {
  try {
    const exported = db.export();
    localStorage.setItem(STORAGE_KEY, uint8ToBase64(exported));
  } catch {
    // Ignore storage quota errors
  }
}

function queryAll<T = Record<string, unknown>>(db: Database, sql: string, params: unknown[] = []): T[] {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

function queryOne<T = Record<string, unknown>>(
  db: Database,
  sql: string,
  params: unknown[] = []
): T | undefined {
  const rows = queryAll<T>(db, sql, params);
  return rows[0];
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function isoOffsetDays(daysFromToday: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

function calcNights(checkIn: string, checkOut: string) {
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

function createSchemaAndSeed(db: Database, forceReset = false) {
  if (forceReset) {
    db.run('PRAGMA foreign_keys = OFF;');
    db.run('DROP TABLE IF EXISTS PAYMENT;');
    db.run('DROP TABLE IF EXISTS RESERVATION;');
    db.run('DROP TABLE IF EXISTS ROOM;');
    db.run('DROP TABLE IF EXISTS CUSTOMER;');
    db.run('PRAGMA foreign_keys = ON;');
    sqlAuditLog.length = 0;
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS CUSTOMER (
      Customer_ID INTEGER PRIMARY KEY AUTOINCREMENT,
      Customer_Name VARCHAR(50) NOT NULL,
      Phone VARCHAR(15),
      Email VARCHAR(100)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS ROOM (
      Room_ID INTEGER PRIMARY KEY,
      Room_Type VARCHAR(30),
      Price DECIMAL(10,2),
      Status VARCHAR(20)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS RESERVATION (
      Reservation_ID INTEGER PRIMARY KEY AUTOINCREMENT,
      Customer_ID INTEGER,
      Room_ID INTEGER,
      Check_In DATE,
      Check_Out DATE,
      Total_Amount DECIMAL(10,2),
      FOREIGN KEY (Customer_ID) REFERENCES CUSTOMER(Customer_ID),
      FOREIGN KEY (Room_ID) REFERENCES ROOM(Room_ID)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PAYMENT (
      Payment_ID INTEGER PRIMARY KEY AUTOINCREMENT,
      Reservation_ID INTEGER,
      Payment_Date DATE,
      Amount DECIMAL(10,2),
      Payment_Status VARCHAR(20),
      FOREIGN KEY (Reservation_ID) REFERENCES RESERVATION(Reservation_ID)
    );
  `);

  const count = Number(queryOne<{ cnt: number }>(db, 'SELECT COUNT(*) AS cnt FROM ROOM')?.cnt || 0);
  if (count > 0 && !forceReset) return;

  db.run('BEGIN TRANSACTION;');
  try {
    const custSql = 'INSERT INTO CUSTOMER (Customer_ID, Customer_Name, Phone, Email) VALUES (?, ?, ?, ?)';
    db.run(custSql, [101, 'Aarav Mehta', '+91 98201 44510', 'aarav.mehta@example.com']);
    db.run(custSql, [102, 'Elena Vance', '+1 415 890 3214', 'elena.vance@example.com']);
    db.run(custSql, [103, 'Rohan Kapoor', '+91 98112 77823', 'rohan.kapoor@example.com']);
    db.run(custSql, [104, 'Clara Lindqvist', '+46 70 412 8890', 'clara.lindqvist@example.com']);
    db.run(custSql, [105, 'Priya Nair', '+91 94470 51209', 'priya.nair@example.com']);
    db.run(custSql, [106, 'Vikramaditya Rao', '+91 99001 63421', 'vikram.rao@example.com']);
    db.run(custSql, [107, 'Sofia Rossi', '+39 347 912 4401', 'sofia.rossi@example.com']);
    db.run(custSql, [108, 'Arjun Deshmukh', '+91 97654 21088', 'arjun.deshmukh@example.com']);

    const roomSql = 'INSERT INTO ROOM (Room_ID, Room_Type, Price, Status) VALUES (?, ?, ?, ?)';
    db.run(roomSql, [101, 'Single', 2500.0, 'Available']);
    db.run(roomSql, [102, 'Single', 2800.0, 'Booked']);
    db.run(roomSql, [103, 'Single', 2600.0, 'Available']);
    db.run(roomSql, [201, 'Double', 4000.0, 'Booked']);
    db.run(roomSql, [202, 'Double', 4500.0, 'Available']);
    db.run(roomSql, [203, 'Double', 4200.0, 'Available']);
    db.run(roomSql, [301, 'Deluxe', 6500.0, 'Booked']);
    db.run(roomSql, [302, 'Deluxe', 7000.0, 'Available']);
    db.run(roomSql, [303, 'Deluxe', 7200.0, 'Available']);
    db.run(roomSql, [401, 'Suite', 11500.0, 'Available']);
    db.run(roomSql, [402, 'Suite', 12500.0, 'Maintenance']);
    db.run(roomSql, [501, 'Penthouse', 22000.0, 'Available']);

    const resSql =
      'INSERT INTO RESERVATION (Reservation_ID, Customer_ID, Room_ID, Check_In, Check_Out, Total_Amount) VALUES (?, ?, ?, ?, ?, ?)';
    db.run(resSql, [1001, 101, 201, isoOffsetDays(-1), isoOffsetDays(2), 12000.0]);
    db.run(resSql, [1002, 102, 301, isoOffsetDays(0), isoOffsetDays(3), 19500.0]);
    db.run(resSql, [1003, 101, 401, isoOffsetDays(6), isoOffsetDays(9), 34500.0]);
    db.run(resSql, [1004, 103, 202, isoOffsetDays(-6), isoOffsetDays(-3), 13500.0]);
    db.run(resSql, [1005, 104, 501, isoOffsetDays(10), isoOffsetDays(12), 44000.0]);
    db.run(resSql, [1006, 105, 102, isoOffsetDays(0), isoOffsetDays(2), 5600.0]);
    db.run(resSql, [1007, 106, 302, isoOffsetDays(4), isoOffsetDays(7), 21000.0]);
    db.run(resSql, [1008, 101, 101, isoOffsetDays(-12), isoOffsetDays(-10), 5000.0]);
    db.run(resSql, [1009, 107, 203, isoOffsetDays(3), isoOffsetDays(5), 8400.0]);
    db.run(resSql, [1010, 108, 303, isoOffsetDays(14), isoOffsetDays(17), 21600.0]);

    const paySql =
      'INSERT INTO PAYMENT (Payment_ID, Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES (?, ?, ?, ?, ?)';
    db.run(paySql, [5001, 1001, isoOffsetDays(-1), 12000.0, 'Paid']);
    db.run(paySql, [5002, 1002, isoOffsetDays(0), 9750.0, 'Partial']);
    db.run(paySql, [5003, 1003, isoOffsetDays(0), 34500.0, 'Pending']);
    db.run(paySql, [5004, 1004, isoOffsetDays(-6), 13500.0, 'Paid']);
    db.run(paySql, [5005, 1005, isoOffsetDays(0), 22000.0, 'Partial']);
    db.run(paySql, [5006, 1005, isoOffsetDays(0), 22000.0, 'Paid']);
    db.run(paySql, [5007, 1006, isoOffsetDays(0), 5600.0, 'Paid']);
    db.run(paySql, [5008, 1007, isoOffsetDays(-2), 10500.0, 'Partial']);
    db.run(paySql, [5009, 1008, isoOffsetDays(-12), 5000.0, 'Paid']);
    db.run(paySql, [5010, 1009, isoOffsetDays(-1), 8400.0, 'Refunded']);
    db.run(paySql, [5011, 1010, isoOffsetDays(0), 10800.0, 'Partial']);
    db.run(paySql, [5012, 1010, isoOffsetDays(0), 10800.0, 'Paid']);

    db.run('COMMIT;');
    logSql(
      'SEED',
      'INSERT INTO CUSTOMER, ROOM, RESERVATION, PAYMENT (...) VALUES (...)',
      [],
      'Initialized rich demo dataset (8 customers, 12 rooms, 10 reservations, 12 payments)'
    );
    saveDb(db);
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  }
}

async function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await initSqlJs({
        locateFile: (file) => `/${file}`,
      });
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const saved = localStorage.getItem(STORAGE_KEY);
      let db: Database;
      if (saved) {
        try {
          db = new SQL.Database(base64ToUint8(saved));
        } catch {
          db = new SQL.Database();
        }
      } else {
        db = new SQL.Database();
      }
      db.run('PRAGMA foreign_keys = ON;');
      createSchemaAndSeed(db, false);
      return db;
    })();
  }
  return dbPromise;
}

function syncRoomStatus(db: Database, roomId: number) {
  const room = queryOne<{ Room_ID: number; Status: string }>(
    db,
    'SELECT Room_ID, Status FROM ROOM WHERE Room_ID = ?',
    [roomId]
  );
  if (!room || room.Status === 'Maintenance') return;
  const today = todayISO();
  const active = queryOne(
    db,
    'SELECT Reservation_ID FROM RESERVATION WHERE Room_ID = ? AND Check_In <= ? AND Check_Out > ? LIMIT 1',
    [roomId, today, today]
  );
  const nextStatus = active ? 'Booked' : 'Available';
  if (room.Status !== nextStatus) {
    const sql = 'UPDATE ROOM SET Status = ? WHERE Room_ID = ?';
    db.run(sql, [nextStatus, roomId]);
    logSql('UPDATE', sql, [nextStatus, roomId], `Synced Room ${roomId} status to ${nextStatus}`);
  }
}

export const browserDb = {
  async health() {
    const db = await getDb();
    const rooms = Number(queryOne<{ c: number }>(db, 'SELECT COUNT(*) AS c FROM ROOM')?.c || 0);
    const customers = Number(queryOne<{ c: number }>(db, 'SELECT COUNT(*) AS c FROM CUSTOMER')?.c || 0);
    const reservations = Number(
      queryOne<{ c: number }>(db, 'SELECT COUNT(*) AS c FROM RESERVATION')?.c || 0
    );
    const payments = Number(queryOne<{ c: number }>(db, 'SELECT COUNT(*) AS c FROM PAYMENT')?.c || 0);
    return {
      ok: true,
      database: 'SQLite WASM (Browser)',
      foreignKeys: true,
      counts: { rooms, customers, reservations, payments },
    };
  },

  async getRooms(params?: { checkIn?: string; checkOut?: string; roomType?: string; status?: string }) {
    const db = await getDb();
    let sql = 'SELECT Room_ID, Room_Type, Price, Status FROM ROOM WHERE 1=1';
    const sqlParams: unknown[] = [];

    if (params?.roomType && params.roomType !== 'All') {
      sql += ' AND Room_Type = ?';
      sqlParams.push(params.roomType);
    }
    if (params?.status && params.status !== 'All') {
      sql += ' AND Status = ?';
      sqlParams.push(params.status);
    }
    sql += ' ORDER BY Room_ID ASC';

    const rooms = queryAll<{ Room_ID: number; Room_Type: string; Price: number; Status: string }>(
      db,
      sql,
      sqlParams
    );
    logSql('SELECT', sql, sqlParams, 'Fetched rooms from ROOM table');

    const hasDateFilter = Boolean(
      params?.checkIn && params?.checkOut && calcNights(params.checkIn, params.checkOut) > 0
    );
    const overlappingRoomMap = new Map<
      number,
      { Room_ID: number; Reservation_ID: number; Check_In: string; Check_Out: string }[]
    >();

    if (hasDateFilter && params?.checkIn && params?.checkOut) {
      const overlapSql = `
        SELECT Room_ID, Reservation_ID, Check_In, Check_Out
        FROM RESERVATION
        WHERE Check_In < ? AND Check_Out > ?
      `;
      const overlaps = queryAll<{
        Room_ID: number;
        Reservation_ID: number;
        Check_In: string;
        Check_Out: string;
      }>(db, overlapSql, [params.checkOut, params.checkIn]);
      logSql(
        'SELECT',
        overlapSql,
        [params.checkOut, params.checkIn],
        `Checked date-range overlap for ${params.checkIn} to ${params.checkOut}`
      );
      for (const row of overlaps) {
        if (!overlappingRoomMap.has(row.Room_ID)) overlappingRoomMap.set(row.Room_ID, []);
        overlappingRoomMap.get(row.Room_ID)!.push(row);
      }
    }

    const upcomingRows = queryAll<{
      Room_ID: number;
      Reservation_ID: number;
      Check_In: string;
      Check_Out: string;
    }>(
      db,
      'SELECT Room_ID, Reservation_ID, Check_In, Check_Out FROM RESERVATION WHERE Check_Out >= ? ORDER BY Check_In ASC',
      [todayISO()]
    );
    const upcomingByRoom = new Map<number, typeof upcomingRows>();
    for (const r of upcomingRows) {
      if (!upcomingByRoom.has(r.Room_ID)) upcomingByRoom.set(r.Room_ID, []);
      upcomingByRoom.get(r.Room_ID)!.push(r);
    }

    const enriched: Room[] = rooms.map((room) => {
      const conflicts = overlappingRoomMap.get(room.Room_ID) || [];
      const isMaintenance = room.Status === 'Maintenance';
      const availableForDates = hasDateFilter
        ? !isMaintenance && conflicts.length === 0
        : room.Status === 'Available';
      return {
        ...room,
        meta: ROOM_METADATA[room.Room_Type] || ROOM_METADATA.Double,
        availableForDates,
        conflicts,
        upcomingReservations: upcomingByRoom.get(room.Room_ID) || [],
      };
    });

    return { rooms: enriched, dateRangeApplied: hasDateFilter };
  },

  async createRoom(payload: { Room_ID: number; Room_Type: string; Price: number; Status: string }) {
    const db = await getDb();
    const idNum = Number(payload.Room_ID);
    const priceNum = Number(payload.Price);
    if (!Number.isInteger(idNum) || idNum <= 0) throw new Error('Room_ID must be a positive integer.');
    if (!payload.Room_Type) throw new Error('Room_Type is required.');
    if (Number.isNaN(priceNum) || priceNum <= 0) throw new Error('Price must be a positive number.');

    const sql = 'INSERT INTO ROOM (Room_ID, Room_Type, Price, Status) VALUES (?, ?, ?, ?)';
    db.run(sql, [idNum, payload.Room_Type.trim(), priceNum, payload.Status || 'Available']);
    logSql('INSERT', sql, [idNum, payload.Room_Type.trim(), priceNum, payload.Status], `Added Room ${idNum}`);
    saveDb(db);
    const created = queryOne<Room>(db, 'SELECT * FROM ROOM WHERE Room_ID = ?', [idNum])!;
    return { room: created };
  },

  async updateRoom(id: number, payload: Partial<{ Room_Type: string; Price: number; Status: string }>) {
    const db = await getDb();
    const existing = queryOne<{ Room_ID: number; Room_Type: string; Price: number; Status: string }>(
      db,
      'SELECT * FROM ROOM WHERE Room_ID = ?',
      [id]
    );
    if (!existing) throw new Error(`Room ${id} not found.`);
    const nextType = payload.Room_Type ?? existing.Room_Type;
    const nextPrice = payload.Price !== undefined ? Number(payload.Price) : existing.Price;
    const nextStatus = payload.Status ?? existing.Status;

    const sql = 'UPDATE ROOM SET Room_Type = ?, Price = ?, Status = ? WHERE Room_ID = ?';
    db.run(sql, [nextType, nextPrice, nextStatus, id]);
    logSql('UPDATE', sql, [nextType, nextPrice, nextStatus, id], `Updated Room ${id}`);
    saveDb(db);
    return { room: queryOne<Room>(db, 'SELECT * FROM ROOM WHERE Room_ID = ?', [id])! };
  },

  async getCustomers() {
    const db = await getDb();
    const sql = `
      SELECT
        c.Customer_ID,
        c.Customer_Name,
        c.Phone,
        c.Email,
        COUNT(r.Reservation_ID) AS Reservation_Count,
        COALESCE(SUM(r.Total_Amount), 0) AS Total_Spent
      FROM CUSTOMER c
      LEFT JOIN RESERVATION r ON c.Customer_ID = r.Customer_ID
      GROUP BY c.Customer_ID
      ORDER BY c.Customer_ID ASC
    `;
    const customers = queryAll<Customer>(db, sql);
    logSql('SELECT', sql, [], 'Listed customers with 1:M reservation aggregation');
    return { customers };
  },

  async createCustomer(payload: { Customer_Name: string; Phone: string; Email: string }) {
    const db = await getDb();
    if (!payload.Customer_Name.trim()) throw new Error('Customer_Name is required.');
    const sql = 'INSERT INTO CUSTOMER (Customer_Name, Phone, Email) VALUES (?, ?, ?)';
    db.run(sql, [payload.Customer_Name.trim(), payload.Phone.trim(), payload.Email.trim()]);
    const newId = Number(queryOne<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')?.id);
    logSql('INSERT', sql, [payload.Customer_Name.trim(), payload.Phone.trim(), payload.Email.trim()], `Created Customer ${newId}`);
    saveDb(db);
    return { customer: queryOne<Customer>(db, 'SELECT * FROM CUSTOMER WHERE Customer_ID = ?', [newId])! };
  },

  async getReservations(params?: { email?: string; reservationId?: string; customerId?: number }) {
    const db = await getDb();
    let sql = `
      SELECT
        r.Reservation_ID,
        r.Customer_ID,
        r.Room_ID,
        r.Check_In,
        r.Check_Out,
        r.Total_Amount,
        c.Customer_Name,
        c.Phone,
        c.Email,
        rm.Room_Type,
        rm.Price AS Room_Price,
        rm.Status AS Room_Status,
        COALESCE(SUM(CASE WHEN p.Payment_Status IN ('Paid', 'Partial') THEN p.Amount ELSE 0 END), 0) AS Amount_Paid,
        COUNT(p.Payment_ID) AS Payment_Count
      FROM RESERVATION r
      INNER JOIN CUSTOMER c ON r.Customer_ID = c.Customer_ID
      INNER JOIN ROOM rm ON r.Room_ID = rm.Room_ID
      LEFT JOIN PAYMENT p ON r.Reservation_ID = p.Reservation_ID
      WHERE 1=1
    `;
    const sqlParams: unknown[] = [];
    if (params?.email) {
      sql += ' AND LOWER(c.Email) = LOWER(?)';
      sqlParams.push(params.email.trim());
    }
    if (params?.reservationId) {
      sql += ' AND r.Reservation_ID = ?';
      sqlParams.push(Number(params.reservationId));
    }
    if (params?.customerId) {
      sql += ' AND r.Customer_ID = ?';
      sqlParams.push(Number(params.customerId));
    }
    sql += ' GROUP BY r.Reservation_ID ORDER BY r.Reservation_ID DESC';

    const rows = queryAll<Omit<Reservation, 'Nights' | 'Payment_Status' | 'Balance_Due' | 'Payments'>>(
      db,
      sql,
      sqlParams
    );
    logSql('SELECT', sql, sqlParams, 'Retrieved joined RESERVATION records');

    const paymentsByRes = new Map<number, Payment[]>();
    const allPayments = queryAll<Payment>(db, 'SELECT * FROM PAYMENT ORDER BY Payment_ID ASC');
    for (const p of allPayments) {
      if (!paymentsByRes.has(p.Reservation_ID)) paymentsByRes.set(p.Reservation_ID, []);
      paymentsByRes.get(p.Reservation_ID)!.push(p);
    }

    const reservations: Reservation[] = rows.map((row) => {
      const payments = paymentsByRes.get(row.Reservation_ID) || [];
      let overallPaymentStatus = 'Pending';
      if (row.Amount_Paid >= row.Total_Amount && row.Total_Amount > 0) {
        overallPaymentStatus = 'Paid';
      } else if (row.Amount_Paid > 0) {
        overallPaymentStatus = 'Partial';
      } else if (payments.some((p) => p.Payment_Status === 'Refunded')) {
        overallPaymentStatus = 'Refunded';
      }
      return {
        ...row,
        Nights: calcNights(row.Check_In, row.Check_Out),
        Payment_Status: overallPaymentStatus,
        Balance_Due: Math.max(0, Number((row.Total_Amount - row.Amount_Paid).toFixed(2))),
        Payments: payments,
      };
    });

    return { reservations };
  },

  async createReservation(payload: {
    Customer_ID?: number;
    Customer_Name: string;
    Phone: string;
    Email: string;
    Room_ID: number;
    Check_In: string;
    Check_Out: string;
    Payment_Status: 'Paid' | 'Partial' | 'Pending';
    Payment_Amount?: number;
  }): Promise<BookingConfirmation> {
    const db = await getDb();
    const trace: { step: string; sql: string; params: unknown[] }[] = [];
    const roomIdNum = Number(payload.Room_ID);
    const nights = calcNights(payload.Check_In, payload.Check_Out);

    if (!Number.isInteger(roomIdNum) || roomIdNum <= 0) throw new Error('Valid Room_ID is required.');
    if (!payload.Check_In || !payload.Check_Out || nights <= 0) {
      throw new Error('Check_Out date must be after Check_In date.');
    }
    if (!payload.Customer_ID && !payload.Customer_Name.trim()) {
      throw new Error('Customer_Name is required.');
    }

    const roomSql = 'SELECT * FROM ROOM WHERE Room_ID = ?';
    const room = queryOne<{ Room_ID: number; Room_Type: string; Price: number; Status: string }>(
      db,
      roomSql,
      [roomIdNum]
    );
    trace.push({ step: 'Check Room Record', sql: roomSql, params: [roomIdNum] });
    if (!room) throw new Error(`Room ${roomIdNum} does not exist.`);
    if (room.Status === 'Maintenance') {
      throw new Error(`Room ${roomIdNum} (${room.Room_Type}) is currently under Maintenance.`);
    }

    const overlapSql = `
      SELECT Reservation_ID, Check_In, Check_Out
      FROM RESERVATION
      WHERE Room_ID = ? AND Check_In < ? AND Check_Out > ?
    `;
    const conflicts = queryAll<{ Reservation_ID: number; Check_In: string; Check_Out: string }>(
      db,
      overlapSql,
      [roomIdNum, payload.Check_Out, payload.Check_In]
    );
    logSql('SELECT', overlapSql, [roomIdNum, payload.Check_Out, payload.Check_In], `Overlap check for Room ${roomIdNum}`);
    trace.push({
      step: 'Overlap Availability Check',
      sql: overlapSql,
      params: [roomIdNum, payload.Check_Out, payload.Check_In],
    });

    if (conflicts.length > 0) {
      const alternatives = queryAll(
        db,
        `SELECT * FROM ROOM
         WHERE Status != 'Maintenance'
           AND Room_ID NOT IN (
             SELECT Room_ID FROM RESERVATION WHERE Check_In < ? AND Check_Out > ?
           )
         ORDER BY CASE WHEN Room_Type = ? THEN 0 ELSE 1 END, Room_ID ASC`,
        [payload.Check_Out, payload.Check_In, room.Room_Type]
      );
      const err = new Error(
        `Room ${roomIdNum} is already reserved between ${conflicts[0].Check_In} and ${conflicts[0].Check_Out}. Please select another date range or room.`
      ) as Error & { status?: number; details?: unknown };
      err.status = 409;
      err.details = { conflicts, alternatives };
      throw err;
    }

    const totalAmount = Number((nights * Number(room.Price)).toFixed(2));
    const normalizedPayStatus = ['Paid', 'Partial', 'Pending'].includes(payload.Payment_Status)
      ? payload.Payment_Status
      : 'Paid';
    let recordedPayAmount = totalAmount;
    if (normalizedPayStatus === 'Partial') {
      recordedPayAmount =
        payload.Payment_Amount !== undefined && payload.Payment_Amount > 0
          ? Math.min(totalAmount, payload.Payment_Amount)
          : Number((totalAmount * 0.5).toFixed(2));
    }

    db.run('BEGIN TRANSACTION;');
    try {
      let resolvedCustomerId = payload.Customer_ID ? Number(payload.Customer_ID) : null;
      if (!resolvedCustomerId && payload.Email.trim()) {
        const findCustSql = 'SELECT * FROM CUSTOMER WHERE LOWER(Email) = LOWER(?) LIMIT 1';
        const existingCust = queryOne<{ Customer_ID: number }>(db, findCustSql, [payload.Email.trim()]);
        if (existingCust) {
          resolvedCustomerId = existingCust.Customer_ID;
          trace.push({
            step: 'Reuse Existing Customer (Deduplication)',
            sql: findCustSql,
            params: [payload.Email.trim()],
          });
        }
      }

      if (!resolvedCustomerId) {
        const insertCustSql = 'INSERT INTO CUSTOMER (Customer_Name, Phone, Email) VALUES (?, ?, ?)';
        const custParams = [payload.Customer_Name.trim(), payload.Phone.trim(), payload.Email.trim()];
        db.run(insertCustSql, custParams);
        resolvedCustomerId = Number(queryOne<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')?.id);
        logSql('INSERT', insertCustSql, custParams, `Inserted Customer_ID = ${resolvedCustomerId}`);
        trace.push({ step: 'Insert Customer', sql: insertCustSql, params: custParams });
      }

      const insertResSql =
        'INSERT INTO RESERVATION (Customer_ID, Room_ID, Check_In, Check_Out, Total_Amount) VALUES (?, ?, ?, ?, ?)';
      const resParams = [resolvedCustomerId, roomIdNum, payload.Check_In, payload.Check_Out, totalAmount];
      db.run(insertResSql, resParams);
      const reservationId = Number(queryOne<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')?.id);
      logSql('INSERT', insertResSql, resParams, `Created Reservation_ID = ${reservationId}`);
      trace.push({ step: 'Insert Reservation', sql: insertResSql, params: resParams });

      syncRoomStatus(db, roomIdNum);

      const paymentDate = todayISO();
      const insertPaySql =
        'INSERT INTO PAYMENT (Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES (?, ?, ?, ?)';
      const payParams = [reservationId, paymentDate, recordedPayAmount, normalizedPayStatus];
      db.run(insertPaySql, payParams);
      const paymentId = Number(queryOne<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')?.id);
      logSql('INSERT', insertPaySql, payParams, `Recorded Payment_ID = ${paymentId}`);
      trace.push({ step: 'Insert Payment', sql: insertPaySql, params: payParams });

      db.run('COMMIT;');
      saveDb(db);

      const customer = queryOne<Customer>(db, 'SELECT * FROM CUSTOMER WHERE Customer_ID = ?', [
        resolvedCustomerId,
      ])!;
      const reservation = queryOne<{
        Reservation_ID: number;
        Customer_ID: number;
        Room_ID: number;
        Check_In: string;
        Check_Out: string;
        Total_Amount: number;
      }>(db, 'SELECT * FROM RESERVATION WHERE Reservation_ID = ?', [reservationId])!;
      const payment = queryOne<Payment>(db, 'SELECT * FROM PAYMENT WHERE Payment_ID = ?', [paymentId])!;
      const freshRoom = queryOne<{ Room_ID: number; Room_Type: string; Price: number; Status: string }>(
        db,
        'SELECT * FROM ROOM WHERE Room_ID = ?',
        [roomIdNum]
      )!;

      return {
        confirmation: { reservation, customer, room: freshRoom, payment, nights },
        sqlTrace: trace,
      };
    } catch (err) {
      db.run('ROLLBACK;');
      throw err;
    }
  },

  async cancelReservation(id: number) {
    const db = await getDb();
    const existing = queryOne<{ Reservation_ID: number; Room_ID: number }>(
      db,
      'SELECT * FROM RESERVATION WHERE Reservation_ID = ?',
      [id]
    );
    if (!existing) throw new Error(`Reservation ${id} not found.`);

    db.run('BEGIN TRANSACTION;');
    try {
      const delPaySql = 'DELETE FROM PAYMENT WHERE Reservation_ID = ?';
      db.run(delPaySql, [id]);
      logSql('DELETE', delPaySql, [id], `Removed linked payments for Reservation ${id}`);

      const delResSql = 'DELETE FROM RESERVATION WHERE Reservation_ID = ?';
      db.run(delResSql, [id]);
      logSql('DELETE', delResSql, [id], `Cancelled Reservation ${id}`);

      syncRoomStatus(db, existing.Room_ID);
      db.run('COMMIT;');
      saveDb(db);
      return { deleted: true, reservationId: id };
    } catch (err) {
      db.run('ROLLBACK;');
      throw err;
    }
  },

  async getPayments() {
    const db = await getDb();
    const sql = `
      SELECT
        p.Payment_ID,
        p.Reservation_ID,
        p.Payment_Date,
        p.Amount,
        p.Payment_Status,
        r.Room_ID,
        r.Check_In,
        r.Check_Out,
        r.Total_Amount AS Reservation_Total,
        c.Customer_ID,
        c.Customer_Name
      FROM PAYMENT p
      INNER JOIN RESERVATION r ON p.Reservation_ID = r.Reservation_ID
      INNER JOIN CUSTOMER c ON r.Customer_ID = c.Customer_ID
      ORDER BY p.Payment_ID DESC
    `;
    const payments = queryAll<Payment>(db, sql);
    logSql('SELECT', sql, [], 'Retrieved joined PAYMENT records');
    return { payments };
  },

  async createPayment(payload: {
    Reservation_ID: number;
    Amount: number;
    Payment_Status: string;
    Payment_Date?: string;
  }) {
    const db = await getDb();
    const resId = Number(payload.Reservation_ID);
    const amountNum = Number(payload.Amount);
    const reservation = queryOne(db, 'SELECT * FROM RESERVATION WHERE Reservation_ID = ?', [resId]);
    if (!reservation) throw new Error(`Reservation ${resId} not found.`);
    if (Number.isNaN(amountNum) || amountNum <= 0) throw new Error('Amount must be greater than 0.');

    const dateStr = payload.Payment_Date || todayISO();
    const sql =
      'INSERT INTO PAYMENT (Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES (?, ?, ?, ?)';
    db.run(sql, [resId, dateStr, amountNum, payload.Payment_Status]);
    const paymentId = Number(queryOne<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')?.id);
    logSql(
      'INSERT',
      sql,
      [resId, dateStr, amountNum, payload.Payment_Status],
      `Added Payment ${paymentId} to Reservation ${resId}`
    );
    saveDb(db);
    return { payment: queryOne<Payment>(db, 'SELECT * FROM PAYMENT WHERE Payment_ID = ?', [paymentId])! };
  },

  async updatePayment(id: number, payload: { Payment_Status: string }) {
    const db = await getDb();
    const existing = queryOne<Payment>(db, 'SELECT * FROM PAYMENT WHERE Payment_ID = ?', [id]);
    if (!existing) throw new Error('Payment not found.');
    const sql = 'UPDATE PAYMENT SET Payment_Status = ? WHERE Payment_ID = ?';
    db.run(sql, [payload.Payment_Status, id]);
    logSql('UPDATE', sql, [payload.Payment_Status, id], `Updated Payment ${id} status to ${payload.Payment_Status}`);
    saveDb(db);
    return { payment: queryOne<Payment>(db, 'SELECT * FROM PAYMENT WHERE Payment_ID = ?', [id])! };
  },

  async getOverview(): Promise<OverviewData> {
    const db = await getDb();
    const roomStats = queryOne<{
      totalRooms: number;
      availableRooms: number;
      bookedRooms: number;
      maintenanceRooms: number;
    }>(
      db,
      `SELECT
         COUNT(*) AS totalRooms,
         SUM(CASE WHEN Status = 'Available' THEN 1 ELSE 0 END) AS availableRooms,
         SUM(CASE WHEN Status = 'Booked' THEN 1 ELSE 0 END) AS bookedRooms,
         SUM(CASE WHEN Status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenanceRooms
       FROM ROOM`
    )!;
    const customerCount = Number(
      queryOne<{ count: number }>(db, 'SELECT COUNT(*) AS count FROM CUSTOMER')?.count || 0
    );
    const reservationCount = Number(
      queryOne<{ count: number }>(db, 'SELECT COUNT(*) AS count FROM RESERVATION')?.count || 0
    );
    const paymentStats = queryOne<{ collectedRevenue: number; pendingAmount: number }>(
      db,
      `SELECT
         COALESCE(SUM(CASE WHEN Payment_Status IN ('Paid', 'Partial') THEN Amount ELSE 0 END), 0) AS collectedRevenue,
         COALESCE(SUM(CASE WHEN Payment_Status = 'Pending' THEN Amount ELSE 0 END), 0) AS pendingAmount
       FROM PAYMENT`
    )!;
    const revenueByType = queryAll<{ Room_Type: string; Bookings: number; Total_Revenue: number }>(
      db,
      `SELECT
         rm.Room_Type,
         COUNT(r.Reservation_ID) AS Bookings,
         COALESCE(SUM(r.Total_Amount), 0) AS Total_Revenue
       FROM ROOM rm
       LEFT JOIN RESERVATION r ON rm.Room_ID = r.Room_ID
       GROUP BY rm.Room_Type
       ORDER BY Total_Revenue DESC`
    );

    return {
      kpis: {
        totalRooms: Number(roomStats.totalRooms || 0),
        availableRooms: Number(roomStats.availableRooms || 0),
        bookedRooms: Number(roomStats.bookedRooms || 0),
        maintenanceRooms: Number(roomStats.maintenanceRooms || 0),
        customerCount,
        reservationCount,
        collectedRevenue: Number(paymentStats.collectedRevenue || 0),
        pendingAmount: Number(paymentStats.pendingAmount || 0),
      },
      revenueByType,
    };
  },

  async getSchema(): Promise<{ schema: SchemaTable[] }> {
    const db = await getDb();
    const tableNames = ['CUSTOMER', 'ROOM', 'RESERVATION', 'PAYMENT'];
    const schema = tableNames.map((name) => {
      const columns = queryAll<SchemaColumn>(db, `PRAGMA table_info(${name})`);
      const foreignKeys = queryAll<SchemaForeignKey>(db, `PRAGMA foreign_key_list(${name})`);
      const rowCount = Number(
        queryOne<{ cnt: number }>(db, `SELECT COUNT(*) AS cnt FROM ${name}`)?.cnt || 0
      );
      return { name, columns, foreignKeys, rowCount };
    });
    return { schema };
  },

  async getAuditLog() {
    await getDb();
    return { logs: [...sqlAuditLog] };
  },

  async runSqlQuery(sqlText: string) {
    const db = await getDb();
    const cleaned = sqlText.trim().replace(/;+\s*$/, '');
    if (!cleaned) throw new Error('Please enter a SQL query.');
    if (cleaned.includes(';')) throw new Error('Please execute one SQL statement at a time in the console.');
    const firstWord = cleaned.split(/\s+/)[0]?.toUpperCase();
    if (!['SELECT', 'WITH', 'PRAGMA', 'EXPLAIN'].includes(firstWord)) {
      throw new Error(
        'The interactive SQL Console is restricted to read-only queries (SELECT, WITH, PRAGMA, EXPLAIN).'
      );
    }

    const start = performance.now();
    const rows = queryAll<Record<string, unknown>>(db, cleaned);
    const elapsedMs = Number((performance.now() - start).toFixed(2));
    let columns: string[] = [];
    if (rows.length > 0) {
      columns = Object.keys(rows[0]);
    } else {
      const execRes = db.exec(cleaned);
      columns = execRes[0]?.columns || [];
    }
    logSql('QUERY_CONSOLE', cleaned, [], `Returned ${rows.length} rows in ${elapsedMs}ms`);
    return { columns, rows, rowCount: rows.length, elapsedMs };
  },

  async resetDatabase() {
    const db = await getDb();
    createSchemaAndSeed(db, true);
    return { reset: true };
  },
};
