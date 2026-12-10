export type Track={id:string;name:string;extension:string;size:number};
export type Playlist={name:string;tracks:Track[]};
export type MusicLibrary={tracks:Track[];playlists:Playlist[];index:number;repeat:boolean;background:boolean};
export const emptyLibrary=():MusicLibrary=>({tracks:[],playlists:[],index:0,repeat:false,background:true});
export const MAX_MUSIC_BYTES=250*1024*1024;
export const MAX_TRACK_BYTES=50*1024*1024;
export const validMusicOwner=(owner:string)=>owner==='guest'||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner);
export function audioExtension(name:string){const ext=name.split('.').pop()?.toLowerCase();return ext&&['mp3','m4a','aac','wav','ogg','opus','flac','amr','aiff','wma','mp4'].includes(ext)?ext:null;}
export function validTrack(v:unknown):v is Track{if(!v||typeof v!=='object')return false;const t=v as Track;return typeof t.id==='string'&&validMusicOwner(t.id)&&t.id!=='guest'&&typeof t.name==='string'&&t.name.length>0&&t.name.length<=180&&typeof t.extension==='string'&&audioExtension('x.'+t.extension)===t.extension&&Number.isSafeInteger(t.size)&&t.size>0&&t.size<=MAX_TRACK_BYTES;}
function tracks(value:unknown):Track[]{return Array.isArray(value)?Array.from(new Map(value.filter(validTrack).map(t=>[t.id,t])).values()).slice(0,100):[];}
export function normalizeLibrary(value:unknown):MusicLibrary{
 const raw=value&&typeof value==='object'?value as Partial<MusicLibrary>:{};
 const queue=tracks(raw.tracks),playlists=Array.isArray(raw.playlists)?raw.playlists.filter(p=>p&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=60).slice(0,20).map(p=>({name:p.name.trim(),tracks:tracks(p.tracks)})):[];
 return {tracks:queue,playlists,index:Number.isInteger(raw.index)?Math.max(0,Math.min(queue.length-1,raw.index!)):0,repeat:raw.repeat===true,background:raw.background!==false};
}
export function usedMusicIds(library:MusicLibrary){return new Set([...library.tracks,...library.playlists.flatMap(p=>p.tracks)].map(t=>t.id));}
