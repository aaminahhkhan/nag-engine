import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

// These are separate earned fictional X notes, never purchases or generated
// advice. Unlock order is durable; each note is readable only after earning.
const notes=[
 {title:'A small thing',line:'I kept this here. Don’t have a big reaction or anything. It’s just a piece of paper.'},
 {title:'The unfinished list',line:'You can leave something for tomorrow. It doesn’t have to follow you to bed.'},
 {title:'A rainy afternoon',line:'The room is too quiet today. Sit for a while, if you want. I’ll put the kettle on.'},
 {title:'One more star',line:'I folded another one. This one came out a little crooked. Still counts.'},
 {title:'A separate page',line:'Your day can be a mess and still be yours. Start with one thing you actually want to do.'},
] as const;
export default function GiftNoteArchive({pages,nextBonus}:{pages:number;nextBonus:boolean}){
 const styles=usePaletteStyles(baseStyles);
 const [selected,setSelected]=useState<number|null>(null);
 const note=selected!==null&&selected<pages?notes[selected]:null;
 return <View style={styles.panel} testID="gift-note-archive">
   <View style={styles.row}><Text accessibilityRole="header" style={styles.title}>Pages from X</Text><Text style={styles.count}>{pages}/5 pages</Text></View>
   <Text style={styles.copy}>{nextBonus?'The seventh gift includes a new page.':pages===5?'Your little collection is complete.':'Keep a page from each seventh-step gift. Missed days do not erase them.'}</Text>
   {note?<View style={styles.letter} testID="gift-note-open">
    <Text style={styles.letterTitle}>{note.title}</Text><Text style={styles.letterCopy}>{note.line}</Text><Text style={styles.signature}>X</Text>
    <Pressable accessibilityRole="button" onPress={()=>setSelected(null)} style={styles.button}><Text style={styles.buttonText}>Return to pages</Text></Pressable>
   </View>:<View style={styles.grid}>{notes.map((n,i)=>i<pages?
    <Pressable key={n.title} accessibilityRole="button" accessibilityLabel={'Read page '+(i+1)+': '+n.title} onPress={()=>setSelected(i)} style={styles.page}>
     <Text style={styles.pageIcon}>✉</Text><Text style={styles.pageNumber}>{i+1}</Text>
    </Pressable>:<View key={n.title} accessible accessibilityLabel={'Page '+(i+1)+' locked'} style={[styles.page,styles.locked]}><Text style={styles.lockedIcon}>?</Text><Text style={styles.pageNumber}>{i+1}</Text></View>)}</View>}
 </View>;
}
const baseStyles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},title:{fontSize:17,fontWeight:'800',color:blue.ink,flexShrink:1},count:{fontSize:13,fontWeight:'700',color:blue.secondary},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},grid:{flexDirection:'row',gap:5},page:{flex:1,minHeight:45,justifyContent:'center',alignItems:'center',backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderBottomWidth:3,borderBottomColor:blue.shadow,borderRadius:5,gap:2},
 locked:{backgroundColor:'#dfd3bc',borderColor:'#b6a68c',borderBottomColor:'#b6a68c'},pageIcon:{color:blue.gold,fontSize:17},lockedIcon:{fontSize:15,fontWeight:'700',color:'#675742'},pageNumber:{fontSize:10,color:blue.secondary,backgroundColor:blue.paper,borderRadius:5,paddingHorizontal:4},
 letter:{padding:12,gap:9,backgroundColor:'#fff4dc',borderColor:'#bba386',borderWidth:1,borderRadius:5},letterTitle:{fontSize:18,fontWeight:'800',color:'#3e2e3a'},letterCopy:{fontSize:15,lineHeight:23,color:'#483b48'},signature:{alignSelf:'flex-end',fontSize:16,fontWeight:'800',color:blue.ember},button:{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center'},buttonText:{...buttonArt.label,fontSize:13},
});
