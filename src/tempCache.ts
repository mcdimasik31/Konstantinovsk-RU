import {File,Paths} from 'expo-file-system';
import {staleTemporaryFile} from './mediaPolicyLogic';
// Never remove arbitrary cache files or recently created files; only known app-owned temporary exports/downloads.
export function cleanTemporaryFiles(){let count=0,bytes=0;try{for(const entry of Paths.cache.list()){if(!(entry instanceof File)||!staleTemporaryFile(entry.name,entry.modificationTime))continue;try{const size=entry.size||0;entry.delete();count++;bytes+=size;}catch{}}}catch{}return {count,bytes};}
