import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Alert,Image,Modal,Platform,ScrollView,StyleSheet,useWindowDimensions} from 'react-native';
import {Pressable,View} from './SurfaceUI';
import Animated,{useSharedValue,useAnimatedStyle,withSpring,FadeInDown,ReduceMotion} from 'react-native-reanimated';
import {Gesture,GestureDetector,GestureHandlerRootView} from 'react-native-gesture-handler';
import {scheduleOnRN} from 'react-native-worklets';
import {SquircleBackground} from './Squircle';
import {MotionPress} from './MotionUI';
import {useAppDialog} from './AppDialog';
import {ChatKeyboardLayout} from './ChatKeyboardLayout';
import {saveCityPhoto} from './saveCityPhoto';
import BottomSheet,{BottomSheetScrollView} from '@gorhom/bottom-sheet';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {motion} from './motionLogic';
import {BackButton} from './BackButton';
import {Text} from './Typography';
import type {Colors} from './designTheme';
import type {IconName} from './Icons';
import {Icon} from './Icons';
import {useReducedMotion,ProButton} from './DesignUI';
import {ui,sheetMetrics} from './designTokens';
import {horizontalIntent,replySwipe} from './experienceLogic';
import {SafeAreaView} from 'react-native-safe-area-context';
export type MenuAction={label:string;icon:IconName;onPress:()=>void;danger?:boolean};
export function tactile(){if(Platform.OS==='android')void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick).catch(()=>{});else if(Platform.OS==='ios')void Haptics.selectionAsync().catch(()=>{});}
export function ContextActions({c,items,disabled=false,open:controlled,onOpenChange,leading}:{c:Colors;items:MenuAction[];disabled?:boolean;open?:boolean;onOpenChange?:(v:boolean)=>void;leading?:React.ReactNode}){
 const [local,setLocal]=useState(false),open=controlled??local;
 const set=(v:boolean)=>{if(onOpenChange)onOpenChange(v);else setLocal(v);};
 if(!items.length)return leading?<View>{leading}</View>:null;
 return <View style={{gap:6}}><View style={{flexDirection:'row',alignItems:'center',gap:4}}>{!!leading&&<View style={{flex:1}}>{leading}</View>}{!leading&&<View style={{flex:1}}/>}<Pressable accessibilityRole="button" accessibilityLabel="Дополнительные действия" accessibilityState={{expanded:open,disabled}} disabled={disabled} onPress={()=>set(!open)} style={({pressed})=>[s.more,{alignSelf:'flex-end',backgroundColor:pressed?c.soft:'transparent'}]}><Icon name="more" size={23} color={c.muted}/></Pressable></View>
 {open&&<Animated.View entering={FadeInDown.duration(160).reduceMotion(ReduceMotion.System)} style={[s.menu,{borderColor:'transparent',backgroundColor:'transparent'}]}><SquircleBackground color={c.card} stroke={c.line} radius={24}/>{items.map((a,i)=><Pressable key={a.label} accessibilityRole="button" disabled={disabled} onPress={()=>{set(false);a.onPress();}} style={({pressed})=>[s.menuRow,{borderColor:c.line,borderBottomWidth:i===items.length-1?0:StyleSheet.hairlineWidth,backgroundColor:pressed?c.soft:'transparent'}]}><View style={{width:24,height:24,alignItems:'center',justifyContent:'center'}}><Icon name={a.icon} color={a.danger?(c.dark?'#FFB0B0':'#A12828'):c.text} size={19}/></View><Text style={{flex:1,color:a.danger?(c.dark?'#FFB0B0':'#A12828'):c.text,fontSize:14,fontWeight:'600',includeFontPadding:false}}>{a.label}</Text></Pressable>)}</Animated.View>}</View>;
}
export function CompactAction({c,label,icon,value,selected=false,disabled=false,onPress}:{c:Colors;label:string;icon?:IconName;value?:string;selected?:boolean;disabled?:boolean;onPress:()=>void}){return <MotionPress accessibilityRole="button" accessibilityLabel={label+(value?' '+value:'')} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={[{minHeight:44,minWidth:44,paddingHorizontal:7,borderRadius:16,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,backgroundColor:selected?c.soft:'transparent',opacity:disabled?.5:1}]}>{icon?<View style={{width:24,height:24,alignItems:'center',justifyContent:'center'}}><Icon name={icon} size={19} color={selected?c.text:c.muted}/></View>:null}{!!value&&<Text style={{color:c.text,fontSize:13,fontWeight:selected?'800':'500',includeFontPadding:false}}>{value}</Text>}</MotionPress>;}
export function Sheet({c,title,open,onClose,children,gesture=false}:{c:Colors;title:string;open:boolean;onClose:()=>void;children:React.ReactNode;gesture?:boolean}){
 const reduced=useReducedMotion(),insets=useSafeAreaInsets(),{width,height}=useWindowDimensions();
 const metrics=sheetMetrics(width,height,insets.top,insets.bottom);
 const points=useMemo(()=>['55%','85%'],[]);
 if(gesture)return <Modal visible={open} transparent animationType="none" onRequestClose={onClose}>{open&&<GestureHandlerRootView style={s.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Закрыть окно"/><BottomSheet index={0} snapPoints={points} enableDynamicSizing={false} enablePanDownToClose onClose={onClose} animateOnMount={!reduced} overrideReduceMotion={ReduceMotion.System} topInset={insets.top} backgroundStyle={{backgroundColor:c.card,borderRadius:28}} handleIndicatorStyle={{backgroundColor:c.muted}}><BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:18,paddingTop:6,paddingBottom:insets.bottom+18,gap:12}}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><Text accessibilityRole="header" style={{flex:1,color:c.text,fontSize:ui.title,fontWeight:'800'}}>{title}</Text><BackButton c={c} close label="Закрыть окно" onPress={onClose}/></View>{children}</BottomSheetScrollView></BottomSheet></GestureHandlerRootView>}</Modal>;
 return <Modal visible={open} transparent animationType="none" onRequestClose={onClose}>{open&&<GestureHandlerRootView style={{flex:1,backgroundColor:'#0008'}}><ChatKeyboardLayout><View style={{flex:1,justifyContent:'flex-end'}}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Закрыть окно"/><Animated.View entering={reduced?undefined:FadeInDown.duration(motion.sheet)} style={{width:metrics.width,maxHeight:metrics.maxHeight,alignSelf:'center'}}><SafeAreaView edges={['bottom']} style={[s.sheet,{maxHeight:metrics.maxHeight,backgroundColor:'transparent',borderColor:'transparent'}]}><SquircleBackground color={c.card} stroke={c.line} radius={32} topOnly/><View style={{flexDirection:'row',alignItems:'center',gap:12}}><Text accessibilityRole="header" style={{flex:1,color:c.text,fontSize:ui.title,fontWeight:'800'}}>{title}</Text><BackButton c={c} close label="Закрыть окно" onPress={onClose}/></View><ScrollView style={{flexShrink:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:ui.sectionGap,paddingBottom:4}}>{children}</ScrollView></SafeAreaView></Animated.View></View></ChatKeyboardLayout></GestureHandlerRootView>}</Modal>;
}
export function PhotoViewer({url,c,open,onClose,allowSave=false}:{url:string;c:Colors;open:boolean;onClose:()=>void;allowSave?:boolean}){
 const alert=useAppDialog();
 const reduced=useReducedMotion(),[saving,setSaving]=useState(false),saveLock=useRef(false),activeUrl=useRef(''),viewerAlive=useRef(true);
 activeUrl.current=open&&allowSave?url:'';
 useEffect(()=>{viewerAlive.current=true;return()=>{viewerAlive.current=false;activeUrl.current='';};},[]);
 const save=async()=>{if(saveLock.current||!activeUrl.current)return;saveLock.current=true;setSaving(true);const current=url;try{if(await saveCityPhoto(current,()=>activeUrl.current===current)&&activeUrl.current===current)alert('Фото сохранено','Фотография добавлена в галерею устройства.');}catch{if(activeUrl.current===current)alert('Не удалось сохранить','Проверьте разрешения и повторно откройте фотографию.');}finally{saveLock.current=false;if(viewerAlive.current)setSaving(false);}};
 useEffect(()=>{if(!open&&!saveLock.current)setSaving(false);},[open]);
 return <Modal visible={open&&!!url} animationType={reduced?'none':'fade'} onRequestClose={onClose}><SafeAreaView style={{flex:1,backgroundColor:'#080808'}}><View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:14}}><Text style={{color:'#FFFFFF',flex:1,fontSize:16,fontWeight:'700'}}>Фотография</Text>{allowSave&&<Pressable accessibilityRole="button" accessibilityLabel="Сохранить фотографию" disabled={saving} onPress={()=>void save()} style={{padding:12}}><Text style={{color:'#FFF'}}>{saving?'Сохранение…':'Сохранить'}</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel="Назад" onPress={onClose} style={[s.more,{backgroundColor:'#252525',borderRadius:15}]}><Icon name="back" color="#FFFFFF"/></Pressable></View><Image source={{uri:url,cache:'reload'}} resizeMode="contain" style={{flex:1,width:'100%'}} onError={onClose}/></SafeAreaView></Modal>;
}
export function SwipeReply({children,disabled,onReply}:{children:React.ReactNode;disabled:boolean;onReply:()=>void}){
 const reduced=useReducedMotion(),x=useSharedValue(0),callback=useRef(onReply);callback.current=onReply;
 const reply=()=>{tactile();callback.current();};
 const gesture=Gesture.Pan().enabled(!disabled).activeOffsetX(14).failOffsetX(-12).failOffsetY([-10,10]).onUpdate(e=>{if(!reduced)x.value=Math.min(72,Math.max(0,e.translationX*.7));}).onEnd(e=>{if(e.translationX>=65&&Math.abs(e.translationX)>Math.abs(e.translationY)*1.6)scheduleOnRN(reply);}).onFinalize(()=>{x.value=withSpring(0,{...motion.spring,reduceMotion:ReduceMotion.System});});
 const style=useAnimatedStyle(()=>({transform:[{translateX:x.value}]}));
 return <GestureDetector gesture={gesture}><Animated.View style={style}>{children}</Animated.View></GestureDetector>;
}
const s=StyleSheet.create({more:{width:ui.iconButton,height:ui.iconButton,alignItems:'center',justifyContent:'center',borderRadius:ui.iconRadius},menu:{borderWidth:StyleSheet.hairlineWidth,borderRadius:22,overflow:'hidden'},menuRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:ui.buttonHeight,paddingHorizontal:12,paddingVertical:9},overlay:{flex:1,backgroundColor:'#0009',justifyContent:'flex-end'},sheet:{borderTopLeftRadius:32,borderTopRightRadius:32,borderCurve:'continuous',borderWidth:1,padding:ui.cardPadding,gap:ui.sectionGap}});
