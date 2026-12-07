import "server-only";
import { loadLeaveBalances } from "./balance-data";
import { currentReportingMonth, koreanToday, type BalanceLeave } from "./balance";
import { negativeBalanceApplicationData } from "./negative-balance-alert";

export async function registrationAlert(name: string, department: string, leave: BalanceLeave) {
  const data = await loadLeaveBalances(currentReportingMonth(koreanToday(), department), leave.employee_id, leave);
  const row = data.rows.find(e => e.id === leave.employee_id);
  if (!row || (row.account && !row.result)) throw new Error("연차 잔액 확인 실패");
  return negativeBalanceApplicationData(name, row.applicationBalance ?? null);
}
