import { createHash } from 'node:crypto';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { pool } from './db';

export interface RequestContext { headers: {cookie?:string; origin?:string} }
export interface Staff { id:string; username:string; display_name:string; role:string; permissions:string[] }

function sessionDigest(request: RequestContext) {
  const token = request.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith('fimo_session='))?.slice(13);
  if (!token) throw new UnauthorizedException();
  return createHash('sha256').update(token).digest('hex');
}

export async function revokeSession(request: RequestContext) {
  await authorize(request,null,true);
  await pool.query('DELETE FROM staff_sessions WHERE digest=$1', [sessionDigest(request)]);
}

export async function authorize(request: RequestContext, permission: string|null, write=false): Promise<Staff> {
  const digest = sessionDigest(request);
  const result = await pool.query<Staff>(`
    SELECT s.id,s.username,s.display_name,s.role,ARRAY(
      SELECT grant_row.permission
      FROM role_permissions grant_row
      WHERE grant_row.role=s.role AND NOT EXISTS (
        SELECT 1 FROM staff_permission_limits account_limit
        WHERE account_limit.staff_id=s.id AND account_limit.permission=grant_row.permission
      )
      ORDER BY grant_row.permission
    ) AS permissions FROM staff s JOIN staff_sessions t ON t.staff_id=s.id
    WHERE s.active AND t.digest=$1 AND t.expires_at>now()`, [digest]);
  const actor = result.rows[0];
  if (!actor) throw new UnauthorizedException();
  if (permission && !actor.permissions.includes(permission)) throw new ForbiddenException();
  if (write && (!request.headers.origin || request.headers.origin !== process.env.WEB_ORIGIN))
    throw new ForbiddenException('Origin tidak sesuai.');
  return actor;
}
