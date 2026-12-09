import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect } from 'react';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';

type Tool={label:string;run:()=>void;id?:string};
export default function RoomToolsMenu({onClose,tools,maxHeight}:{
  onClose:()=>void;tools:readonly Tool[];maxHeight:number;
}) {
  const ref=usePanelKeyboard('tools',onClose);
  useEffect(()=>{
    if(Platform.OS!=='android')return;
    const s=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});
    return ()=>s.remove();
  },[onClose]);
  return <View style={styles.cover}>
    <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={onClose}/>
    <View ref={ref} aria-modal={Platform.OS==='web'?true:undefined} accessibilityViewIsModal
      onAccessibilityEscape={onClose} role={Platform.OS==='web'?'dialog':undefined}
      tabIndex={Platform.OS==='web'?-1:undefined} accessibilityLabel="Room actions"
      style={[styles.panel,{maxHeight}]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Room actions</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close room actions" onPress={onClose} style={styles.close}>
          <Text style={styles.title}>×</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.tools}>
        {tools.map(t=><Pressable key={t.id||t.label} testID={t.id} accessibilityRole="button"
          onPress={t.run} style={({pressed})=>[styles.tool,pressed&&styles.pressed]}>
          <Text style={styles.toolText}>{t.label}</Text>
        </Pressable>)}
      </ScrollView>
    </View>
  </View>;
}

const styles=StyleSheet.create({
  cover:{...StyleSheet.absoluteFill,zIndex:25,justifyContent:'flex-end',padding:10,backgroundColor:'#10191f4d'},
  panel:{width:'100%',maxWidth:390,alignSelf:'center',backgroundColor:'#1c2a31',borderRadius:12,
    borderColor:'#ac9166',borderWidth:1,padding:9,gap:3},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingLeft:5,gap:6},
  title:{fontSize:16,fontWeight:'800',color:'#f5e2bf'},
  close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
  tools:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:5,paddingBottom:1},
  tool:{flexBasis:'47%',flexGrow:1,minHeight:44,minWidth:98,borderRadius:6,backgroundColor:'#2c3c43',
    borderColor:'#7c6b57',borderWidth:1,justifyContent:'center',paddingHorizontal:7,paddingVertical:4},
  toolText:{color:'#fff1d8',fontWeight:'700',fontSize:13},
  pressed:{opacity:.72},
});
