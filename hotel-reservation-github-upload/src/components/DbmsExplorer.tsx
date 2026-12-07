import { useState, useEffect, useCallback } from 'react';
import {
  Database,
  Play,
  RotateCcw,
  KeyRound,
  Link2,
  Layers,
  Terminal,
  ArrowRight,
  Clock,
  Download,
} from 'lucide-react';
import { api } from '../api';
import type { SchemaTable, SqlAuditEntry } from '../types';

const PRESET_QUERIES = [
  {
    label: 'All Customers',
    sql: 'SELECT * FROM CUSTOMER ORDER BY Customer_ID;',
  },
  {
    label: 'All Rooms',
    sql: 'SELECT * FROM ROOM ORDER BY Room_ID;',
  },
  {
    label: 'All Reservations',
    sql: 'SELECT * FROM RESERVATION ORDER BY Reservation_ID;',
  },
  {
    label: 'All Payments',
    sql: 'SELECT * FROM PAYMENT ORDER BY Payment_ID;',
  },
  {
    label: 'Available Rooms (PDF Sample)',
    sql: "SELECT * FROM ROOM WHERE Status = 'Available';",
  },
  {
    label: 'Customer 101 Bookings (PDF Sample)',
    sql: 'SELECT * FROM RESERVATION WHERE Customer_ID = 101;',
  },
  {
    label: 'Full 4-Table Relational Join',
    sql: `SELECT r.Reservation_ID, c.Customer_Name, rm.Room_ID, rm.Room_Type,
       r.Check_In, r.Check_Out, r.Total_Amount, p.Payment_Status
FROM RESERVATION r
INNER JOIN CUSTOMER c ON r.Customer_ID = c.Customer_ID
INNER JOIN ROOM rm ON r.Room_ID = rm.Room_ID
LEFT JOIN PAYMENT p ON r.Reservation_ID = p.Reservation_ID
ORDER BY r.Reservation_ID DESC;`,
  },
  {
    label: 'Revenue by Room Type',
    sql: `SELECT rm.Room_Type, COUNT(r.Reservation_ID) AS Total_Bookings,
       COALESCE(SUM(r.Total_Amount), 0) AS Gross_Revenue
FROM ROOM rm
LEFT JOIN RESERVATION r ON rm.Room_ID = r.Room_ID
GROUP BY rm.Room_Type
ORDER BY Gross_Revenue DESC;`,
  },
  {
    label: '1:M Payments per Reservation',
    sql: `SELECT Reservation_ID, COUNT(*) AS Payment_Records,
       SUM(Amount) AS Total_Recorded
FROM PAYMENT
GROUP BY Reservation_ID;`,
  },
];

interface DbmsExplorerProps {
  refreshSignal: number;
  onDatabaseChanged: () => void;
}

export function DbmsExplorer({ refreshSignal, onDatabaseChanged }: DbmsExplorerProps) {
  const [schema, setSchema] = useState<SchemaTable[]>([]);
  const [auditLogs, setAuditLogs] = useState<SqlAuditEntry[]>([]);
  const [sqlInput, setSqlInput] = useState(PRESET_QUERIES[6].sql);
  const [queryResult, setQueryResult] = useState<{
    columns: string[];
    rows: Record<string, unknown>[];
    rowCount: number;
    elapsedMs: number;
  } | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const [schemaRes, auditRes] = await Promise.all([api.getSchema(), api.getAuditLog()]);
      setSchema(schemaRes.schema);
      setAuditLogs(auditRes.logs);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const executeQuery = useCallback(
    async (sqlText: string) => {
      setRunning(true);
      setQueryError(null);
      try {
        const res = await api.runSqlQuery(sqlText);
        setQueryResult(res);
        const auditRes = await api.getAuditLog();
        setAuditLogs(auditRes.logs);
      } catch (err) {
        setQueryError((err as Error).message);
        setQueryResult(null);
      } finally {
        setRunning(false);
      }
    },
    []
  );

  useEffect(() => {
    loadMetadata();
    executeQuery(PRESET_QUERIES[6].sql);
  }, [loadMetadata, executeQuery, refreshSignal]);

  async function handleResetDb() {
    await api.resetDatabase();
    await loadMetadata();
    await executeQuery(sqlInput);
    onDatabaseChanged();
  }

  async function handleDownloadSql() {
    const tables = ['CUSTOMER', 'ROOM', 'RESERVATION', 'PAYMENT'] as const;
    const results = await Promise.all(
      tables.map((t) => api.runSqlQuery(`SELECT * FROM ${t};`))
    );
    const sqlEsc = (v: unknown) =>
      v === null || v === undefined
        ? 'NULL'
        : typeof v === 'number'
        ? String(v)
        : `'${String(v).replace(/'/g, "''")}'`;

    const lines: string[] = [
      '-- Aurelia Grand Hotel Reservation System — SQLite / SQL Export',
      `-- Exported at ${new Date().toISOString()}`,
      '',
      'CREATE TABLE CUSTOMER (',
      '  Customer_ID INT PRIMARY KEY,',
      '  Customer_Name VARCHAR(50) NOT NULL,',
      '  Phone VARCHAR(15),',
      '  Email VARCHAR(100)',
      ');',
      '',
      'CREATE TABLE ROOM (',
      '  Room_ID INT PRIMARY KEY,',
      '  Room_Type VARCHAR(30),',
      '  Price DECIMAL(10,2),',
      '  Status VARCHAR(20)',
      ');',
      '',
      'CREATE TABLE RESERVATION (',
      '  Reservation_ID INT PRIMARY KEY,',
      '  Customer_ID INT,',
      '  Room_ID INT,',
      '  Check_In DATE,',
      '  Check_Out DATE,',
      '  Total_Amount DECIMAL(10,2),',
      '  FOREIGN KEY (Customer_ID) REFERENCES CUSTOMER(Customer_ID),',
      '  FOREIGN KEY (Room_ID) REFERENCES ROOM(Room_ID)',
      ');',
      '',
      'CREATE TABLE PAYMENT (',
      '  Payment_ID INT PRIMARY KEY,',
      '  Reservation_ID INT,',
      '  Payment_Date DATE,',
      '  Amount DECIMAL(10,2),',
      '  Payment_Status VARCHAR(20),',
      '  FOREIGN KEY (Reservation_ID) REFERENCES RESERVATION(Reservation_ID)',
      ');',
      '',
    ];

    tables.forEach((tbl, i) => {
      const res = results[i];
      lines.push(`-- Data for ${tbl} (${res.rows.length} rows)`);
      for (const row of res.rows) {
        const cols = res.columns.join(', ');
        const vals = res.columns.map((c) => sqlEsc(row[c])).join(', ');
        lines.push(`INSERT INTO ${tbl} (${cols}) VALUES (${vals});`);
      }
      lines.push('');
    });

    const blob = new Blob([lines.join('\n')], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hotel_reservation_system.sql';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-gold-600">
            Relational Database Management System
          </span>
          <h1 className="font-display text-3xl font-bold text-obsidian sm:text-4xl">
            Architecture, Schema & Live SQL Console
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSql}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-obsidian shadow-sm hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-gold-600" />
            Download .sql Dump
          </button>
          <button
            type="button"
            onClick={handleResetDb}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5 text-gold-600" />
            Reset Demo Seed Data
          </button>
        </div>
      </div>

      {/* 3-Layer System Architecture Flow (Page 2 of PDF) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Layers className="h-4 w-4 text-gold-600" />
          3-Layer System Architecture Flow
        </div>
        <div className="grid items-center gap-3 md:grid-cols-7">
          <div className="rounded-xl border border-slate-200 bg-ivory p-4 md:col-span-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gold-700">Actor</div>
            <div className="mt-1 text-sm font-bold text-obsidian">User / Admin</div>
            <div className="mt-1 text-xs text-slate-500">Guests & hotel staff</div>
          </div>
          <div className="hidden justify-center md:flex">
            <ArrowRight className="h-5 w-5 text-gold-500" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-ivory p-4 md:col-span-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gold-700">
              Presentation
            </div>
            <div className="mt-1 text-sm font-bold text-obsidian">React UI</div>
            <div className="mt-1 text-xs text-slate-500">Booking & Admin views</div>
          </div>
          <div className="hidden justify-center md:flex">
            <ArrowRight className="h-5 w-5 text-gold-500" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-ivory p-4 md:col-span-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gold-700">
              Application
            </div>
            <div className="mt-1 text-sm font-bold text-obsidian">Express API</div>
            <div className="mt-1 text-xs text-slate-500">Overlap check & pricing</div>
          </div>
          <div className="hidden justify-center md:flex">
            <ArrowRight className="h-5 w-5 text-gold-500" />
          </div>
          <div className="rounded-xl border border-obsidian bg-obsidian p-4 text-white md:col-span-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gold-300">
              Database
            </div>
            <div className="mt-1 text-sm font-bold">SQLite DBMS</div>
            <div className="mt-1 text-xs text-slate-300">4 normalized tables</div>
          </div>
        </div>
      </section>

      {/* Relational Schema Cards (Page 3 of PDF) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Database className="h-4 w-4 text-gold-600" />
            Normalized Relational Schema & Table Relationships (1:M)
          </div>
          <div className="text-xs text-slate-500">
            CUSTOMER (1:M) → RESERVATION · ROOM (1:M) → RESERVATION · RESERVATION (1:M) → PAYMENT
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {schema.map((tbl) => {
            const fkCols = new Map(tbl.foreignKeys.map((fk) => [fk.from, `${fk.table}.${fk.to}`]));
            return (
              <div
                key={tbl.name}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex items-center justify-between bg-obsidian px-4 py-3 text-white">
                  <span className="font-mono text-sm font-bold text-gold-300">{tbl.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const q = `SELECT * FROM ${tbl.name};`;
                      setSqlInput(q);
                      executeQuery(q);
                    }}
                    title={`Run SELECT * FROM ${tbl.name};`}
                    className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[11px] transition hover:bg-gold-500/30 hover:text-gold-200"
                  >
                    {tbl.rowCount} rows · View
                  </button>
                </div>
                <div className="divide-y divide-slate-100 p-3 text-xs">
                  {tbl.columns.map((col) => {
                    const fkTarget = fkCols.get(col.name);
                    return (
                      <div key={col.name} className="flex items-center justify-between py-2 gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {col.pk === 1 && (
                            <span title="Primary Key" className="text-amber-600">
                              <KeyRound className="h-3.5 w-3.5" />
                            </span>
                          )}
                          {fkTarget && (
                            <span title={`Foreign Key -> ${fkTarget}`} className="text-indigo-600">
                              <Link2 className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <span className="truncate font-mono font-semibold text-obsidian">
                            {col.name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          {col.type}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {tbl.foreignKeys.length > 0 && (
                  <div className="mt-auto border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-indigo-700">
                    {tbl.foreignKeys.map((fk, i) => (
                      <div key={i} className="font-mono">
                        FK: {fk.from} → {fk.table}({fk.to})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Live SQL Query Console & Audit Log */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* SQL Console */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Terminal className="h-4 w-4 text-gold-600" />
              Interactive SQL Query Runner (SQLite)
            </div>
            {queryResult && (
              <span className="font-mono text-xs text-emerald-700">
                {queryResult.rowCount} row(s) · {queryResult.elapsedMs}ms
              </span>
            )}
          </div>

          {/* Preset Pills */}
          <div className="flex flex-wrap gap-1.5">
            {PRESET_QUERIES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setSqlInput(preset.sql);
                  executeQuery(preset.sql);
                }}
                className="rounded-lg border border-slate-200 bg-ivory px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-gold-400 hover:bg-gold-50"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <textarea
            rows={5}
            value={sqlInput}
            onChange={(e) => setSqlInput(e.target.value)}
            spellCheck={false}
            className="w-full rounded-xl border border-slate-200 bg-obsidian p-4 font-mono text-xs text-emerald-300 outline-none focus:border-gold-500"
          />

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              Supports SELECT, WITH, PRAGMA, EXPLAIN against live tables.
            </span>
            <button
              type="button"
              disabled={running}
              onClick={() => executeQuery(sqlInput)}
              className="inline-flex items-center gap-2 rounded-xl bg-obsidian px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-gold-300" />
              {running ? 'Running...' : 'Execute SQL'}
            </button>
          </div>

          {queryError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 font-mono text-xs text-rose-700">
              {queryError}
            </div>
          )}

          {queryResult && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              {queryResult.rows.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Query executed cleanly — 0 rows returned.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                    <tr>
                      {queryResult.columns.map((col) => (
                        <th key={col} className="px-3 py-2.5">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {queryResult.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-ivory/60">
                        {queryResult.columns.map((col) => (
                          <td key={col} className="px-3 py-2 text-slate-700">
                            {row[col] === null ? (
                              <span className="text-slate-300">NULL</span>
                            ) : (
                              String(row[col])
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>

        {/* Live SQL Audit Trail */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Clock className="h-4 w-4 text-gold-600" />
            Live SQL Audit Log
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Every booking, availability check, and admin edit automatically logs its SQL statement here.
          </p>
          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[460px] pr-1">
            {auditLogs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-100 bg-ivory/70 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-obsidian px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gold-300">
                    {entry.operation}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                {entry.note && (
                  <div className="mt-1 font-medium text-slate-700">{entry.note}</div>
                )}
                <code className="mt-1 block font-mono text-[10px] text-slate-500 break-all">
                  {entry.sql}
                </code>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
