import React,{useEffect,useRef,useState} from 'react';
import {Animated,BackHandler,Image,Modal,Pressable,ScrollView,StatusBar,StyleSheet,Text,useColorScheme,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import {FeedPro} from './src/FeedPro';
import {ChatPro} from './src/ChatPro';
import {CommunitiesPro} from './src/CommunitiesPro';
import {CityServices,cityCategories} from './src/CityServices';
import type {CityCategory} from './src/cityLogic';
import {NoticeCenter,useNoticeCenter} from './src/NoticeCenter';
import {usePushOpen} from './src/push';
import {Distribution,useDistribution} from './src/Distribution';
import {badgeCount} from './src/technicalLogic';
import {AccountPanel} from './src/AccountPanel';
import {AnimatedBottomBar} from './src/AnimatedBottomBar';
import {CategoryGroup,CategoryRow} from './src/CategoryUI';
import type {Tab} from './src/navigationLogic';
import {Icon} from './src/Icons';
import type {IconName} from './src/Icons';
import {ProButton,ToastProvider,useReducedMotion,useToast} from './src/DesignUI';
import {isTheme,resolveTheme} from './src/designTheme';
import type {Colors,ThemePreference} from './src/designTheme';
const logo=require('./assets/icon.png');
const cityGroups=[{title:'Общение и город',keys:['communities','events','ideas']},{title:'Работа и покупки',keys:['market','jobs','business']},{title:'Помощь и справочник',keys:['places','help','lost']}] as const;
const themeKey='konsta.theme.preference';
export default function App(){return <SafeAreaProvider><CityApp/></SafeAreaProvider>;}
function CityApp(){
 const sys=useColorScheme(),[theme,setTheme]=useState<ThemePreference>('system'),[themeLoaded,setThemeLoaded]=useState(false);
 const changed=useRef(false),write=useRef(Promise.resolve());
 useEffect(()=>{let alive=true;SecureStore.getItemAsync(themeKey).then(v=>{if(alive&&!changed.current&&isTheme(v))setTheme(v);}).catch(()=>{}).finally(()=>{if(alive)setThemeLoaded(true);});return()=>{alive=false;};},[]);
 const c=resolveTheme(theme,sys);
 return <ToastProvider c={c}><CityShell c={c} theme={theme} themeLoaded={themeLoaded} onTheme={v=>{changed.current=true;setTheme(v);write.current=write.current.catch(()=>{}).then(()=>SecureStore.setItemAsync(themeKey,v)).catch(()=>{});}}/></ToastProvider>;
}
function CityShell({c,theme,themeLoaded,onTheme}:{c:Colors;theme:ThemePreference;themeLoaded:boolean;onTheme:(v:ThemePreference)=>void}){
 const [tab,setTab]=useState<Tab>('Главная'),[communities,setCommunities]=useState(false),[cityService,setCityService]=useState<CityCategory|null>(null),[composeRequest,setComposeRequest]=useState(0),[searchRequest,setSearchRequest]=useState(0),[notice,setNotice]=useState(false),[splash,setSplash]=useState(true);
 const fade=useRef(new Animated.Value(1)).current,transition=useRef(new Animated.Value(1)).current,scroll=useRef<ScrollView>(null),reduced=useReducedMotion(),toast=useToast();
 useEffect(()=>{if(!themeLoaded)return;const t=setTimeout(()=>{if(reduced){setSplash(false);return;}Animated.timing(fade,{toValue:0,duration:280,useNativeDriver:true}).start(({finished})=>{if(finished)setSplash(false);});},650);return()=>{clearTimeout(t);fade.stopAnimation();};},[fade,themeLoaded,reduced]);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});transition.stopAnimation();if(reduced){transition.setValue(1);return;}transition.setValue(.82);Animated.timing(transition,{toValue:1,duration:170,useNativeDriver:true}).start();return()=>transition.stopAnimation();},[tab,communities,cityService,reduced,transition]);
 const center=useNoticeCenter(notice),distribution=useDistribution();
 usePushOpen(()=>setNotice(true));
 const go=(next:Tab)=>{if(next==='Сервисы'){setCommunities(false);setCityService(null);}setTab(next);};
 const openService=(key:CityCategory|'communities')=>{if(key==='market'){go('Маркет');return;}setCommunities(key==='communities');setCityService(key==='communities'?null:key);setTab('Сервисы');};
 useEffect(()=>{if(tab!=='Сервисы'||(!communities&&!cityService))return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{setCommunities(false);setCityService(null);return true;});return()=>sub.remove();},[tab,communities,cityService]);
 const title=(kicker:string,name:string,sub:string)=><View style={{gap:5,paddingVertical:5}}><Text style={[s.eyebrow,{color:c.muted}]}>{kicker}</Text><Text style={[s.heading,{color:c.text}]}>{name}</Text><Text style={[s.muted,{color:c.muted}]}>{sub}</Text></View>;
 const quick=(icon:IconName,label:string,action:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} style={({pressed})=>[s.quick,{backgroundColor:c.soft,borderColor:c.line,opacity:pressed?.7:1}]}><Icon name={icon} size={21} color={c.text}/><Text style={{color:c.text,fontSize:12,fontWeight:'700'}}>{label}</Text></Pressable>;
 const iconButton=(icon:IconName,label:string,action:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} style={({pressed})=>[s.iconButton,{backgroundColor:c.soft,opacity:pressed?.7:1}]}><Icon name={icon} color={c.text}/></Pressable>;
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={c.dark?'light-content':'dark-content'} backgroundColor={c.bg}/>
 <View style={[s.header,{borderColor:c.line}]}><Image source={logo} style={s.logo}/><View style={{flex:1}}><Text style={{color:c.text,fontWeight:'900',fontSize:14,letterSpacing:.1}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:c.muted,fontSize:11,marginTop:3}}>Один город. Тысячи историй.</Text></View>{iconButton('search','Поиск',()=>{setTab('Главная');setSearchRequest(v=>v+1);})}<View>{iconButton('bell','Уведомления'+(center.count?' · '+center.count:''),()=>setNotice(true))}{center.count>0&&<View pointerEvents="none" style={{position:'absolute',right:-4,top:-4,minWidth:19,borderRadius:12,paddingHorizontal:4,paddingVertical:2,backgroundColor:c.accent,alignItems:'center'}}><Text style={{color:c.inverse,fontWeight:'800',fontSize:10}}>{badgeCount(center.count)}</Text></View>}</View></View>
 <ScrollView ref={scroll} style={{flex:1}} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
 <Animated.View style={{gap:16,opacity:transition}}>
 {tab==='Главная'&&<Distribution c={c} data={distribution} compact/>}
 {tab==='Главная'&&<><View style={[s.hero,{backgroundColor:c.accent}]}><View pointerEvents="none" style={[s.heroCircle,{borderColor:c.inverse,opacity:.09}]}/><View pointerEvents="none" style={[s.heroCircle2,{borderColor:c.inverse,opacity:.09}]}/><Text style={[s.eyebrow,{color:c.inverse,opacity:.75}]}>КОНСТАНТИНОВСК · ГОРОДСКАЯ СЕТЬ</Text><Text style={[s.heroTitle,{color:c.inverse}]}>Твой город.{'\n'}Твои истории.</Text><Text style={{color:c.inverse,opacity:.8,fontSize:14,lineHeight:21}}>Люди, события и возможности рядом.</Text></View><View style={s.quickRow}>{quick('communities','Сообщества',()=>openService('communities'))}{quick('market','Объявления',()=>openService('market'))}{quick('events','Афиша',()=>openService('events'))}</View>{title('ЛЕНТА','Что нового','Истории и публикации земляков')}</>}
 <View style={{display:tab==='Главная'?'flex':'none'}}><FeedPro colors={c} visible={tab==='Главная'} composeRequest={composeRequest} searchRequest={searchRequest} onProfile={()=>setTab('Профиль')}/></View>
 {tab==='Чаты'&&<>{title('ОБЩЕНИЕ','Сообщения','Твои диалоги и группы')}<ChatPro colors={c} onProfile={()=>setTab('Профиль')}/></>}
 {tab==='Сервисы'&&communities&&<><ProButton c={c} label="Сервисы города" onPress={()=>setCommunities(false)}/>{title('СООБЩЕСТВА','Вместе ближе','Объединяем людей и интересы')}<CommunitiesPro colors={c} onProfile={()=>setTab('Профиль')}/></>}
 {tab==='Сервисы'&&cityService&&!communities&&<><ProButton c={c} label="Сервисы города" onPress={()=>setCityService(null)}/><CityServices key={cityService} category={cityService} colors={c} onProfile={()=>setTab('Профиль')}/></>}
 {tab==='Сервисы'&&!communities&&!cityService&&<>{title('ГОРОДСКАЯ ПЛАТФОРМА','Сервисы города','Всё полезное в одном месте')}{cityGroups.map(group=><CategoryGroup key={group.title} c={c} title={group.title}>{group.keys.map((key,i)=>{const entry=cityCategories.find(v=>v.key===key)!;return <CategoryRow key={key} c={c} icon={key} label={entry.name} detail={entry.desc} last={i===group.keys.length-1} onPress={()=>openService(key)}/>;})}</CategoryGroup>)}</>}
 {tab==='Маркет'&&<CityServices key="market-tab" category="market" colors={c} onProfile={()=>setTab('Профиль')}/>}
 <View style={{display:tab==='Профиль'?'flex':'none'}}><AccountPanel colors={c} visible={tab==='Профиль'} themeLabel={theme==='system'?'Системная':theme==='dark'?'Тёмная':'Светлая'} themeContent={<View style={[s.settings,{backgroundColor:c.card,borderColor:c.line}]}><Text style={{fontSize:19,fontWeight:'800',color:c.text}}>Оформление</Text><View style={s.quickRow}>{(['system','dark','light'] as const).map((v,i)=><Pressable accessibilityRole="radio" accessibilityState={{selected:theme===v}} key={v} onPress={()=>{onTheme(v);toast('Оформление изменено');}} style={[s.themeChoice,{backgroundColor:theme===v?c.accent:c.soft,borderColor:c.line}]}><Icon name={(['phone','moon','sun'] as const)[i]} color={theme===v?c.inverse:c.text}/><Text style={{color:theme===v?c.inverse:c.text,fontSize:12,fontWeight:'700'}}>{['Система','Тёмная','Светлая'][i]}</Text></Pressable>)}</View><Text style={[s.muted,{color:c.muted}]}>Версия 0.9.7 Alpha · Тестовая сборка</Text></View>} distributionContent={<Distribution c={c} data={distribution}/>} onNotices={()=>setNotice(true)} onHome={()=>go('Главная')} onPageChange={()=>scroll.current?.scrollTo({y:0,animated:false})}/></View>
 </Animated.View></ScrollView>
 <AnimatedBottomBar tab={tab} onChange={go}/>
 <Modal visible={notice} transparent animationType={reduced?'none':'slide'} onRequestClose={()=>setNotice(false)}><View style={s.overlay}><Pressable accessibilityLabel="Закрыть уведомления" style={StyleSheet.absoluteFill} onPress={()=>setNotice(false)}/><SafeAreaView edges={['bottom']} style={[s.sheet,{backgroundColor:c.card,borderColor:c.line}]}><View style={[s.handle,{backgroundColor:c.line}]}/><View style={s.sheetHead}><Text style={{fontSize:24,fontWeight:'800',color:c.text}}>Уведомления</Text>{iconButton('close','Закрыть',()=>setNotice(false))}</View><NoticeCenter c={c} center={center} go={where=>{setNotice(false);go(where);}}/></SafeAreaView></View></Modal>
 {splash&&<Animated.View style={[StyleSheet.absoluteFillObject,s.splash,{opacity:fade}]}><Image source={logo} style={{width:128,height:128,borderRadius:32}}/><Text style={{color:'#fff',fontSize:20,fontWeight:'900',textAlign:'center',letterSpacing:.4}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:'#AAA',fontSize:13}}>Один город. Тысячи историй.</Text><Text style={{color:'#999',position:'absolute',bottom:40,fontSize:12,letterSpacing:2}}>0.9.7 ALPHA</Text></Animated.View>}
 </SafeAreaView>;
}
const s=StyleSheet.create({header:{flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:14,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth},logo:{width:42,height:42,borderRadius:12},iconButton:{width:44,height:44,borderRadius:15,alignItems:'center',justifyContent:'center'},content:{padding:16,paddingBottom:24},eyebrow:{fontSize:10,fontWeight:'800',letterSpacing:1.6},heading:{fontWeight:'900',fontSize:30,letterSpacing:-1.1},muted:{fontSize:13,lineHeight:19},hero:{padding:22,borderRadius:26,gap:12,overflow:'hidden',minHeight:180},heroTitle:{fontSize:34,lineHeight:39,fontWeight:'900',letterSpacing:-1.4},heroCircle:{position:'absolute',width:200,height:200,right:-90,top:-55,borderRadius:100,borderWidth:25},heroCircle2:{position:'absolute',width:170,height:170,right:-45,bottom:-120,borderRadius:85,borderWidth:20},quickRow:{flexDirection:'row',gap:8},quick:{flex:1,minHeight:72,borderWidth:1,borderRadius:18,justifyContent:'center',alignItems:'center',padding:7,gap:7},grid:{flexDirection:'row',flexWrap:'wrap',gap:10},tile:{width:'48%',flexGrow:1,borderWidth:1,borderRadius:22,padding:15,gap:9,minHeight:145},tileTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},tileIcon:{width:48,height:48,borderRadius:17,alignItems:'center',justifyContent:'center'},nav:{flexDirection:'row',borderTopWidth:1,paddingTop:6,paddingBottom:5,paddingHorizontal:3},navItem:{flex:1,alignItems:'center',justifyContent:'flex-end',minHeight:61,gap:4},navIcon:{alignItems:'center',justifyContent:'center'},settings:{padding:16,borderRadius:24,borderWidth:1,gap:14},themeChoice:{flex:1,minHeight:66,borderWidth:1,borderRadius:16,alignItems:'center',justifyContent:'center',gap:6,padding:6},overlay:{flex:1,backgroundColor:'#0009',justifyContent:'flex-end'},sheet:{borderTopLeftRadius:30,borderTopRightRadius:30,borderWidth:1,padding:20,gap:14},handle:{alignSelf:'center',width:36,height:4,borderRadius:2},sheetHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},splash:{backgroundColor:'#09090B',justifyContent:'center',alignItems:'center',gap:15,padding:20}});
