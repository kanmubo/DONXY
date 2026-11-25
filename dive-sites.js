'use strict';
// Coordinates are in game metres. Each station gives a centre, half-width and half-height.
// Routes share a station only where the passages actually meet.
window.DiveSites = {
  well: {
    name:'Village Well', scene:0, launch:[0,2.2,-4.42,-.36], splash:[0,-.9,-2], exitRadius:1.6,
    intro:['By dawn, water from the village well had reached the kitchen steps. It hadn’t rained in twelve days.',
      '“I drew a bucket here yesterday,” the miller says. “Today I can hear a river. Will you go down and look?”'],
    start:'Walk to the well', revisit:'Return to the well', jump:'Jump into the well', exit:'Climb out and report',
    anchor:'stone rim', submerged:'The brickwork continues below.', explore:'Survey below the masonry', investigate:'Trace the deep current',
    fieldNote:'Natural limestone. Sketch the way back to the brick opening on your slate (M).',
    takeHome:'Bring the photograph home', filed:'Filed with the district surveyor', returnTo:'the village',
    inside:p=>p.z>6 && p.y<-8, insideLine:p=>p[2]>3,
    subjects:[{id:'river',station:'crack',label:'River opening',action:'Photograph the opening',range:2.85,
      note:'Water is pouring through this break. This is what flooded the well. Photograph it from outside.'}]
  },
  sound: {
    name:'Kelp Sound', scene:1, launch:[0,1.82,-4.32,-.239], splash:[0,-.9,.72], exitRadius:3.1, hardTank:104,
    intro:['The last recording from North Skerry ends with a knock, then hours of shrimp clicks. The yellow hydrophone vanished in the winter swell.',
      'The skipper brings you in over the kelp. “We heard it from under that headland. I want to see where it landed.”'],
    start:'Board the skiff', revisit:'Return to the skiff', jump:'Roll off the skiff', exit:'Board the skiff and report',
    anchor:'bow post', submerged:'The kelp bends toward the undercut in the headland.', explore:'Survey the tidal galleries', investigate:'Find the lost hydrophone',
    fieldNote:'The last kelp blades stop at the roof. Sketch which opening leads back to the boat (M).',
    takeHome:'Return to the skiff', filed:'Filed with the coastal listening station', returnTo:'the skipper',
    inside:p=>p.z>14 && p.y<-6, insideLine:p=>p[2]>5 && p[1]<-2,
    subjects:[{id:'recorder',station:'cradle',offset:[.85,0,.96],direction:[0,-1,0],lift:.96,label:'The yellow hydrophone',action:'Photograph the hydrophone',range:4.1,
      note:'A yellow hydrophone is wedged in its frame. Get a photograph for the skipper.'}],
    pages:{
      brief:['North Skerry listening station','Start at the bow post. Two tidal cuts enter the headland beyond the kelp bed. Trace the galleries on your slate and bring back a photograph of the missing hydrophone.'],
      survey:['The tide book','The skipper turns your sketch seaward. A loop under the headland explains why the echo arrived twice. The recorder is still somewhere inside.'],
      ending:['A knock on the line','On deck, the skipper recognises a repair on the yellow casing. The frame has caught on a ledge, its cable folded beneath it. She circles the ledge on your sketch and writes the next slack tide beside it.']
    },
    stations:[
      ['pool',0,-.9,.72,2,2],['kelp',-.5,-5.2,4,3,2],['gut',-1,-7.2,11,3.6,2.1],['arch',-3,-9.8,18,2.6,1.7],
      ['fan',-10,-12.8,23,2.3,1.5],['blade',-17,-15,30,1.25,.85],['narrows',-19,-17.6,36,1.15,.83],
      ['nave',-13,-19,46,3.2,2.4],['step',-8,-21.5,52,2.3,1.4],['sleeve',-3,-23.2,55,.94,1.4],
      ['fork',4,-25.4,57,2,1.6],['shelf',9,-26,64,2.2,1.4],['notch',11,-27.8,67,1.36,.94],
      ['sounder',7,-29.8,74,1.7,1.35],['cradle',12,-30.6,80,2.1,1.7],
      ['eastMouth',9,-8.5,11,2,1.35],['window',16,-12,21,2.6,1.55],['meander',14,-15.3,32,2.4,1.6],
      ['rib',4,-18.5,38,1.5,1.0],['mid',-3,-19,44,2.2,1.7],
      ['pebbles',25,-14.7,26,2.6,1.2],['end',34,-15,24,.09,.12],
      ['upper',-21,-15,48,1.7,1.3],['dome',-24,-12.3,56,2.6,2.3],
      ['west',-20,-21,56,1.5,1.05],['tail',-25,-21.5,63,.12,.08],
      ['spur',1,-24.7,68,1.4,.85],['shingle',-5,-25,72,.11,.09],
      ['pocketBend',17,-25.2,57,1.35,1.85],['back',19,-27.8,68,1.3,.91]
    ],
    routes:['pool kelp gut arch fan blade narrows nave step sleeve fork shelf notch sounder cradle',
      'kelp eastMouth window meander rib mid nave','window pebbles end','nave upper dome','nave west tail',
      'fork spur shingle','shelf pocketBend back sounder'],
    rooms:[['arch',5.7,2.9,4.8,.5],['nave',7.5,3.6,6.2,-.35],['dome',4.6,4.5,4.8,.3],['cradle',4,2.2,4.5,.6],['window',4.2,2.3,3.1,1]],
    deposits:['pebbles','step','spur'], pocket:{x:-24,y:-10.25,z:56,r:2.85}
  },
  rift: {
    name:'Blueglass Rift', scene:2, launch:[0,1.82,-4.32,-.239], splash:[0,-.9,.72], exitRadius:3, hardTank:86,
    intro:['A glacier has folded an old ash layer back on itself. The same black stripe appears twice in a core drilled beside the melt pool.',
      'The field team needs photographs of the two exposed faces, one high and one deep, to put the core in order.'],
    start:'Walk onto the ice', revisit:'Return to the ice camp', jump:'Enter the melt pool', exit:'Climb onto the ice and report',
    anchor:'orange mooring post', submerged:'Blue ribs continue beneath the ice shelf.', explore:'Map the flooded crevasse', investigate:'Record both ash faces',
    fieldNote:'A blue fin divides the rift. Mark the high and low passages separately on the slate (M).',
    takeHome:'Bring the pair back to camp', filed:'Entered in the glacier field book', returnTo:'ice camp',
    inside:p=>p.z>11 && p.y<-6, insideLine:p=>p[2]>4 && p[1]<-2,
    subjects:[{id:'upperAsh',station:'upperFace',direction:[-.86,.04,.50],label:'Upper ash face',action:'Photograph the upper ash face',range:4.2,
      note:'Two black seams pinch together at the upper fold. Frame the striped face.'},
      {id:'lowerAsh',station:'deepFace',direction:[.80,-.06,.60],label:'Lower ash face',action:'Photograph the lower ash face',range:4.2,
      note:'The ash seam curls up through the deep blue ice. Photograph this side of the fold.'}],
    pages:{
      brief:['The folded core','The upper and lower galleries each expose a black double seam. Photograph both faces and sketch their relation. You can bring one plate back and make a second dive for the other.'],
      survey:['Two levels','On the melt-pool rim, the core team pencils your depth marks onto the sample sleeve. There are still two exposures to match.'],
      ending:['One winter, twice','At the camp table the two photographs turn edge to edge. The thin companion stripe runs above the main bed on one face and below it on the other. The core crossed a fold. The technician crosses out the second eruption in the log.']
    },
    stations:[
      ['pool',0,-.9,.72,2.3,2.7],['cut',0,-5,4.7,2.2,2.5],['under',1,-9,12,1.8,2.8],
      ['fin',-4,-13,19,1.45,3.2],['hinge',-9,-15,28,2.4,3.3],['highStep',-17,-12,30,1.15,2.35],
      ['loft',-24,-10.5,38,2.3,2.6],['upperFace',-27,-12.5,44,2.6,2.55],
      ['blueThroat',-18,-18.7,46,1.0,2.1],['moulin',-12,-25.5,47,2.3,2.6],
      ['slot',-6,-28.5,51,.87,2.0],['lower',1,-32.5,55,2.2,2.6],
      ['elbow',5,-34.7,62,1.45,2.1],['deepFace',0,-37.8,68,2.4,2.8],
      ['drop',-6,-23,32,1.15,1.65],['lowerHinge',-9,-27,39,2.0,2.65],
      ['blind',-15,-24,34,1.32,2.2],['bladeTip',-23,-24.5,31,.10,.16],
      ['side',1,-14.8,26,1.2,2.3],['mirrorRoom',9,-16,33,2.4,2.7],
      ['buried',14,-20,38,.15,.10],['chandelier',-31,-9.2,34,1.7,2.9],
      ['island',8,-29.5,49,1.2,2.2],['turn',14,-34,59,1.35,1.7],
      ['keel',-7,-37.5,66,1.05,1.7],['tip',-13,-39,69,.12,.15]
    ],
    routes:['pool cut under fin hinge highStep loft upperFace blueThroat moulin slot lower elbow deepFace',
      'hinge drop lowerHinge moulin','lowerHinge blind bladeTip','fin side mirrorRoom buried','loft chandelier',
      'lower island turn elbow','deepFace keel tip'],
    rooms:[['hinge',4.4,4.3,4,.65],['loft',4.2,3.3,5.6,-.5],['moulin',3.2,5.2,3.7,.3],['mirrorRoom',4.6,4.8,4.9,.7],
      ['chandelier',2.8,4.2,3.4,-.3],['upperFace',3.5,3.1,3.5,-.3],['deepFace',4.1,3.5,4.0,.7]],
    deposits:['lowerHinge','deepFace']
  },
  cinder: {
    name:'Cinder Lake', scene:3, launch:[0,1.82,-4.32,-.239], splash:[0,-.9,.72], exitRadius:3, hardTank:84,
    intro:['When the crater lake fell, a ledge of black glass appeared at the landing. Underwater it splits into two old lava tubes.',
      'One tube once spilled into the other. Bring the observatory a photograph of the frozen lavafall that joins the two floors.'],
    start:'Walk to the landing', revisit:'Return to the crater lake', jump:'Step into the crater lake', exit:'Climb onto the landing',
    anchor:'landing post', submerged:'Two flow ledges run under the black rim of the lake.', explore:'Trace the flooded lava tubes', investigate:'Locate the frozen lavafall',
    fieldNote:'A stranded flow ledge runs along the wall. Mark its height on the slate (M).',
    takeHome:'Return to the landing', filed:'Filed at the caldera observatory', returnTo:'the observatory',
    inside:p=>p.z>9 && p.y<-6, insideLine:p=>p[2]>4 && p[1]<-2,
    subjects:[{id:'lavafall',station:'apron',direction:[-.72,.06,.69],label:'The frozen lavafall',action:'Photograph the lavafall',range:4.8,
      note:'Ropes of basalt hang over the broken ledge. The upper flow once spilled down here.'}],
    pages:{
      brief:['The missing spillway','Survey the two levels beneath the crater rim. Look for a fall of cooled, folded lava in the lower tube. Sketch the passage, photograph the fall and report back at the landing.'],
      survey:['Beneath the ledge','Your slate shows two passages crossing in plan. The keeper marks their depths beside the old flow line. Somewhere the upper channel spilled into the lower one.'],
      ending:['When the lake was fire','The keeper sets the photograph beside a rubbing from the landing. The folds run over the lip and down into the lower tube. She redraws the old flow arrow, bending it down through the rock.']
    },
    stations:[
      ['pool',0,-.9,.72,2.7,2.4],['scree',1,-5.9,3.5,3.1,2],['lip',2,-8.5,11,2.8,1.5],
      ['upper',-4,-11,20,3.5,2.1],['saddle',-13,-13.6,27,2.6,1.9],['trough',-23,-16.2,30,3,1.7],
      ['drum',-28,-17.8,42,3.2,2.6],['chimney',-23,-21.8,50,1.35,1.8],
      ['throat',-19,-26.4,48,.94,1.2],['low',-14,-30.5,42,2.3,1.65],['underpass',-13,-32.5,27,2.4,1.8],
      ['levee',-7,-34.2,22,1.8,1.4],['rail',2,-33.6,22,1.35,.94],['turn',7,-35.2,28,2.7,1.9],
      ['apron',4,-36.2,35,2.7,2.4],
      ['horn',-32,-15.3,27,1.65,1.5],['blister',-39,-13.8,22,2.4,2.1],
      ['shelf',-28,-18,52,1.8,1.2],['blind',-35,-20,61,.09,.11],
      ['gallery',5,-13,19,2.2,1.7],['ropeBed',13,-17.8,24,1.85,1.25],['neck',19,-22.6,33,.91,.86],
      ['sump',20,-27,45,2.1,1.7],['lowDoor',13,-31.3,47,.88,1.1],['back',8,-34.7,43,1.9,1.55],
      ['thimble',-22,-30.4,25,1.75,1.2],['pinch',-26,-31,18,.10,.14]
    ],
    routes:['pool scree lip upper saddle trough drum chimney throat low underpass levee rail turn apron',
      'trough horn blister','drum shelf blind','upper gallery ropeBed neck sump lowDoor back apron','underpass thimble pinch'],
    rooms:[['upper',5.4,3,4.6,-.5],['drum',6.7,3.6,5.4,.25],['blister',4.1,3.5,4.1,.5],
      ['sump',4.9,2.5,4.6,-.6],['underpass',4.2,2.4,5.3,.5],['apron',5,3.7,4.8,-.70]],
    deposits:['scree','sump','underpass']
  }
};
