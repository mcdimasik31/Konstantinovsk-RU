import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Platform} from 'react-native';
import {View,Pressable} from './SurfaceUI';
import * as Location from 'expo-location';
import {Text,TextInput} from './Typography';
import {ProButton} from './DesignUI';
import {Icon} from './Icons';
import type {Colors} from './designTheme';
const city='Константиновск',prefix=city+', ';
export type AddressMatch={label:string;latitude:number;longitude:number};
export function CityAddress({c,value,onChange,disabled,onMatch}:{c:Colors;value:string;onChange:(v:string)=>void;disabled:boolean;onMatch?:(match:AddressMatch|null)=>void}){
 const local=value===city?'':value.startsWith(prefix)?value.slice(prefix.length):value;
 const [rows,setRows]=useState<AddressMatch[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[permission,setPermission]=useState(false);
 const epoch=useRef(0),last=useRef(''),inFlight=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;void Location.getForegroundPermissionsAsync().then(p=>{if(alive.current)setPermission(p.granted);}).catch(()=>{});return()=>{alive.current=false;epoch.current++;};},[]);
 const search=async(interactive:boolean)=>{
 const q=local.trim();if(q.length<4||!/[0-9]/.test(q)||inFlight.current||(!interactive&&last.current===q))return;
 const token=++epoch.current;inFlight.current=true;setBusy(true);setError('');setRows([]);
 try{
 let p=await Location.getForegroundPermissionsAsync();
 if(!p.granted&&interactive&&p.canAskAgain)p=await Location.requestForegroundPermissionsAsync();
 if(!alive.current||epoch.current!==token)return;
 setPermission(p.granted);
 if(!p.granted&&Platform.OS==='android'){if(interactive)setError('Разрешите геолокацию для поиска адресов или введите адрес вручную.');return;}
 last.current=q;
 const hits=await Location.geocodeAsync('Россия, Ростовская область, '+prefix+q);
 const result:AddressMatch[]=[];
 for(const point of hits.slice(0,4)){
 if(!alive.current||epoch.current!==token)return;
 if(Math.abs(point.latitude-47.5811)>.09||Math.abs(point.longitude-41.0934)>.12)continue;
 const addresses=await Location.reverseGeocodeAsync(point);
 for(const a of addresses){
 if(![a.city,a.subregion,a.district].some(v=>typeof v==='string'&&/^(константиновск|konstantinovsk)$/i.test(v.trim())))continue;
 if(!a.street||!a.streetNumber)continue;
 const label=prefix+a.street+', '+a.streetNumber;
 if(!result.some(r=>r.label===label))result.push({label,latitude:point.latitude,longitude:point.longitude});
 }
 }
 if(!alive.current||epoch.current!==token)return;
 setRows(result);if(!result.length)setError('Подтверждённый адрес не найден. Можно уточнить улицу и номер дома или оставить ручной адрес.');
 }catch{if(alive.current&&epoch.current===token)setError('Служба поиска адресов недоступна. Адрес можно ввести вручную.');}
 finally{inFlight.current=false;if(alive.current)setBusy(false);}
 };
 useEffect(()=>{if(!permission||disabled||local.trim().length<4||!/[0-9]/.test(local)||last.current===local.trim())return;const t=setTimeout(()=>void search(false),900);return()=>clearTimeout(t);},[local,permission,disabled,busy]);
 return <View style={{gap:7}}><Text style={{color:c.muted,fontSize:13}}>Город</Text><View style={{flexDirection:'row',alignItems:'center',gap:7,borderRadius:18,backgroundColor:c.soft,padding:12}}><Icon name="places" color={c.muted}/><Text style={{color:c.text,fontWeight:'700'}}>{city}, Ростовская область</Text></View><TextInput value={local} onChangeText={v=>{epoch.current++;last.current='';setRows([]);setError('');onMatch?.(null);onChange(v.trim()?prefix+v:city);}} editable={!disabled} accessibilityLabel="Улица и номер дома" placeholder="Улица, номер дома" placeholderTextColor={c.muted} maxLength={180} style={{padding:13,color:c.text,borderColor:c.line,borderWidth:1,borderRadius:20,backgroundColor:c.subtle}}/><ProButton c={c} label="Найти адрес" icon="search" disabled={disabled||busy||local.trim().length<4||!/[0-9]/.test(local)} onPress={()=>void search(true)}/>{busy&&<ActivityIndicator color={c.muted}/>}{rows.map(r=><Pressable key={r.label} accessibilityRole="button" disabled={disabled} onPress={()=>{epoch.current++;last.current=r.label.slice(prefix.length).trim();setRows([]);setError('');onChange(r.label);onMatch?.(r);}} style={{flexDirection:'row',alignItems:'center',gap:8,padding:12,borderRadius:20,backgroundColor:c.card,borderWidth:1,borderColor:c.line}}><Icon name="places" color={c.accent}/><Text style={{color:c.text,flex:1}}>{r.label}</Text></Pressable>)}{!!error&&<Text style={{color:c.muted,fontSize:12}}>{error}</Text>}</View>;
}
