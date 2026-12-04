import { NextResponse } from "next/server";
import { cookieName, createSession, readSession, sessionAge, validAccount } from "../../../lib/session";
const response = (data,status=200) => NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
const cookieOptions = request => ({httpOnly:true,sameSite:"lax",secure:request.nextUrl.protocol==="https:",path:"/"});

export function GET(request) {
  return response({id:readSession(request)});
}
export async function POST(request) {
  const {id,password}=await request.json().catch(()=>({}));
  if(typeof id!=="string" || !validAccount(id) || password!==id)
    return response({error:"계정 또는 비밀번호를 확인하세요."},401);
  const result=response({id});
  result.cookies.set(cookieName,createSession(id),{...cookieOptions(request),maxAge:sessionAge});
  return result;
}
export function DELETE(request) {
  const result=response({id:null});
  result.cookies.set(cookieName,"",{...cookieOptions(request),maxAge:0});
  return result;
}
