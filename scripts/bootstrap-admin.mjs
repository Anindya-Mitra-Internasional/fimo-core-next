import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {z} from 'zod';

// Operator-only, stdin keeps the initial password out of argv and logs.
const pool=new Pool({connectionString:process.env.DATABASE_URL});
let client;
try{
 const input=z.object({username:z.string().regex(/^[a-z0-9_]{3,32}$/),display_name:z.string().trim().min(1).max(100),password:z.string().min(12).refine(s=>Buffer.byteLength(s)<=72)}).parse(JSON.parse(readFileSync(0,'utf8')));
 client=await pool.connect();await client.query('BEGIN');
 await client.query("SELECT pg_advisory_xact_lock(hashtext('fimo.superadmin'))");
 const existing=await client.query("SELECT 1 FROM staff WHERE role='superadmin' AND active LIMIT 1");
 if(existing.rows.length)throw Error('Already initialized');
 const {rows:[user]}=await client.query("INSERT INTO staff(username,display_name,role,password_hash,must_change_password) VALUES($1,$2,'superadmin',crypt($3,gen_salt('bf',10)),true) RETURNING id",[input.username,input.display_name,input.password]);
 await client.query("INSERT INTO auth_audit(actor_id,subject_id,action) VALUES($1,$1,'bootstrap')",[user.id]);
 await client.query('COMMIT');
 console.log('Superadmin initialized; first-login password change required.');
}catch{
 if(client)await client.query('ROLLBACK').catch(()=>{});
 console.error('Bootstrap refused or failed. Check input, database readiness, and whether an active superadmin already exists.');
 process.exitCode=1;
}finally{client?.release();await pool.end();}
