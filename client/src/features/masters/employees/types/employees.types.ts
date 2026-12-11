/** Mirrors the backend `master_employee` row returned by /api/employees. */
export interface Employee {
  id: number;
  name: string;
  contact: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateEmployeeRequest {
  name: string;
  contact?: string | null;
  is_active?: boolean;
}

export interface UpdateEmployeeRequest {
  name?: string;
  contact?: string | null;
  is_active?: boolean;
}

export type EmployeesListResponse = Employee[];
