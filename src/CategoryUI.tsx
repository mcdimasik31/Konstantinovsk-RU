import React from 'react';
import {ScrollView,StyleSheet} from 'react-native';
import {Pressable,View} from './SurfaceUI';
import {SquircleBackground} from './Squircle';
import {Text} from './Typography';
import {Icon} from './Icons';
import type {IconName} from './Icons';
import type {Colors} from './designTheme';
import {ui} from './designTokens';
import {categoryIndicator} from './interfaceLogic';
export function CategoryGroup({c,title,children}:{c:Colors;title?:string;children:React.ReactNode}){
 return <View style={{gap:8}}>{!!title&&<Text accessibilityRole="header" style={[s.groupTitle,{color:c.muted}]}>{title}</Text>}<View style={[s.group,{backgroundColor:'transparent',borderColor:'transparent'}]}><SquircleBackground color={c.card} stroke={c.line} radius={ui.cardRadius}/>{children}</View></View>;
}
export function CategoryRow({c,icon,label,detail,value,onPress,last=false,disabled=false,selected,danger=false,navigate=true}:{c:Colors;icon:IconName;label:string;detail?:string;value?:string;onPress:()=>void;last?:boolean;disabled?:boolean;selected?:boolean;danger?:boolean;navigate?:boolean}){
 const color=danger?(c.dark?'#FFB0B0':'#A12828'):c.text;
 const indicator=categoryIndicator(selected,navigate);
 return <Pressable accessibilityRole={selected===undefined?'button':'radio'} accessibilityState={{disabled,...(selected===undefined?{}:{selected})}} accessibilityLabel={[label,detail,value].filter(Boolean).join(', ')} disabled={disabled} onPress={onPress} android_ripple={{color:c.soft}} style={({pressed})=>[s.row,{backgroundColor:pressed?c.soft:'transparent',opacity:disabled?.5:1,borderBottomWidth:last?0:StyleSheet.hairlineWidth,borderColor:c.line}]}>
 <View style={{width:26,alignItems:'center'}}><Icon name={icon} size={22} color={color}/></View><View style={{flex:1,gap:3}}><Text style={{color,fontSize:ui.body,fontWeight:'600'}}>{label}</Text>{!!detail&&<Text style={{color:c.muted,fontSize:12,lineHeight:17}}>{detail}</Text>}</View>
 {!!value&&<Text numberOfLines={1} style={{maxWidth:'30%',color:c.muted,fontSize:12}}>{value}</Text>}
 {indicator?<Icon name={indicator} size={17} color={selected?c.text:c.muted}/>:selected!==undefined?<View style={{width:17}}/>:null}
 </Pressable>;
}
export function FilterStrip({c,items,disabled=false}:{c:Colors;items:readonly {key:string;label:string;selected:boolean;onPress:()=>void}[];disabled?:boolean}){
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.filters,{backgroundColor:c.soft,borderColor:c.line}]}>
 {items.map(item=><Pressable key={item.key} accessibilityRole="tab" accessibilityState={{selected:item.selected,disabled}} disabled={disabled} onPress={item.onPress} style={({pressed})=>[s.filter,{backgroundColor:item.selected?c.card:'transparent',opacity:disabled?.5:pressed?.7:1}]}><Text style={{color:item.selected?c.text:c.muted,fontWeight:item.selected?'800':'600',fontSize:13}}>{item.label}</Text></Pressable>)}
 </ScrollView>;
}
export function SectionHeading({c,title}:{c:Colors;title:string}){return <Text accessibilityRole="header" style={[s.groupTitle,{color:c.muted}]}>{title}</Text>;}
const s=StyleSheet.create({groupTitle:{fontSize:13,fontWeight:'700',paddingHorizontal:5},group:{borderRadius:ui.cardRadius,borderCurve:'continuous',borderWidth:StyleSheet.hairlineWidth,overflow:'hidden'},row:{minHeight:57,paddingVertical:13,paddingHorizontal:15,flexDirection:'row',alignItems:'center',gap:12},filters:{gap:4,borderRadius:26,borderCurve:'continuous',padding:4,borderWidth:StyleSheet.hairlineWidth,alignItems:'center'},filter:{minHeight:44,paddingHorizontal:12,borderRadius:18,borderCurve:'continuous',justifyContent:'center'}});
