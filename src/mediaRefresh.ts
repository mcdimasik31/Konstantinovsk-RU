import {useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {useNetworkStore} from './networkStore';
import {createRefreshHub} from './performanceLogic';
const hub=createRefreshHub();
const sync=()=>hub.setEnabled(AppState.currentState==='active'&&!useNetworkStore.getState().offline);
AppState.addEventListener('change',sync);useNetworkStore.subscribe((s,p)=>{if(s.offline!==p.offline)sync();});sync();
// Subscribe only while the UI actually needs the item. On resume all subscribers revalidate.
export function useMediaRefresh(enabled:boolean,identity:string,load:()=>void,interval=45000){const current=useRef(load);current.current=load;useEffect(()=>{if(!enabled)return;return hub.subscribe(()=>current.current(),interval);},[enabled,identity,interval]);}
export const activeMediaRefreshers=()=>hub.size();
