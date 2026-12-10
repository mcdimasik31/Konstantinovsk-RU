import React from 'react';
import {Pressable} from './SurfaceUI';
import {Icon} from './Icons';
import {ui} from './designTokens';
import type {Colors} from './designTheme';
export function BackButton({c,onPress,label='Назад',disabled=false,close=false}:{c:Colors;onPress:()=>void;label?:string;disabled?:boolean;close?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({width:ui.iconButton,height:ui.iconButton,borderRadius:ui.iconRadius,borderCurve:'continuous',backgroundColor:c.soft,alignItems:'center',justifyContent:'center',opacity:disabled?.5:pressed?.65:1})}><Icon name={close?"close":"back"} size={ui.icon} color={c.text}/></Pressable>;
}
