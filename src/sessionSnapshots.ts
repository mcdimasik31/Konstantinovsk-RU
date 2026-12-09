import {supabase} from './backend';
import {createSnapshotStore} from './snapshotStore';
const store=createSnapshotStore();
supabase?.auth.onAuthStateChange((_event,session)=>store.setOwner(session?.user.id??null));
export const readSnapshot=store.read;
export const clearSnapshot=store.clear;
export const freshSnapshot=store.fresh;
