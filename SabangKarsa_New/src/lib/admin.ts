import { useQuery } from "@tanstack/react-query";
import { getJson } from "./http";
import { SYNC_INTERVAL } from "./queryClient";

export type VerificationStatus = "pending" | "approved" | "rejected";

export interface Verification {
  _id: string;
  status: VerificationStatus;
  catatan?: string;
  updatedAt?: string;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  no_hp?: string;
  alamat?: string;
  verifikasi?: Verification | null;
}

export interface VerificationRequest extends Verification {
  user: AdminUser | null;
}

export interface AdminSummary {
  users: number;
  sellers: number;
  admins: number;
  pendingVerifications: number;
  flaggedPayments: number;
  pendingQris?: number;
}

export const useAdminSummary = () =>
  useQuery({
    queryKey: ["admin", "summary"],
    queryFn: ({ signal }) => getJson<AdminSummary>("admin/summary", signal),
    refetchInterval: SYNC_INTERVAL,
  });

export const VERIFICATION_LABELS = {
  pending: "ad-verif-status-1",
  approved: "ad-verif-status-2",
  rejected: "ad-verif-status-3",
} as const;

export const VERIFICATION_TONES: Record<VerificationStatus, "warning" | "accent" | "danger"> = {
  pending: "warning",
  approved: "accent",
  rejected: "danger",
};

export const VERIFICATION_COLORS: Record<VerificationStatus, string> = {
  pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
  approved: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
  rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
};
