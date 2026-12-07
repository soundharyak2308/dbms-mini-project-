-- ============================================================================
-- HOTEL RESERVATION SYSTEM — Relational Database Schema & Example Seed Data
-- Tables: CUSTOMER, ROOM, RESERVATION, PAYMENT (INR Pricing)
-- ============================================================================

CREATE TABLE CUSTOMER (
  Customer_ID INT PRIMARY KEY,
  Customer_Name VARCHAR(50) NOT NULL,
  Phone VARCHAR(15),
  Email VARCHAR(100)
);

CREATE TABLE ROOM (
  Room_ID INT PRIMARY KEY,
  Room_Type VARCHAR(30),
  Price DECIMAL(10,2),
  Status VARCHAR(20)
);

CREATE TABLE RESERVATION (
  Reservation_ID INT PRIMARY KEY,
  Customer_ID INT,
  Room_ID INT,
  Check_In DATE,
  Check_Out DATE,
  Total_Amount DECIMAL(10,2),
  FOREIGN KEY (Customer_ID) REFERENCES CUSTOMER(Customer_ID),
  FOREIGN KEY (Room_ID) REFERENCES ROOM(Room_ID)
);

CREATE TABLE PAYMENT (
  Payment_ID INT PRIMARY KEY,
  Reservation_ID INT,
  Payment_Date DATE,
  Amount DECIMAL(10,2),
  Payment_Status VARCHAR(20),
  FOREIGN KEY (Reservation_ID) REFERENCES RESERVATION(Reservation_ID)
);

-- ============================================================================
-- Sample Records
-- ============================================================================

INSERT INTO CUSTOMER (Customer_ID, Customer_Name, Phone, Email) VALUES
(101, 'Aarav Mehta', '+91 98201 44510', 'aarav.mehta@example.com'),
(102, 'Elena Vance', '+1 415 890 3214', 'elena.vance@example.com'),
(103, 'Rohan Kapoor', '+91 98112 77823', 'rohan.kapoor@example.com'),
(104, 'Clara Lindqvist', '+46 70 412 8890', 'clara.lindqvist@example.com'),
(105, 'Priya Nair', '+91 94470 51209', 'priya.nair@example.com'),
(106, 'Vikramaditya Rao', '+91 99001 63421', 'vikram.rao@example.com'),
(107, 'Sofia Rossi', '+39 347 912 4401', 'sofia.rossi@example.com'),
(108, 'Arjun Deshmukh', '+91 97654 21088', 'arjun.deshmukh@example.com');

INSERT INTO ROOM (Room_ID, Room_Type, Price, Status) VALUES
(101, 'Single', 2500.00, 'Available'),
(102, 'Single', 2800.00, 'Booked'),
(103, 'Single', 2600.00, 'Available'),
(201, 'Double', 4000.00, 'Booked'),
(202, 'Double', 4500.00, 'Available'),
(203, 'Double', 4200.00, 'Available'),
(301, 'Deluxe', 6500.00, 'Booked'),
(302, 'Deluxe', 7000.00, 'Available'),
(303, 'Deluxe', 7200.00, 'Available'),
(401, 'Suite', 11500.00, 'Available'),
(402, 'Suite', 12500.00, 'Maintenance'),
(501, 'Penthouse', 22000.00, 'Available');

INSERT INTO RESERVATION (Reservation_ID, Customer_ID, Room_ID, Check_In, Check_Out, Total_Amount) VALUES
(1001, 101, 201, '2026-12-06', '2026-12-09', 12000.00),
(1002, 102, 301, '2026-12-07', '2026-12-10', 19500.00),
(1003, 101, 401, '2026-12-13', '2026-12-16', 34500.00),
(1004, 103, 202, '2026-12-01', '2026-12-04', 13500.00),
(1005, 104, 501, '2026-12-17', '2026-12-19', 44000.00),
(1006, 105, 102, '2026-12-07', '2026-12-09', 5600.00),
(1007, 106, 302, '2026-12-11', '2026-12-14', 21000.00),
(1008, 101, 101, '2026-11-25', '2026-11-27', 5000.00),
(1009, 107, 203, '2026-12-10', '2026-12-12', 8400.00),
(1010, 108, 303, '2026-12-21', '2026-12-24', 21600.00);

INSERT INTO PAYMENT (Payment_ID, Reservation_ID, Payment_Date, Amount, Payment_Status) VALUES
(5001, 1001, '2026-12-06', 12000.00, 'Paid'),
(5002, 1002, '2026-12-07', 9750.00, 'Partial'),
(5003, 1003, '2026-12-07', 34500.00, 'Pending'),
(5004, 1004, '2026-12-01', 13500.00, 'Paid'),
(5005, 1005, '2026-12-07', 22000.00, 'Partial'),
(5006, 1005, '2026-12-07', 22000.00, 'Paid'),
(5007, 1006, '2026-12-07', 5600.00, 'Paid'),
(5008, 1007, '2026-12-05', 10500.00, 'Partial'),
(5009, 1008, '2026-11-25', 5000.00, 'Paid'),
(5010, 1009, '2026-12-06', 8400.00, 'Refunded'),
(5011, 1010, '2026-12-07', 10800.00, 'Partial'),
(5012, 1010, '2026-12-07', 10800.00, 'Paid');

-- ============================================================================
-- Example SQL Operations (from Report Section 7)
-- ============================================================================

SELECT * FROM ROOM WHERE Status = 'Available';
SELECT * FROM RESERVATION WHERE Customer_ID = 101;
UPDATE ROOM SET Status = 'Booked' WHERE Room_ID = 201;
