import {create} from 'zustand';
type NetworkState={offline:boolean;network:string;setNetwork:(network:string)=>void;setOffline:(value:boolean)=>void};
export const useNetworkStore=create<NetworkState>()(set=>({offline:false,network:'unknown',setNetwork:network=>set(state=>state.network===network?state:{network}),setOffline:offline=>set(state=>state.offline===offline?state:{offline})}));
export const useOffline=()=>useNetworkStore(state=>state.offline);
