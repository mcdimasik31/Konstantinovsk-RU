import React,{useEffect,useState} from 'react';
import {Image} from 'expo-image';
import {Alert} from 'react-native';
import {View,Pressable} from './SurfaceUI';
import {Text} from './Typography';
import {Icon} from './Icons';
import {Avatar} from './DesignUI';
import {mediaUrl} from './mediaCache';
import {mediaPath} from './profileLogic';
import type {Colors} from './designTheme';
export type CommentItem={id:string;author_id:string;author_name:string;body:string;created_at:string};
export function CommentRow({c,item,onDelete,busy=false}:{c:Colors;item:CommentItem;onDelete?:()=>void;busy?:boolean}){
 const [url,setUrl]=useState('');
 useEffect(()=>{let alive=true;setUrl('');if(item.author_id)void mediaUrl('kr-profile-media',mediaPath(item.author_id,'avatar')).then(v=>{if(alive)setUrl(v);}).catch(()=>{});return()=>{alive=false;};},[item.author_id]);
 return <View style={{backgroundColor:c.soft,borderRadius:22,padding:12,flexDirection:'row',gap:10,alignItems:'flex-start'}}>
 {url?<Image source={{uri:url}} cachePolicy="memory" style={{width:40,height:40,borderRadius:13}} onError={()=>setUrl('')}/>:<Avatar c={c} name={item.author_name} size={40}/>}
 <View style={{flex:1,gap:5}}><Text style={{color:c.text,fontWeight:'800'}}>{item.author_name}</Text><Text style={{color:c.text,lineHeight:21}}>{item.body}</Text><Text style={{color:c.muted,fontSize:11}}>{new Date(item.created_at).toLocaleString('ru-RU')}</Text></View>
 {onDelete&&<Pressable accessibilityRole="button" accessibilityLabel="Удалить комментарий для всех" disabled={busy} onPress={()=>Alert.alert('Удалить комментарий?','Комментарий исчезнет у всех пользователей.',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:onDelete}])} style={{width:40,height:40,borderRadius:15,backgroundColor:c.card,alignItems:'center',justifyContent:'center'}}><Icon name="trash" color={c.muted}/></Pressable>}
 </View>;
}
