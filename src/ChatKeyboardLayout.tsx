import React,{useEffect,useRef,useState} from 'react';
import {Keyboard,Platform,View,useWindowDimensions} from 'react-native';
// A fullscreen Android Modal may resize itself, or remain edge-to-edge.
// Compensate only for the part of its actual measured bottom covered by IME.
export function ChatKeyboardLayout({children}:{children:React.ReactNode}){
 const ref=useRef<View>(null),[inset,setInset]=useState(0),top=useRef<number|null>(null),alive=useRef(true);
 const measure=()=>{ref.current?.measureInWindow((_x,y,_w,h)=>{if(alive.current)setInset(top.current===null?0:Math.max(0,Math.round(y+h-top.current)));});};
 const measureRef=useRef(measure);measureRef.current=measure;
 const {height}=useWindowDimensions();
 useEffect(()=>{measureRef.current();},[height]);
 useEffect(()=>{alive.current=true;top.current=Keyboard.metrics()?.screenY??null;measureRef.current();const show=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillChangeFrame':'keyboardDidShow',e=>{top.current=e.endCoordinates.screenY;measureRef.current();});const hide=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillHide':'keyboardDidHide',()=>{top.current=null;setInset(0);});return()=>{alive.current=false;show.remove();hide.remove();};},[]);
 return <View ref={ref} collapsable={false} onLayout={()=>measureRef.current()} style={{flex:1}}><View style={{flex:1,paddingBottom:inset}}>{children}</View></View>;
}
