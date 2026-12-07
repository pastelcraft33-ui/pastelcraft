import test from "node:test";
import assert from "node:assert/strict";
import {calculateBalance, type BalanceAccount, type BalanceLeave} from "../lib/leave/balance";
const base:BalanceAccount={employee_id:"a",opening_date:"2026-10-15",opening_days:7,monthly_enabled:true,work_days:[0,1,2,3,4,5,6],exclude_holidays:false};
const leave:BalanceLeave={id:"l",employee_id:"a",start_date:"2026-12-31",end_date:"2027-01-02",status:"approved",leave_type:"annual",day_type:"full_day"};
test("1년 이상만 2027년부터 15일 재설정하며 기존 잔액과 무관",()=>{
  for(const opening_days of [-7,0,10]){
    const a={...base,opening_days};
    const calc=(date:string)=>calculateBalance(a,"2025-01-01",[],[],new Set(),date,date.slice(0,7));
    assert.equal(calc("2026-12-31").current,opening_days);
    assert.equal(calc("2027-01-01").current,15);
    assert.equal(calc("2028-01-01").current,15);
  }
});
test("미리 신청한 다음해 휴가는 새해에서만 차감, 연말 연속휴가 날짜별 분리",()=>{
  const calc=(date:string)=>calculateBalance(base,"2025-01-01",[],[leave],new Set(),date,date.slice(0,7));
  assert.equal(calc("2026-12-01").available,6);
  assert.equal(calc("2026-12-31").current,6);
  assert.equal(calc("2027-01-02").current,13);
  assert.equal(calc("2027-01-02").yearUsed,2);
  assert.ok(calc("2027-01-02").movements.some(m=>m.date==="2026-12-31" && m.kind==="use"));
});
test("1월 1일 1년 미만은 월별 부여 유지, 첫 재설정 후 입사일 중복 부여 없음",()=>{
  const a={...base,reason:JSON.stringify({type:"no_ledger_zero_usage"})};
  const calc=(hire:string,date:string)=>calculateBalance(a,hire,[],[],new Set(),date,date.slice(0,7));
  assert.equal(calc("2026-02-01","2027-01-01").current,10);
  assert.equal(calc("2025-03-01","2027-03-01").current,15);
});
