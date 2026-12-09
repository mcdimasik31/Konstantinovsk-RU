import React from 'react';
import {Pressable} from 'react-native';
import {SquircleBackground} from './Squircle';
import {Icon} from './Icons';
import type {Colors} from './designTheme';
export function BackButton({c,onPress,label='Назад'}:{c:Colors;onPress:()=>void;label?:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>({width:44,height:44,borderRadius:17,borderCurve:'continuous',elevation:2,backgroundColor:'transparent',alignItems:'center',justifyContent:'center',opacity:pressed?.65:1})}><SquircleBackground color={c.soft} radius={20}/><Icon name="back" color={c.text}/></Pressable>;
}
