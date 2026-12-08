import React,{useEffect,useRef,useState} from 'react';
import {Animated,Easing,Pressable,StyleSheet,View} from 'react-native';
import {Text} from './Typography';
import {Icon} from './Icons';
import {navigationTabs,navGeometry,navPosition} from './navigationLogic';
import type {Tab} from './navigationLogic';
import {useReducedMotion} from './DesignUI';
import {tactile} from './ExperienceUI';
export function AnimatedBottomBar({tab,onChange}:{tab:Tab;onChange:(next:Tab)=>void}){
 const reduced=useReducedMotion(),[width,setWidth]=useState(0),idx=navigationTabs.findIndex(v=>v.name===tab);
 const widths=useRef(navigationTabs.map(()=>new Animated.Value(0))).current;
 const opacity=useRef(navigationTabs.map((_,i)=>new Animated.Value(i===idx?1:0))).current;
 const x=useRef(new Animated.Value(0)).current,pill=useRef(new Animated.Value(0)).current,previousWidth=useRef(0);
 const g=navGeometry(width);
 useEffect(()=>{
  if(!width)return;
  const immediate=reduced||previousWidth.current!==width;previousWidth.current=width;
  const targets:Array<readonly [Animated.Value,number]>=[...widths.map((v,i)=>[v,i===idx?g.active:g.inactive] as const),...opacity.map((v,i)=>[v,i===idx?1:0] as const),[x,navPosition(width,idx)],[pill,g.active]];
  if(immediate){targets.forEach(([v,t])=>v.setValue(t));return;}
  const a=Animated.parallel(targets.map(([v,toValue])=>Animated.timing(v,{toValue,duration:230,easing:Easing.out(Easing.cubic),useNativeDriver:false})));
  a.start();return()=>a.stop();
 },[idx,width,reduced,g.active,g.inactive,widths,opacity,x,pill]);
 return <View style={s.wrap}><View style={s.bar}><View style={s.track} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
 {!!width&&<Animated.View pointerEvents="none" style={[s.pill,{width:pill,transform:[{translateX:x}]}]}/>}
 {navigationTabs.map((v,i)=>{
 const selected=i===idx;
 return <Animated.View key={v.name} style={{width:width?widths[i]:undefined,flex:width?undefined:1,height:48,overflow:'hidden'}}><Pressable accessibilityRole="tab" accessibilityLabel={v.name} accessibilityState={{selected}} onPress={()=>{if(!selected)tactile();onChange(v.name);}} style={({pressed})=>[s.item,{opacity:pressed?.72:1}]}>
 <Icon name={v.icon} size={22} filled={selected} color={selected?'#FFFFFF':'#C5C5C9'}/>
 {width>0&&!g.compact&&<Animated.View pointerEvents="none" style={{width:widths[i].interpolate({inputRange:[g.inactive,g.active],outputRange:[0,Math.max(0,g.active-44)],extrapolate:'clamp'}),opacity:opacity[i],overflow:'hidden'}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} style={s.label}>{v.name}</Text></Animated.View>}
 </Pressable></Animated.View>;
 })}
 </View></View></View>;
}
const s=StyleSheet.create({wrap:{paddingHorizontal:14,paddingTop:6,paddingBottom:8},bar:{backgroundColor:'#050505',borderRadius:36,padding:7,elevation:7},track:{flexDirection:'row',height:48,position:'relative'},pill:{position:'absolute',height:48,top:0,left:0,backgroundColor:'#29292D',borderRadius:28},item:{height:48,flexDirection:'row',alignItems:'center',justifyContent:'center',paddingHorizontal:4},label:{color:'#FFFFFF',fontSize:12,fontWeight:'600',paddingLeft:6}});
