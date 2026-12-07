import test from "node:test";
import assert from "node:assert/strict";
import {addDays, addMonths, balanceMovements, calculateBalance, type BalanceAccount, type BalanceLeave} from "../lib/leave/balance";
const base:BalanceAccount={employee_id:"a",opening_date:"2026-10-15",opening_days:7,monthly_enabled:true,work_days:[0,1,2,3,4,5,6],exclude_holidays:false};
const leave:BalanceLeave={id:"l",employee_id:"a",start_date:"2026-12-31",end_date:"2027-01-02",status:"approved",leave_type:"annual",day_type:"full_day"};
test("1년 이상만 2027년부터 15일 재설정하며 기존 잔액과 무관",()=>{
  for(const opening_days of [-7,0,10]){
    const a={...base,opening_days};
    const calc=(date:string)=>calculateBalance(a,"2025-01-01",[],[],new Set(),date,date.slice(0,7));
    assert.equal(calc("2026-12-31").current,opening_days);
    assert.equal(calc("2027-01-01").current,15);
    assert.equal(calc("2028-01-01").current,16);
  }
});
test("엑셀 이관 9명: 첫 입사기념일에만 15일, 사용기록 보존 및 반복 조회 중복 없음",()=>{
  for(const hire of ["2026-03-16","2026-06-01","2026-06-22","2026-06-24","2026-07-13","2026-08-03","2026-09-07","2026-10-12","2026-10-13"]){
    const a={...base,reason:JSON.stringify({type:"hire_date_monthly_import",monthly_usage:{9:2}})};
    const anniversary=addMonths(hire,12);
    const before=addDays(anniversary,-1);
    const calc=(date:string)=>calculateBalance(a,hire,[],[leave],new Set(),date,date.slice(0,7));
    assert.equal(calc(anniversary).current-calc(before).current,15,hire);
    assert.deepEqual(calc(anniversary).movements.filter(m=>m.kind==="use"),calc(before).movements.filter(m=>m.kind==="use"));
    assert.deepEqual(calc(anniversary),calc(anniversary));
    assert.equal(calc(anniversary).movements.filter(m=>m.source==="annual:1").length,1);
    assert.equal(calc("2027-01-01").movements.filter(m=>m.source.startsWith("annual-reset:")).length,0);
    assert.equal(calc("2028-01-01").current,15);
    assert.ok(!calc(addMonths(hire,24)).movements.some(m=>m.source==="annual:2"));
  }
});
test("첫 부여는 초기 잔액 포함분·1월 1일 재설정·기존 자동 부여와 중복하지 않음",()=>{
  for(const type of ["hire_date_monthly_import","excel_opening_import","no_ledger_zero_usage"]){
    const a={...base,reason:JSON.stringify({type})};
    const rows=balanceMovements(a,"2026-01-01",[],[],new Set(),"2027-01-01");
    assert.equal(rows.filter(m=>m.date==="2027-01-01"&&m.kind==="grant").length,1);
    const included={...a,opening_date:"2027-03-16",opening_days:15};
    assert.equal(calculateBalance(included,"2026-03-16",[],[],new Set(),"2027-03-16","2027-03").current,15);
    const existing=balanceMovements(a,"2026-03-16",[],[],new Set(),"2027-03-16");
    assert.equal(existing.filter(m=>m.source==="annual:1").length,1);
  }
  const historical={...base,reason:JSON.stringify({type:"hire_date_monthly_import"})};
  assert.ok(!balanceMovements(historical,"2025-11-01",[],[],new Set(),"2026-12-01").some(m=>m.source==="annual:1"));
});
test("1월 1일 만 근속 기준 가산, 최대 25일, 1년 경계 확인",()=>{
  for(const [hire,days] of [["2026-01-01",15],["2025-01-01",15],["2024-01-01",16],["2024-01-02",15],["2022-01-01",17],["2006-01-01",25],["1990-01-01",25]] as const){
    const r=calculateBalance(base,hire,[],[],new Set(),"2027-01-01","2027-01");
    assert.equal(r.current,days,hire);
    assert.equal(r.movements.find(m=>m.source==="annual-reset:2027-01-01")?.days,days);
  }
  const r=calculateBalance(base,"2026-01-02",[],[],new Set(),"2027-01-01","2027-01");
  assert.equal(r.current,9);
  assert.ok(!r.movements.some(m=>m.source==="annual-reset:2027-01-01"));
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
