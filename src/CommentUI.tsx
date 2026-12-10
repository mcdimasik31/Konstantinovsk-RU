import React,{useEffect,useState} from 'react';
import {Image} from 'expo-image';
import {useAppDialog} from './AppDialog';
import {ui} from './designTokens';
import {View,Pressable} from './SurfaceUI';
import {Text} from './Typography';
import {Icon} from './Icons';
import {Avatar} from './DesignUI';
import {queuedAvatar} from './mediaCache';
import {mediaPath} from './profileLogic';
import type {Colors} from './designTheme';
export type CommentItem={id:string;author_id:string;author_name:string;body:string;created_at:string};
export function CommentRow({c,item,onDelete,busy=false}:{c:Colors;item:CommentItem;onDelete?:()=>void;busy?:boolean}){
 const alert=useAppDialog();
 const [url,setUrl]=useState('');
 useEffect(()=>{let alive=true;setUrl('');if(item.author_id)void queuedAvatar(mediaPath(item.author_id,'avatar')).then(v=>{if(alive)setUrl(v);}).catch(()=>{});return()=>{alive=false;};},[item.author_id]);
 return <View style={{backgroundColor:c.soft,borderRadius:22,padding:12,flexDirection:'row',gap:10,alignItems:'flex-start'}}>
 {url?<Image source={{uri:url}} cachePolicy="memory" style={{width:40,height:40,borderRadius:13}} onError={()=>setUrl('')}/>:<Avatar c={c} name={item.author_name} size={40}/>}
 <View style={{flex:1,gap:5}}><Text style={{color:c.text,fontWeight:'800'}}>{item.author_name}</Text><Text style={{color:c.text,lineHeight:21}}>{item.body}</Text><Text style={{color:c.muted,fontSize:ui.caption}}>{new Date(item.created_at).toLocaleString('ru-RU')}</Text></View>
 {onDelete&&<Pressable accessibilityRole="button" accessibilityLabel="Удалить комментарий для всех" disabled={busy} onPress={()=>alert('Удалить комментарий?','Комментарий исчезнет у всех пользователей.',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:onDelete}])} style={{width:ui.iconButton,height:ui.iconButton,borderRadius:ui.iconRadius,backgroundColor:c.card,alignItems:'center',justifyContent:'center'}}><Icon name="trash" color={c.muted}/></Pressable>}
 </View>;
}
