import React from 'react';
import {View as NativeView,Pressable as NativePressable,StyleSheet} from 'react-native';
import type {ViewProps,ViewStyle,StyleProp,PressableProps} from 'react-native';
import {SquircleBackground} from './Squircle';
export type View=React.ComponentRef<typeof NativeView>;
export type Pressable=React.ComponentRef<typeof NativePressable>;
type Paint={color:string;radius:number;stroke?:string;topOnly?:boolean};
export function surfacePaint(style:StyleProp<ViewStyle>):Paint|null{
 const s=StyleSheet.flatten(style);
 if(!s||typeof s.backgroundColor!=='string'||s.backgroundColor==='transparent'||s.overflow==='hidden')return null;
 if(typeof s.width==='number'&&typeof s.height==='number'&&s.width===s.height&&s.width<18)return null;
 const topOnly=typeof s.borderTopLeftRadius==='number'&&s.borderTopLeftRadius===s.borderTopRightRadius&&s.borderBottomLeftRadius===undefined&&s.borderBottomRightRadius===undefined&&(!s.borderRadius||s.borderRadius===0);
 const radius=topOnly?s.borderTopLeftRadius:s.borderRadius;
 if(typeof radius!=='number'||radius<9)return null;
 if(!topOnly&&(s.borderTopLeftRadius!==undefined||s.borderTopRightRadius!==undefined||s.borderBottomLeftRadius!==undefined||s.borderBottomRightRadius!==undefined))return null;
 if(s.borderTopWidth!==undefined||s.borderBottomWidth!==undefined||s.borderLeftWidth!==undefined||s.borderRightWidth!==undefined)return null;
 return {color:s.backgroundColor,radius,...(topOnly?{topOnly:true}:{}),stroke:typeof s.borderColor==='string'&&typeof s.borderWidth==='number'&&s.borderWidth>0?s.borderColor:undefined};
}
export function surfaceStyle(style:StyleProp<ViewStyle>,paint:Paint|null):StyleProp<ViewStyle>{
 return paint?[style,{backgroundColor:'transparent',borderColor:'transparent'}]:style;
}
export const View=React.forwardRef<View,ViewProps>(function SurfaceView({style,children,...rest},ref){
 const paint=surfacePaint(style);
 return <NativeView {...rest} ref={ref} style={surfaceStyle(style,paint)}>{paint&&<SquircleBackground {...paint}/>}{children}</NativeView>;
});
export const Pressable=React.forwardRef<Pressable,PressableProps>(function SurfacePressable({style,children,...rest},ref){
 const resolve=(state:{pressed:boolean})=>typeof style==='function'?style(state):style;
 return <NativePressable {...rest} ref={ref} style={state=>{const s=resolve(state);return surfaceStyle(s,surfacePaint(s));}}>{state=>{const paint=surfacePaint(resolve(state));return <>{paint&&<SquircleBackground {...paint}/>}{typeof children==='function'?children(state):children}</>;}}</NativePressable>;
});
