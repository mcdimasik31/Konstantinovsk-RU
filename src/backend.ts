import 'react-native-url-polyfill/auto';
import { createClient, processLock } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

// Two-slot storage: commit the manifest only after every encrypted chunk is written.
const slotKey = (key:string, slot:number, i:number) => key + '.' + slot + '.' + i;
type Manifest = { slot:0|1; count:number; digest?:string };
async function manifest(key:string):Promise<Manifest|null> {
 const raw=await SecureStore.getItemAsync(key+'.manifest'); if(!raw)return null;
 try { const m=JSON.parse(raw); return (m.slot===0||m.slot===1)&&Number.isInteger(m.count)&&m.count>0&&m.count<=256&&(m.digest===undefined||typeof m.digest==='string'&&/^[a-f0-9]{64}$/.test(m.digest))?m:null; } catch {return null;}
}
async function clearSlot(key:string,m:Manifest|null) { if(m)for(let i=0;i<m.count;i++)await SecureStore.deleteItemAsync(slotKey(key,m.slot,i)); }
export const secureStorage = {
 async getItem(key:string) { const m=await manifest(key);if(!m)return null;let result='';for(let i=0;i<m.count;i++){const part=await SecureStore.getItemAsync(slotKey(key,m.slot,i));if(part===null)return null;result+=part;}if(m.digest&&await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,result)!==m.digest)return null;return result; },
 async setItem(key:string,value:string) {
  const previous=await manifest(key);const slot:0|1=previous?.slot===0?1:0;
  // At most 400 Unicode code points per chunk; below 2 KB even with UTF-8.
  const chars=Array.from(value), count=Math.max(1,Math.ceil(chars.length/400));if(count>256)throw Error('Session too large');
  for(let i=0;i<count;i++)await SecureStore.setItemAsync(slotKey(key,slot,i),chars.slice(i*400,(i+1)*400).join(''));
  await SecureStore.setItemAsync(key+'.manifest',JSON.stringify({slot,count,digest:await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,value)}));await clearSlot(key,previous).catch(()=>{});
 },
 async removeItem(key:string) { const m=await manifest(key);await SecureStore.deleteItemAsync(key+'.manifest');await clearSlot(key,m); }
};
const url=process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || '';
const key=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || '';
// Do not accept service-role / secret keys in an Android build.
function safeKey(value:string) {
 if(value.startsWith('sb_publishable_'))return true;
 return false;
}
export const supabase = /^https:\/\/[^\s]+$/.test(url)&&safeKey(key)?createClient(url,key,{auth:{storage:secureStorage,storageKey:'konsta.auth.session',autoRefreshToken:true,persistSession:true,detectSessionInUrl:false,lock:processLock}}):null;


// Read-only check of the actual Auth endpoint. No user data, passwords or tokens are sent.
export async function checkAuthConnection():Promise<string>{
 if(!supabase)return 'Тестовый сервер не настроен в сборке.';
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch(url.replace(/\/+$/,'')+'/auth/v1/settings',{method:'GET',headers:{apikey:key,Accept:'application/json'},signal:controller.signal});
  if(!response.ok)return 'Сервер ответил HTTP '+response.status+'. Проверьте настройки проекта и публичный ключ.';
  const data=await response.json();
  if(!data||typeof data!=='object'||!data.external||typeof data.external.email!=='boolean')return 'Сервер ответил, но не вернул ожидаемые настройки Auth.';
  if(data.disable_signup===true||data.external.email===false)return 'Сервер доступен, но регистрация по почте отключена.';
  return 'Сервер авторизации доступен. Отправка писем SMTP этой проверкой не проверяется.';
 }catch{return 'Не удалось получить ответ от сервера авторизации. Проверьте Wi-Fi, мобильную сеть, VPN и доступность проекта.';}
 finally{clearTimeout(timeout);}
}
