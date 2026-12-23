import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { blueHourHome as blue } from '../theme/blueHourHome';

export type HelpDestination = 'agenda' | 'chat' | 'gift' | 'shop' | 'room' | 'starter';

const sections: ReadonlyArray<{title:string;body:string;links:readonly {label:string;route:HelpDestination}[]}> = [
  {title:'Plan today',body:'See today’s tasks and study sessions in Agenda. If you have a little time, ask X for an idea. You can choose to rest or leave the time open.',links:[{label:'Agenda',route:'agenda'},{label:'Chat with X',route:'chat'},{label:'First plan',route:'starter'}]},
  {title:'Daily Gift and Coins',body:'You can open one gift a day. Skipping a day doesn’t reset your place. Spend earned Coins in the Shop; checking an item never spends Coins.',links:[{label:'Daily Gift',route:'gift'},{label:'Shop',route:'shop'}]},
  {title:'X’s room and keepsakes',body:'If the room or a purchase is locked, its screen tells you when it opens. Use the Keepsake shelf to see what you’ve earned.',links:[{label:'X’s room',route:'room'}]},
];

export default function HelpScreen({onHome,onOpen,onSettings}:{
  onHome:()=>void; onOpen:(route:HelpDestination)=>void; onSettings:()=>void;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  const button=(label:string,onPress:()=>void,key?:string)=>(
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({pressed})=>[styles.button,pressed&&styles.pressed]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
  return <View style={styles.root}>
    <BlueHourHeader title="Help" back={{label:'Home',onPress:onHome}} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>LIFEQUEST GUIDE</Text>
        <Text style={styles.subtitle}>Find your way around, at your own pace.</Text>
      </View>
      {sections.map(section=><View key={section.title} style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{section.title}</Text>
        <Text style={styles.body}>{section.body}</Text>
        <View style={styles.links}>{section.links.map(link=>button(link.label,()=>onOpen(link.route),link.route))}</View>
      </View>)}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Phone reminders</Text>
        <Text style={styles.body}>{Platform.OS==='web'
          ? 'This browser build doesn’t send phone reminders. In the installed app, allow notifications in your phone’s settings and turn on reminders in LifeQuest Settings.'
          : 'For reminders from the installed app, allow notifications in your phone’s settings and turn on reminders in LifeQuest Settings. A task also needs a scheduled time.'}</Text>
        {button('Settings',onSettings)}
      </View>
    </ScrollView>
  </View>;
}

const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:blue.night},
  content:{padding:14,gap:12},
  hero:{gap:3,paddingVertical:4},
  eyebrow:{fontSize:11,letterSpacing:1.2,fontWeight:'800',color:blue.gold},
  subtitle:{fontSize:14,lineHeight:20,color:blue.cream},
  card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,padding:12,gap:7},
  heading:{fontSize:17,fontWeight:'800',color:blue.ink},
  body:{fontSize:15,lineHeight:22,color:blue.ink},
  links:{flexDirection:'row',flexWrap:'wrap',gap:6},
  button:{ ...buttonArt.tile, alignSelf:'flex-start',minHeight:44,justifyContent:'center',paddingHorizontal:10,paddingVertical:4,
  },
  buttonLabel:{ ...buttonArt.label, fontSize:14,lineHeight:20 },
  pressed:{opacity:.82},
});

const paletteBase_styles=styles;
