import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ReviewedCardInput } from '@foundation/core';
import { theme } from '../theme/theme';

export type WorkloadRow = ReviewedCardInput & {id:string; selected:boolean};

export default function WorkloadReview({rows,saving,error,onChange,onSave,onDiscard}: {
  rows:WorkloadRow[]; saving:boolean; error:string;
  onChange:(id:string, update:Partial<WorkloadRow>)=>void; onSave:()=>void; onDiscard:()=>void;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>Review what’s on your plate</Text>
    <Text style={styles.note}>Review new cards or missing exam dates. Nothing will be scheduled.</Text>
    {rows.map((row,index)=><View key={row.id} style={styles.row}>
      <Pressable accessibilityRole="checkbox" aria-checked={row.selected} accessibilityState={{checked:row.selected}}
        accessibilityLabel={'Include '+row.title} disabled={saving}
        onPress={()=>onChange(row.id,{selected:!row.selected})} style={styles.link}>
        <Text style={styles.heading}>{row.selected?'✓':'□'} {row.kind==='exam'?'Your study':'Teaching work'}</Text>
      </Pressable>
      {row.selected && <>
        <TextInput accessibilityLabel={'Card title '+(index+1)} value={row.title} maxLength={100} editable={!saving && !row.dateTargetId}
          onChangeText={title=>onChange(row.id,{title})} style={styles.input}/>
        {row.kind==='exam' && <>
          {row.dateTargetId ? <Text style={styles.note}>Fill in the date on this existing card. Other details stay as they are.</Text> :
            <TextInput accessibilityLabel="Exam subjects" placeholder="Subjects or next step (optional)"
              value={row.nextStep} maxLength={180} editable={!saving} onChangeText={nextStep=>onChange(row.id,{nextStep})} style={styles.input}/>}
          <TextInput accessibilityLabel="Exact exam date" placeholder="YYYY-MM-DD (leave blank if unknown)"
            value={row.dueDate} maxLength={10} editable={!saving} onChangeText={dueDate=>onChange(row.id,{dueDate})} style={styles.input}/>
        </>}
      </>}
    </View>)}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={saving||!rows.some(row=>row.selected)} onPress={onSave} style={styles.save}>
        <Text style={styles.saveText}>{saving?'Saving…':'Save selected cards'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={saving} onPress={onDiscard} style={styles.link}>
        <Text style={styles.note}>Discard review</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel:{padding:11,gap:8,borderRadius:10,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted},
  row:{gap:5,borderTopWidth:1,borderColor:theme.colors.border,paddingTop:4},
  heading:{fontWeight:'700',color:theme.colors.textPrimary,fontSize:15},
  note:{color:theme.colors.textSecondary,fontSize:14,lineHeight:19},
  input:{minHeight:44,paddingHorizontal:9,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,backgroundColor:theme.colors.surface,color:theme.colors.textPrimary},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
  link:{minHeight:44,paddingHorizontal:5,justifyContent:'center',alignSelf:'flex-start'},
  save:{ ...buttonArt.primary, minHeight:44,paddingHorizontal:9,justifyContent:'center' },
  saveText:{ ...buttonArt.label },
  error:{color:theme.colors.errorText},
});

const paletteBase_styles=styles;
