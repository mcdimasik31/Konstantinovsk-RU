import React,{useRef} from 'react';
import {StyleSheet} from 'react-native';
import {View} from './SurfaceUI';
import {LinearGradient} from 'expo-linear-gradient';
import {BlurTargetView,BlurView} from 'expo-blur';
import {Canvas,Circle,Group} from '@shopify/react-native-skia';
import type {Colors} from './designTheme';
export function BannerEffects({c}:{c:Colors}){
 const target=useRef<View|null>(null);
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
  <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
   <LinearGradient colors={[c.accent,c.accent,c.inverse+'16']} locations={[0,.55,1]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill}/>
   <Canvas style={{position:'absolute',right:0,top:0,width:150,height:150}}>
    <Group opacity={.1}><Circle cx={132} cy={24} r={85} color={c.inverse} style="stroke" strokeWidth={1.5}/><Circle cx={132} cy={24} r={60} color={c.inverse} style="stroke" strokeWidth={1.5}/><Circle cx={132} cy={24} r={35} color={c.inverse} style="stroke" strokeWidth={1.5}/></Group>
   </Canvas>
  </BlurTargetView>
  <BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" intensity={20} tint="default" style={{position:'absolute',right:0,top:0,width:66,height:66,borderBottomLeftRadius:66,overflow:'hidden'}}/>
 </View>;
}
