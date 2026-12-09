import React,{useMemo,useState} from 'react';
import {Linking,ScrollView} from 'react-native';
import {Pressable,View} from './SurfaceUI';
import type {TextStyle} from 'react-native';
import {Text} from './Typography';
import {Sheet} from './ExperienceUI';
import {ProButton} from './DesignUI';
import {Icon} from './Icons';
import type {Colors} from './designTheme';
import {chatSpans,externalLink} from './richChatLogic';
import type {Format} from './richChatLogic';
const style:Record<Format,TextStyle>={bold:{fontWeight:'800'},italic:{fontStyle:'italic'},underline:{textDecorationLine:'underline'},strike:{textDecorationLine:'line-through'},code:{fontFamily:'monospace'},quote:{fontStyle:'italic'}};
export function RichChat({body,c,onHold}:{body:string;c:Colors;onHold:()=>void}){
 const spans=useMemo(()=>chatSpans(body),[body]),[link,setLink]=useState<string|null>(null),[error,setError]=useState('');
 const links=Array.from(new Set(spans.flatMap(x=>x.url?[x.url]:[]))).slice(0,3);
 const selected=link?externalLink(link):null;
 const choose=(url:string)=>{setError('');setLink(url);};
 return <View style={{gap:6}}><Text onLongPress={onHold} style={{color:c.text,fontSize:15,lineHeight:21}}>{spans.map((p,i)=><Text key={i} style={p.url?{textDecorationLine:'underline',color:c.dark?'#95C6FF':'#165DAA'}:p.format?style[p.format]:undefined} onPress={p.url?()=>choose(p.url!):undefined}>{p.text}</Text>)}</Text>{links.map(url=>{const parsed=externalLink(url);return parsed?<Pressable key={url} accessibilityRole="link" accessibilityLabel={'Открыть ссылку '+parsed.host} onPress={()=>choose(url)} onLongPress={onHold} style={{padding:10,borderRadius:16,backgroundColor:c.soft,flexDirection:'row',alignItems:'center',gap:9}}><Icon name="link" color={c.muted}/><View style={{flex:1}}><Text numberOfLines={1} style={{color:c.text,fontWeight:'700'}}>{parsed.host}</Text><Text numberOfLines={2} style={{color:c.muted,fontSize:12}}>{parsed.path||'Внешний сайт'}</Text></View></Pressable>:null;})}<Sheet c={c} title="Переход по сторонней ссылке" open={!!selected} onClose={()=>setLink(null)}><Text style={{color:c.text}}>Вы покидаете КОНСТАНТИНОВСК.RU. Проверьте адрес перед переходом.</Text><Text selectable style={{color:c.muted}}>{selected?.url}</Text>{!!error&&<Text style={{color:c.text}}>{error}</Text>}<View style={{flexDirection:'row',gap:8}}><ProButton c={c} style={{flex:1}} label="Подтвердить" primary onPress={()=>{if(selected)void Linking.openURL(selected.url).then(()=>setLink(null)).catch(()=>setError('Не удалось открыть ссылку.'));}}/><ProButton c={c} style={{flex:1}} label="Отказаться" onPress={()=>setLink(null)}/></View></Sheet></View>;
}
export function FormatBar({c,onFormat,disabled}:{c:Colors;onFormat:(format:Format)=>void;disabled:boolean}){
 return <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6,paddingVertical:4}}>{([{key:'bold',label:'Ж',description:'Жирный'},{key:'italic',label:'К',description:'Курсив'},{key:'underline',label:'П',description:'Подчёркнутый'},{key:'strike',label:'З',description:'Зачёркнутый'},{key:'code',label:'</>',description:'Код'},{key:'quote',label:'❝',description:'Цитата'}] as const).map(x=><Pressable key={x.key} accessibilityRole="button" accessibilityLabel={x.description} disabled={disabled} onPress={()=>onFormat(x.key)} style={{minWidth:40,height:35,backgroundColor:c.soft,borderRadius:12,alignItems:'center',justifyContent:'center',paddingHorizontal:6}}><Text style={[{color:c.text,fontSize:15},style[x.key]]}>{x.label}</Text></Pressable>)}</ScrollView>;
}
