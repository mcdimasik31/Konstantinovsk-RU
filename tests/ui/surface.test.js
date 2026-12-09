import React from 'react';
import {Text} from 'react-native';
import {render,screen,fireEvent} from '@testing-library/react-native';
import {View,Pressable,surfacePaint} from '../../src/SurfaceUI';
test('card uses continuous surface and preserves children',()=>{
 const style={backgroundColor:'#222222',borderRadius:24,borderColor:'#555555',borderWidth:1};
 expect(surfacePaint(style)).toEqual({color:'#222222',radius:24,stroke:'#555555'});
 render(<View style={style}><Text>Карточка</Text></View>);
 expect(screen.getByText('Карточка')).toBeTruthy();
});
test('square controls use squircles and clipped media remain native',()=>{
 expect(surfacePaint({width:44,height:44,borderRadius:22,backgroundColor:'#222'})).toEqual({color:'#222',radius:22,stroke:undefined});
 expect(surfacePaint({borderRadius:24,overflow:'hidden',backgroundColor:'#222'})).toBeNull();
});
test('shared pressable preserves accessibility and actions',()=>{
 const press=jest.fn();
 render(<Pressable accessibilityRole="button" accessibilityLabel="Добавить фото" style={({pressed})=>({backgroundColor:pressed?'#444':'#222',borderRadius:18})} onPress={press}><Text>Фото</Text></Pressable>);
 fireEvent.press(screen.getByRole('button',{name:'Добавить фото'}));
 expect(press).toHaveBeenCalledTimes(1);
});

test('bottom sheets use a continuous top edge',()=>{
 expect(surfacePaint({borderTopLeftRadius:32,borderTopRightRadius:32,backgroundColor:'#222'})).toEqual({color:'#222',radius:32,topOnly:true,stroke:undefined});
});
