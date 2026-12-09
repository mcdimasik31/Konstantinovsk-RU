import React from 'react';
import {Pressable,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {Text} from './Typography';
import {Icon} from './Icons';
import type {IconName} from './Icons';
import type {Colors} from './designTheme';
// Continuous-corner silhouette matching the squircle reference.
export const squirclePath='M50 0 C87 0 100 13 100 50 C100 87 87 100 50 100 C13 100 0 87 0 50 C0 13 13 0 50 0 Z';
export function ShapeChoice({c,label,icon,selected,onPress,disabled=false}:{c:Colors;label:string;icon:IconName;selected:boolean;onPress:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="radio" accessibilityState={{checked:selected,disabled}} disabled={disabled} onPress={onPress} style={{flex:1,minWidth:0,alignItems:'center',gap:7,paddingVertical:8,opacity:disabled?.5:1}}><View style={{width:64,height:64,alignItems:'center',justifyContent:'center',borderRadius:24,backgroundColor:selected?c.accent:c.soft,elevation:2}}><Svg viewBox="0 0 100 100" width="100%" height="100%" style={{position:'absolute'}}><Path d={squirclePath} fill={selected?c.accent:c.soft}/></Svg><Icon name={icon} color={selected?c.inverse:c.text} size={29} filled={selected}/></View><Text numberOfLines={2} style={{color:selected?c.text:c.muted,fontWeight:selected?'800':'600',fontSize:12,textAlign:'center'}}>{label}</Text></Pressable>;
}
