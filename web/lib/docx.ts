// Templates are trusted, ordinary single-disk DOCX archives. Keep all unchanged
// parts byte-for-byte, including relationships, images and their compression.
export async function editDocument(template:ArrayBuffer, edit:(xml:string)=>string) {
  const bytes=new Uint8Array(template), view=new DataView(template);
  let end=bytes.length-22;
  while(end>=0 && view.getUint32(end,true)!==0x06054b50) end--;
  if(end<0)throw new Error('Template DOCX tidak valid.');
  let central=view.getUint32(end+16,true), offset=0, found=false;
  const count=view.getUint16(end+10,true);
  const localParts:BlobPart[]=[], records:Uint8Array<ArrayBuffer>[]=[];
  for(let i=0;i<count;i++){
    if(view.getUint32(central,true)!==0x02014b50)throw new Error('Direktori template tidak valid.');
    const nameLength=view.getUint16(central+28,true);
    const recordLength=46+nameLength+view.getUint16(central+30,true)+view.getUint16(central+32,true);
    const record=bytes.slice(central,central+recordLength), info=new DataView(record.buffer);
    const local=info.getUint32(42,true);
    const dataAt=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
    const header=bytes.slice(local,dataAt), fields=new DataView(header.buffer);
    let data=bytes.slice(dataAt,dataAt+info.getUint32(20,true));
    const name=new TextDecoder().decode(record.subarray(46,46+nameLength));
    if(name==='word/document.xml'){
      const plain=info.getUint16(10,true)===0 ? data.buffer : await new Response(
        new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      data=new TextEncoder().encode(edit(new TextDecoder().decode(plain)));
      let crc=0xffffffff;
      for(const byte of data){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
      fields.setUint16(8,0,true);info.setUint16(10,0,true);
      info.setUint32(16,(~crc)>>>0,true);
      info.setUint32(20,data.length,true);info.setUint32(24,data.length,true); found=true;
    }
    // Sizes are explicit, so streaming data descriptors are unnecessary.
    fields.setUint16(6,fields.getUint16(6,true)&~8,true);
    info.setUint16(8,info.getUint16(8,true)&~8,true);
    for(const start of [16,20,24]) fields.setUint32(start-2,info.getUint32(start,true),true);
    info.setUint32(42,offset,true);
    localParts.push(header,data);records.push(record);offset+=header.length+data.length;
    central+=recordLength;
  }
  if(!found)throw new Error('Isi dokumen template tidak terbaca.');
  const footer=bytes.slice(end), final=new DataView(footer.buffer);
  final.setUint32(12,records.reduce((sum,r)=>sum+r.length,0),true);
  final.setUint32(16,offset,true);
  return new Blob([...localParts,...records,footer],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
