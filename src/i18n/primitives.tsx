import { useSyncExternalStore, type ComponentProps } from 'react';
import * as Native from 'react-native';
import {getUiLanguage,subscribeUiLanguage,translateUI} from './runtime';
export function useUiLanguage(){return useSyncExternalStore(subscribeUiLanguage,getUiLanguage,getUiLanguage);}
export function MobileMessage({text}:{text:string}){useUiLanguage();return translateUI(text);}
export function MobileText(props:ComponentProps<typeof Native.Text>){const language=useUiLanguage();const alignment=Native.StyleSheet.flatten(props.style)?.textAlign;return <Native.Text {...props} style={[props.style,language==='ar'&&{writingDirection:'rtl',textAlign:alignment==='center'||alignment==='justify'?alignment:'right'}]} />;}
export function MobileView(props:ComponentProps<typeof Native.View>){const language=useUiLanguage();return <Native.View {...props} style={[{direction:language==='ar'?'rtl':'ltr'},props.style]} />;}
export function MobileTextInput(props:ComponentProps<typeof Native.TextInput>){const language=useUiLanguage();const numeric=['numeric','number-pad','decimal-pad','phone-pad','email-address'].includes(props.keyboardType || '');return <Native.TextInput {...props} style={[props.style,language==='ar'&&!numeric&&{writingDirection:'rtl',textAlign:'right'}]} />;}
