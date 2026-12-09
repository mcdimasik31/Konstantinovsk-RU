import React from 'react';
import {Pressable} from 'react-native';
import {Icon} from './Icons';
import type {Colors} from './designTheme';
export function BackButton({c,onPress,label='Назад',disabled=false}:{c:Colors;onPress:()=>void;label?:string;disabled?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({width:44,height:44,borderRadius:17,borderCurve:'continuous',elevation:2,backgroundColor:c.soft,alignItems:'center',justifyContent:'center',opacity:disabled?.5:pressed?.65:1})}><Icon name="back" color={c.text}/></Pressable>;
}
