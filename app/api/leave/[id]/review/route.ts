import { NextResponse } from "next/server";
import { hasValidMutationOrigin, invalidOriginResponse, requireApiEmployee } from "@/lib/auth/api";

// Retire old clients' approval calls; registration no longer requires a reviewer.
export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return invalidOriginResponse();
  const auth = await requireApiEmployee();
  if (auth.response) return auth.response;
  return NextResponse.json({message:"승인 절차가 종료되었습니다. 휴가는 신청 즉시 등록됩니다."},{status:410});
}
