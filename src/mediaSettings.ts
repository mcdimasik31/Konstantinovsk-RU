import {create} from 'zustand';
import * as SecureStore from 'expo-secure-store';
import {validMediaMode,autoMediaAllowed} from './mediaPolicyLogic';
import type {MediaMode} from './mediaPolicyLogic';
import {useNetworkStore} from './networkStore';
const key='konsta.media-mode-v1';
type State={mode:MediaMode;ready:boolean};
export const useMediaSettings=create<State>(()=>({mode:'auto',ready:false}));
let opening:Promise<void>|undefined;
export function initMediaSettings(){if(!opening)opening=SecureStore.getItemAsync(key).then(mode=>{useMediaSettings.setState({mode:validMediaMode(mode)?mode:'auto',ready:true});}).catch(()=>{useMediaSettings.setState({ready:true});});return opening;}
let writing=Promise.resolve();
export async function setMediaMode(mode:MediaMode){await initMediaSettings();if(!validMediaMode(mode))return;const task=writing.then(async()=>{await SecureStore.setItemAsync(key,mode);useMediaSettings.setState({mode,ready:true});});writing=task.catch(()=>{});await task;}
export function mayAutoLoad(){const {mode,ready}=useMediaSettings.getState(),{offline,network}=useNetworkStore.getState();return autoMediaAllowed(mode,offline,network,ready);}
export function useAutoMedia(){const {mode,ready}=useMediaSettings(),offline=useNetworkStore(s=>s.offline),network=useNetworkStore(s=>s.network);return autoMediaAllowed(mode,offline,network,ready);}
