import {profileDayKey} from '@foundation/core';
import {useEffect,useState} from 'react';
import PhoneFrame from './PhoneFrame';
import ProjectCardsScreen from './ProjectCardsScreen';
import { useProjectCards } from '../lib/useProjectCards';

export default function CardPreviewHarness() {
  const projects = useProjectCards('offline-revision-preview', 'Asia/Karachi');
  const [today,setToday]=useState(()=>profileDayKey(new Date(),'Asia/Karachi')!);
  useEffect(()=>{const timer=setInterval(()=>setToday(profileDayKey(new Date(),'Asia/Karachi')!),1000);return()=>clearInterval(timer);},[]);
  const backToPreview = () => { window.location.search = ''; };
  return <PhoneFrame>
    <ProjectCardsScreen projects={projects} today={today}
      onHome={backToPreview} onAgenda={backToPreview} />
  </PhoneFrame>;
}
