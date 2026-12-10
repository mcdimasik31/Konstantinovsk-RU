import React,{useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {View,Pressable} from './SurfaceUI';
import {Text} from './Typography';
import {ProButton} from './DesignUI';
import {Sheet} from './ExperienceUI';
import * as DocumentPicker from 'expo-document-picker';
import {useAudioPlayer,useAudioPlayerStatus} from 'expo-audio';
import type {Colors} from './designTheme';
type Track={name:string;uri:string};
const time=(n:number)=>{const s=Math.max(0,Math.floor(Number.isFinite(n)?n:0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
function Player({c,track,onNext,onPrevious}:{c:Colors;track:Track;onNext:()=>void;onPrevious:()=>void}){
 const player=useAudioPlayer(track.uri),status=useAudioPlayerStatus(player),[width,setWidth]=useState(0),[repeat,setRepeat]=useState(false),ended=useRef(false);
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s!=='active')player.pause();});return()=>sub.remove();},[player]);
 useEffect(()=>{if(!status.didJustFinish){ended.current=false;return;}if(ended.current)return;ended.current=true;if(repeat)void player.seekTo(0).then(()=>player.play()).catch(()=>{});else onNext();},[status.didJustFinish,repeat]);
 const duration=Number.isFinite(status.duration)?status.duration:0,p=duration>0?Math.max(0,Math.min(1,status.currentTime/duration)):0;
 return <View style={{gap:12,padding:16,borderRadius:24,backgroundColor:c.soft}}><Text style={{color:c.text,fontSize:21,fontWeight:'800'}}>{track.name}</Text><Pressable accessibilityRole="adjustable" accessibilityLabel="Позиция трека" accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>void player.seekTo(Math.max(0,Math.min(duration,status.currentTime+(e.nativeEvent.actionName==='increment'?10:-10)))).catch(()=>{})} onLayout={e=>setWidth(e.nativeEvent.layout.width)} onPress={e=>{if(width>0&&duration>0)void player.seekTo(Math.max(0,Math.min(duration,duration*e.nativeEvent.locationX/width))).catch(()=>{});}} style={{height:32,justifyContent:'center'}}><View pointerEvents="none" style={{height:6,borderRadius:3,backgroundColor:c.line}}><View style={{height:6,borderRadius:3,backgroundColor:c.accent,width:(Math.round(p*100)+'%') as `${number}%`}}/></View></Pressable><Text style={{color:c.muted}}>{time(status.currentTime)} / {time(duration)}</Text><View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}><ProButton c={c} label="Назад" onPress={onPrevious}/><ProButton c={c} label={status.playing?'Пауза':'Играть'} icon={status.playing?'pause':'play'} primary onPress={()=>{if(status.playing)player.pause();else if(status.didJustFinish)void player.seekTo(0).then(()=>player.play()).catch(()=>{});else player.play();}}/><ProButton c={c} label="Дальше" onPress={onNext}/><ProButton c={c} label="Повтор" primary={repeat} onPress={()=>setRepeat(v=>!v)}/></View></View>;
}
export function MusicPro({c,open,onClose}:{c:Colors;open:boolean;onClose:()=>void}){
 const [tracks,setTracks]=useState<Track[]>([]),[index,setIndex]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false);
 const choose=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{const result=await DocumentPicker.getDocumentAsync({type:'audio/*',multiple:true,copyToCacheDirectory:false});if(!result.canceled)setTracks(old=>Array.from(new Map([...old,...result.assets.map(a=>({name:a.name,uri:a.uri}))].map(t=>[t.uri,t])).values()).slice(0,100));}catch{setError('Не удалось открыть аудиофайл.');}finally{lock.current=false;setBusy(false);}};
 return <Sheet c={c} title="Музыка PRO" open={open} onClose={onClose}><Text style={{color:c.muted}}>Локальные аудиофайлы. Ничего не загружается на сервер.</Text><ProButton c={c} label="Добавить аудиофайлы" icon="plus" disabled={busy} onPress={()=>void choose()}/>{open&&tracks[index]&&<Player key={tracks[index].uri} c={c} track={tracks[index]} onPrevious={()=>setIndex(v=>Math.max(0,v-1))} onNext={()=>setIndex(v=>Math.min(tracks.length-1,v+1))}/>}<Text style={{color:c.text,fontWeight:'800'}}>Очередь · {tracks.length}</Text>{tracks.map((t,i)=><ProButton key={t.uri} c={c} label={t.name} primary={i===index} onPress={()=>setIndex(i)}/>)}{tracks.length>0&&<ProButton c={c} label="Очистить очередь" onPress={()=>{setTracks([]);setIndex(0);}}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}</Sheet>;
}
