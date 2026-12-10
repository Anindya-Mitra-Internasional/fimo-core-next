import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
const objects=new Map();
createServer(async(req,res)=>{
 const uri=new URL(req.url,'http://localhost');
 if(req.method==='HEAD'){res.end();return}
 if(uri.searchParams.has('versioning')){res.end('<Status>Enabled</Status>');return}
 if(uri.searchParams.has('versions')){
   const prefix=uri.searchParams.get('prefix'),path=uri.pathname+'/'+prefix;
   const list=[...objects.keys()].filter(k=>k.startsWith(path)&&k!==path)
     .map(k=>'<Version><Key>'+prefix+'</Key><VersionId>'+k.slice(path.length)+'</VersionId></Version>').join('');
   res.end('<ListVersionsResult>'+list+'</ListVersionsResult>');return;
 }
 const key=uri.pathname;
 if(req.method==='PUT'){
   const chunks=[];for await(const c of req)chunks.push(c);
   const id=randomUUID(),bytes=Buffer.concat(chunks);
   objects.set(key,bytes);objects.set(key+id,bytes);
   res.setHeader('x-amz-version-id',id);res.end();return;
 }
 if(req.method==='DELETE'){objects.delete(key+(uri.searchParams.get('versionId')??''));res.writeHead(204);res.end();return}
 const found=objects.get(key+(uri.searchParams.get('versionId')??''));
 if(found){res.end(found);return}res.writeHead(404);res.end();
}).listen(35126,'127.0.0.1');
