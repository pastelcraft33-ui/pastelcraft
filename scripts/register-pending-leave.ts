// One-time, explicitly authorized conversion. Default is a read-only preview.
// node --env-file=.env.local --import tsx scripts/register-pending-leave.ts [--apply]
import { createClient } from "@supabase/supabase-js";
import { automaticLeaveRegistration, applicationBalance } from "../lib/leave/automatic-registration";
import { negativeBalanceApplicationData } from "../lib/leave/negative-balance-alert";
import { parseKoreanPublicHolidayXml } from "../lib/holidays/parse-korean-public-holidays";
import { koreanToday, type BalanceAccount, type BalanceEntry, type BalanceLeave } from "../lib/leave/balance";

async function main() {
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);
  async function read<T>(table:string,select:string,order="id"):Promise<T[]> {
    const rows:T[]=[];
    for(let offset=0;;offset+=500){
      const {data,error}=await db.from(table).select(select).order(order).range(offset,offset+499);
      if(error)throw new Error(`${table}: ${error.message}`);
      rows.push(...data as unknown as T[]);if(data.length<500)return rows;
    }
  }
  const [leaves,employees,accounts,entries,company]=await Promise.all([
    read<BalanceLeave & Record<string,unknown>>("leave_requests","*"),
    read<{id:string;name:string;hire_date:string|null}>("employees","id,name,hire_date"),
    read<BalanceAccount>("leave_balance_accounts","*","employee_id"),
    read<BalanceEntry>("leave_balance_entries","*"),
    read<{holiday_date:string}>("company_holidays","id,holiday_date"),
  ]);
  const pending=leaves.filter(l=>l.status==="pending");
  if(!pending.length){console.log("승인 대기 0건 · 추가 변경 없음");return;}
  const year=Number(koreanToday().slice(0,4));
  const firstYear=Math.min(year,...accounts.map(a=>Number(a.opening_date.slice(0,4))));
  const key=process.env.KOREA_HOLIDAY_API_KEY!;
  if(!key)throw new Error("공휴일 API 설정 필요");
  const publicHolidays=(await Promise.all(Array.from({length:year+3-firstYear},(_,i)=>firstYear+i).map(async y=>{
    const url="https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?ServiceKey="+(key.includes("%")?key:encodeURIComponent(key))+"&solYear="+y+"&numOfRows=100";
    const r=await fetch(url,{signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error("공휴일 조회 실패");
    return parseKoreanPublicHolidayXml(await r.text());
  }))).flat();
  const holidays=new Set([...company.map(h=>h.holiday_date),...publicHolidays.map(h=>h.date)]);
  const resultingLeaves=leaves.map(l=>l.status==="pending"?{...l,status:"approved"}:l);
  const plan=pending.map(leave=>{
    const employee=employees.find(e=>e.id===leave.employee_id);
    if(!employee)throw new Error("직원 정보 누락");
    const account=accounts.find(a=>a.employee_id===employee.id);
    if(account&&!employee.hire_date)throw new Error(`${employee.name}: 입사일 확인 필요`);
    if(Number(leave.end_date.slice(0,4))>year+2)throw new Error("공휴일 범위 밖 일정");
    const balance=account&&employee.hire_date?applicationBalance(account,employee.hire_date,entries,resultingLeaves,holidays,leave):null;
    return {leave,employee,balance};
  });
  const apply=process.argv.includes("--apply");
  for(const {leave,employee,balance} of plan){
    if(apply){
      const changes=automaticLeaveRegistration(employee.id,new Date().toISOString());
      const {data:updated,error}=await db.from("leave_requests").update(changes).eq("id",leave.id).eq("status","pending").select("id");
      if(error)throw new Error(`${employee.name}: ${error.message}`);
      if(!updated?.length)continue;
      const previous=Object.fromEntries(Object.keys(changes).map(k=>[k,leave[k]??null]));
      const {error:logError}=await db.from("activity_logs").insert({
        employee_id:employee.id,action_type:"leave.auto_register",target_type:"leave_request",target_id:leave.id,
        changed_data:{automatic_registration:true,source:"company_policy_pending_conversion",previous,
          ...negativeBalanceApplicationData(employee.name,balance),employee_id:employee.id,employee_name:employee.name,
          start_date:leave.start_date,end_date:leave.end_date,day_type:leave.day_type},
      });
      if(logError){
        const {error:rollback}=await db.from("leave_requests").update(previous).eq("id",leave.id);
        throw new Error(`이력 저장 실패 · 복구 ${rollback?"실패":"완료"}`);
      }
    }
    console.log(`${apply?"등록":"미리보기"}: ${employee.name} ${leave.start_date}~${leave.end_date} ${leave.day_type} 예상 ${balance??"차감 없음"}일`);
  }
  console.log(`${plan.length}건 ${apply?"전환 완료":"전환 예정"}`);
}
main().catch(error=>{console.error(error instanceof Error?error.message:"처리 실패");process.exitCode=1;});
