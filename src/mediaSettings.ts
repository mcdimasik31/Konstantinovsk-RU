import {create} from 'zustand';
import * as SecureStore from 'expo-secure-store';
import {validMediaMode,autoMediaAllowed,validLinkLimit} from './mediaPolicyLogic';
import type {MediaMode,LinkLimit} from './mediaPolicyLogic';
import {useNetworkStore} from './networkStore';
const key='konsta.media-mode-v1',limitKey='konsta.media-limit-v1';
type State={mode:MediaMode;ready:boolean;limit:LinkLimit};
export const useMediaSettings=create<State>(()=>({mode:'auto',ready:false,limit:240}));
let opening:Promise<void>|undefined;
export function initMediaSettings(){if(!opening)opening=Promise.all([SecureStore.getItemAsync(key),SecureStore.getItemAsync(limitKey)]).then(([mode,raw])=>{const limit=Number(raw);useMediaSettings.setState({mode:validMediaMode(mode)?mode:'auto',limit:validLinkLimit(limit)?limit:240,ready:true});}).catch(()=>{useMediaSettings.setState({ready:true});});return opening;}
let writing=Promise.resolve();
export async function setMediaMode(mode:MediaMode){await initMediaSettings();if(!validMediaMode(mode))return;const task=writing.then(async()=>{await SecureStore.setItemAsync(key,mode);useMediaSettings.setState({mode,ready:true});});writing=task.catch(()=>{});await task;}
export function mayAutoLoad(){const {mode,ready}=useMediaSettings.getState(),{offline,network}=useNetworkStore.getState();return autoMediaAllowed(mode,offline,network,ready);}
export function useAutoMedia(){const mode=useMediaSettings(s=>s.mode),ready=useMediaSettings(s=>s.ready),offline=useNetworkStore(s=>s.offline),network=useNetworkStore(s=>s.network);return autoMediaAllowed(mode,offline,network,ready);}

export async function setLinkLimit(limit:LinkLimit){await initMediaSettings();if(!validLinkLimit(limit))return;const task=writing.then(async()=>{await SecureStore.setItemAsync(limitKey,String(limit));useMediaSettings.setState({limit});});writing=task.catch(()=>{});await task;}
