import React,{useEffect} from 'react';
import {Pressable,StyleSheet,View} from 'react-native';
import type {PressableProps,ViewStyle,StyleProp} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withTiming,withSpring,interpolateColor,ReduceMotion,cancelAnimation} from 'react-native-reanimated';
import {motion} from './motionLogic';
import {surfacePaint,surfaceStyle} from './SurfaceUI';
import {SquircleBackground} from './Squircle';
const AnimatedPressable=Animated.createAnimatedComponent(Pressable);
export function MotionPress({style,onPressIn,onPressOut,disabled,children,...rest}:Omit<PressableProps,'style'|'children'>&{style?:StyleProp<ViewStyle>;children:React.ReactNode}){
 const paint=surfacePaint(style),scale=useSharedValue(1),animated=useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
 useEffect(()=>{if(disabled){cancelAnimation(scale);scale.value=1;}return()=>cancelAnimation(scale);},[disabled,scale]);
 return <AnimatedPressable {...rest} disabled={disabled} onPressIn={e=>{scale.value=withTiming(motion.press,{duration:55,reduceMotion:ReduceMotion.System});onPressIn?.(e);}} onPressOut={e=>{scale.value=withSpring(1,{...motion.spring,reduceMotion:ReduceMotion.System});onPressOut?.(e);}} style={[surfaceStyle(style,paint),animated]}>{paint&&<SquircleBackground {...paint}/>}{children}</AnimatedPressable>;
}
export function MotionPanel({children,style,revision,enabled=true,distance=8}:{children:React.ReactNode;style?:StyleProp<ViewStyle>;revision?:string|number;enabled?:boolean;distance?:number}){
 const paint=surfacePaint(style),p=useSharedValue(1);
 useEffect(()=>{cancelAnimation(p);p.value=enabled?0:1;if(enabled)p.value=withTiming(1,{duration:Math.min(motion.normal,140),reduceMotion:ReduceMotion.System});return()=>cancelAnimation(p);},[revision,enabled,p]);
 const animated=useAnimatedStyle(()=>({opacity:.78+.22*p.value,transform:[{translateY:distance*(1-p.value)}]}));
 return <Animated.View style={[surfaceStyle(style,paint),animated]}>{paint&&<SquircleBackground {...paint}/>}{children}</Animated.View>;
}
export function ThemeSurface({color,children}:{color:string;children:React.ReactNode}){
 const target=useSharedValue(color),previous=useSharedValue(color),p=useSharedValue(1);
 useEffect(()=>{cancelAnimation(p);previous.value=target.value;target.value=color;p.value=0;p.value=withTiming(1,{duration:motion.normal,reduceMotion:ReduceMotion.System});return()=>cancelAnimation(p);},[color,p,target,previous]);
 const animated=useAnimatedStyle(()=>({backgroundColor:interpolateColor(p.value,[0,1],[previous.value,target.value])}));
 return <Animated.View style={[StyleSheet.absoluteFillObject,animated]} pointerEvents="none">{children}</Animated.View>;
}
function WaveBar({value,color}:{value:number;color:string}){
 const level=useSharedValue(0);useEffect(()=>{level.value=withTiming(value,{duration:100,reduceMotion:ReduceMotion.System});return()=>cancelAnimation(level);},[value,level]);
 const animated=useAnimatedStyle(()=>({transform:[{scaleY:.12+.88*level.value}]}));
 return <Animated.View style={[{height:30,flex:1,borderRadius:3,backgroundColor:color},animated]}/>;
}
export function AudioWave({levels,color}:{levels:number[];color:string}){return <View accessibilityLabel="Уровень звука микрофона" style={{height:32,flexDirection:'row',gap:3,alignItems:'center'}}>{levels.map((v,i)=><WaveBar key={i} value={v} color={color}/>)}</View>;}
