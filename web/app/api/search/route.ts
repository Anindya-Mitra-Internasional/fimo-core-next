import {RequestError} from '@/lib/request-error';
import {results} from '@/lib/platform';
export async function GET(req:Request){
  const q=(new URL(req.url).searchParams.get('q')??'').trim().slice(0,160);
  try {return Response.json(await results(q),{headers:{'Cache-Control':'private, no-store'}});}catch(error){if(error instanceof RequestError)return Response.json({message:error.message},{status:error.status});throw error;}
}
