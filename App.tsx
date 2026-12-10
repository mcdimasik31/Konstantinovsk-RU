import React,{useEffect,useRef,useState} from 'react';
import {AppState,Animated,BackHandler,Image,Linking,Modal,ScrollView,StatusBar,StyleSheet,useColorScheme} from 'react-native';
import {Pressable,View} from './src/SurfaceUI';
import {Text} from './src/Typography';
import {MfaGate} from './src/MfaSecurity';
import {DeviceLockGate} from './src/DeviceLock';
import {initMediaSettings} from './src/mediaSettings';
import {recordStartup} from './src/performanceStats';
import {preloadStartup} from './src/startupSync';
import {startOutbox} from './src/textOutbox';
import {registerMaintenance} from './src/maintenance';
import LottieView from 'lottie-react-native';
import NetInfo from '@react-native-community/netinfo';
import {useNetworkStore,useOffline} from './src/networkStore';
import {QueryClient,QueryClientProvider,onlineManager,focusManager} from '@tanstack/react-query';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {KeyboardProvider} from 'react-native-keyboard-controller';
import {MotionPanel,MotionPress,ThemeSurface} from './src/MotionUI';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import {FeedPro} from './src/FeedPro';
import {ChatPro} from './src/ChatPro';
import {CommunitiesPro} from './src/CommunitiesPro';
import {ProfilePro,PublicProfileCard} from './src/ProfilePro';
import {useFirstPermissions} from './src/FirstPermissions';
import {BackButton} from './src/BackButton';
import {CityServices,cityCategories} from './src/CityServices';
import type {CityCategory} from './src/cityLogic';
import {NoticeCenter,useNoticeCenter} from './src/NoticeCenter';
import {usePushOpen,usePushRegistration} from './src/push';
import {ServiceBanner} from './src/SupportCenter';
import {Distribution,useDistribution,UpdateGate} from './src/Distribution';
import {badgeCount,APP_VERSION_LABEL} from './src/technicalLogic';
import {AccountPanel} from './src/AccountPanel';
import {ScreenBoundary} from './src/ScreenBoundary';
import {rootBackTarget} from './src/navigationLogic';
import {SquircleBackground} from './src/Squircle';
import {AnimatedBottomBar} from './src/AnimatedBottomBar';
import {CategoryGroup,CategoryRow} from './src/CategoryUI';
import type {Tab} from './src/navigationLogic';
import {Icon} from './src/Icons';
import type {IconName} from './src/Icons';
import {AppDialogProvider} from './src/AppDialog';
import {ui} from './src/designTokens';
import {ProButton,ToastProvider,useReducedMotion,useToast} from './src/DesignUI';
import {AccentPicker} from './src/AccentPicker';
import {BannerCarousel} from './src/BannerCarousel';
import {isTheme,resolveTheme,accentColors,validAccent} from './src/designTheme';
import {Sheet} from './src/ExperienceUI';
import {useStaff} from './src/GovernanceUI';
import {canPublishHome} from './src/governanceLogic';
import {ShareResolver} from './src/GovernanceUI';
import {parseShare,parseInvite} from './src/governanceLogic';
import {supabase} from './src/backend';
import {CityMap,GlobalSearch} from './src/CityProUI';
import {StoriesPro} from './src/StoriesPro';
import {MusicPro} from './src/MusicPro';
import {useSessionSecurity,useSecurityAlerts} from './src/sessionSecurity';
import {useActivityPing} from './src/ControlUI';
import type {Colors,ThemePreference} from './src/designTheme';
const queryClient=new QueryClient({defaultOptions:{queries:{staleTime:60000,gcTime:300000,retry:1}}});
function applyConnection(state:import('@react-native-community/netinfo').NetInfoState){useNetworkStore.getState().updateConnection(state);onlineManager.setOnline(!useNetworkStore.getState().offline);}
let connectionCheck:Promise<void>|null=null;
function refreshConnection(){if(!connectionCheck)connectionCheck=NetInfo.refresh().then(applyConnection).catch(()=>{}).finally(()=>{connectionCheck=null;});return connectionCheck;}
onlineManager.setEventListener(setOnline=>NetInfo.addEventListener(state=>{useNetworkStore.getState().updateConnection(state);setOnline(!useNetworkStore.getState().offline);}));
focusManager.setEventListener(setFocused=>{const sub=AppState.addEventListener('change',state=>{setFocused(state==='active');if(state==='active')void refreshConnection();});setFocused(AppState.currentState==='active');return()=>sub.remove();});
const logo=require('./assets/icon-polished.png');
const cityGroups=[{title:'Общение и город',keys:['communities','events','ideas']},{title:'Работа и покупки',keys:['market','jobs','business']},{title:'Помощь и справочник',keys:['places','help','lost']}] as const;
const themeKey='konsta.theme.preference';
export default function App(){return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><KeyboardProvider><QueryClientProvider client={queryClient}><CityApp/></QueryClientProvider></KeyboardProvider></SafeAreaProvider></GestureHandlerRootView>;}
function CityApp(){
 useEffect(()=>{void registerMaintenance().catch(()=>{});return startOutbox();},[]);
 const sys=useColorScheme(),[theme,setTheme]=useState<ThemePreference>('system'),[themeLoaded,setThemeLoaded]=useState(false),[accent,setAccent]=useState('');
 useEffect(()=>{let alive=true;void SecureStore.getItemAsync('konsta.accent').then(v=>{if(alive&&validAccent(v))setAccent(v);}).catch(()=>{});return()=>{alive=false;};},[]);
 const changed=useRef(false),write=useRef(Promise.resolve());
 useEffect(()=>{let alive=true;SecureStore.getItemAsync(themeKey).then(v=>{if(alive&&!changed.current&&isTheme(v))setTheme(v);}).catch(()=>{}).finally(()=>{if(alive)setThemeLoaded(true);});return()=>{alive=false;};},[]);
 const c=accentColors(resolveTheme(theme,sys),accent);
 return <DeviceLockGate c={c}><ToastProvider c={c}><AppDialogProvider c={c}><MfaGate c={c}><CityShell c={c} theme={theme} themeLoaded={themeLoaded} accent={accent} onAccent={v=>{setAccent(v);void SecureStore.setItemAsync('konsta.accent',v).catch(()=>{});}} onTheme={v=>{changed.current=true;setTheme(v);write.current=write.current.catch(()=>{}).then(()=>SecureStore.setItemAsync(themeKey,v)).catch(()=>{});}}/></MfaGate></AppDialogProvider></ToastProvider></DeviceLockGate>;
}
function CityShell({c,theme,themeLoaded,onTheme,accent,onAccent}:{c:Colors;theme:ThemePreference;themeLoaded:boolean;onTheme:(v:ThemePreference)=>void;accent:string;onAccent:(v:string)=>void}){
 const [tab,setTab]=useState<Tab>('Главная'),[communities,setCommunities]=useState(false),[cityService,setCityService]=useState<CityCategory|null>(null),[composeRequest,setComposeRequest]=useState(0),[searchRequest,setSearchRequest]=useState(0),[notice,setNotice]=useState(false),[splash,setSplash]=useState(true);
 const [bootReady,setBootReady]=useState(false);
 useEffect(()=>{let alive=true;const started=Date.now();const done=()=>{if(alive){recordStartup(Date.now()-started);setBootReady(true);}};const deadline=setTimeout(done,2500);void initMediaSettings().then(preloadStartup).catch(()=>{}).finally(()=>{clearTimeout(deadline);done();});return()=>{alive=false;clearTimeout(deadline);};},[]);
 useFirstPermissions(!splash);
 const fade=useRef(new Animated.Value(1)).current,scroll=useRef<ScrollView>(null),reduced=useReducedMotion(),toast=useToast();
 useEffect(()=>{if(!themeLoaded||!bootReady)return;const t=setTimeout(()=>{if(reduced){setSplash(false);return;}Animated.timing(fade,{toValue:0,duration:280,useNativeDriver:true}).start(({finished})=>{if(finished)setSplash(false);});},650);return()=>{clearTimeout(t);fade.stopAnimation();};},[fade,themeLoaded,reduced,bootReady]);
 const [shareOpen,setShareOpen]=useState(false),[shareInput,setShareInput]=useState(''),[globalSearch,setGlobalSearch]=useState(false),[searchProfile,setSearchProfile]=useState<string|null>(null),[cityMap,setCityMap]=useState(false),[musicOpen,setMusicOpen]=useState(false),[chatTarget,setChatTarget]=useState<string|null>(null),[peopleRequest,setPeopleRequest]=useState(0),[communityTarget,setCommunityTarget]=useState<string|null>(null),[inviteTarget,setInviteTarget]=useState<string|null>(null);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[tab,communities,cityService,cityMap]);
 const openChat=(id:string)=>{setChatTarget(id);setTab('Чаты');};
 const openLink=(url:string)=>{setGlobalSearch(false);setShareInput(url);setShareOpen(true);};
 useEffect(()=>{let alive=true;const handle=(url:string)=>{if(alive&&url.startsWith('konstantinovsk://invite/')){const token=parseInvite(url);if(token){setInviteTarget(token);setTab('Сообщества');}return;}if(alive&&parseShare(url)){setShareInput(url);setShareOpen(true);}};void Linking.getInitialURL().then(url=>{if(url)handle(url);}).catch(()=>{});const sub=Linking.addEventListener('url',event=>handle(event.url));return()=>{alive=false;sub.remove();};},[]);
 const offline=useOffline();
 const center=useNoticeCenter(notice),distribution=useDistribution();
 const previousOwner=useRef<string|null>(null);
 useEffect(()=>{const old=previousOwner.current;previousOwner.current=center.uid;setSearchProfile(null);if(old&&old!==center.uid){setShareOpen(false);setShareInput('');setGlobalSearch(false);setMusicOpen(false);setNotice(false);setChatTarget(null);setCommunityTarget(null);setInviteTarget(null);setPeopleRequest(0);setCreateOpen(false);setRefreshing(false);setTab('Главная');}},[center.uid]);
  const staff=useStaff(center.uid),[createOpen,setCreateOpen]=useState(false),[refreshing,setRefreshing]=useState(false),[refreshRequest,setRefreshRequest]=useState(0);
 useActivityPing(center.uid);usePushRegistration(center.uid);useSessionSecurity(center.uid);useSecurityAlerts(center.uid,toast);
 usePushOpen(id=>{if(!id||!supabase){setNotice(true);return;}void Promise.resolve(supabase.rpc('kr_notice_target',{item:id})).then(({data,error})=>{if(error||!data){setNotice(true);return;}if(data.chat){setNotice(false);openChat(String(data.chat));}else if(data.community){setNotice(false);go('Сообщества');setCommunityTarget(String(data.community));}else if(data.friends){setNotice(false);go('Друзья');setPeopleRequest(v=>v+1);}else if(data.update){setNotice(false);go('Главная');void distribution.refresh();}else setNotice(true);}).catch(()=>setNotice(true));});
 const go=(next:Tab)=>{setRefreshing(false);setChatTarget(null);setCommunityTarget(null);setCityMap(false);if(next==='Сервисы'){setCommunities(false);setCityService(null);}setTab(next);};
 const openService=(key:CityCategory|'communities')=>{if(key==='communities'){go('Сообщества');return;}setCityMap(false);if(key==='market'){go('Маркет');return;}setCommunities(false);setCityService(key);setTab('Сервисы');};
 useEffect(()=>{const target=rootBackTarget(tab,!!(communities||cityService||cityMap));if(!target)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(target==='service-root'){setCommunities(false);setCityService(null);setCityMap(false);}else go(target);return true;});return()=>sub.remove();},[tab,communities,cityService,cityMap]);
 const title=(kicker:string,name:string,sub:string)=><View style={{gap:5,paddingVertical:5}}><Text style={[s.eyebrow,{color:c.muted}]}>{kicker}</Text><Text style={[s.heading,{color:c.text}]}>{name}</Text><Text style={[s.muted,{color:c.muted}]}>{sub}</Text></View>;
 const quick=(icon:IconName,label:string,action:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} style={({pressed})=>[s.quick,{backgroundColor:c.soft,borderColor:c.line,opacity:pressed?.7:1}]}><Icon name={icon} size={21} color={c.text}/><Text style={{color:c.text,fontSize:12,fontWeight:'700'}}>{label}</Text></Pressable>;
 const iconButton=(icon:IconName,label:string,action:()=>void)=><MotionPress accessibilityRole="button" accessibilityLabel={label} onPress={action} style={[s.iconButton,{backgroundColor:c.soft}]}><Icon name={icon} color={c.text}/></MotionPress>;
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={c.dark?'light-content':'dark-content'} backgroundColor={c.bg}/><ThemeSurface color={c.bg}>{null}</ThemeSurface><UpdateGate c={c} data={distribution} ready={!splash&&themeLoaded}/>
 <View style={{flex:1}}><View style={[s.header,{borderColor:c.line,backgroundColor:c.bg}]}><Image source={logo} style={s.logo}/><View style={{flex:1}}><Text numberOfLines={1} style={{color:c.text,fontWeight:'800',fontSize:17}}>{tab==='Главная'?'КОНСТАНТИНОВСК.RU':tab==='Сервисы'?'Город':tab}</Text></View>{iconButton('search','Поиск',()=>setGlobalSearch(true))}<View>{iconButton('bell','Уведомления'+(center.count?' · '+center.count:''),()=>setNotice(true))}{center.count>0&&<View pointerEvents="none" style={{position:'absolute',right:-4,top:-4,minWidth:19,borderRadius:12,paddingHorizontal:4,paddingVertical:2,backgroundColor:c.accent,alignItems:'center'}}><Text style={{color:c.inverse,fontWeight:'800',fontSize:10}}>{badgeCount(center.count)}</Text></View>}</View></View>
 {offline&&<View accessibilityLiveRegion="polite" style={{paddingHorizontal:16,paddingVertical:9,backgroundColor:c.soft,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.line}}><Text style={{color:c.text,fontSize:13,fontWeight:'700'}}>Нет подключения к интернету</Text><Text style={{color:c.muted,fontSize:12}}>Некоторые функции временно недоступны.</Text><ProButton c={c} label="Проверить подключение" onPress={()=>void refreshConnection()}/></View>}
 <View style={{flex:1,display:tab==='Главная'?'flex':'none'}}><ScreenBoundary c={c} onHome={()=>go('Главная')}><FeedPro colors={c} visible={tab==='Главная'&&!splash} composeRequest={composeRequest} searchRequest={searchRequest} refreshRequest={refreshRequest} onRefreshDone={()=>setRefreshing(false)} onProfile={()=>setTab('Профиль')} refreshing={refreshing} onPull={center.uid?()=>{setRefreshing(true);setRefreshRequest(v=>v+1);}:undefined} header={<View style={{gap:16}}> {<><ServiceBanner c={c}/><Distribution c={c} data={distribution} compact/></>}
 {<><StoriesPro key={center.uid||'guest'} c={c} uid={center.uid} visible={tab==='Главная'&&!splash}/><BannerCarousel c={c} uid={center.uid} manage={staff==='admin'||staff==='super_admin'} onCity={()=>go('Сервисы')}/><View style={s.quickRow}>{quick('market','Объявления',()=>openService('market'))}{quick('events','Афиша',()=>openService('events'))}</View>{title('ЛЕНТА','Новости города','Новости и важные события Константиновска')}</>}</View>}/></ScreenBoundary></View>
 <ScrollView ref={scroll} style={{flex:1,display:tab==='Главная'?'none':'flex'}} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}><MotionPanel revision={tab+':'+communities+':'+cityService+':'+cityMap} enabled={!reduced&&tab!=='Главная'} style={{gap:16}}>
 {tab==='Чаты'&&<ScreenBoundary c={c} onHome={()=>go('Главная')}><ChatPro colors={c} onProfile={()=>setTab('Профиль')} initialChat={chatTarget} onOpened={()=>setChatTarget(null)}/></ScreenBoundary>}
 {tab==='Сообщества'&&<ScreenBoundary c={c} onHome={()=>go('Главная')}><CommunitiesPro colors={c} initialCommunity={communityTarget} initialInvite={inviteTarget} onInviteOpened={()=>setInviteTarget(null)} onOpened={()=>setCommunityTarget(null)} onProfile={()=>go('Профиль')}/></ScreenBoundary>}
 {tab==='Друзья'&&(center.uid?<ProfilePro key={center.uid+':friends:'+peopleRequest} uid={center.uid} colors={c} area="people" initialSection={peopleRequest?'incoming':'friends'} onOpenChat={openChat}/>:<ProButton c={c} label="Войти в аккаунт" onPress={()=>go('Профиль')}/>)}
 {tab==='Сервисы'&&cityService&&!communities&&<><BackButton c={c} onPress={()=>setCityService(null)}/><ScreenBoundary key={cityService} c={c} onHome={()=>go('Главная')}><CityServices key={cityService} category={cityService} colors={c} onProfile={()=>setTab('Профиль')} onChat={openChat}/></ScreenBoundary></>}
 {tab==='Сервисы'&&cityMap&&<><BackButton c={c} onPress={()=>setCityMap(false)}/><ScreenBoundary c={c} onHome={()=>go('Главная')}><CityMap c={c} onLink={openLink} onAdd={()=>openService('places')}/></ScreenBoundary></>}
 {tab==='Сервисы'&&!communities&&!cityService&&!cityMap&&<>{title('ГОРОДСКАЯ ПЛАТФОРМА','Сервисы города','Всё полезное в одном месте')}<ProButton c={c} label="Создать" primary onPress={()=>setCreateOpen(true)}/><CategoryGroup c={c} title="Музыка"><CategoryRow c={c} icon="play" label="Музыка PRO" detail="Локальный проигрыватель" last onPress={()=>setMusicOpen(true)}/></CategoryGroup><CategoryGroup c={c} title="Город"><CategoryRow c={c} icon="places" label="Карта города" detail="Организации, места и события" last onPress={()=>setCityMap(true)}/></CategoryGroup>{cityGroups.map(group=><CategoryGroup key={group.title} c={c} title={group.title}>{group.keys.map((key,i)=>{const entry=cityCategories.find(v=>v.key===key)!;return <CategoryRow key={key} c={c} icon={key} label={entry.name} detail={entry.desc} last={i===group.keys.length-1} onPress={()=>openService(key)}/>;})}</CategoryGroup>)}</>}
 {tab==='Маркет'&&<><BackButton c={c} onPress={()=>go('Сервисы')}/><ScreenBoundary c={c} onHome={()=>go('Главная')}><CityServices key="market-tab" category="market" colors={c} onProfile={()=>setTab('Профиль')} onChat={openChat}/></ScreenBoundary></>}
 <View style={{display:tab==='Профиль'?'flex':'none'}}><ScreenBoundary c={c} onHome={()=>go('Главная')}><AccountPanel colors={c} onOpenChat={openChat} peopleRequest={peopleRequest} visible={tab==='Профиль'} themeLabel={theme==='system'?'Системная':theme==='dark'?'Тёмная':'Светлая'} themeContent={<View style={[s.settings,{backgroundColor:c.card,borderColor:c.line}]}><Text style={{fontSize:19,fontWeight:'800',color:c.text}}>Оформление</Text><View style={s.quickRow}>{(['system','dark','light'] as const).map((v,i)=><Pressable accessibilityRole="radio" accessibilityState={{selected:theme===v}} key={v} onPress={()=>{onTheme(v);toast('Оформление изменено');}} style={[s.themeChoice,{backgroundColor:theme===v?c.accent:c.soft,borderColor:c.line}]}><Icon name={(['phone','moon','sun'] as const)[i]} color={theme===v?c.inverse:c.text}/><Text style={{color:theme===v?c.inverse:c.text,fontSize:12,fontWeight:'700'}}>{['Система','Тёмная','Светлая'][i]}</Text></Pressable>)}</View><AccentPicker c={c} value={accent} onChange={onAccent}/><Text style={[s.muted,{color:c.muted}]}>Версия {APP_VERSION_LABEL} · Тестовая сборка</Text></View>} distributionContent={<Distribution c={c} data={distribution}/>} onNotices={()=>setNotice(true)} onHome={()=>go('Главная')} onPageChange={()=>scroll.current?.scrollTo({y:0,animated:false})}/></ScreenBoundary></View>
 </MotionPanel></ScrollView></View>

 <Sheet c={c} title="Создать" gesture open={createOpen} onClose={()=>setCreateOpen(false)}>{!center.uid?<ProButton c={c} label="Войти в аккаунт" primary onPress={()=>{setCreateOpen(false);go('Профиль');}}/>:<>{canPublishHome(staff)&&<ProButton c={c} label="Создать публикацию" primary onPress={()=>{setCreateOpen(false);go('Главная');setComposeRequest(v=>v+1);}}/>}{([{key:'market',label:'Объявление'},{key:'communities',label:'Сообщество или канал'},{key:'events',label:'Мероприятие'},{key:'business',label:'Организация'},{key:'ideas',label:'Городская инициатива'}] as const).map(v=><ProButton key={v.key} c={c} label={v.label} onPress={()=>{setCreateOpen(false);openService(v.key);}}/>)}<ProButton c={c} label="Новый чат" onPress={()=>{setCreateOpen(false);go('Чаты');}}/></>}</Sheet>
 <MusicPro key={center.uid||'guest'} owner={center.uid||'guest'} c={c} open={musicOpen} onClose={()=>setMusicOpen(false)} onOpen={()=>setMusicOpen(true)}/>
 <AnimatedBottomBar tab={tab} c={c} onChange={go}/>
  <GlobalSearch key={center.uid||'guest'} c={c} open={globalSearch} onClose={()=>setGlobalSearch(false)} onLink={openLink} onProfile={id=>{setGlobalSearch(false);if(id===center.uid)go('Профиль');else setSearchProfile(id);}} onCommunity={id=>{setGlobalSearch(false);go('Сообщества');setCommunityTarget(id);}}/>
  <Modal visible={!!searchProfile&&!!center.uid} animationType={reduced?'none':'slide'} onRequestClose={()=>setSearchProfile(null)}>{searchProfile&&center.uid&&<SafeAreaView style={{flex:1,backgroundColor:c.bg}}><PublicProfileCard key={center.uid+':'+searchProfile} id={searchProfile} c={c} onBack={()=>setSearchProfile(null)} onOpenChat={id=>{setSearchProfile(null);openChat(id);}}/></SafeAreaView>}</Modal>
 <ShareResolver c={c} open={shareOpen} url={shareInput} onClose={()=>setShareOpen(false)} onNavigate={p=>{setShareOpen(false);if(p.kind==='profile')go('Профиль');else if(p.kind==='community'){go('Сообщества');setCommunityTarget(p.id);}else if(p.kind==='city'&&p.category&&cityCategories.some(v=>v.key===p.category))openService(p.category as CityCategory);else go('Главная');}}/>
 <Modal visible={notice} transparent animationType={reduced?'none':'slide'} onRequestClose={()=>setNotice(false)}><View style={s.overlay}><Pressable accessibilityLabel="Закрыть уведомления" style={StyleSheet.absoluteFill} onPress={()=>setNotice(false)}/><SafeAreaView edges={['bottom']} style={[s.sheet,{backgroundColor:'transparent',borderColor:'transparent'}]}><SquircleBackground color={c.card} stroke={c.line} radius={30} topOnly/><View style={[s.handle,{backgroundColor:c.line}]}/><View style={s.sheetHead}><Text style={{fontSize:24,fontWeight:'800',color:c.text}}>Уведомления</Text>{iconButton('close','Закрыть',()=>setNotice(false))}</View><NoticeCenter key={center.uid||'guest'} c={c} center={center} go={(where,target)=>{setNotice(false);if(where==='Чаты'&&target)openChat(target);else if(where==='Сообщества'&&target){go('Сообщества');setCommunityTarget(target);}else if(where==='Профиль'&&target==='incoming'){go('Друзья');setPeopleRequest(v=>v+1);}else go(where);}} onLink={url=>{setNotice(false);openLink(url);}}/></SafeAreaView></View></Modal>
 {splash&&<Animated.View style={[StyleSheet.absoluteFillObject,s.splash,{opacity:fade}]}><Image source={logo} style={{width:128,height:128,borderRadius:32}}/><Text style={{color:'#fff',fontSize:20,fontWeight:'900',textAlign:'center',letterSpacing:.4}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:'#AAA',fontSize:13}}>Один город. Тысячи историй.</Text><Text style={{color:'#AAA',fontSize:12}}>{bootReady?'Подготовка интерфейса…':'Синхронизация данных…'}</Text>{!reduced&&<LottieView source={require('./assets/loading-orbit.json')} autoPlay loop style={{width:42,height:42}}/>}<Text style={{color:'#999',position:'absolute',bottom:40,fontSize:12,letterSpacing:2}}>{APP_VERSION_LABEL.toUpperCase()}</Text></Animated.View>}
 </SafeAreaView>;
}
const s=StyleSheet.create({header:{flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:14,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth},logo:{width:42,height:42,borderRadius:12},iconButton:{width:ui.iconButton,height:ui.iconButton,borderRadius:ui.iconRadius,alignItems:'center',justifyContent:'center'},content:{padding:16,paddingBottom:24},eyebrow:{fontSize:10,fontWeight:'800',letterSpacing:1.6},heading:{fontWeight:'900',fontSize:30,letterSpacing:-1.1},muted:{fontSize:13,lineHeight:19},hero:{padding:22,borderRadius:26,gap:12,overflow:'hidden',minHeight:180},heroTitle:{fontSize:34,lineHeight:39,fontWeight:'900',letterSpacing:-1.4},heroCircle:{position:'absolute',width:200,height:200,right:-90,top:-55,borderRadius:100,borderWidth:25},heroCircle2:{position:'absolute',width:170,height:170,right:-45,bottom:-120,borderRadius:85,borderWidth:20},quickRow:{flexDirection:'row',gap:8},quick:{flex:1,minHeight:72,borderWidth:1,borderRadius:18,justifyContent:'center',alignItems:'center',padding:7,gap:7},grid:{flexDirection:'row',flexWrap:'wrap',gap:10},tile:{width:'48%',flexGrow:1,borderWidth:1,borderRadius:ui.cardRadius,padding:ui.cardPadding,gap:ui.gap,minHeight:145},tileTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},tileIcon:{width:48,height:48,borderRadius:17,alignItems:'center',justifyContent:'center'},nav:{flexDirection:'row',borderTopWidth:1,paddingTop:6,paddingBottom:5,paddingHorizontal:3},navItem:{flex:1,alignItems:'center',justifyContent:'flex-end',minHeight:61,gap:4},navIcon:{alignItems:'center',justifyContent:'center'},settings:{padding:ui.cardPadding,borderRadius:ui.cardRadius,borderWidth:1,gap:ui.sectionGap},themeChoice:{flex:1,minHeight:66,borderWidth:1,borderRadius:16,alignItems:'center',justifyContent:'center',gap:6,padding:6},overlay:{flex:1,backgroundColor:'#0009',justifyContent:'flex-end'},sheet:{borderTopLeftRadius:30,borderTopRightRadius:30,borderWidth:1,padding:20,gap:14},handle:{alignSelf:'center',width:36,height:4,borderRadius:2},sheetHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},splash:{backgroundColor:'#09090B',justifyContent:'center',alignItems:'center',gap:15,padding:20}});
