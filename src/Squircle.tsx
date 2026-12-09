import React,{memo,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
export const SquircleBackground=memo(function SquircleBackground({color,stroke,radius=22,topOnly=false}:{color:string;stroke?:string;radius?:number;topOnly?:boolean}){
 const [size,setSize]=useState({w:0,h:0});
 const {w,h}=size,r=Math.max(0,Math.min(Number.isFinite(radius)?radius:22,w/2,h/2)),k=r*.72;
 const d=topOnly?`M ${r} 0 H ${w-r} C ${w-r+k} 0 ${w} ${r-k} ${w} ${r} V ${h} H 0 V ${r} C 0 ${r-k} ${r-k} 0 ${r} 0 Z`:`M ${r} 0 H ${w-r} C ${w-r+k} 0 ${w} ${r-k} ${w} ${r} V ${h-r} C ${w} ${h-r+k} ${w-r+k} ${h} ${w-r} ${h} H ${r} C ${r-k} ${h} 0 ${h-r+k} 0 ${h-r} V ${r} C 0 ${r-k} ${r-k} 0 ${r} 0 Z`;
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onLayout={e=>{const {width,height}=e.nativeEvent.layout;if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;setSize(old=>old.w===width&&old.h===height?old:{w:width,h:height});}}>{w>0&&h>0&&<Svg width={w} height={h}><Path d={d} fill={color} stroke={stroke} strokeWidth={stroke?2:0}/></Svg>}</View>;
});
