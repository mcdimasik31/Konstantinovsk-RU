import React,{createContext,useContext,useRef,useState} from 'react';
import {Modal,ScrollView} from 'react-native';
import {View} from './SurfaceUI';
import type {AlertButton} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Text} from './Typography';
import {SquircleBackground} from './Squircle';
import {ProButton} from './DesignUI';
import type {Colors} from './designTheme';
type Request={title:string;message:string;buttons:AlertButton[]};
type Show=(title:string,message?:string,buttons?:AlertButton[])=>void;
const Context=createContext<Show>(()=>{});
export const useAppDialog=()=>useContext(Context);
export function AppDialogProvider({c,children}:{c:Colors;children:React.ReactNode}){
 const [request,setRequest]=useState<Request|null>(null),current=useRef<Request|null>(null);
 const show:Show=(title,message='',buttons=[{text:'OK'}])=>{if(current.current)return;const next={title,message,buttons};current.current=next;setRequest(next);};
 const close=(button?:AlertButton)=>{if(!current.current)return;current.current=null;setRequest(null);button?.onPress?.();};
 return <Context.Provider value={show}>{children}<Modal visible={!!request} transparent animationType="fade" onRequestClose={()=>{const cancel=request?.buttons.find(x=>x.style==='cancel');if(cancel||request?.buttons.length===1)close(cancel);}}><SafeAreaView style={{flex:1,justifyContent:'center',padding:22,backgroundColor:'#0009'}}><View style={{backgroundColor:'transparent',borderRadius:32,borderCurve:'continuous',padding:20,gap:12,elevation:6}}><SquircleBackground color={c.card} radius={32}/><Text accessibilityRole="header" style={{color:c.text,fontSize:21,fontWeight:'800'}}>{request?.title}</Text>{!!request?.message&&<ScrollView style={{maxHeight:280}}><Text style={{color:c.text,lineHeight:22}}>{request.message}</Text></ScrollView>}<View style={{flexDirection:request&&request.buttons.length>2?'column':'row',gap:8}}>{request?.buttons.map((b,i)=><ProButton key={i} c={c} style={request.buttons.length<=2?{flex:1}:undefined} label={b.text||'OK'} primary={b.style!=='cancel'} onPress={()=>close(b)}/>)}</View></View></SafeAreaView></Modal></Context.Provider>;
}
