import {Body,Controller,ForbiddenException,Post,Req,Res} from '@nestjs/common';
import {createHash,randomBytes} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import {authorize,type RequestContext} from './access';

type Request=RequestContext & {socket:{remoteAddress?:string}};
type Reply={setHeader:(key:string,value:string)=>void;redirect:(code:number,path:string)=>unknown};
const password=z.string().min(6).refine(v=>Buffer.byteLength(v)<=72);
function origin(req:Request){if(req.headers.origin!==process.env.WEB_ORIGIN)throw new ForbiddenException();}
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
function cookie(res:Reply,token:string){res.setHeader('Set-Cookie','fimo_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=72000'+(process.env.WEB_ORIGIN?.startsWith('https:')?'; Secure':''));}
@Controller('auth')
export class AuthController{
 @Post('login')
 async login(@Req() req:Request,@Res() res:Reply,@Body() raw:unknown){
  origin(req);
  const parsed=z.object({username:z.string().trim().min(1).max(100),password:z.string().min(1).refine(s=>Buffer.byteLength(s)<=72)}).safeParse(raw);
  if(!parsed.success)return res.redirect(303,'/login?error=invalid');
  const {username,password:secret}=parsed.data,ip=req.socket.remoteAddress??'127.0.0.1',token=randomBytes(32).toString('hex');
  const outcome=await db.transaction(async tx=>{
   await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fimo.login.attempts'))`);
   const [counts]=(await tx.execute(sql`SELECT count(*) FILTER(WHERE username=lower(${username}))::int account,
    count(*) FILTER(WHERE ip=${ip}::inet)::int address FROM login_attempts WHERE occurred_at>clock_timestamp()-interval '15 minutes'`)).rows;
   if(Number(counts.account)>=10||Number(counts.address)>=50)return 'limited';
   const [staff]=(await tx.execute(sql`SELECT id,must_change_password FROM staff WHERE lower(username)=lower(${username}) AND active
    AND password_hash IS NOT NULL AND password_hash=crypt(${secret},password_hash) FOR UPDATE`)).rows;
   if(!staff){await tx.execute(sql`INSERT INTO login_attempts(username,ip) VALUES(lower(${username}),${ip}::inet)`);return 'invalid';}
   await tx.execute(sql`INSERT INTO staff_sessions(digest,staff_id,expires_at) VALUES(${digest(token)},${staff.id},clock_timestamp()+interval '20 hours')`);
   await tx.execute(sql`INSERT INTO auth_audit(actor_id,action) VALUES(${staff.id},'login')`);
   return staff.must_change_password?'change':'ok';
  });
  if(outcome==='limited'||outcome==='invalid')return res.redirect(303,'/login?error='+outcome);
  cookie(res,token);return res.redirect(303,outcome==='change'?'/change-password?forced=1':'/home');
 }
 @Post('password')
 async change(@Req() req:Request,@Res() res:Reply,@Body() raw:unknown){
  const actor=await authorize(req,null,true,true);
  const parsed=z.object({current_password:z.string().min(1).max(200),new_password:password,confirm_password:password}).safeParse(raw);
  if(!parsed.success)return res.redirect(303,'/change-password?error=pendek');
  const p=parsed.data;
  if(p.new_password!==p.confirm_password)return res.redirect(303,'/change-password?error=beda');
  if(p.new_password===p.current_password)return res.redirect(303,'/change-password?error=sama');
  const token=randomBytes(32).toString('hex');
  const changed=await db.transaction(async tx=>{
   await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fimo.superadmin'))`);
   const result=await tx.execute(sql`UPDATE staff SET password_hash=crypt(${p.new_password},gen_salt('bf',10)),must_change_password=false
    WHERE id=${actor.id} AND password_hash=crypt(${p.current_password},password_hash) RETURNING id`);
   if(!result.rows.length)return false;
   await tx.execute(sql`INSERT INTO staff_sessions(digest,staff_id,expires_at) VALUES(${digest(token)},${actor.id},clock_timestamp()+interval '20 hours')`);
   await tx.execute(sql`INSERT INTO auth_audit(actor_id,action) VALUES(${actor.id},'password.change')`);return true;
  });
  if(!changed)return res.redirect(303,'/change-password?error=lama');
  cookie(res,token);return res.redirect(303,'/home');
 }
 @Post('logout')
 async logout(@Req() req:Request,@Res() res:Reply){
  origin(req);const token=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('fimo_session='))?.slice(13);
  if(token)await db.execute(sql`DELETE FROM staff_sessions WHERE digest=${digest(token)}`);
  res.setHeader('Set-Cookie','fimo_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');return res.redirect(303,'/login');
 }
}
