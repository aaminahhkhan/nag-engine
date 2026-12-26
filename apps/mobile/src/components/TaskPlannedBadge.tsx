import {StyleSheet,Text} from 'react-native';
import {taskPlannedPhaseLabel,type TaskPlannedPhase} from '@foundation/core';
import {visualSemantics as meaning} from '../theme/visualSemantics';

export default function TaskPlannedBadge({phase}:{phase:TaskPlannedPhase}){
 if(!phase||phase==='review')return null;
 return <Text style={[s.badge,phase==='later'?s.later:phase==='window'?s.window:s.passed]}>{taskPlannedPhaseLabel[phase]}</Text>;
}
const s=StyleSheet.create({
 badge:{fontSize:11,fontWeight:'800',paddingHorizontal:5,paddingVertical:2,borderRadius:4,overflow:'hidden'},
 later:{backgroundColor:meaning.plan.surface,color:meaning.plan.ink},
 window:{backgroundColor:meaning.care.surface,color:meaning.care.ink},
 passed:{backgroundColor:meaning.pending.surface,color:meaning.pending.ink},
});
