import {Directory,File,Paths} from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import {emptyLibrary,normalizeLibrary,validMusicOwner,validTrack,audioExtension,MAX_MUSIC_BYTES,MAX_TRACK_BYTES,usedMusicIds} from './musicLogic';
import type {Track,MusicLibrary} from './musicLogic';
let opening:Promise<SQLite.SQLiteDatabase>|undefined;
async function database(){if(!opening)opening=(async()=>{const db=await SQLite.openDatabaseAsync('konsta-music.db');await db.execAsync('CREATE TABLE IF NOT EXISTS music_library (owner TEXT PRIMARY KEY, payload TEXT NOT NULL)');return db;})().catch(e=>{opening=undefined;throw e;});return opening;}
function folder(owner:string){if(!validMusicOwner(owner))throw Error('Недопустимый аккаунт');return new Directory(Paths.document,'kr-music',owner);}
function asset(owner:string,t:Track){if(!validTrack(t))throw Error('Недопустимый файл');return new File(folder(owner),t.id+'.'+t.extension);}
export function musicUri(owner:string,t:Track){return asset(owner,t).uri;}
export async function readMusic(owner:string):Promise<MusicLibrary>{if(!validMusicOwner(owner))throw Error('Недопустимый аккаунт');const row=await (await database()).getFirstAsync<{payload:string}>('SELECT payload FROM music_library WHERE owner=?',owner);let result=emptyLibrary();if(row){try{result=normalizeLibrary(JSON.parse(row.payload));}catch{}}const exists=(t:Track)=>{try{return asset(owner,t).exists;}catch{return false;}};result.tracks=result.tracks.filter(exists);result.playlists=result.playlists.map(p=>({...p,tracks:p.tracks.filter(exists)}));result.index=Math.max(0,Math.min(result.index,result.tracks.length-1));return result;}
let writes=Promise.resolve();
export function saveMusic(owner:string,value:MusicLibrary){if(!validMusicOwner(owner))return Promise.reject(Error('Недопустимый аккаунт'));const payload=JSON.stringify(normalizeLibrary(value));const task=writes.then(async()=>{await (await database()).runAsync('INSERT OR REPLACE INTO music_library(owner,payload) VALUES (?,?)',owner,payload);});writes=task.catch(()=>{});return task;}
export function importMusic(owner:string,source:{name:string;uri:string;size?:number}):Track{
 const extension=audioExtension(source.name);if(!extension)throw Error('Формат аудио не поддерживается.');
 const input=new File(source.uri),size=input.size;if(!size||size>MAX_TRACK_BYTES)throw Error('Трек должен быть не больше 50 МБ.');
 const dir=folder(owner);dir.create({idempotent:true,intermediates:true});
 const used=dir.list().reduce((n,f)=>n+(f instanceof File?f.size||0:0),0);if(used+size>MAX_MUSIC_BYTES)throw Error('Лимит музыкальной библиотеки — 250 МБ.');
 const t={id:Crypto.randomUUID(),name:source.name.trim().slice(0,180)||'Аудиофайл',extension,size},target=asset(owner,t);
 try{input.copy(target);if(!target.exists||target.size!==size)throw Error('Файл скопирован не полностью.');return t;}catch(e){try{if(target.exists)target.delete();}catch{}throw e;}
}
export async function pruneMusic(owner:string,value:MusicLibrary){await saveMusic(owner,value);const keep=usedMusicIds(value),dir=folder(owner);let removed=0;if(!dir.exists)return removed;for(const entry of dir.list()){if(!(entry instanceof File))continue;const match=entry.name.match(/^([0-9a-f-]{36})\.([a-z0-9]+)$/i);if(!match||!validMusicOwner(match[1])||!audioExtension('x.'+match[2])||keep.has(match[1]))continue;try{entry.delete();removed++;}catch{}}return removed;}
