import "server-only";

import type { CurrentEmployee } from "@/lib/auth/session";
import { isSameDepartmentGroup } from "@/lib/employees/constants";
import { leaveTypeLabel } from "@/lib/leave/constants";
import { canReceiveLeaveNotifications } from "@/lib/leave/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export type LeaveNotificationItem = {
  id: string;
  type: "approval" | "cancelled" | "deleted";
  title: string;
  description: string;
  createdAt: string;
  href: string;
};

type LeaveLogData = {
  employee_id?: string;
  employee_name?: string;
  employee_department?: string;
  employee_position?: string;
  leave_type?: string;
  start_date?: string;
  end_date?: string;
  day_type?: string;
  team_lead_approval_skipped?: boolean;
};

export async function getLeaveNotifications(
  currentEmployee: CurrentEmployee,
  since: string,
) {
  if (!canReceiveLeaveNotifications(currentEmployee)) {
    return { items: [] as LeaveNotificationItem[], pendingCount: 0, changeCount: 0 };
  }

  const isTeamLead = currentEmployee.positionCode === "team_lead";
  const isRepresentative =
    currentEmployee.role === "admin" &&
    currentEmployee.positionCode === "representative";
  const supabase = createAdminClient();

  const {data:changeLogs,error:logError}=await supabase.from("activity_logs")
    .select("id, action_type, target_id, changed_data, created_at")
    .in("action_type",["leave.cancel","leave.delete"]).gte("created_at",since)
    .order("created_at",{ascending:false}).limit(50);
  if(logError) throw new Error("휴가 알림을 불러오지 못했습니다.");

  const changeItems: LeaveNotificationItem[] = [];
  for (const log of changeLogs ?? []) {
    const changedData = asLeaveLogData(log.changed_data);
    if (!changedData.employee_id || changedData.employee_id === currentEmployee.id) continue;

    const visibleToTeamLead =
      isTeamLead &&
      isSameDepartmentGroup(
        changedData.employee_department ?? "",
        currentEmployee.departmentCode,
      ) &&
      changedData.team_lead_approval_skipped !== true;
    if (!visibleToTeamLead && !isRepresentative) continue;

    const deleted = log.action_type === "leave.delete";
    changeItems.push({
      id: `change:${log.id}`,
      type: deleted ? "deleted" : "cancelled",
      title: `${changedData.employee_name ?? "직원"}님이 휴가를 ${deleted ? "삭제" : "취소"}했습니다`,
      description: `${leaveTypeLabel(changedData.leave_type ?? "")} · ${formatDateRange(changedData.start_date ?? "", changedData.end_date ?? "")}`,
      createdAt: log.created_at,
      href: "/admin/leave",
    });
  }

  return {
    items: changeItems.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
    pendingCount: 0,
    changeCount: changeItems.length,
  };
}

function asLeaveLogData(value: unknown): LeaveLogData {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as LeaveLogData)
    : {};
}

function formatDateRange(start: string, end: string) {
  if (!start) return "기간 정보 없음";
  return !end || start === end ? start : `${start} ~ ${end}`;
}
