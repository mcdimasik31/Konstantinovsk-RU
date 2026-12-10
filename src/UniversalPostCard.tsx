import React,{useEffect,useRef,useState} from 'react';
import {useMediaRefresh} from './mediaRefresh';
import {Image} from 'expo-image';
import {View,Pressable} from './SurfaceUI';
import {Text} from './Typography';
import {Avatar} from './DesignUI';
import {BadgeName} from './GovernanceUI';
import {Icon} from './Icons';
import {Sheet} from './ExperienceUI';
import type {MenuAction} from './ExperienceUI';
import {mediaUrl} from './mediaCache';
import {longText} from './experienceLogic';
import {textParts} from './publicationLogic';
import type {Colors} from './designTheme';
import type {BadgeColor} from './governanceLogic';
export function PostText({c,body}:{c:Colors;body:string}){const [expanded,setExpanded]=useState(false);const lengthy=longText(body);useEffect(()=>setExpanded(false),[body]);if(!body)return null;return <View style={{gap:5}}><Text numberOfLines={lengthy&&!expanded?4:undefined} style={{color:c.text,fontSize:15,lineHeight:22}}>{textParts(body).map((part,i)=><Text key={i} style={{fontWeight:part.bold?'700':'400'}}>{part.text}</Text>)}</Text>{lengthy&&<Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} style={{minHeight:36,justifyContent:'center'}}><Text style={{color:c.muted,fontWeight:'700'}}>{expanded?'Свернуть':'Показать ещё'}</Text></Pressable>}</View>;}
export function PostMenu({c,items,disabled=false}:{c:Colors;items:MenuAction[];disabled?:boolean}){const [open,setOpen]=useState(false);if(!items.length)return null;return <><Pressable accessibilityRole="button" accessibilityLabel="Действия публикации" disabled={disabled} onPress={()=>setOpen(true)} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Icon name="more" color={c.muted}/></Pressable><Sheet c={c} title="Публикация" open={open} onClose={()=>setOpen(false)}>{items.map(a=><Pressable key={a.label} accessibilityRole="button" disabled={disabled} onPress={()=>{setOpen(false);a.onPress();}} style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:48,paddingHorizontal:12,borderRadius:18,backgroundColor:c.soft}}><View style={{width:24,height:24,alignItems:'center',justifyContent:'center'}}><Icon name={a.icon} color={a.danger?'#E77979':c.text}/></View><Text style={{flex:1,color:a.danger?'#E77979':c.text,fontSize:14,includeFontPadding:false}}>{a.label}</Text></Pressable>)}</Sheet></>;}
export function UniversalPostCard({c,name,avatarKey,avatarBucket='kr-profile-media',badge,subtitle,date,pinned=false,edited=false,headerAction,avatarOverride,selected=false,body,media,extra,actions,children}:{c:Colors;name:string;avatarKey?:string;avatarBucket?:string;badge?:BadgeColor;subtitle?:string;date:string;pinned?:boolean;edited?:boolean;headerAction?:React.ReactNode;avatarOverride?:React.ReactNode;selected?:boolean;body:string;media?:React.ReactNode;extra?:React.ReactNode;actions?:React.ReactNode;children?:React.ReactNode}){
 const [asset,setAsset]=useState<{key:string;url:string}|null>(null),serial=useRef(0),running=useRef(false),identity=avatarBucket+'/'+(avatarKey||''),url=asset?.key===identity?asset.url:'';
 useEffect(()=>{serial.current++;running.current=false;setAsset(null);return()=>{serial.current++;};},[identity]);
 useMediaRefresh(!!avatarKey&&!avatarOverride,identity,()=>{if(!avatarKey||running.current)return;const ticket=serial.current;running.current=true;void mediaUrl(avatarBucket,avatarKey).then(v=>{if(ticket===serial.current)setAsset({key:identity,url:v});}).catch(()=>{}).finally(()=>{if(ticket===serial.current)running.current=false;});});
 return <View style={{borderRadius:28,borderWidth: selected?2:1,borderColor:selected?c.accent:c.line,backgroundColor:c.card,padding:12,gap:10}}>{children}<View style={{flexDirection:'row',alignItems:'center',gap:10}}>{avatarOverride??(url?<Image source={{uri:url}} cachePolicy="memory" style={{width:44,height:44,borderRadius:17}}/>:<Avatar c={c} name={name} size={44}/>)}<View style={{flex:1,minWidth:0,gap:3}}><BadgeName c={c} name={name} color={badge} size={15} maxLines={2}/>{!!subtitle&&<Text numberOfLines={1} style={{color:c.muted,fontSize:12}}>{subtitle}</Text>}<Text style={{color:c.muted,fontSize:12}}>{new Date(date).toLocaleString('ru-RU')}{edited?' · изменено':''}{pinned?' · закреплено':''}</Text></View>{headerAction}</View>{media}<PostText c={c} body={body}/>{extra}{actions&&<View style={{borderTopWidth:1,borderColor:c.line,paddingTop:4,gap:4}}>{actions}</View>}</View>;
}
