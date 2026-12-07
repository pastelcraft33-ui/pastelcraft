import test from "node:test";
import assert from "node:assert/strict";
import { automaticLeaveRegistration, applicationBalance } from "../lib/leave/automatic-registration";
import { calculateBalance, type BalanceAccount, type BalanceLeave } from "../lib/leave/balance";
import { negativeBalanceApplicationData } from "../lib/leave/negative-balance-alert";

const account:BalanceAccount={employee_id:"a",opening_date:"2026-10-15",opening_days:0,monthly_enabled:false,work_days:[1,2,3,4,5],exclude_holidays:true};
const leave:BalanceLeave={id:"new",employee_id:"a",start_date:"2026-12-08",end_date:"2026-12-08",leave_type:"annual",day_type:"full_day",status:"approved"};
test("자동 등록은 DB 호환 필드와 최종 상태를 함께 확정하며 반려 사유를 초기화",()=>{
  const state=automaticLeaveRegistration("actor","2026-12-07T00:00:00Z");
  assert.equal(state.status,"approved");
  assert.equal(state.team_lead_status,"approved");assert.equal(state.representative_status,"approved");
  assert.equal(state.approved_by,"actor");assert.equal(state.rejection_reason,null);
});
test("신청 반영 후 음수 경고: 0→-1, 잔액 0은 제외, 이미 저장된 신청 중복 차감 없음",()=>{
  assert.equal(applicationBalance(account,"2025-01-01",[],[],new Set(),leave),-1);
  assert.equal(applicationBalance(account,"2025-01-01",[],[leave],new Set(),leave),-1);
  assert.deepEqual(negativeBalanceApplicationData("직원",applicationBalance({...account,opening_days:1},"2025-01-01",[],[],new Set(),leave)),{});
  assert.equal(applicationBalance({...account,opening_days:-2},"2025-01-01",[],[],new Set(),leave),-3);
});
test("기등록 미래 일정·반차·수정 대체 반영, 취소 건 차감 제외",()=>{
  const earlier={...leave,id:"old",start_date:"2026-12-07",end_date:"2026-12-07"};
  assert.equal(applicationBalance({...account,opening_days:1},"2025-01-01",[],[earlier],new Set(),leave),-1);
  assert.equal(applicationBalance(account,"2025-01-01",[],[leave],new Set(),{...leave,day_type:"morning_half"}),-0.5);
  assert.equal(applicationBalance(account,"2025-01-01",[],[{...earlier,status:"cancelled"}],new Set(),leave),-1);
});
test("외출·공휴일·주말·비연차는 마이너스 잔액이어도 추가 알림 없음",()=>{
  const a={...account,opening_days:-3};
  assert.equal(applicationBalance(a,"2025-01-01",[],[],new Set(),{...leave,day_type:"outing"}),null);
  assert.equal(applicationBalance(a,"2025-01-01",[],[],new Set([leave.start_date]),leave),null);
  assert.equal(applicationBalance(a,"2025-01-01",[],[],new Set(),{...leave,start_date:"2026-12-12",end_date:"2026-12-12"}),null);
  assert.equal(applicationBalance(a,"2025-01-01",[],[],new Set(),{...leave,leave_type:"sick"}),null);
});
test("사용일 발생분·새해 초기화 적용, 연도 경계 마이너스는 누락하지 않음",()=>{
  assert.equal(applicationBalance({...account,opening_days:-10},"2025-01-01",[],[],new Set(),{...leave,start_date:"2027-01-04",end_date:"2027-01-04"}),14);
  assert.equal(applicationBalance(account,"2025-01-01",[],[],new Set(),{...leave,start_date:"2026-12-31",end_date:"2027-01-04"}),-1);
  assert.equal(applicationBalance({...account,monthly_enabled:true},"2026-11-08",[],[],new Set(),leave),0);
});
test("자동 등록 휴가는 연차에서 차감되며 취소 후 복원",()=>{
  const calc=(status:string)=>calculateBalance(account,"2025-01-01",[],[{...leave,status}],new Set(),"2026-12-08","2026-12");
  assert.equal(calc("approved").current,-1);assert.equal(calc("cancelled").current,0);
});
