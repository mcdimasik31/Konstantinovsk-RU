import React from 'react';
import {View} from './SurfaceUI';
import {Text,TextInput} from './Typography';
import {Icon} from './Icons';
import type {Colors} from './designTheme';
const city='Константиновск',prefix=city+', ';
export function CityAddress({c,value,onChange,disabled}:{c:Colors;value:string;onChange:(v:string)=>void;disabled:boolean}){
 const local=value===city?'':value.startsWith(prefix)?value.slice(prefix.length):value;
 return <View style={{gap:7}}><Text style={{color:c.muted,fontSize:13}}>Город</Text><View style={{flexDirection:'row',alignItems:'center',gap:7,borderRadius:18,backgroundColor:c.soft,padding:12}}><Icon name="places" color={c.muted}/><Text style={{color:c.text,fontWeight:'700'}}>{city}, Ростовская область</Text></View><TextInput value={local} onChangeText={v=>onChange(v.trim()?prefix+v:city)} editable={!disabled} accessibilityLabel="Улица и номер дома" placeholder="Улица, номер дома" placeholderTextColor={c.muted} maxLength={180} style={{padding:13,color:c.text,borderColor:c.line,borderWidth:1,borderRadius:20,backgroundColor:c.subtle}}/></View>;
}
