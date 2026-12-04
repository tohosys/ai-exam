import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const key = process.env.DEMO_SESSION_SECRET || (globalThis.munjangSessionKey ??= randomBytes(32));
export const cookieName = "munjang_session";
export const sessionAge = 60 * 60 * 12;
export const validAccount = id => /^user[1-6]$/.test(id);
const sign = value => createHmac("sha256",key).update(value).digest("hex");
export function createSession(id) {
  const value = id+"."+(Date.now()+sessionAge*1000);
  return value+"."+sign(value);
}
export function readSession(request) {
  const cookie = request.cookies.get(cookieName)?.value || "";
  const [id,expires,signature,...extra] = cookie.split(".");
  if(extra.length || !validAccount(id) || !(Number(expires)>Date.now()) || !/^[a-f0-9]{64}$/.test(signature||""))return null;
  return timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(sign(id+"."+expires),"hex"))?id:null;
}
