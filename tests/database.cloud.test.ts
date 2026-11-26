import { beforeAll, afterAll, expect, it } from "vitest";
import { pool } from "@/database";
import { rawPublishEvent } from "@/services/events";
const user=crypto.randomUUID(),subject="cloud-readiness-"+user,email=user+"@fixture.invalid";
beforeAll(async()=>{
  await pool.query("INSERT INTO users(id,external_user_id,email) VALUES($1,$2,$3)",[user,subject,email]);
  await pool.query("INSERT INTO notification_endpoints(user_id,channel,address,is_verified) VALUES($1,'email',$2,true)",[user,email]);
});
afterAll(async()=>{
  await pool.query("DELETE FROM notifications WHERE recipient_user_id=$1",[user]);
  await pool.query("DELETE FROM notification_endpoints WHERE user_id=$1",[user]);
  await pool.query("DELETE FROM notification_preferences WHERE user_id=$1",[user]);
  await pool.query("DELETE FROM users WHERE id=$1",[user]);
  await pool.end();
});
const input=(key:string)=>({recipientExternalUserId:subject,type:"readiness",title:"Cloud fixture",priority:"normal" as const,deduplicationKey:"readiness:"+user+":"+key,channels:["email" as const]});
it("does not schedule external delivery from a legacy verified flag without verified_at",async()=>{
  const result=await rawPublishEvent(input("legacy"),"marketplace");
  const {rows}=await pool.query("SELECT id FROM notification_deliveries WHERE notification_id=$1",[result.id]);
  expect(rows).toEqual([]);
});
it("acknowledges a duplicate without creating another notification",async()=>{
  const first=await rawPublishEvent(input("duplicate"),"marketplace");
  const second=await rawPublishEvent(input("duplicate"),"marketplace");
  expect(second).toEqual({id:first.id,reused:true});
});
it("schedules a delivery only after the endpoint has a verified timestamp",async()=>{
  await pool.query("UPDATE notification_endpoints SET verified_at=now() WHERE user_id=$1",[user]);
  const result=await rawPublishEvent(input("verified"),"marketplace");
  const {rows}=await pool.query("SELECT channel,status FROM notification_deliveries WHERE notification_id=$1",[result.id]);
  expect(rows).toEqual([{channel:"email",status:"pending"}]);
});
it("honors channel opt-out even for a verified endpoint",async()=>{
  await pool.query("INSERT INTO notification_preferences(user_id,application,notification_type,channel,enabled) VALUES($1,'marketplace','readiness','email',false)",[user]);
  const result=await rawPublishEvent(input("muted"),"marketplace");
  const {rows}=await pool.query("SELECT id FROM notification_deliveries WHERE notification_id=$1",[result.id]);
  expect(rows).toEqual([]);
});
