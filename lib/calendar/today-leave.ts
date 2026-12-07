import { annualTypes, koreanToday } from "../leave/balance";
import type { LeaveCalendarItem } from "../leave/types";

export function todayLeaveLists(leaves: LeaveCalendarItem[], today: string) {
  const registered = leaves.filter(l => l.status === "approved");
  return {
    onLeave: registered.filter(l => l.startDate <= today && l.endDate >= today)
      .sort((a,b) => a.employeeName.localeCompare(b.employeeName,"ko") || a.id.localeCompare(b.id)),
    applied: registered.filter(l => {
      if (!l.createdAt || l.dayType === "outing" || !annualTypes.has(l.leaveType)) return false;
      const date = new Date(l.createdAt);
      return Number.isFinite(date.getTime()) && koreanToday(date) === today;
    }).sort((a,b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!) || a.id.localeCompare(b.id)),
  };
}
