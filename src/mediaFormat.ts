// Shallow format checks before upload; not a substitute for server-side content inspection.
export function validMediaHeader(bytes:ArrayBuffer,kind:string){
 const b=new Uint8Array(bytes,0,Math.min(bytes.byteLength,4096));
 if(kind==='image')return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 if(kind==='document')return b.length>=5&&String.fromCharCode(...b.slice(0,5))==='%PDF-';
 if(kind!=='video'&&kind!=='voice')return false;
 // ISO BMFF: permit leading free/skip/wide boxes; a valid ftyp must occur before payload.
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 for(let offset=0;offset+8<=b.length;){const length=view.getUint32(offset),type=String.fromCharCode(...b.slice(offset+4,offset+8));
  if(type==='ftyp')return length>=16&&length<=bytes.byteLength-offset&&offset+16<=b.length;
  if(!['free','skip','wide'].includes(type)||length<8||offset+length>b.length)return false;
  offset+=length;
 }
 return false;
}
