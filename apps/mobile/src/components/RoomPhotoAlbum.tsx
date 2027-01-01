import {useLayoutEffect,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {roomPhotoDefs,type RoomPhotoId} from '@foundation/core';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import type {useRoomPhotos} from '../lib/useRoomPhotos';

const roomArt=require('../../assets/x-room-attic.webp');
const angry=require('../../assets/room-props/x-attic-chair-angry.png');
// Use the project's original X artwork to make actual in-world snapshots,
// not unrelated stock characters or externally generated personal photos.
const art:Record<RoomPhotoId,number>={
  nap:require('../../assets/room-moments/nap-back.webp'),
  mic:require('../../assets/room-props/x-attic-mic.png'),
  caught:require('../../assets/room-props/x-attic-mic-caught.png'),
};
function Photo({id,thumbnail=false}:{id:RoomPhotoId;thumbnail?:boolean}){
  const {height}=useWindowDimensions();
  const width=thumbnail?58:height<=680?142:height<=760?178:230;
  const [backgroundReady,setBackgroundReady]=useState(false);
  const [figureReady,setFigureReady]=useState(false);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const ready=backgroundReady&&figureReady&&!failed;
  const retry=()=>{setBackgroundReady(false);setFigureReady(false);setFailed(false);setAttempt(value=>value+1);};
  return <View testID={'room-photo-art-'+id} style={[s.print,{width,height:Math.round(width*0.75)}]} accessible={ready} accessibilityRole={ready?'image':undefined}
    accessibilityLabel={ready?'Photo of X: '+roomPhotoDefs.find(photo=>photo.id===id)?.title:undefined}>
    <View style={s.picture}>
      <Image key={'background-'+attempt} testID={'photo-background-'+id} accessible={false} source={roomArt} resizeMode="cover" style={s.background}
        onLoad={()=>setBackgroundReady(true)} onError={()=>setFailed(true)}/>
      <Image key={'figure-'+attempt} testID={'photo-figure-'+id} accessible={false} source={art[id]} resizeMode="contain" style={[s.figure,id==='nap'&&s.napping]}
        onLoad={()=>setFigureReady(true)} onError={()=>setFailed(true)}/>
      {ready?<View testID={'room-photo-loaded-'+id} pointerEvents="none" style={StyleSheet.absoluteFill}/>:<View style={s.loading}>
        {failed&&!thumbnail?<Pressable accessibilityRole="button" accessibilityLabel="Retry photo artwork" onPress={retry} style={s.retry}>
          <Text style={s.loadingText}>Retry photo</Text></Pressable>:<Text style={s.loadingText}>{failed?'?':thumbnail?'…':'Developing photo…'}</Text>}
      </View>}
    </View>
  </View>;
}
export default function RoomPhotoAlbum({photos,onBack,backLabel='Back to drawer',selected,onSelect}:{photos:ReturnType<typeof useRoomPhotos>;
  onBack:()=>void;backLabel?:string;selected:RoomPhotoId|null;onSelect:(id:RoomPhotoId|null)=>void;
}){
  const [first,setFirst]=useState<boolean|null>(null);
  const inspection=useRef(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const pending=useRef<AbortController|null>(null);
  const mounted=useRef(false);
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;pending.current?.abort();};
  },[]);
  const open=async(id:RoomPhotoId)=>{
    if(pending.current)return;
    const controller=new AbortController();
    pending.current=controller;setBusy(true);setError('');
    const request=++inspection.current;
    try{
      const {reaction}=await photos.view(id,controller.signal);
      if(!mounted.current||controller.signal.aborted)return;
      setFirst(null);
      onSelect(id);
      void reaction.then(isFirst=>{
        if(mounted.current&&inspection.current===request)setFirst(isFirst);
      });
    }
    catch{if(mounted.current&&!controller.signal.aborted)setError('Could not open this saved photo. Try again.');}
    finally{pending.current=null;if(mounted.current)setBusy(false);}
  };
  const control=(label:string,onPress:()=>void,disabled=false,testID?:string)=><Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
    onPress={onPress} disabled={disabled} style={[s.button,disabled&&s.disabled]}><Text style={s.buttonText}>{label}</Text></Pressable>;
  const photo=roomPhotoDefs.find(item=>item.id===selected);
  return <View testID="room-photo-album" style={s.album}>
    {photo&&photos.album.earned.includes(photo.id)?<>
      <Text accessibilityRole="header" style={s.heading}>{photo.title}</Text>
      <Photo key={photo.id} id={photo.id}/>
      <View style={s.reaction}>
        <Image accessible={false} source={angry} resizeMode="contain" style={s.portrait}/>
        <Text accessibilityLiveRegion="polite" style={s.line}>{first===null?'X looks away.':first?'X: “why did you see them?!”':'X: “again? really?”'}</Text>
      </View>
      {control('Return photo to album',()=>{inspection.current++;onSelect(null);},false,'room-photo-return')}
    </>:<>
      <Text accessibilityRole="header" style={s.heading}>X’s photo album</Text>
      {!photos.ready?<><Text style={s.meta} accessibilityLiveRegion="polite">{photos.error||'Opening saved photos…'}</Text>
        {!!photos.error&&control('Retry saved photos',photos.retry)}</>:<>
        <Text style={s.meta}>{photos.album.earned.length} of {roomPhotoDefs.length} photos earned</Text>
        {!!photos.syncInfo&&<Text style={s.meta} accessibilityLiveRegion="polite">{photos.syncInfo}</Text>}
        {!!photos.syncInfo&&photos.syncInfo.includes('could not be confirmed')&&control('Retry photo sync',photos.retry,busy)}
        {roomPhotoDefs.map(item=>photos.album.earned.includes(item.id)?<Pressable key={item.id} testID={`room-album-photo-${item.id}`} accessibilityRole="button"
          accessibilityLabel={'Inspect photo: '+item.title} disabled={busy} onPress={()=>{void open(item.id);}} style={[s.row,s.unlocked]}>
          <View style={s.thumbnail}>{photos.album.viewed.includes(item.id)?<Photo id={item.id} thumbnail/>:<View style={s.lockedPrint}><Text style={s.lockedText}>✧</Text></View>}</View><View style={s.details}><Text style={s.name}>{item.title}</Text>
            <Text style={s.meta}>{photos.album.viewed.includes(item.id)?'Look again':'Not seen yet'}</Text></View>
        </Pressable>:<View key={item.id} style={s.row} testID={'locked-room-photo-'+item.id}>
          <View style={s.lockedPrint}><Text style={s.lockedText}>?</Text></View><View style={s.details}><Text style={s.name}>Hidden photo</Text>
            <Text style={s.meta}>Level {item.level} · Trust {item.trust}</Text></View>
        </View>)}
      </>}
      {busy&&<Text accessibilityLiveRegion="polite" style={s.meta}>Opening photo…</Text>}
      {!!error&&<Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
      {control(backLabel,()=>{pending.current?.abort();onBack();},false,'room-album-back')}
    </>}
  </View>;
}
const s=StyleSheet.create({
  album:{padding:10,gap:8,backgroundColor:'#e9d8b3',borderRadius:10,borderWidth:1,borderColor:'#90704d'},
  heading:{fontSize:17,fontWeight:'800',color:'#3d2a20'},meta:{fontSize:12,color:'#5b433b',lineHeight:17},
  row:{minHeight:62,flexDirection:'row',alignItems:'center',gap:10,padding:6,borderRadius:6,backgroundColor:'#e4cda6'},unlocked:{backgroundColor:'#f8ebcf'},
  details:{flex:1,minWidth:0,gap:3},name:{color:'#382a27',fontSize:14,fontWeight:'800'},
  print:{alignSelf:'center',maxWidth:'100%',backgroundColor:'#fff4db',padding:4,paddingBottom:11,borderWidth:1,borderColor:'#a88d6e'},
  picture:{flex:1,overflow:'hidden',backgroundColor:'#503928',justifyContent:'flex-end',alignItems:'center'},background:{...StyleSheet.absoluteFill,width:'100%',height:'100%'},
  figure:{width:'60%',height:'95%'},napping:{width:'88%',height:'64%'},thumbnail:{width:58},
  lockedPrint:{width:58,height:44,backgroundColor:'#a68b71',borderColor:'#bba386',borderWidth:3,justifyContent:'center',alignItems:'center'},lockedText:{color:'#f4e2be',fontWeight:'800',fontSize:18},
  loading:{...StyleSheet.absoluteFill,backgroundColor:'#503928',justifyContent:'center',alignItems:'center'},loadingText:{color:'#fff4db',fontSize:12,fontWeight:'700'},retry:{minHeight:44,justifyContent:'center',paddingHorizontal:6},
  reaction:{flexDirection:'row',alignItems:'center',gap:7},portrait:{width:36,height:38},line:{flex:1,fontWeight:'700',fontSize:14,color:'#4e3229'},
  button:{...buttonArt.tile,minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:8},buttonText:{...buttonArt.label,fontSize:13},disabled:{opacity:.5},error:{color:'#822d2f',fontSize:13},
});
