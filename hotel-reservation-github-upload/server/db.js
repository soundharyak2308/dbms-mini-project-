import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'hotel.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// Enable foreign key constraint enforcement as specified in the relational design
db.exec('PRAGMA foreign_keys = ON;');

// Ring buffer of executed SQL queries for the live DBMS SQL Audit Log
const sqlAuditLog = [];
const MAX_AUDIT_LOG = 60;

export function logSql(operation, sql, params = [], note = '') {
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

export function getSqlAuditLog() {
  return sqlAuditLog;
}

export function initSchema() {
  const ddl = `
    CREATE TABLE IF NOT EXISTS CUSTOMER (
      Customer_ID INTEGER PRIMARY KEY AUTOINCREMENT,
      Customer_Name VARCHAR(50) NOT NULL,
      Phone VARCHAR(15),
      Email VARCHAR(100)
    );

    CREATE TABLE IF NOT EXISTS ROOM (
      Room_ID INTEGER PRIMARY KEY,
      Room_Type VARCHAR(30),
      Price DECIMAL(10,2),
      Status VARCHAR(20)
    );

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

    CREATE TABLE IF NOT EXISTS PAYMENT (
      Payment_ID INTEGER PRIMARY KEY AUTOINCREMENT,
      Reservation_ID INTEGER,
      Payment_Date DATE,
      Amount DECIMAL(10,2),
      Payment_Status VARCHAR(20),
      FOREIGN KEY (Reservation_ID) REFERENCES RESERVATION(Reservation_ID)
    );
  `;
  db.exec(ddl);
}

function isoOffsetDays(daysFromToday) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

export function seedIfEmpty(forceReset = false) {
  if (forceReset) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DROP TABLE IF EXISTS PAYMENT;
      DROP TABLE IF EXISTS RESERVATION;
      DROP TABLE IF EXISTS ROOM;
      DROP TABLE IF EXISTS CUSTOMER;
      PRAGMA foreign_keys = ON;
    `);
    initSchema();
    sqlAuditLog.length = 0;
  }

  const count = db.prepare('SELECT COUNT(*) AS cnt FROM ROOM').get().cnt;
  if (count > 0 && !forceReset) return;

  db.exec('BEGIN TRANSACTION;');
  try {
    // Seed CUSTOMER (8 realistic guests; starting at 101 to match PDF query: WHERE Customer_ID = 101)
    const insertCustomer = db.prepare(
      'INSERT INTO CUSTOMER (Customer_ID, Customer_Name, Phone, Email) VALUES (?, ?, ?, ?)'
    );
    insertCustomer.run(101, 'Aarav Mehta', '+91 98201 44510', 'aarav.mehta@example.com');
    insertCustomer.run(102, 'Elena Vance', '+1 415 890 3214', 'elena.vance@example.com');
    insertCustomer.run(103, 'Rohan Kapoor', '+91 98112 77823', 'rohan.kapoor@example.com');
    insertCustomer.run(104, 'Clara Lindqvist', '+46 70 412 8890', 'clara.lindqvist@example.com');
    insertCustomer.run(105, 'Priya Nair', '+91 94470 51209', 'priya.nair@example.com');
    insertCustomer.run(106, 'Vikramaditya Rao', '+91 99001 63421', 'vikram.rao@example.com');
    insertCustomer.run(107, 'Sofia Rossi', '+39 347 912 4401', 'sofia.rossi@example.com');
    insertCustomer.run(108, 'Arjun Deshmukh', '+91 97654 21088', 'arjun.deshmukh@example.com');

    // Seed ROOM (12 rooms across 5 types; including Room_ID = 201, prices in INR)
    const insertRoom = db.prepare(
      'INSERT INTO ROOM (Room_ID, Room_Type, Price, Status) VALUES (?, ?, ?, ?)'
    );
    insertRoom.run(101, 'Single', 2500.0, 'Available');
    insertRoom.run(102, 'Single', 2800.0, 'Booked');
    insertRoom.run(103, 'Single', 2600.0, 'Available');
    insertRoom.run(201, 'Double', 4000.0, 'Booked');
    insertRoom.run(202, 'Double', 4500.0, 'Available');
    insertRoom.run(203, 'Double', 4200.0, 'Available');
    insertRoom.run(301, 'Deluxe', 6500.0, 'Booked');
    insertRoom.run(302, 'Deluxe', 7000.0, 'Available');
    insertRoom.run(303, 'Deluxe', 7200.0, 'Available');
    insertRoom.run(401, 'Suite', 11500.0, 'Available');
    insertRoom.run(402, 'Suite', 12500.0, 'Maintenance');
    insertRoom.run(501, 'Penthouse', 22000.0, 'Available');

    // Seed RESERVATION (10 bookings: past, active today, and upcoming; Customer 101 has 3 bookings)
    const insertRes = db.prepare(
      'INSERT INTO RESERVATION (Reservation_ID, Customer_ID, Room_ID, Check_In, Check_Out, Total_Amount) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertRes.run(1001, 101, 201, isoOffsetDays(-1), isoOffsetDays(2), 12000.0);
    insertRes.run(1002, 102, 301, isoOffsetDays(0), isoOffsetDays(3), 19500.0);
    insertRes.run(1003, 101, 401, isoOffsetDays(6), isoOffsetDays(9), 34500.0);
    insertRes.run(1004, 103, 202, isoOffsetDays(-6), isoOffsetDays(-3), 13500.0);
    insertRes.run(1005, 104, 501, isoOffsetDays(10), isoOffsetDays(12), 44000.0);
    insertRes.run(1006, 105, 102, isoOffsetDays(0), isoOffsetDays(2), 5600.0);
    insertRes.run(1007, 106, 302, isoOffsetDays(4), isoOffsetDays(7), 21000.0);
    insertRes.run(1008, 101, 101, isoOffsetDays(-12), isoOffsetDays(-10), 5000.0);
    insertRes.run(1009, 107, 203, isoOffsetDays(3), isoOffsetDays(5), 8400.0);
    insertRes.run(1010, 108, 303, isoOffsetDays(14), isoOffsetDays(17), 21600.0);

    // Seed PAYMENT (12 payments demonstrating 1:M, Paid, Partial, Pending, and Refunded)
    const insertPay = db.prepare(
      'INSERT INTO PAYMENT (Payment_ID, Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES (?, ?, ?, ?, ?)'
    );
    insertPay.run(5001, 1001, isoOffsetDays(-1), 12000.0, 'Paid');
    insertPay.run(5002, 1002, isoOffsetDays(0), 9750.0, 'Partial');
    insertPay.run(5003, 1003, isoOffsetDays(0), 34500.0, 'Pending');
    insertPay.run(5004, 1004, isoOffsetDays(-6), 13500.0, 'Paid');
    insertPay.run(5005, 1005, isoOffsetDays(0), 22000.0, 'Partial');
    insertPay.run(5006, 1005, isoOffsetDays(0), 22000.0, 'Paid');
    insertPay.run(5007, 1006, isoOffsetDays(0), 5600.0, 'Paid');
    insertPay.run(5008, 1007, isoOffsetDays(-2), 10500.0, 'Partial');
    insertPay.run(5009, 1008, isoOffsetDays(-12), 5000.0, 'Paid');
    insertPay.run(5010, 1009, isoOffsetDays(-1), 8400.0, 'Refunded');
    insertPay.run(5011, 1010, isoOffsetDays(0), 10800.0, 'Partial');
    insertPay.run(5012, 1010, isoOffsetDays(0), 10800.0, 'Paid');

    db.exec('COMMIT;');
    logSql(
      'SEED',
      'INSERT INTO CUSTOMER, ROOM, RESERVATION, PAYMENT (...) VALUES (...)',
      [],
      'Initialized rich demo dataset (8 customers, 12 rooms, 10 reservations, 12 payments)'
    );
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

initSchema();
seedIfEmpty(false);
