import {create} from 'zustand';
type NetworkState={offline:boolean;setOffline:(value:boolean)=>void};
export const useNetworkStore=create<NetworkState>()(set=>({offline:false,setOffline:offline=>set(state=>state.offline===offline?state:{offline})}));
export const useOffline=()=>useNetworkStore(state=>state.offline);
