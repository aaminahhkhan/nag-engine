import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { formatProjectDate, proposeStudyStarter, starterStudyDays, studyMinutes,
  type CatchUpAvailability, type StudyPlan } from '@foundation/core';
import { theme } from '../theme/theme';
import { StudyAction } from './StudySessionForm';

export default function StudyStarterReview({plan, today, deadline, saving, onSave}: {
  plan: StudyPlan; today: string; deadline: string; saving: boolean;
  onSave: (change: (before: StudyPlan) => StudyPlan) => Promise<boolean>;
}) {
  const [open,setOpen] = useState(false);
  const [values,setValues] = useState<Record<string,string>>({});
  const [review,setReview] = useState<{
    availability:CatchUpAvailability[]; rows:ReturnType<typeof proposeStudyStarter>;
  }|null>(null);
  const [notice,setNotice] = useState('');
  const lock = useRef(false);
  const days = starterStudyDays(today,deadline);
  function makeReview() {
    setNotice('');
    const availability: CatchUpAvailability[] = [];
    for (const day of days) {
      const text=values[day]?.trim();
      if (!text || text==='0') continue;
      const minutes=studyMinutes(text,240);
      if (minutes===null) {setNotice('Enter a whole number from 0 to 240.'); return;}
      availability.push({day,minutes});
    }
    const rows=proposeStudyStarter(today,deadline,plan,availability);
    if (!rows.length) {setNotice('No new study session fits. Leave the time free or choose another day.');return;}
    setReview({availability,rows});
  }
  async function save() {
    if (!review || saving || lock.current) return;
    lock.current=true;
    try {
      let applied=false;
      const ok=await onSave(before=>{
        const fresh=proposeStudyStarter(today,deadline,before,review.availability);
        if (JSON.stringify(fresh)!==JSON.stringify(review.rows)) return before;
        applied=true;
        return {...before,sessions:[...before.sessions,...fresh.map(fields=>({...fields,id:Crypto.randomUUID(),complete:false}))]};
      });
      if (!ok) {setNotice('Couldn’t save. Your draft is still here.');return;}
      if (!applied) {setNotice('Your study plan changed. Review it again before saving.');return;}
      setNotice('Study dates added to Agenda. No alarms were set.');
      setReview(null);setValues({});setOpen(false);
    } finally {lock.current=false;}
  }
  return <View style={styles.panel}>
    {!open && <StudyAction label="Draft study sessions" disabled={saving} onPress={()=>{setNotice('');setOpen(true);}}/>}
    {open && <>
      {review ? <>
        <Text style={styles.label}>Review suggested study dates</Text>
        <Text style={styles.copy}>These are dates, not appointments. They don’t move existing tasks or set alarms.</Text>
        {review.rows.map(row=><Text key={row.day} style={styles.copy}>{formatProjectDate(row.day)} · {row.minutes} min</Text>)}
        <StudyAction label="Add study dates to Agenda" disabled={saving} onPress={()=>void save()}/>
        <StudyAction label="Change available minutes" disabled={saving} onPress={()=>{setNotice('');setReview(null);}}/>
      </> : <>
        <Text style={styles.label}>Free time before the exam</Text>
        <Text style={styles.copy}>{days.length ? 'Enter time after your other plans. Blank days stay free. X leaves five minutes unfilled and suggests one session per day.' : 'Add a future exam date first.'}</Text>
        {days.map(day=><View key={day} style={styles.line}>
          <Text style={styles.copy}>{day===today?'Today':formatProjectDate(day)}</Text>
          <TextInput accessibilityLabel={'Available minutes '+day} placeholder="0 min" keyboardType="number-pad"
            maxLength={3} value={values[day]??''} onChangeText={text=>setValues(before=>({...before,[day]:text}))} style={styles.field}/>
        </View>)}
        <StudyAction label="Review study dates" disabled={!days.length||saving} onPress={makeReview}/>
      </>}
      <StudyAction label="Discard study draft" disabled={saving} onPress={()=>{setReview(null);setValues({});setNotice('');setOpen(false);}}/>
    </>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
  </View>;
}

const styles=StyleSheet.create({
  panel:{gap:6},label:{fontWeight:'700',color:theme.colors.textPrimary},copy:{color:theme.colors.textSecondary,fontSize:14,lineHeight:20},
  line:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  field:{width:90,minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:8,color:theme.colors.textPrimary,backgroundColor:theme.colors.surface},
});
