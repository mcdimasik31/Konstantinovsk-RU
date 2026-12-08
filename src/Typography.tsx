import React from 'react';
import {Platform,Text as NativeText,TextInput as NativeTextInput} from 'react-native';
import type {TextProps,TextInputProps} from 'react-native';
const family=Platform.OS==='android'?{fontFamily:'Montserrat'}:undefined;
export const Text=React.forwardRef<React.ElementRef<typeof NativeText>,TextProps>((props,ref)=><NativeText {...props} ref={ref} style={[family,props.style]}/>);
export const TextInput=React.forwardRef<React.ElementRef<typeof NativeTextInput>,TextInputProps>((props,ref)=><NativeTextInput {...props} ref={ref} style={[family,props.style]}/>);
