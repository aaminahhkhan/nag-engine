import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {formatProjectDate,type ReviewedCardInput} from '@foundation/core';
import { theme } from '../theme/theme';

export type WorkloadRow = ReviewedCardInput & {id:string; selected:boolean; projectDraft?:boolean; relative?:{phrase:string;dateChoices:string[];needsTitle:boolean;dateUnknown?:boolean}};

export default function WorkloadReview({rows,saving,ready=true,error,onChange,onSave,onDiscard}: {
  rows:WorkloadRow[]; saving:boolean; ready?:boolean; error:string;
  onChange:(id:string, update:Partial<WorkloadRow>)=>void; onSave:()=>void; onDiscard:()=>void;
}) {
  const styles=usePaletteStyles(paletteBase_styles);
  const art=usePaletteStyles(buttonArt);

  return <View style={styles.panel}>
    <Text style={styles.kicker}>X · PLAN REVIEW</Text>
    <Text accessibilityRole="header" style={styles.heading}>Review what’s on your plate</Text>
    <Text style={styles.note}>{rows.length===1&&rows[0].projectDraft?'Review the details. Nothing is saved until you confirm.':'Check the details first. Nothing will be saved or scheduled until you confirm.'}</Text>
    {rows.map((row,index)=><View key={row.id} style={styles.row}>
      <Pressable accessibilityRole="checkbox" aria-checked={row.selected} accessibilityState={{checked:row.selected}}
        accessibilityLabel={'Include '+row.title} disabled={saving}
        onPress={()=>onChange(row.id,{selected:!row.selected})} style={styles.link}>
        <Text style={styles.heading}>{row.selected?'✓':'□'} {row.kind==='exam'?'Your study':row.projectDraft?'Project or goal':'Teaching work'}</Text>
      </Pressable>
      {row.selected && <>
        {!!row.relative?.needsTitle&&/^(?:my )?(?:exam|exams|final|finals)$/i.test(row.title.trim())&&<Text style={styles.note}>Which subject or exam is it? Give the card a name first.</Text>}
        {row.kind==='project'&&<Text style={styles.fieldLabel}>Name</Text>}
        <TextInput accessibilityLabel={'Card title '+(index+1)} value={row.title} maxLength={100} editable={!saving && !row.dateTargetId}
          onChangeText={title=>onChange(row.id,{title})} style={styles.input}/>
        <>
          {row.dateTargetId ? <Text style={styles.note}>Fill in the date on this existing card. Other details stay as they are.</Text> :
            <>
            {row.kind==='project'&&<Text style={styles.fieldLabel}>Next step (optional)</Text>}
            <TextInput accessibilityLabel={row.kind==='exam'?'Exam subjects':'Project next step'+(rows.length>1?' '+(index+1):'')}
              placeholder={row.kind==='exam'?'Subjects or next step (optional)':'Next step (optional)'}
              value={row.nextStep} maxLength={row.kind==='exam'?180:200} editable={!saving} onChangeText={nextStep=>onChange(row.id,{nextStep})} style={styles.input}/></>}
          {!!row.relative&&<View style={row.projectDraft&&!row.relative.dateChoices.length?styles.compactDate:styles.datePanel}>
            <Text style={row.projectDraft&&!row.relative.dateChoices.length?styles.note:styles.heading}>You said “{row.relative.phrase}”{row.projectDraft&&!row.relative.dateChoices.length?' · check the date.':''}</Text>
            {(!row.projectDraft||!!row.relative.dateChoices.length)&&<Text style={styles.note}>{row.relative.dateChoices.length?'Which date did you mean? Choose one or type the exact date.':'Check the date against your profile calendar.'}</Text>}
            {row.relative.dateChoices.map(date=><Pressable key={date} accessibilityRole="radio" accessibilityLabel={'Use '+date}
              accessibilityState={{checked:row.dueDate===date&&!row.relative?.dateUnknown,disabled:saving}} aria-checked={row.dueDate===date&&!row.relative?.dateUnknown}
              disabled={saving} onPress={()=>onChange(row.id,{dueDate:date,relative:{...row.relative!,dateUnknown:false}})}
              style={[styles.dateTile,row.dueDate===date&&art.selected]}>
              <Text style={art.label}>{formatProjectDate(date)}</Text>
              <Text style={art.label}>{row.dueDate===date?'✓ Selected':'Choose ›'}</Text>
            </Pressable>)}
            {!row.dateTargetId&&<Pressable accessibilityRole="radio" accessibilityLabel="Leave date unknown" accessibilityState={{checked:!!row.relative.dateUnknown,disabled:saving}} aria-checked={!!row.relative.dateUnknown}
              disabled={saving} onPress={()=>onChange(row.id,{dueDate:'',relative:{...row.relative!,dateUnknown:true}})}
              style={[styles.dateTile,row.relative.dateUnknown&&art.selected]}>
              <Text style={art.label}>Leave date unknown</Text><Text style={art.label}>{row.relative.dateUnknown?'✓':'Later ›'}</Text>
            </Pressable>}
          </View>}
          {row.kind==='project'&&<Text style={styles.fieldLabel}>Deadline (optional)</Text>}
          <TextInput accessibilityLabel={row.kind==='exam'?'Exact exam date':'Exact project date'+(rows.length>1?' '+(index+1):'')} placeholder="YYYY-MM-DD (leave blank if unknown)"
            value={row.dueDate} maxLength={10} editable={!saving} onChangeText={dueDate=>onChange(row.id,{dueDate,...(row.relative?{relative:{...row.relative,dateUnknown:false}}:{})})} style={styles.input}/>
        </>
      </>}
    </View>)}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={saving||!ready||!rows.some(row=>row.selected)} onPress={onSave} style={styles.save}>
        <Text style={styles.saveText}>{saving?'Saving…':'Save selected cards'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={saving} onPress={onDiscard} style={styles.link}>
        <Text style={styles.note}>Discard review</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel:{padding:12,gap:9,borderRadius:10,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted},
  kicker:{fontSize:11,fontWeight:'800',letterSpacing:.8,color:theme.colors.textSecondary},
  compactDate:{gap:4},fieldLabel:{fontSize:12,lineHeight:16,fontWeight:'700',color:theme.colors.textSecondary},
  datePanel:{borderWidth:1,borderColor:theme.colors.border,borderRadius:8,padding:8,gap:6},
  dateTile:{...buttonArt.tile,minHeight:44,paddingHorizontal:9,paddingVertical:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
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
