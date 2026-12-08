import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Image, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { FeedPro } from './src/FeedPro';
import { ChatPro } from './src/ChatPro';
import { CommunitiesPro } from './src/CommunitiesPro';
import { CityServices, cityCategories } from './src/CityServices';
import type { CityCategory } from './src/cityLogic';
import { SystemAnnouncements } from './src/AdminPro';
import { AccountPanel } from './src/AccountPanel';
const logo = require('./assets/icon.png');
const tabs = ['Главная','Чаты','Создать','Сервисы','Профиль'] as const;
type Tab=typeof tabs[number];
const services=cityCategories;
export default function App(){ return <SafeAreaProvider><CityApp/></SafeAreaProvider>; }
function CityApp(){
 const sys=useColorScheme();const [theme,setTheme]=useState<'system'|'dark'|'light'>('system');const dark=theme==='dark'||(theme==='system'&&sys!=='light');
 const c=dark?{bg:'#090909',card:'#171717',text:'#fff',muted:'#aaa',line:'#2c2c2c',accent:'#fff',inverse:'#090909'}:{bg:'#f3f3f3',card:'#fff',text:'#141414',muted:'#595959',line:'#dedede',accent:'#151515',inverse:'#fff'};
 const [tab,setTab]=useState<Tab>('Главная');const [communities,setCommunities]=useState(false);const [cityService,setCityService]=useState<CityCategory|null>(null);const [composeRequest,setComposeRequest]=useState(0);const [searchRequest,setSearchRequest]=useState(0);const [notice,setNotice]=useState(false);const [splash,setSplash]=useState(true);const fade=useRef(new Animated.Value(1)).current;
 useEffect(()=>{const t=setTimeout(()=>Animated.timing(fade,{toValue:0,duration:350,useNativeDriver:true}).start(({finished})=>{if(finished)setSplash(false);}),1100);return()=>{clearTimeout(t);fade.stopAnimation();};},[fade]);
 const unavailable=(name:string)=>Alert.alert(name,'Этот раздел появится после подключения серверной части.');
 const button=(label:string,onPress:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,{backgroundColor:primary?c.accent:c.card,borderColor:c.line,opacity:disabled?.45:pressed?.7:1}]}><Text style={{color:primary?c.inverse:c.text,fontWeight:'700'}}>{label}</Text></Pressable>;
 const title=(value:string)=><Text style={[s.heading,{color:c.text}]}>{value}</Text>;
 const hint=(value:string)=><Text style={[s.muted,{color:c.muted}]}>{value}</Text>;
 const openComposer=()=>{setTab('Главная');setComposeRequest(v=>v+1);};
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={dark?'light-content':'dark-content'}/>
 <View style={[s.header,{borderColor:c.line}]}><Image source={logo} style={s.logo}/><View style={{flex:1}}><Text style={{color:c.text,fontWeight:'800',fontSize:15}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:c.muted,fontSize:11}}>Один город. Тысячи историй.</Text></View><Pressable accessibilityLabel="Поиск" onPress={()=>{setTab('Главная');setSearchRequest(v=>v+1);}}><Text style={[s.icon,{color:c.text}]}>⌕</Text></Pressable><Pressable accessibilityLabel="Уведомления" onPress={()=>setNotice(true)}><Text style={[s.icon,{color:c.text}]}>♧</Text></Pressable></View>
 <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
 {tab==='Главная'&&<>{title('Твой город')}{hint('Люди, события и истории рядом')}</>}
 <View style={{display:tab==='Главная'?'flex':'none'}}><FeedPro colors={c} visible={tab==='Главная'} composeRequest={composeRequest} searchRequest={searchRequest} onProfile={()=>setTab('Профиль')}/></View>
 {tab==='Чаты'&&<>{title('Сообщения')}<ChatPro colors={c} onProfile={()=>setTab('Профиль')}/></>}
 {tab==='Сервисы'&&communities&&<>{button('← Сервисы города',()=>setCommunities(false))}{title('Сообщества')}<CommunitiesPro colors={c} onProfile={()=>setTab('Профиль')}/></>}
 {tab==='Сервисы'&&cityService&&!communities&&<>{button('← Сервисы города',()=>setCityService(null))}<CityServices key={cityService} category={cityService} colors={c} onProfile={()=>setTab('Профиль')}/></>}
 {tab==='Сервисы'&&!communities&&!cityService&&<>{title('Сервисы города')}{hint('Всё полезное в одном месте')}<View style={s.grid}>{services.map(({key,symbol,name,desc})=><Pressable key={name} onPress={()=>key==='communities'?setCommunities(true):setCityService(key)} style={[s.tile,{backgroundColor:c.card,borderColor:c.line}]}><Text style={{color:c.text,fontSize:28}}>{symbol}</Text><Text style={{color:c.text,fontWeight:'700',fontSize:16}}>{name}</Text>{hint(desc)}</Pressable>)}</View></>}
 {tab==='Профиль'&&<>{title('Профиль')}</>}
 <View style={{display:tab==='Профиль'?'flex':'none'}}><AccountPanel colors={c}/></View>
 {tab==='Профиль'&&<>{title('Оформление')}{(['system','dark','light'] as const).map((v,i)=><View key={v}>{button((theme===v?'✓  ':'')+['Системное','Тёмное','Светлое'][i],()=>setTheme(v),theme===v)}</View>)}{hint('Версия 0.8.0 · прототип')}</>}
 </ScrollView>
 <View style={[s.nav,{backgroundColor:c.card,borderColor:c.line}]}>{tabs.map((v,i)=><Pressable accessibilityRole="tab" accessibilityState={{selected:v===tab}} key={v} onPress={()=>v==='Создать'?openComposer():setTab(v)} style={s.navItem}><Text style={{color:tab===v?c.text:c.muted,fontSize:25,fontWeight:'700'}}>{['⌂','▢','⊕','▦','◎'][i]}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{color:tab===v?c.text:c.muted,fontSize:10,fontWeight:tab===v?'700':'400'}}>{v}</Text></Pressable>)}</View>
 <Modal visible={notice} transparent animationType="fade" onRequestClose={()=>setNotice(false)}><View style={s.overlay}><View style={[s.sheet,{backgroundColor:c.card}]}>{title('Уведомления')}<SystemAnnouncements colors={c}/>{button('Закрыть',()=>setNotice(false))}</View></View></Modal>
 {splash&&<Animated.View style={[StyleSheet.absoluteFillObject,s.splash,{opacity:fade}]}><Image source={logo} style={{width:150,height:150,borderRadius:34}}/><Text style={{color:'#fff',fontSize:21,fontWeight:'800',textAlign:'center'}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:'#aaa'}}>Один город. Тысячи историй.</Text><Text style={{color:'#777',fontSize:12}}>Версия 0.8.0</Text></Animated.View>}
 </SafeAreaView>;
}
const s=StyleSheet.create({header:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:14,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth},logo:{width:42,height:42,borderRadius:12},icon:{fontSize:30,paddingHorizontal:4},content:{padding:16,gap:16,paddingBottom:24},heading:{fontWeight:'800',fontSize:27,letterSpacing:-.6},muted:{fontSize:13,lineHeight:19},banner:{borderWidth:1,borderRadius:12,padding:10},story:{width:58,height:58,borderWidth:1.5,borderRadius:29,justifyContent:'center',alignItems:'center'},button:{minHeight:46,borderWidth:1,borderRadius:14,justifyContent:'center',alignItems:'center',paddingHorizontal:12,paddingVertical:10},pill:{borderRadius:18,paddingHorizontal:14,paddingVertical:9},card:{borderWidth:1,borderRadius:20,padding:16,gap:14},row:{flexDirection:'row',alignItems:'center',gap:12},grid:{flexDirection:'row',flexWrap:'wrap',gap:10},tile:{width:'48%',flexGrow:1,borderWidth:1,borderRadius:18,padding:14,gap:7,minHeight:126},nav:{flexDirection:'row',borderTopWidth:StyleSheet.hairlineWidth,paddingVertical:8},navItem:{flex:1,alignItems:'center',justifyContent:'center',minHeight:48,gap:2},input:{borderWidth:1,borderRadius:12,padding:12,fontSize:16},overlay:{flex:1,backgroundColor:'#0009',justifyContent:'flex-end'},sheet:{borderTopLeftRadius:24,borderTopRightRadius:24,padding:22,paddingBottom:36,gap:14},splash:{backgroundColor:'#090909',justifyContent:'center',alignItems:'center',gap:14,padding:20}});
