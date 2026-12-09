import {results} from '@/lib/platform';
export async function GET(req:Request){
  const q=(new URL(req.url).searchParams.get('q')??'').trim().slice(0,160);
  return Response.json(await results(q),{headers:{'Cache-Control':'private, no-store'}});
}
