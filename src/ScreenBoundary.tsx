import React from 'react';
import {Pressable,Text,View} from 'react-native';
import type {Colors} from './designTheme';
type Props={c:Colors;children:React.ReactNode;onHome:()=>void};
export class ScreenBoundary extends React.Component<Props,{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  const {c}=this.props;
  return <View style={{padding:20,gap:12,backgroundColor:c.card,borderRadius:24}}>
   <Text accessibilityRole="header" style={{color:c.text,fontSize:19,fontWeight:'700'}}>Не удалось открыть раздел</Text>
   <Text style={{color:c.muted}}>Ваш аккаунт сохранён. Попробуйте открыть раздел ещё раз.</Text>
   <Pressable accessibilityRole="button" onPress={()=>this.setState({failed:false})} style={{padding:14,backgroundColor:c.soft,borderRadius:18}}><Text style={{color:c.text}}>Повторить</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={()=>{this.props.onHome();this.setState({failed:false});}} style={{padding:14,backgroundColor:c.soft,borderRadius:18}}><Text style={{color:c.text}}>На главную</Text></Pressable>
  </View>;
 }
}
