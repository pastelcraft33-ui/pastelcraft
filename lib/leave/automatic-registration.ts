import { balanceMovements, leaveDays, type BalanceAccount, type BalanceEntry, type BalanceLeave } from "./balance";

// Retain legacy non-null review columns for database compatibility. These identify
// the registering actor, not a human approval; activity_logs records automatic=true.
export function automaticLeaveRegistration(actorId: string, now: string) {
  return {
    status: "approved", team_lead_status: "approved", representative_status: "approved",
    team_lead_reviewed_by: actorId, team_lead_reviewed_at: now,
    representative_reviewed_by: actorId, representative_reviewed_at: now,
    approved_by: actorId, approved_at: now,
    team_lead_rejection_reason: null, representative_rejection_reason: null, rejection_reason: null,
  };
}

/** Lowest balance on actual chargeable days, including scheduled use and accruals.
 * Replace the saved request by ID so create/edit never counts it twice. */
export function applicationBalance(account: BalanceAccount, hireDate: string, entries: BalanceEntry[], leaves: BalanceLeave[], holidays: Set<string>, request: BalanceLeave) {
  const days = leaveDays(request, account, holidays);
  if (!days.length) return null; // Outings, non-annual leave and non-working days do not consume annual leave.
  const movements = balanceMovements(account, hireDate, entries,
    [...leaves.filter(l => l.id !== request.id), { ...request, status: "approved" }], holidays, request.end_date);
  return Math.min(...days.map(day => Number(account.opening_days) + movements.filter(m => m.date <= day.date).reduce((sum, m) => sum + m.days, 0)));
}
