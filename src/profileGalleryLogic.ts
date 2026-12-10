export type GalleryRecord={id:string;media:string;media_key:string;photo_keys?:string[]};
export function photoKeys(p:GalleryRecord){return p.media==='image'?Array.from(new Set((p.photo_keys??[p.media_key]).filter(Boolean))):[];}
export function photoTiles<T extends GalleryRecord>(rows:T[]){return rows.flatMap(record=>photoKeys(record).map(key=>({key,record})));}
export function toggleRecord(ids:string[],id:string){return ids.includes(id)?ids.filter(x=>x!==id):ids.length<20?[...ids,id]:ids;}
