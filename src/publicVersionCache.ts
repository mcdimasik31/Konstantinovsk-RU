import * as SQLite from 'expo-sqlite';
// Only public release metadata, never accounts, messages, credentials or URLs.
let opening:Promise<SQLite.SQLiteDatabase>|undefined;
async function database(){
 if(!opening)opening=(async()=>{const db=await SQLite.openDatabaseAsync('konsta-public.db');await db.execAsync('CREATE TABLE IF NOT EXISTS release_cache (id INTEGER PRIMARY KEY CHECK(id=1), version TEXT, saved_at INTEGER NOT NULL)');return db;})().catch(error=>{opening=undefined;throw error;});
 return opening;
}
export async function savePublicVersion(version:string|null){
 const db=await database();
 await db.runAsync('INSERT OR REPLACE INTO release_cache (id, version, saved_at) VALUES (1, ?, ?)',version,Date.now());
}
export async function readPublicVersion():Promise<string|null>{
 const row=await (await database()).getFirstAsync<{version:string|null;saved_at:number}>('SELECT version,saved_at FROM release_cache WHERE id=1');
 return row&&Date.now()>=row.saved_at&&Date.now()-row.saved_at<=86400000&&typeof row.version==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(row.version)?row.version:null;
}

export async function prunePublicVersion(){await (await database()).runAsync('DELETE FROM release_cache WHERE saved_at < ? OR saved_at > ?',Date.now()-86400000,Date.now());}
