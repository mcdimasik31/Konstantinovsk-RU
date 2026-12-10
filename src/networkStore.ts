import {create} from 'zustand';
import {connectionState} from './connectionLogic';
import type {Reachability} from './connectionLogic';
type NetworkState={offline:boolean;network:string;setNetwork:(network:string)=>void;updateConnection:(state:Reachability)=>void;setOffline:(value:boolean)=>void};
export const useNetworkStore=create<NetworkState>()(set=>({offline:false,network:'unknown',updateConnection:next=>set(state=>{const value=connectionState(state,next);return state.offline===value.offline&&state.network===value.network?state:value;}),setNetwork:network=>set(state=>state.network===network?state:{network}),setOffline:offline=>set(state=>state.offline===offline?state:{offline})}));
export const useOffline=()=>useNetworkStore(state=>state.offline);
