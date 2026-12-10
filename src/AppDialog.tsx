import React,{createContext,useContext,useRef,useState} from 'react';
import {Modal,ScrollView,useWindowDimensions} from 'react-native';
import {View} from './SurfaceUI';
import type {AlertButton} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Text} from './Typography';
import {SquircleBackground} from './Squircle';
import {ui,sheetMetrics} from './designTokens';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ActionRow,ProButton,useReducedMotion} from './DesignUI';
import type {Colors} from './designTheme';
type Request={title:string;message:string;buttons:AlertButton[]};
type Show=(title:string,message?:string,buttons?:AlertButton[])=>void;
const Context=createContext<Show>(()=>{});
export const useAppDialog=()=>useContext(Context);
export function AppDialogProvider({c,children}:{c:Colors;children:React.ReactNode}){
 const {width,height}=useWindowDimensions(),insets=useSafeAreaInsets(),reduced=useReducedMotion(),metrics=sheetMetrics(width-32,height,insets.top,insets.bottom);
 const [request,setRequest]=useState<Request|null>(null),current=useRef<Request|null>(null);
 const show:Show=(title,message='',buttons=[{text:'OK'}])=>{if(current.current)return;const next={title,message,buttons};current.current=next;setRequest(next);};
 const close=(button?:AlertButton)=>{if(!current.current)return;current.current=null;setRequest(null);button?.onPress?.();};
 return <Context.Provider value={show}>{children}<Modal visible={!!request} transparent animationType={reduced?"none":"fade"} onRequestClose={()=>{const cancel=request?.buttons.find(x=>x.style==='cancel');if(cancel||request?.buttons.length===1)close(cancel);}}><SafeAreaView style={{flex:1,justifyContent:'center',padding:16,backgroundColor:'#0009'}}><View style={{backgroundColor:'transparent',borderRadius:32,borderCurve:'continuous',padding:20,gap:ui.sectionGap,width:metrics.width,maxHeight:metrics.maxHeight,alignSelf:'center'}}><SquircleBackground color={c.card} radius={32}/><Text accessibilityRole="header" style={{color:c.text,fontSize:ui.title,fontWeight:'800'}}>{request?.title}</Text>{!!request?.message&&<ScrollView style={{flexShrink:1}}><Text style={{color:c.text,lineHeight:22}}>{request.message}</Text></ScrollView>}<ActionRow maxColumns={request&&request.buttons.length>2?1:2}>{request?.buttons.map((b,i)=><ProButton key={i} c={c} label={b.text||'OK'} danger={b.style==='destructive'} primary={b.style!=='cancel'&&b.style!=='destructive'} onPress={()=>close(b)}/>)}</ActionRow></View></SafeAreaView></Modal></Context.Provider>;
}
