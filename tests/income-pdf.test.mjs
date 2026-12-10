import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {PDFDocument,degrees,PageSizes} from 'pdf-lib';
import {incomePdf} from '../dist/api/income.js';

test('February preview recovers only matching attachment bytes and formats rotated pages as A4 portrait',async t=>{
  const source=await PDFDocument.create();
  const page=source.addPage([800,600]);
  page.drawText('Bukti Februari');
  page.setRotation(degrees(90));
  const bytes=Buffer.from(await source.save());
  const doc={file_name:'bukti.pdf',object_key:'synthetic',version_id:'old',checksum:createHash('sha256').update(bytes).digest('hex')};
  const item={id:'group',referenceNo:'REF-UJI',brandName:'Brand',companyName:'PT Uji',revenueMonth:'2026-02',buses:1,amount:'100',total:'100',subtotal:'100',documents:[doc]};
  Object.assign(process.env,{MINIO_ENDPOINT:'http://127.0.0.1',MINIO_ACCESS_KEY:'test',MINIO_SECRET_KEY:'test'});
  let current=bytes;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(init.method==='HEAD')return new Response();
    if(url.includes('versioning'))return new Response('<Status>Enabled</Status>');
    if(url.includes('versionId'))return new Response(null,{status:404});
    return new Response(current);
  });
  const recovered=await incomePdf('Klaim Februari',[item]);
  assert.deepEqual(recovered.missing,[]);
  const report=await PDFDocument.load(recovered.bytes);
  assert.equal(report.getPageCount(),3);
  for(const p of report.getPages()){
    assert.ok(Math.abs(p.getWidth()-PageSizes.A4[0])<0.01);
    assert.ok(Math.abs(p.getHeight()-PageSizes.A4[1])<0.01);
    assert.equal(p.getRotation().angle,0);
  }
  current=Buffer.from('unrelated content');
  const incomplete=await incomePdf('Klaim Februari',[item]);
  assert.deepEqual(incomplete.missing,['REF-UJI / bukti.pdf']);
  assert.equal((await PDFDocument.load(incomplete.bytes)).getPageCount(),2);
});
