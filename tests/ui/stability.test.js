import React from 'react';
import {Text} from 'react-native';
import {fireEvent,render,screen} from '@testing-library/react-native';
import {BackButton} from '../../src/BackButton';
import {ScreenBoundary} from '../../src/ScreenBoundary';
import {resolveTheme} from '../../src/designTheme';
jest.mock('../../src/Icons',()=>({Icon:()=>null}));
// Native worklets are not available in Jest. Preserve actual button props and events.
jest.mock('../../src/MotionUI',()=>({MotionPress:require('react-native').Pressable,MotionPanel:require('react-native').View}));
const c=resolveTheme('dark','dark');
test('profile back returns to root',()=>{
 const go=jest.fn();
 render(<BackButton c={c} label="Назад в профиль" onPress={go}/>);
 fireEvent.press(screen.getByRole('button',{name:'Назад в профиль'}));
 expect(go).toHaveBeenCalledTimes(1);
});
test('back is disabled during an ongoing save',()=>{
 const go=jest.fn();
 render(<BackButton c={c} disabled onPress={go}/>);
 fireEvent.press(screen.getByRole('button',{name:'Назад'}));
 expect(go).not.toHaveBeenCalled();
});
test('boundary preserves healthy screen',()=>{
 render(<ScreenBoundary c={c} onHome={jest.fn()}><Text>Профиль</Text></ScreenBoundary>);
 expect(screen.getByText('Профиль')).toBeTruthy();
});
