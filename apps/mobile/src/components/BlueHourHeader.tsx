import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import type {ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';

type HeaderAction = {label:string; visibleLabel?:string; primary?:boolean; onPress:()=>void; disabled?:boolean};

export default function BlueHourHeader({title,back,action,aside,titleStyle}:{
  title:string; back:HeaderAction; action?:HeaderAction; aside?:ReactNode; titleStyle?:StyleProp<TextStyle>;
}) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const renderAction=(item:HeaderAction)=><Pressable accessibilityRole="button"
    accessibilityLabel={item.label} accessibilityState={{disabled:!!item.disabled}} disabled={item.disabled}
    onPress={item.onPress} style={({pressed})=>[styles.control,item.primary&&buttonArt.primary,!!item.disabled&&styles.disabled,pressed&&buttonArt.pressed]}>
    <Text style={styles.controlText}>{item.visibleLabel??item.label}</Text>
  </Pressable>;
  return <View style={styles.header} testID="blue-hour-screen-header">
    {renderAction(back)}
    <Text accessibilityRole="header" style={[styles.title,titleStyle]}>{title}</Text>
    {action ? renderAction(action) : aside ?? <View style={styles.spacer}/>}
  </View>;
}

const styles=StyleSheet.create({
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',columnGap:6,rowGap:0,flexWrap:'wrap',
    backgroundColor:blue.night,borderBottomWidth:1,borderBottomColor:blue.tileBorder,minHeight:62,paddingHorizontal:10,paddingVertical:6},
  title:{flexGrow:1,flexShrink:1,flexBasis:0,minWidth:80,color:blue.paper,fontSize:20,lineHeight:24,fontWeight:'800',textAlign:'center'},
  control:{ ...buttonArt.tile, minHeight:48,minWidth:56,paddingHorizontal:6,justifyContent:'center',alignItems:'center' },
  controlText:{ ...buttonArt.label, fontSize:14,lineHeight:20,textAlign:'center' },
  spacer:{minWidth:56},
  disabled:{opacity:.55},
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
