import {useEffect, useRef} from 'react';
import {Animated, Easing, Platform, StyleSheet, View} from 'react-native';
import type {PlayerCompanionId} from '@foundation/core';
import PlayerCompanionArt from './PlayerCompanionArt';
import {cupboardOrigin} from './roomCrossing';

const chairFloor = {x:.67,y:.65};
const chairWander = {x:-.09,y:-.023};
const cupboardFloor = {x:cupboardOrigin+.43,y:.81};
const passage = [{x:.83,y:.665},{x:1.04,y:.698},{x:1.20,y:.766}];
const spriteScale = 1.5;
const spriteSize = 16 * spriteScale;

export type RoomCompanion = {id:PlayerCompanionId;name:string};
type Coordinate = number | Animated.AnimatedInterpolation<number> | Animated.AnimatedAddition;

export default function RoomStudyCompanion({
  id, name, roomWidth, roomHeight, visible, moving, progress,
}: {
  id: PlayerCompanionId;
  name: string;
  roomWidth: number;
  roomHeight: number;
  visible: boolean;
  moving: boolean;
  progress: Animated.Value;
}) {
  const settled = useRef(false);
  useEffect(() => {
    if (!moving || settled.current) return;
    let walk: Animated.CompositeAnimation | undefined;
    const timer = setTimeout(() => {
      walk = Animated.timing(progress, {
        toValue: 1,
        duration: 1300,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      });
      walk.start(({finished}) => {
        if (finished) settled.current = true;
      });
    }, 4500);
    return () => {
      clearTimeout(timer);
      walk?.stop();
    };
  }, [moving, progress]);

  if (!visible || roomWidth === 0 || roomHeight === 0) return null;
  return <CompanionSprite id={id} name={name}
    x={progress.interpolate({inputRange:[0,1],outputRange:[chairFloor.x*roomWidth,(chairFloor.x+chairWander.x)*roomWidth]})}
    y={progress.interpolate({inputRange:[0,1],outputRange:[chairFloor.y*roomHeight,(chairFloor.y+chairWander.y)*roomHeight]})}
    lift={companionLift(progress,id,3)}/>;
}

export function CrossingStudyCompanion({companion, chairProgress, crossingProgress, width, height, side, travel}: {
  companion: RoomCompanion;
  chairProgress: Animated.Value;
  crossingProgress: Animated.Value;
  width: number;
  height: number;
  side: 'chair'|'cupboard';
  travel?: 'out'|'back';
}) {
  if (!travel) {
    return side==='cupboard'
      ? <CompanionSprite {...companion} x={cupboardFloor.x*width} y={cupboardFloor.y*height}/>
      : <CompanionSprite {...companion}
        x={chairProgress.interpolate({inputRange:[0,1],outputRange:[chairFloor.x*width,(chairFloor.x+chairWander.x)*width]})}
        y={chairProgress.interpolate({inputRange:[0,1],outputRange:[chairFloor.y*height,(chairFloor.y+chairWander.y)*height]})}/>;
  }

  const points=[chairFloor,...passage,cupboardFloor];
  if(travel==='back')points.reverse();
  const inputRange=[0,.24,.43,.72,1];
  const edge = crossingProgress.interpolate({
    inputRange, outputRange:travel==='back'?[0,0,0,0,1]:[1,0,0,0,0],
  });
  const coordinate=(axis:'x'|'y',span:number)=>Animated.add(
    crossingProgress.interpolate({inputRange,outputRange:points.map(point=>point[axis]*span)}),
    Animated.multiply(edge,chairProgress.interpolate({inputRange:[0,1],outputRange:[0,chairWander[axis]*span]})),
  );
  return <CompanionSprite {...companion} x={coordinate('x',width)} y={coordinate('y',height)}
    lift={companionLift(crossingProgress,companion.id,5)}/>;
}

function companionLift(progress:Animated.Value,id:PlayerCompanionId,steps:number) {
  const hop=id==='moss'?5*spriteScale:2*spriteScale;
  const inputRange=Array.from({length:steps*2+1},(_,i)=>i/(steps*2));
  return progress.interpolate({inputRange,outputRange:inputRange.map((_,i)=>i%2?-hop:0)});
}

function CompanionSprite({id,name,x,y,lift=0}:RoomCompanion&{x:Coordinate;y:Coordinate;lift?:Coordinate}) {
  return <Animated.View
    accessible accessibilityRole="image" accessibilityLabel={name + ' in X’s room'}
    testID="room-study-companion" pointerEvents="none"
    style={[styles.companion, {transform:[{translateX:x},{translateY:y}]}]}>
    <View style={styles.shadow} />
    <Animated.View testID="room-study-companion-body" style={{transform:[{translateY:lift}]}}>
      <PlayerCompanionArt id={id} scale={spriteScale}/>
    </Animated.View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  companion: {position:'absolute',left:-spriteSize/2,top:-15*spriteScale,width:spriteSize,height:spriteSize,zIndex:1},
  shadow: {position:'absolute',bottom:0,left:'15%',right:'15%',height:4,borderRadius:5,backgroundColor:'#25132870'},
});
