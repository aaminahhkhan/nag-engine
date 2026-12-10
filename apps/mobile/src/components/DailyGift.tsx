import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { describeDailyGift } from '@foundation/core';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { BlueHourReveal, RewardGlint } from './BlueHourMotion';

type Gift = NonNullable<ReturnType<typeof describeDailyGift>>;

const skyline = require('../../assets/home/blue-hour-skyline.png');

// Both states share a pixel grid, a fixed footprint, and the same three-quarter angle.
const colors: Record<string, string> = {
  o: '#21182f',
  s: '#3e2c54',
  a: '#5a407b',
  b: '#7958a0',
  c: '#a689c6',
  p: '#c5a8d7',
  g: '#a86a40',
  r: '#e1a75f',
  y: '#f7cf89',
  h: '#fff0c7',
  d: '#482f60',
};
const wrapped = [
  '.............................',
  '.............................',
  '.............................',
  '............yyy...yyy........',
  '............rrry.yrrr........',
  '..........ooooohhhoooooooo...',
  '........ooppppphhhyppppppao..',
  '......oopppppyyyyppppppcaao..',
  '....ooppppppyyyyppppppaaaao..',
  '...oppppppyyyyppppppcaaaoo...',
  '...occccccyrrccccccaaaaoao...',
  '...occccccyrrcccccccaoaaao...',
  '...oooooooyrroooooooaaaaao...',
  '....odbbbbyrrbbbbbbaaaaaao...',
  '....odbbbbyrrbbbbbbaaaaaao...',
  '....odbbbbyrrbbbbbbaaaaao....',
  '....odddddyrrddddddaaao......',
  '....obbbbbbbbbbbbbbaao.......',
  '....oooooooooooooooo.........',
  '.............................',
];
const opened = [
  '.............................',
  '........................oo...',
  '.........oooooooooooooocco...',
  '........occccccccccccccsso...',
  '........osaaaaaaaaaaasssso...',
  '........osssssssssssssssso...',
  '........osoooooooooooooooo...',
  '........oocooyhyooyhyoooco...',
  '.......ocoosgyhyggyhygocpo...',
  '.....oocosssgyyyggyyygppoo...',
  '....occoooooggggggggppoaao...',
  '....opppppppppppppppooaaao...',
  '....oooooorrgoooooooaaaaao...',
  '....odbbbbrrgbbbbbbaaaaaao...',
  '....odbbbbrrgbbbbbbaaaaaao...',
  '....odbbbbrrgbbbbbbaaaaao....',
  '....odddddrrgddddddaaao......',
  '....obbbbbbbbbbbbbbaao.......',
  '....oooooooooooooooo.........',
  '.............................',
];
const spriteGrid = { width:29, height:20, pixel:5 } as const;
const px = spriteGrid.pixel;

function pixelRuns(rows: string[]) {
  return rows.flatMap((row, y) => {
    const runs = [];
    for (let x = 0; x < row.length;) {
      const value = row[x];
      let end = x + 1;
      while (row[end] === value) end++;
      if (colors[value]) runs.push({ x, y, w: end - x, color: colors[value] });
      x = end;
    }
    return runs;
  });
}
const sprites = { ready:pixelRuns(wrapped), claimed:pixelRuns(opened) };

function GiftSprite({ claimed }: { claimed: boolean }) {
  return <View style={styles.sprite} aria-hidden pointerEvents="none"
    importantForAccessibility="no-hide-descendants" testID={claimed ? 'gift-open-art' : 'gift-wrapped-art'}>
    {sprites[claimed ? 'claimed' : 'ready'].map(({x,y,w,color})=>
      <View key={y*spriteGrid.width+x} style={[styles.pixel,{left:x*px,top:y*px,width:w*px,backgroundColor:color}]}/>)}
  </View>;
}

export default function DailyGift({ gift, busy, unavailable, confirmed, notice, onOpen }: {
  gift: Gift | null; busy: boolean; unavailable: boolean; confirmed: boolean; notice: string | null;
  onOpen: () => void;
}) {
  if (!gift) return <View style={styles.empty}>
    {busy && <ActivityIndicator color={blue.gold}/>}
    <Text accessibilityLiveRegion="polite" style={styles.support}>
      {busy ? 'Checking today’s gift…' : 'Today’s gift isn’t available to check right now.'}
    </Text>
  </View>;

  const claimed = gift.claimed;
  const stepStatus = { collected:'Collected', ready:'Ready', upcoming:'Upcoming' };
  return <View testID="daily-gift-view" style={styles.section}>
    <View style={styles.hero}>
      <Image source={skyline} resizeMode="cover" style={styles.sky} accessible={false} />
      <Text style={styles.badge}>GIFT {gift.step} / {gift.slots.length}</Text>
      <View style={styles.stage} accessible={false}>
        <View style={[styles.spark,{left:'21%',top:26}]}/><View style={[styles.spark,{right:'23%',top:43}]}/>
        <View style={[styles.spark,{right:'16%',top:16,width:3,height:3}]}/><View style={[styles.spark,{left:'29%',top:12,width:3,height:3}]}/>
        <View style={styles.plinth}/>
        <BlueHourReveal trigger={claimed ? 'opened' : 'wrapped'}><GiftSprite claimed={claimed}/></BlueHourReveal>
      </View>
      <Text accessibilityRole="header" style={styles.headline}>{claimed ? 'Tucked away' : 'For you'}</Text>
      <Text style={styles.quote}>{claimed ? '“Go on. Get yourself something nice.”' : '“Here. I saved it for you.”'} <Text style={styles.by}>· X</Text></Text>
      {!claimed ? <Pressable accessibilityRole="button" accessibilityLabel={`Open gift · ${gift.coins} Coins`}
        accessibilityState={{disabled:busy||unavailable,busy}} disabled={busy||unavailable} onPress={onOpen}
        style={({pressed})=>[styles.open, (busy||unavailable)&&styles.disabled, pressed&&buttonArt.pressed]}>
        {busy && <ActivityIndicator color={blue.cream} size="small"/>}
        <Text style={styles.openText}>{busy ? 'Checking gift…' : `Open gift  ·  ${gift.coins} Coins`}</Text>
      </Pressable> : <Text accessibilityLiveRegion="polite" style={styles.claimed}>
        Today’s gift is collected. <Text style={styles.reward}>+{gift.coins} Coins</Text>
      </Text>}
    </View>

    {confirmed && notice ? <RewardGlint label={notice}/> : !!notice && <Text accessibilityLiveRegion="polite" style={styles.support}>{notice}</Text>}

    <View style={styles.trail}>
      <View style={styles.trailHead}>
        <Text accessibilityRole="header" style={styles.trailTitle}>Gift trail</Text>
        <Text style={styles.trailCount}>{gift.slots.filter(slot=>slot.status==='collected').length} of {gift.slots.length} opened</Text>
      </View>
      <View style={styles.steps} testID="daily-gift-trail">
        {gift.slots.map(slot=><View key={slot.step} accessible
          accessibilityLabel={`Gift ${slot.step}: ${slot.coins} Coins, ${stepStatus[slot.status]}`} style={styles.step}>
          <View style={[styles.stamp,slot.status==='collected'&&styles.stampDone,slot.status==='ready'&&styles.stampReady]}>
            <Text style={[styles.stampText,slot.status==='ready'&&styles.stampCurrent]}>{slot.status==='collected'?'✓':slot.step}</Text>
          </View>
          <Text style={styles.stampCoins}>{slot.coins}c</Text>
        </View>)}
      </View>
      <Text style={styles.trailTip}>{claimed ? `Up next: gift ${gift.nextStep}. One gift per day.` : 'Miss a day? Your place is saved.'}</Text>
    </View>
  </View>;
}

const styles=StyleSheet.create({
  section:{gap:11},
  hero:{position:'relative',overflow:'hidden',alignItems:'center',gap:8,paddingHorizontal:14,paddingTop:13,paddingBottom:16,
    backgroundColor:'#302744',borderWidth:1,borderColor:blue.tileBorder,borderRadius:12},
  sky:{position:'absolute',width:'100%',height:145,left:0,top:16,opacity:.27},
  badge:{color:blue.gold,backgroundColor:blue.shadow,borderColor:blue.tileBorder,borderWidth:1,borderRadius:4,
    fontSize:11,letterSpacing:1.75,fontWeight:'800',paddingHorizontal:9,paddingVertical:4},
  stage:{height:115,width:'100%',position:'relative',alignItems:'center',justifyContent:'flex-start'},
  sprite:{width:spriteGrid.width*px,height:spriteGrid.height*px},
  pixel:{position:'absolute',height:px},
  plinth:{position:'absolute',top:94,width:132,height:13,borderBottomWidth:4,borderTopWidth:3,
    borderTopColor:'#826790',borderBottomColor:'#26213c',backgroundColor:'#5a4869'},
  spark:{position:'absolute',width:5,height:5,backgroundColor:blue.gold},
  headline:{color:blue.cream,fontSize:29,lineHeight:34,fontWeight:'800',textAlign:'center'},
  quote:{color:'#eee1ee',fontSize:14,lineHeight:20,textAlign:'center'},
  by:{color:blue.gold,fontWeight:'800'},
  open:{...buttonArt.primary,minHeight:48,gap:7,alignSelf:'stretch',flexDirection:'row',alignItems:'center',
    justifyContent:'center',paddingHorizontal:10,paddingVertical:7,marginTop:3},
  openText:{...buttonArt.label,fontSize:15,textAlign:'center',flexShrink:1},
  disabled:{opacity:.58},
  claimed:{color:blue.cream,fontSize:14,lineHeight:22,textAlign:'center',paddingTop:4},
  reward:{fontWeight:'800',color:blue.gold},
  support:{color:blue.cream,lineHeight:21},
  empty:{minHeight:123,gap:10,alignItems:'center',justifyContent:'center',padding:16},
  trail:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:8},
  trailHead:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:4},
  trailTitle:{color:blue.ink,fontSize:17,fontWeight:'800'},
  trailCount:{color:blue.secondary,fontSize:12,fontWeight:'700'},
  steps:{flexDirection:'row',justifyContent:'space-between',gap:3},
  step:{flex:1,minWidth:0,gap:4,alignItems:'center'},
  stamp:{width:'100%',maxWidth:37,minHeight:28,borderWidth:1,borderBottomWidth:2,borderColor:blue.paperBorder,borderRadius:4,
    alignItems:'center',justifyContent:'center',backgroundColor:'#efe2c9'},
  stampDone:{backgroundColor:'#dfd5e8',borderColor:'#a993b2'},
  stampReady:{backgroundColor:blue.tile,borderColor:blue.violet,borderBottomColor:blue.shadow},
  stampText:{color:blue.ink,fontSize:13,fontWeight:'800'},
  stampCurrent:{color:blue.gold},
  stampCoins:{color:blue.secondary,fontSize:11,fontWeight:'700'},
  trailTip:{color:blue.secondary,lineHeight:18,fontSize:12},
});
