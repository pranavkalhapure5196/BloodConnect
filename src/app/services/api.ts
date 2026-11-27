const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken(): Promise<string> {
  const response = await fetch(`${API_URL}/auth/csrf`, { credentials: "include" });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.csrfToken !== "string") {
    throw new Error(data?.message || "Could not secure the request. Please try again.");
  }
  return data.csrfToken;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined)
  };
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers["X-CSRF-Token"] = await getCsrfToken();
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || "API request failed.");
  return data as T;
}

export const authApi = {
  me: () => request<{ user: import("../auth/AuthContext").User }>("/auth/me"),
  login: (email: string, password: string) =>
    request<{ user: import("../auth/AuthContext").User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (name: string, email: string, password: string) =>
    request<{ user: import("../auth/AuthContext").User }>("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) }),
  updateRole: (role: "DONOR" | "RECIPIENT") =>
    request<{ user: import("../auth/AuthContext").User }>("/auth/role", { method: "PATCH", body: JSON.stringify({ role }) }),
  logout: () => request<void>("/auth/logout", { method: "POST" })
};

export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";
export type Urgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type Hospital = {
  id: number;
  name: string;
  address: string;
  city: string;
  state: string;
  phone: string | null;
};
export type BloodRequest = {
  id: number;
  patientName: string;
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  hospitalName: string;
  city: string;
  urgency: Urgency;
  status: "PENDING" | "APPROVED" | "FULFILLED" | "REJECTED" | "CANCELLED";
  createdAt: string;
};
export type Appointment = {
  id: number;
  scheduledAt: string;
  status: "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  notes: string | null;
  hospitalName: string;
  city: string;
};

export const hospitalApi = {
  list: (city?: string) =>
    request<{ hospitals: Hospital[] }>(`/hospitals${city ? `?city=${encodeURIComponent(city)}` : ""}`)
};

export const donorApi = {
  getProfile: () => request<{ profile: { blood_group: BloodGroup; date_of_birth: string | null; city: string; state: string; is_available: boolean; phone: string | null } | null }>("/donors/profile"),
  saveProfile: (profile: { bloodGroup: BloodGroup; dateOfBirth?: string; city: string; state: string; isAvailable: boolean; phone: string }) =>
    request<{ message: string }>("/donors/profile", { method: "PUT", body: JSON.stringify(profile) }),
  findMatchingDonors: (bloodGroup: BloodGroup, city: string) =>
    request<{ count: number; donors: Array<{ bloodGroup: BloodGroup; city: string; state: string }> }>(
      `/donors/matching?bloodGroup=${encodeURIComponent(bloodGroup)}&city=${encodeURIComponent(city)}`
    )
};

export const bloodRequestApi = {
  create: (data: { patientName: string; bloodGroup: BloodGroup; unitsNeeded: number; hospitalName: string; city: string; urgency: Urgency; contactPhone: string; notes?: string }) =>
    request<{ id: number; message: string }>("/requests", { method: "POST", body: JSON.stringify(data) }),
  mine: () => request<{ requests: BloodRequest[] }>("/requests/mine")
};

export const appointmentApi = {
  create: (data: { hospitalId: number; scheduledAt: string; notes?: string }) =>
    request<{ id: number; message: string }>("/appointments", { method: "POST", body: JSON.stringify(data) }),
  mine: () => request<{ appointments: Appointment[] }>("/appointments/mine"),
  cancel: (id: number) => request<{ message: string }>(`/appointments/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: "CANCELLED" })
  })
};

export const adminApi = {
  dashboard: () => request<{ totalUsers: number; totalDonors: number; openRequests: number; upcomingAppointments: number }>("/admin/dashboard"),
  requests: () => request<{ requests: Array<{
    id: number;
    patientName: string;
    bloodGroup: BloodGroup;
    unitsNeeded: number;
    hospitalName: string;
    city: string;
    urgency: Urgency;
    status: BloodRequest["status"];
    contactPhone: string;
    createdAt: string;
  }> }>("/admin/requests"),
  updateRequestStatus: (id: number, status: "APPROVED" | "FULFILLED" | "REJECTED" | "CANCELLED") =>
    request<{ message: string }>(`/admin/requests/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  users: () => request<{ users: Array<{
    id: number;
    name: string;
    email: string;
    phone: string | null;
    role: "USER" | "DONOR" | "RECIPIENT";
    isActive: boolean;
    createdAt: string;
  }> }>("/admin/users"),
  updateUserStatus: (id: number, isActive: boolean) =>
    request<{ message: string }>(`/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ isActive }) }),
  donors: () => request<{ donors: Array<{
    id: number;
    name: string;
    email: string;
    phone: string | null;
    isActive: boolean;
    bloodGroup: BloodGroup;
    city: string;
    state: string;
    isAvailable: boolean;
    lastDonation: string | null;
    totalDonations: number;
  }> }>("/admin/donors"),
  hospitals: () => request<{ hospitals: Array<Hospital & {
    email: string | null;
    isVerified: boolean;
    isActive: boolean;
  }> }>("/admin/hospitals"),
  addHospital: (hospital: {
    name: string;
    address: string;
    city: string;
    state: string;
    phone?: string;
    email?: string;
  }) => request<{ id: number; message: string }>("/admin/hospitals", {
    method: "POST",
    body: JSON.stringify(hospital)
  }),
  updateHospital: (id: number, updates: { isVerified?: boolean; isActive?: boolean }) =>
    request<{ message: string }>(`/admin/hospitals/${id}`, { method: "PATCH", body: JSON.stringify(updates) }),
  appointments: () => request<{ appointments: Array<{
    id: number;
    scheduledAt: string;
    status: Appointment["status"];
    notes: string | null;
    donorName: string;
    donorEmail: string;
    donorPhone: string | null;
    hospitalName: string;
    city: string;
  }> }>("/admin/appointments"),
  updateAppointmentStatus: (id: number, status: "CONFIRMED" | "COMPLETED" | "CANCELLED") =>
    request<{ message: string }>(`/admin/appointments/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) })
};
