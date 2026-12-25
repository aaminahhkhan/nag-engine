import {createContext,useContext,type ReactNode} from 'react';
import {StyleSheet,type TextStyle,type ViewStyle,type ImageStyle} from 'react-native';
import {equippedPlayerTheme,type PlayerThemeId} from '@foundation/core';
import {blueHourHome as base} from './blueHourHome';

const defaultPalette={...base,surface:'#fff7e8',surfaceAlt:'#fff8e9'};
type Palette=Record<keyof typeof defaultPalette,string>;
const palettes:Record<PlayerThemeId,Palette>={
 // Keep contrast, reward and warning semantics. The sky illustration and
 // original pixel sprites are not color-filtered.
 plum_glow:{...defaultPalette,surface:'#fff2ec',surfaceAlt:'#fff4ef',night:'#38273e',tile:'#51354d',tileBorder:'#a97c96',violet:'#785172',paper:'#f9eadf',paperBorder:'#c2a5a9',ink:'#302337',secondary:'#644559',shadow:'#211729'},
 rainy_teal:{...defaultPalette,surface:'#f1f8f0',surfaceAlt:'#f7fcf4',night:'#213b40',tile:'#315157',tileBorder:'#7eaaa2',violet:'#396762',paper:'#eaf1df',paperBorder:'#aabfb2',ink:'#203738',secondary:'#476360',shadow:'#13272d'},
 indigo_moon:{...defaultPalette,surface:'#f7f4fe',surfaceAlt:'#f9f7ff',night:'#252a49',tile:'#343d61',tileBorder:'#8c98c3',violet:'#515e8f',paper:'#edeaf7',paperBorder:'#afb0c9',ink:'#232841',secondary:'#474d70',shadow:'#171c32'},
};
const PaletteContext=createContext<Palette>(defaultPalette);
export function playerPalette(id:PlayerThemeId|null){return id?palettes[id]:defaultPalette;}
export function PlayerPaletteProvider({id,level,owned,children}:{id:unknown;level:unknown;owned?:unknown;children:ReactNode}){
 const earned=equippedPlayerTheme(id,level,owned);
 return <PaletteContext.Provider value={playerPalette(earned?.id??null)}>{children}</PaletteContext.Provider>;
}
export function usePlayerPalette(){return useContext(PaletteContext);}
const colors=Object.entries(defaultPalette) as [keyof Palette,string][];
const colorFields=new Set(['backgroundColor','color','borderColor','borderTopColor','borderBottomColor','borderLeftColor','borderRightColor','borderStartColor','borderEndColor','shadowColor','tintColor','outlineColor','textDecorationColor']);
type NamedStyles=Record<string,ViewStyle|TextStyle|ImageStyle>;
// All supplied tables are module-static. Cache one mapped table per palette,
// not one copy per render, card, or repeated button.
const mappedTables=new WeakMap<Palette,WeakMap<object,object>>();
/** Recolor only exact shared design tokens, not semantic or room-art colors.
 * Preserve style keys and RN layout/typography, default objects unchanged. */
export function usePaletteStyles<T extends NamedStyles>(styles:T):T{
 const palette=usePlayerPalette();
 if(palette===defaultPalette)return styles;
 let cache=mappedTables.get(palette);
 if(!cache){cache=new WeakMap();mappedTables.set(palette,cache);}
 const previous=cache.get(styles);
 if(previous)return previous as T;
 const tokens=new Map(colors.map(([key,value])=>[value.toLowerCase(),palette[key]]));
 const mapped=Object.fromEntries(Object.entries(styles).map(([name,style])=>{
   const flat=StyleSheet.flatten(style);
   return [name,Object.fromEntries(Object.entries(flat??{}).map(([key,value])=>
     [key,colorFields.has(key)&&typeof value==='string'?tokens.get(value.toLowerCase())??value:value]))];
 }));
 cache.set(styles,mapped);
 return mapped as T;
}
