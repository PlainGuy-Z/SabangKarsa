import { FlaggedPayments } from "@/components/admin/FlaggedPayments";

// QRIS proofs are decided from the Transactions list; what remains here is what the system could not decide.
export function PaymentsPanel() {
  return <FlaggedPayments />;
}
