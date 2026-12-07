export interface RoomMetadata {
  title: string;
  capacity: number;
  sizeSqFt: number;
  bed: string;
  amenities: string[];
  description: string;
}

export interface RoomConflict {
  Room_ID: number;
  Reservation_ID: number;
  Check_In: string;
  Check_Out: string;
}

export interface Room {
  Room_ID: number;
  Room_Type: string;
  Price: number;
  Status: 'Available' | 'Booked' | 'Maintenance' | string;
  meta: RoomMetadata;
  availableForDates: boolean;
  conflicts: RoomConflict[];
  upcomingReservations: RoomConflict[];
}

export interface Customer {
  Customer_ID: number;
  Customer_Name: string;
  Phone: string;
  Email: string;
  Reservation_Count?: number;
  Total_Spent?: number;
}

export interface Payment {
  Payment_ID: number;
  Reservation_ID: number;
  Payment_Date: string;
  Amount: number;
  Payment_Status: 'Paid' | 'Partial' | 'Pending' | 'Refunded' | string;
  Room_ID?: number;
  Check_In?: string;
  Check_Out?: string;
  Reservation_Total?: number;
  Customer_ID?: number;
  Customer_Name?: string;
}

export interface Reservation {
  Reservation_ID: number;
  Customer_ID: number;
  Room_ID: number;
  Check_In: string;
  Check_Out: string;
  Total_Amount: number;
  Customer_Name: string;
  Phone: string;
  Email: string;
  Room_Type: string;
  Room_Price: number;
  Room_Status: string;
  Amount_Paid: number;
  Payment_Count: number;
  Nights: number;
  Payment_Status: string;
  Balance_Due: number;
  Payments: Payment[];
}

export interface BookingConfirmation {
  confirmation: {
    reservation: {
      Reservation_ID: number;
      Customer_ID: number;
      Room_ID: number;
      Check_In: string;
      Check_Out: string;
      Total_Amount: number;
    };
    customer: Customer;
    room: {
      Room_ID: number;
      Room_Type: string;
      Price: number;
      Status: string;
    };
    payment: Payment;
    nights: number;
  };
  sqlTrace: { step: string; sql: string; params: unknown[] }[];
}

export interface OverviewData {
  kpis: {
    totalRooms: number;
    availableRooms: number;
    bookedRooms: number;
    maintenanceRooms: number;
    customerCount: number;
    reservationCount: number;
    collectedRevenue: number;
    pendingAmount: number;
  };
  revenueByType: {
    Room_Type: string;
    Bookings: number;
    Total_Revenue: number;
  }[];
}

export interface SchemaColumn {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

export interface SchemaForeignKey {
  id: number;
  seq: number;
  table: string;
  from: string;
  to: string;
}

export interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
  foreignKeys: SchemaForeignKey[];
  rowCount: number;
}

export interface SqlAuditEntry {
  id: string;
  timestamp: string;
  operation: string;
  sql: string;
  params: unknown[];
  note: string;
}
