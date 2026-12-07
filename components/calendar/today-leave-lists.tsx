"use client";

import { Avatar } from "@/components/ui/avatar";
import { todayLeaveLists } from "@/lib/calendar/today-leave";
import type { LeaveCalendarItem } from "@/lib/leave/types";

export function TodayLeaveLists({leaves,today}:{leaves:LeaveCalendarItem[];today:string}) {
  const {onLeave,applied}=todayLeaveLists(leaves,today);
  return <div className="mt-8 space-y-9">
    <LeaveList title="오늘 휴가인 직원" rows={onLeave} today={today} empty="오늘 휴가 또는 외출 일정이 있는 직원이 없습니다." />
    <LeaveList title="오늘 연차를 신청한 내역" rows={applied} today={today} showAppliedAt empty="오늘 신청한 연차 내역이 없습니다." />
  </div>;
}

function LeaveList({title,rows,today,empty,showAppliedAt=false}:{title:string;rows:LeaveCalendarItem[];today:string;empty:string;showAppliedAt?:boolean}) {
  const count=new Set(rows.map(l=>l.employeeId)).size;
  return <section aria-label={title}>
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="text-xl font-extrabold text-[#304d3c]">{title}</h2>
      <span className="text-sm font-semibold text-[#66796c]">{count}명 · {rows.length}건</span>
      <span className="ml-auto text-sm text-[#7b867f]">{today} · 한국 시간 기준</span>
    </div>
    <div className="overflow-x-auto border-y border-[#dce5df]">
      <table className="w-full min-w-[640px] text-left text-base">
        <caption className="sr-only">{title} 목록</caption>
        <thead className="bg-[#f3f6f4] text-sm text-[#607067]"><tr>
          <th scope="col" className="px-3 py-3">직원</th><th scope="col" className="px-3 py-3">부서</th>
          <th scope="col" className="px-3 py-3">휴가 단위</th><th scope="col" className="px-3 py-3">휴가 일정</th>
          {showAppliedAt && <th scope="col" className="px-3 py-3">신청 시각</th>}
        </tr></thead>
        <tbody className="divide-y divide-[#e5ebe7] bg-white">
          {rows.map(leave=><tr key={leave.id} className="hover:bg-[#f7faf8]">
            <td className="px-3 py-3"><div className="flex items-center gap-2.5"><Avatar name={leave.employeeName} imageUrl={leave.employeeImageUrl} size="sm" /><span className="font-bold text-[#34463b]">{leave.employeeName}</span></div></td>
            <td className="px-3 py-3 text-[#627168]">{leave.departmentLabel}</td>
            <td className="whitespace-nowrap px-3 py-3 font-semibold text-[#397453]">{leave.dayTypeLabel}</td>
            <td className="px-3 py-3 text-[#526258]">{leave.startDate}{leave.startTime ? ` ${leave.startTime.slice(0,5)}` : ""}{leave.endDate !== leave.startDate || leave.endTime ? ` ~ ${leave.endDate}${leave.endTime ? ` ${leave.endTime.slice(0,5)}` : ""}` : ""}</td>
            {showAppliedAt && <td className="whitespace-nowrap px-3 py-3 text-[#627168]">{new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(leave.createdAt!))}</td>}
          </tr>)}
          {!rows.length && <tr><td colSpan={showAppliedAt?5:4} className="px-3 py-8 text-center text-[#7b867f]">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}
