import React,{memo,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {squirclePath} from './designTokens';
export const SquircleBackground=memo(function SquircleBackground({color,stroke,radius=22,topOnly=false}:{color:string;stroke?:string;radius?:number;topOnly?:boolean}){
 const [size,setSize]=useState({w:0,h:0});
 const {w,h}=size,d=squirclePath(w,h,radius,topOnly,stroke?1:0);
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onLayout={e=>{const {width,height}=e.nativeEvent.layout;if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;setSize(old=>old.w===width&&old.h===height?old:{w:width,h:height});}}>{w>0&&h>0&&<Svg width={w} height={h}><Path d={d} fill={color} stroke={stroke} strokeWidth={stroke?2:0}/></Svg>}</View>;
});
