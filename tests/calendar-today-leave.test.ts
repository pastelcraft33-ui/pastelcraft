import test from "node:test";
import assert from "node:assert/strict";
import {todayLeaveLists} from "../lib/calendar/today-leave";
import type {LeaveCalendarItem} from "../lib/leave/types";
const base:LeaveCalendarItem={id:"a",employeeId:"a",employeeName:"직원",employeePosition:"사원",employeePositionCode:"staff",employeeImageUrl:null,department:"web_design",departmentLabel:"웹디자인",leaveType:"annual",leaveTypeLabel:"연차",dayType:"full_day",dayTypeLabel:"전일",startDate:"2026-12-07",endDate:"2026-12-07",status:"approved",statusLabel:"등록 완료",canEdit:false,createdAt:"2026-12-06T15:00:00Z"};
test("한국 시간 신청일과 실제 사용일을 분리, 월 이동과 관계없이 오늘 기준",()=>{
 const future={...base,id:"future",startDate:"2027-01-11",endDate:"2027-01-12"};
 const ongoing={...base,id:"ongoing",startDate:"2026-12-06",endDate:"2026-12-08",createdAt:"2026-12-06T14:59:59Z"};
 const result=todayLeaveLists([base,future,ongoing],"2026-12-07");
 assert.deepEqual(result.onLeave.map(x=>x.id),["a","ongoing"]);
 assert.deepEqual(result.applied.map(x=>x.id),["a","future"]);
});
test("취소·반려·대기 제외, 외출은 오늘 일정에만, 신청 목록 최신순",()=>{
 const outing={...base,id:"outing",dayType:"outing"};
 const latest={...base,id:"latest",dayType:"morning_half",createdAt:"2026-12-07T05:00:00Z"};
 const rows=[base,outing,latest,...["pending","cancelled","rejected"].map(status=>({...base,id:status,status}))];
 const result=todayLeaveLists(rows,"2026-12-07");
 assert.equal(result.onLeave.length,3);
 assert.deepEqual(result.applied.map(x=>x.id),["latest","a"]);
 assert.deepEqual(todayLeaveLists([],"2026-12-07"),{onLeave:[],applied:[]});
});
test("신청일 누락·잘못된 시간은 오늘 신청으로 표시하지 않음",()=>{
 assert.equal(todayLeaveLists([{...base,createdAt:undefined},{...base,id:"b",createdAt:"invalid"}],"2026-12-07").applied.length,0);
});
