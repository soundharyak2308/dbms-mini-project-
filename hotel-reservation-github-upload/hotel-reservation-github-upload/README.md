# Aurelia Grand — Hotel Reservation System (DBMS Full-Stack App)

A full-stack web application implementing the **Hotel Reservation System** relational database project using **React + Tailwind CSS** (Presentation Layer), **Express.js** (Application Layer), and **SQLite via `node:sqlite`** (Database Layer).

## Relational Database Schema
- `CUSTOMER (Customer_ID, Customer_Name, Phone, Email)`
- `ROOM (Room_ID, Room_Type, Price, Status)`
- `RESERVATION (Reservation_ID, Customer_ID, Room_ID, Check_In, Check_Out, Total_Amount)`
- `PAYMENT (Payment_ID, Reservation_ID, Payment_Date, Amount, Payment_Status)`

Foreign keys (`PRAGMA foreign_keys = ON`) enforce referential integrity across 1:M relationships (`CUSTOMER → RESERVATION`, `ROOM → RESERVATION`, `RESERVATION → PAYMENT`).

## Running Locally
```bash
npm install
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend API & SQLite: `http://localhost:3001`

Or build and serve the production bundle:
```bash
npm run build
npm start
```

## Hosting on Render or Railway

### Option A: Deploy to Render (Free Tier / Blueprint)
1. Upload the `hotel-reservation-system` folder to a GitHub repository (either as its own repo, or set **Root Directory** to `hotel-reservation-system`).
2. In Render, click **New → Web Service** (or **New → Blueprint** using `render.yaml`).
3. Confirm settings:
   - **Runtime**: `Node` (uses Node `>=22.13.0` from `package.json` / `NODE_VERSION=22.14.0`)
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
4. *(Optional)* To persist `hotel.db` across restarts on a paid plan, attach a Render Disk at `/var/data` and set environment variable `DB_PATH=/var/data/hotel.db`.

### Option B: Deploy to Railway
1. Create a new project in Railway from your GitHub repo (or deploy using the included `Dockerfile`).
2. Railway automatically builds and runs on the injected `PORT`.
3. *(Optional)* Attach a Railway Volume mounted at `/data` and set `DB_PATH=/data/hotel.db` to persist SQLite data across redeployments.
