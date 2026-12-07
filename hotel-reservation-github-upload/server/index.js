import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, logSql, getSqlAuditLog, seedIfEmpty } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

// Rich display metadata keyed by Room_Type (keeps the SQLite ROOM table strictly faithful to the 4-column schema)
const ROOM_METADATA = {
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

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function calcNights(checkIn, checkOut) {
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

// Recompute a room's live Status ('Booked' if a reservation covers today, otherwise 'Available', unless 'Maintenance')
function syncRoomStatus(roomId) {
  const room = db.prepare('SELECT Room_ID, Status FROM ROOM WHERE Room_ID = ?').get(roomId);
  if (!room || room.Status === 'Maintenance') return;
  const today = todayISO();
  const active = db
    .prepare(
      `SELECT Reservation_ID FROM RESERVATION
       WHERE Room_ID = ? AND Check_In <= ? AND Check_Out > ?
       LIMIT 1`
    )
    .get(roomId, today, today);
  const nextStatus = active ? 'Booked' : 'Available';
  if (room.Status !== nextStatus) {
    const sql = 'UPDATE ROOM SET Status = ? WHERE Room_ID = ?';
    db.prepare(sql).run(nextStatus, roomId);
    logSql('UPDATE', sql, [nextStatus, roomId], `Synced Room ${roomId} status to ${nextStatus}`);
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  const rooms = db.prepare('SELECT COUNT(*) AS count FROM ROOM').get().count;
  const customers = db.prepare('SELECT COUNT(*) AS count FROM CUSTOMER').get().count;
  const reservations = db.prepare('SELECT COUNT(*) AS count FROM RESERVATION').get().count;
  const payments = db.prepare('SELECT COUNT(*) AS count FROM PAYMENT').get().count;
  res.json({
    ok: true,
    database: 'SQLite (node:sqlite)',
    foreignKeys: true,
    counts: { rooms, customers, reservations, payments },
  });
});

// GET /api/rooms — optionally checks date-range availability against RESERVATION
app.get('/api/rooms', (req, res) => {
  const { checkIn, checkOut, roomType, status } = req.query;
  let sql = 'SELECT Room_ID, Room_Type, Price, Status FROM ROOM WHERE 1=1';
  const params = [];

  if (roomType && roomType !== 'All') {
    sql += ' AND Room_Type = ?';
    params.push(String(roomType));
  }
  if (status && status !== 'All') {
    sql += ' AND Status = ?';
    params.push(String(status));
  }
  sql += ' ORDER BY Room_ID ASC';

  const rooms = db.prepare(sql).all(...params);
  logSql('SELECT', sql, params, 'Fetched rooms from ROOM table');

  const hasDateFilter = Boolean(checkIn && checkOut && calcNights(String(checkIn), String(checkOut)) > 0);
  let overlappingRoomMap = new Map();

  if (hasDateFilter) {
    const overlapSql = `
      SELECT Room_ID, Reservation_ID, Check_In, Check_Out
      FROM RESERVATION
      WHERE Check_In < ? AND Check_Out > ?
    `;
    const overlaps = db.prepare(overlapSql).all(String(checkOut), String(checkIn));
    logSql(
      'SELECT',
      overlapSql,
      [String(checkOut), String(checkIn)],
      `Checked date-range overlap for ${checkIn} to ${checkOut}`
    );
    for (const row of overlaps) {
      if (!overlappingRoomMap.has(row.Room_ID)) {
        overlappingRoomMap.set(row.Room_ID, []);
      }
      overlappingRoomMap.get(row.Room_ID).push(row);
    }
  }

  // Also fetch upcoming reservations per room for admin/calendar clarity
  const upcomingSql = `
    SELECT Room_ID, Reservation_ID, Check_In, Check_Out
    FROM RESERVATION
    WHERE Check_Out >= ?
    ORDER BY Check_In ASC
  `;
  const upcomingRows = db.prepare(upcomingSql).all(todayISO());
  const upcomingByRoom = new Map();
  for (const r of upcomingRows) {
    if (!upcomingByRoom.has(r.Room_ID)) upcomingByRoom.set(r.Room_ID, []);
    upcomingByRoom.get(r.Room_ID).push(r);
  }

  const enriched = rooms.map((room) => {
    const conflicts = overlappingRoomMap.get(room.Room_ID) || [];
    const isMaintenance = room.Status === 'Maintenance';
    const availableForDates = hasDateFilter
      ? !isMaintenance && conflicts.length === 0
      : room.Status === 'Available';
    const meta = ROOM_METADATA[room.Room_Type] || ROOM_METADATA.Double;
    return {
      ...room,
      meta,
      availableForDates,
      conflicts,
      upcomingReservations: upcomingByRoom.get(room.Room_ID) || [],
    };
  });

  res.json({ rooms: enriched, dateRangeApplied: hasDateFilter });
});

// POST /api/rooms — create a room
app.post('/api/rooms', (req, res) => {
  const { Room_ID, Room_Type, Price, Status = 'Available' } = req.body || {};
  const idNum = Number(Room_ID);
  const priceNum = Number(Price);

  if (!Number.isInteger(idNum) || idNum <= 0) {
    return res.status(400).json({ error: 'Room_ID must be a positive integer.' });
  }
  if (!Room_Type || typeof Room_Type !== 'string') {
    return res.status(400).json({ error: 'Room_Type is required.' });
  }
  if (Number.isNaN(priceNum) || priceNum <= 0) {
    return res.status(400).json({ error: 'Price must be a positive number.' });
  }

  try {
    const sql = 'INSERT INTO ROOM (Room_ID, Room_Type, Price, Status) VALUES (?, ?, ?, ?)';
    db.prepare(sql).run(idNum, Room_Type.trim(), priceNum, String(Status));
    logSql('INSERT', sql, [idNum, Room_Type.trim(), priceNum, String(Status)], `Added Room ${idNum}`);
    const created = db.prepare('SELECT * FROM ROOM WHERE Room_ID = ?').get(idNum);
    res.status(201).json({ room: created });
  } catch (err) {
    res.status(409).json({ error: `Could not create room: ${err.message}` });
  }
});

// PATCH /api/rooms/:id — update room details or status
app.patch('/api/rooms/:id', (req, res) => {
  const roomId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM ROOM WHERE Room_ID = ?').get(roomId);
  if (!existing) {
    return res.status(404).json({ error: `Room ${roomId} not found.` });
  }

  const nextType = req.body.Room_Type !== undefined ? String(req.body.Room_Type) : existing.Room_Type;
  const nextPrice = req.body.Price !== undefined ? Number(req.body.Price) : existing.Price;
  const nextStatus = req.body.Status !== undefined ? String(req.body.Status) : existing.Status;

  if (Number.isNaN(nextPrice) || nextPrice <= 0) {
    return res.status(400).json({ error: 'Price must be greater than 0.' });
  }

  const sql = 'UPDATE ROOM SET Room_Type = ?, Price = ?, Status = ? WHERE Room_ID = ?';
  db.prepare(sql).run(nextType, nextPrice, nextStatus, roomId);
  logSql('UPDATE', sql, [nextType, nextPrice, nextStatus, roomId], `Updated Room ${roomId}`);

  const updated = db.prepare('SELECT * FROM ROOM WHERE Room_ID = ?').get(roomId);
  res.json({ room: updated });
});

// GET /api/customers — list customers with reservation count & lifetime spend
app.get('/api/customers', (_req, res) => {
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
  const customers = db.prepare(sql).all();
  logSql('SELECT', sql, [], 'Listed customers with 1:M reservation aggregation');
  res.json({ customers });
});

// POST /api/customers — add customer
app.post('/api/customers', (req, res) => {
  const { Customer_Name, Phone = '', Email = '' } = req.body || {};
  if (!Customer_Name || !String(Customer_Name).trim()) {
    return res.status(400).json({ error: 'Customer_Name is required.' });
  }
  const sql = 'INSERT INTO CUSTOMER (Customer_Name, Phone, Email) VALUES (?, ?, ?)';
  const info = db
    .prepare(sql)
    .run(String(Customer_Name).trim(), String(Phone).trim(), String(Email).trim());
  const newId = Number(info.lastInsertRowid);
  logSql('INSERT', sql, [String(Customer_Name).trim(), String(Phone).trim(), String(Email).trim()], `Created Customer ${newId}`);
  const customer = db.prepare('SELECT * FROM CUSTOMER WHERE Customer_ID = ?').get(newId);
  res.status(201).json({ customer });
});

// PATCH /api/customers/:id
app.patch('/api/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM CUSTOMER WHERE Customer_ID = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Customer not found.' });

  const name = req.body.Customer_Name !== undefined ? String(req.body.Customer_Name).trim() : existing.Customer_Name;
  const phone = req.body.Phone !== undefined ? String(req.body.Phone).trim() : existing.Phone;
  const email = req.body.Email !== undefined ? String(req.body.Email).trim() : existing.Email;

  if (!name) return res.status(400).json({ error: 'Customer_Name cannot be empty.' });

  const sql = 'UPDATE CUSTOMER SET Customer_Name = ?, Phone = ?, Email = ? WHERE Customer_ID = ?';
  db.prepare(sql).run(name, phone, email, id);
  logSql('UPDATE', sql, [name, phone, email, id], `Updated Customer ${id}`);
  res.json({ customer: db.prepare('SELECT * FROM CUSTOMER WHERE Customer_ID = ?').get(id) });
});

// GET /api/reservations — joined with CUSTOMER, ROOM, and PAYMENT summary
app.get('/api/reservations', (req, res) => {
  const { email, reservationId, customerId } = req.query;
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
  const params = [];
  if (email) {
    sql += ' AND LOWER(c.Email) = LOWER(?)';
    params.push(String(email).trim());
  }
  if (reservationId) {
    sql += ' AND r.Reservation_ID = ?';
    params.push(Number(reservationId));
  }
  if (customerId) {
    sql += ' AND r.Customer_ID = ?';
    params.push(Number(customerId));
  }
  sql += ' GROUP BY r.Reservation_ID ORDER BY r.Reservation_ID DESC';

  const reservations = db.prepare(sql).all(...params);
  logSql('SELECT', sql, params, 'Retrieved joined RESERVATION records');

  // Attach individual payments per reservation so UI can show 1:M payment details
  const paymentsByRes = new Map();
  const allPayments = db.prepare('SELECT * FROM PAYMENT ORDER BY Payment_ID ASC').all();
  for (const p of allPayments) {
    if (!paymentsByRes.has(p.Reservation_ID)) paymentsByRes.set(p.Reservation_ID, []);
    paymentsByRes.get(p.Reservation_ID).push(p);
  }

  const enriched = reservations.map((row) => {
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

  res.json({ reservations: enriched });
});

// POST /api/reservations — Implements the 7-Step Booking Algorithm & Overlap Prevention
app.post('/api/reservations', (req, res) => {
  const {
    Customer_ID,
    Customer_Name,
    Phone,
    Email,
    Room_ID,
    Check_In,
    Check_Out,
    Payment_Status = 'Paid',
    Payment_Amount,
  } = req.body || {};

  const trace = [];
  const roomIdNum = Number(Room_ID);
  const nights = calcNights(String(Check_In || ''), String(Check_Out || ''));

  if (!Number.isInteger(roomIdNum) || roomIdNum <= 0) {
    return res.status(400).json({ error: 'Valid Room_ID is required.' });
  }
  if (!Check_In || !Check_Out || nights <= 0) {
    return res.status(400).json({ error: 'Check_Out date must be after Check_In date.' });
  }
  if (!Customer_ID && (!Customer_Name || !String(Customer_Name).trim())) {
    return res.status(400).json({ error: 'Customer_Name is required.' });
  }

  // Step 3: Verify room exists and is not under Maintenance
  const roomSql = 'SELECT * FROM ROOM WHERE Room_ID = ?';
  const room = db.prepare(roomSql).get(roomIdNum);
  trace.push({ step: 'Check Room Record', sql: roomSql, params: [roomIdNum] });
  if (!room) {
    return res.status(404).json({ error: `Room ${roomIdNum} does not exist.` });
  }
  if (room.Status === 'Maintenance') {
    return res.status(409).json({
      error: `Room ${roomIdNum} (${room.Room_Type}) is currently under Maintenance.`,
    });
  }

  // Step 3 & 4: Check date-range overlap in RESERVATION table (prevents double-booking!)
  const overlapSql = `
    SELECT Reservation_ID, Check_In, Check_Out
    FROM RESERVATION
    WHERE Room_ID = ? AND Check_In < ? AND Check_Out > ?
  `;
  const conflicts = db.prepare(overlapSql).all(roomIdNum, String(Check_Out), String(Check_In));
  logSql('SELECT', overlapSql, [roomIdNum, String(Check_Out), String(Check_In)], `Overlap check for Room ${roomIdNum}`);
  trace.push({ step: 'Overlap Availability Check', sql: overlapSql, params: [roomIdNum, String(Check_Out), String(Check_In)] });

  if (conflicts.length > 0) {
    // Suggest alternative available rooms of the same or any type
    const altRooms = db
      .prepare(
        `SELECT * FROM ROOM
         WHERE Status != 'Maintenance'
           AND Room_ID NOT IN (
             SELECT Room_ID FROM RESERVATION WHERE Check_In < ? AND Check_Out > ?
           )
         ORDER BY CASE WHEN Room_Type = ? THEN 0 ELSE 1 END, Room_ID ASC`
      )
      .all(String(Check_Out), String(Check_In), room.Room_Type);

    return res.status(409).json({
      error: `Room ${roomIdNum} is already reserved between ${conflicts[0].Check_In} and ${conflicts[0].Check_Out}. Please select another date range or room.`,
      conflicts,
      alternatives: altRooms,
    });
  }

  // Step 5: Calculate Total_Amount = nights * Price
  const totalAmount = Number((nights * Number(room.Price)).toFixed(2));
  const allowedStatuses = ['Paid', 'Partial', 'Pending'];
  const normalizedPayStatus = allowedStatuses.includes(Payment_Status) ? Payment_Status : 'Paid';
  let recordedPayAmount = totalAmount;
  if (normalizedPayStatus === 'Partial') {
    recordedPayAmount =
      Payment_Amount !== undefined && Number(Payment_Amount) > 0
        ? Math.min(totalAmount, Number(Payment_Amount))
        : Number((totalAmount * 0.5).toFixed(2));
  } else if (normalizedPayStatus === 'Pending') {
    recordedPayAmount = totalAmount;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    // Step 1: Resolve or create CUSTOMER (reduces duplicate customer records!)
    let resolvedCustomerId = Customer_ID ? Number(Customer_ID) : null;

    if (!resolvedCustomerId && Email && String(Email).trim()) {
      const findCustSql = 'SELECT * FROM CUSTOMER WHERE LOWER(Email) = LOWER(?) LIMIT 1';
      const existingCustomer = db.prepare(findCustSql).get(String(Email).trim());
      if (existingCustomer) {
        resolvedCustomerId = existingCustomer.Customer_ID;
        trace.push({ step: 'Reuse Existing Customer (Deduplication)', sql: findCustSql, params: [String(Email).trim()] });
      }
    }

    if (!resolvedCustomerId) {
      const insertCustSql = 'INSERT INTO CUSTOMER (Customer_Name, Phone, Email) VALUES (?, ?, ?)';
      const custParams = [
        String(Customer_Name).trim(),
        String(Phone || '').trim(),
        String(Email || '').trim(),
      ];
      const custInfo = db.prepare(insertCustSql).run(...custParams);
      resolvedCustomerId = Number(custInfo.lastInsertRowid);
      logSql('INSERT', insertCustSql, custParams, `Inserted Customer_ID = ${resolvedCustomerId}`);
      trace.push({ step: 'Insert Customer', sql: insertCustSql, params: custParams });
    }

    // Step 5: Save RESERVATION
    const insertResSql =
      'INSERT INTO RESERVATION (Customer_ID, Room_ID, Check_In, Check_Out, Total_Amount) VALUES (?, ?, ?, ?, ?)';
    const resParams = [resolvedCustomerId, roomIdNum, String(Check_In), String(Check_Out), totalAmount];
    const resInfo = db.prepare(insertResSql).run(...resParams);
    const reservationId = Number(resInfo.lastInsertRowid);
    logSql('INSERT', insertResSql, resParams, `Created Reservation_ID = ${reservationId}`);
    trace.push({ step: 'Insert Reservation', sql: insertResSql, params: resParams });

    // Sync ROOM.Status if reservation covers today
    syncRoomStatus(roomIdNum);

    // Step 6: Record PAYMENT linked to Reservation_ID
    const paymentDate = todayISO();
    const insertPaySql =
      'INSERT INTO PAYMENT (Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES (?, ?, ?, ?)';
    const payParams = [reservationId, paymentDate, recordedPayAmount, normalizedPayStatus];
    const payInfo = db.prepare(insertPaySql).run(...payParams);
    const paymentId = Number(payInfo.lastInsertRowid);
    logSql('INSERT', insertPaySql, payParams, `Recorded Payment_ID = ${paymentId}`);
    trace.push({ step: 'Insert Payment', sql: insertPaySql, params: payParams });

    db.exec('COMMIT;');

    const customer = db.prepare('SELECT * FROM CUSTOMER WHERE Customer_ID = ?').get(resolvedCustomerId);
    const reservation = db.prepare('SELECT * FROM RESERVATION WHERE Reservation_ID = ?').get(reservationId);
    const payment = db.prepare('SELECT * FROM PAYMENT WHERE Payment_ID = ?').get(paymentId);

    // Step 7: Return confirmation payload
    res.status(201).json({
      confirmation: {
        reservation,
        customer,
        room: db.prepare('SELECT * FROM ROOM WHERE Room_ID = ?').get(roomIdNum),
        payment,
        nights,
      },
      sqlTrace: trace,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: `Booking transaction failed: ${err.message}` });
  }
});

// DELETE /api/reservations/:id — cancel reservation and linked payments
app.delete('/api/reservations/:id', (req, res) => {
  const reservationId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM RESERVATION WHERE Reservation_ID = ?').get(reservationId);
  if (!existing) {
    return res.status(404).json({ error: `Reservation ${reservationId} not found.` });
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    const delPaySql = 'DELETE FROM PAYMENT WHERE Reservation_ID = ?';
    db.prepare(delPaySql).run(reservationId);
    logSql('DELETE', delPaySql, [reservationId], `Removed linked payments for Reservation ${reservationId}`);

    const delResSql = 'DELETE FROM RESERVATION WHERE Reservation_ID = ?';
    db.prepare(delResSql).run(reservationId);
    logSql('DELETE', delResSql, [reservationId], `Cancelled Reservation ${reservationId}`);

    syncRoomStatus(existing.Room_ID);
    db.exec('COMMIT;');

    res.json({ deleted: true, reservationId });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: `Could not cancel reservation: ${err.message}` });
  }
});

// GET /api/payments
app.get('/api/payments', (_req, res) => {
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
  const payments = db.prepare(sql).all();
  logSql('SELECT', sql, [], 'Retrieved joined PAYMENT records');
  res.json({ payments });
});

// POST /api/payments — record an additional payment against a reservation (1:M)
app.post('/api/payments', (req, res) => {
  const { Reservation_ID, Amount, Payment_Status = 'Paid', Payment_Date } = req.body || {};
  const resId = Number(Reservation_ID);
  const amountNum = Number(Amount);

  const reservation = db.prepare('SELECT * FROM RESERVATION WHERE Reservation_ID = ?').get(resId);
  if (!reservation) {
    return res.status(404).json({ error: `Reservation ${resId} not found.` });
  }
  if (Number.isNaN(amountNum) || amountNum <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0.' });
  }

  const dateStr = Payment_Date ? String(Payment_Date) : todayISO();
  const sql = 'INSERT INTO PAYMENT (Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES (?, ?, ?, ?)';
  const info = db.prepare(sql).run(resId, dateStr, amountNum, String(Payment_Status));
  const paymentId = Number(info.lastInsertRowid);
  logSql('INSERT', sql, [resId, dateStr, amountNum, String(Payment_Status)], `Added Payment ${paymentId} to Reservation ${resId}`);

  const payment = db.prepare('SELECT * FROM PAYMENT WHERE Payment_ID = ?').get(paymentId);
  res.status(201).json({ payment });
});

// PATCH /api/payments/:id
app.patch('/api/payments/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM PAYMENT WHERE Payment_ID = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Payment not found.' });

  const nextStatus = req.body.Payment_Status ? String(req.body.Payment_Status) : existing.Payment_Status;
  const sql = 'UPDATE PAYMENT SET Payment_Status = ? WHERE Payment_ID = ?';
  db.prepare(sql).run(nextStatus, id);
  logSql('UPDATE', sql, [nextStatus, id], `Updated Payment ${id} status to ${nextStatus}`);
  res.json({ payment: db.prepare('SELECT * FROM PAYMENT WHERE Payment_ID = ?').get(id) });
});

// GET /api/admin/overview — dashboard KPIs & analytics
app.get('/api/admin/overview', (_req, res) => {
  const roomStats = db
    .prepare(
      `SELECT
         COUNT(*) AS totalRooms,
         SUM(CASE WHEN Status = 'Available' THEN 1 ELSE 0 END) AS availableRooms,
         SUM(CASE WHEN Status = 'Booked' THEN 1 ELSE 0 END) AS bookedRooms,
         SUM(CASE WHEN Status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenanceRooms
       FROM ROOM`
    )
    .get();

  const customerCount = db.prepare('SELECT COUNT(*) AS count FROM CUSTOMER').get().count;
  const reservationCount = db.prepare('SELECT COUNT(*) AS count FROM RESERVATION').get().count;

  const paymentStats = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN Payment_Status IN ('Paid', 'Partial') THEN Amount ELSE 0 END), 0) AS collectedRevenue,
         COALESCE(SUM(CASE WHEN Payment_Status = 'Pending' THEN Amount ELSE 0 END), 0) AS pendingAmount
       FROM PAYMENT`
    )
    .get();

  const revenueByType = db
    .prepare(
      `SELECT
         rm.Room_Type,
         COUNT(r.Reservation_ID) AS Bookings,
         COALESCE(SUM(r.Total_Amount), 0) AS Total_Revenue
       FROM ROOM rm
       LEFT JOIN RESERVATION r ON rm.Room_ID = r.Room_ID
       GROUP BY rm.Room_Type
       ORDER BY Total_Revenue DESC`
    )
    .all();

  res.json({
    kpis: {
      ...roomStats,
      customerCount,
      reservationCount,
      collectedRevenue: Number(paymentStats.collectedRevenue || 0),
      pendingAmount: Number(paymentStats.pendingAmount || 0),
    },
    revenueByType,
  });
});

// GET /api/sql/schema — inspect live SQLite schema & foreign keys
app.get('/api/sql/schema', (_req, res) => {
  const tableNames = ['CUSTOMER', 'ROOM', 'RESERVATION', 'PAYMENT'];
  const schema = tableNames.map((name) => {
    const columns = db.prepare(`PRAGMA table_info(${name})`).all();
    const foreignKeys = db.prepare(`PRAGMA foreign_key_list(${name})`).all();
    const count = db.prepare(`SELECT COUNT(*) AS cnt FROM ${name}`).get().cnt;
    return { name, columns, foreignKeys, rowCount: count };
  });
  res.json({ schema });
});

// GET /api/sql/audit — live SQL audit trail
app.get('/api/sql/audit', (_req, res) => {
  res.json({ logs: getSqlAuditLog() });
});

// POST /api/sql/query — safe read-only SQL query runner for the DBMS Explorer
app.post('/api/sql/query', (req, res) => {
  const rawSql = String(req.body?.sql || '').trim();
  if (!rawSql) {
    return res.status(400).json({ error: 'Please enter a SQL query.' });
  }

  // Strip trailing semicolon and verify single read-only statement
  const cleaned = rawSql.replace(/;+\s*$/, '');
  if (cleaned.includes(';')) {
    return res.status(400).json({
      error: 'Please execute one SQL statement at a time in the console.',
    });
  }

  const firstWord = cleaned.split(/\s+/)[0]?.toUpperCase();
  const allowedReadStarters = ['SELECT', 'WITH', 'PRAGMA', 'EXPLAIN'];
  if (!allowedReadStarters.includes(firstWord)) {
    return res.status(403).json({
      error:
        'The interactive SQL Console is restricted to read-only queries (SELECT, WITH, PRAGMA, EXPLAIN). Use the Booking Portal or Admin Tabs to perform INSERT / UPDATE / DELETE operations safely via the Application Layer.',
    });
  }

  try {
    const start = performance.now();
    const rows = db.prepare(cleaned).all();
    const elapsedMs = Number((performance.now() - start).toFixed(2));
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    logSql('QUERY_CONSOLE', cleaned, [], `Returned ${rows.length} rows in ${elapsedMs}ms`);
    res.json({ columns, rows, rowCount: rows.length, elapsedMs });
  } catch (err) {
    res.status(400).json({ error: `SQL Error: ${err.message}` });
  }
});

// POST /api/sql/reset — restore default seed dataset
app.post('/api/sql/reset', (_req, res) => {
  seedIfEmpty(true);
  res.json({ reset: true });
});

// Serve built production frontend when dist/ exists
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Aurelia Grand Hotel API & SQLite server listening on http://0.0.0.0:${PORT}`);
});
