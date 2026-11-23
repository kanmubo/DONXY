'use strict';
window.SurveyWorld = (() => {
  const nodes = [
    ['pool',0,-.6,-2,1.58], ['entry',.95,-15.1,-2.25,.62], ['jamb',3.5,-15.32,-2.72,.65], ['hinge',5.75,-15.22,-1.35,.72], ['drop',6.35,-14.0,1.7,1.2], ['landing',4.55,-13.25,4.45,1.7],
    ['hall',0,-12.8,8,2.25], ['finPass',-1.62,-13.5,15.05,1.40], ['apron',3.8,-12.2,7.65,1.55],
    ['sunBench',8.7,-10.8,10.8,4.5], ['upperLip',7.1,-11.65,16.6,1.20], ['elbow',3,-14,16,1.7], ['gallery',0,-17,24,6.2],
    ['bend',-2,-21,35,2.4], ['bottom',0,-27,44,4.9], ['side',8,-18,22,1.8],
    ['shell',13,-21,25,3.1], ['east',13,-23,35,1.35], ['drift',8,-26,42,2.3],
    ['shelf',-1.7,-12.7,27.3,1.4], ['overlook',2,-11.8,33,2.65],
    ['alcove',-4.5,-19.4,26.4,1.46], ['slot',-6.95,-20.35,27,.80,.76],
    ['turn',-8.85,-20.8,28.6,.76,.73], ['squeeze',-9.5,-20.6,31.2,.82,.72],
    ['lip',-11.2,-20.2,33.9,1.26], ['vault',-14.6,-20,40,5.15],
    ['dome',-16.1,-16.6,40.5,3.4],
    // The west bedding plane rises into a blind bell, then splits around a limestone fin.
    ['notch',-19,-16.3,43.8,1.65,.74], ['rift',-22.8,-15.9,47,1.52,1.52],
    ['rising',-23,-12.2,50.4,2.22,1.28], ['bellRoom',-22,-8.5,53,5.4,1.08],
    ['archway',-16.3,-17.6,49.6,1.44,.83], ['ankle',-12.4,-21,52.1,1.3,.68],
    ['pothole',-12.7,-25.8,56.8,2.45,1.24], ['moon',-16,-24.7,61.6,4.05,.73],
    ['rill',-9.5,-27.4,64.5,1.95,.65], ['narrows',-5.2,-28.65,65.7,1.04,.83],
    // Trunk and northern resurgence: an elbow, a broad vault, then offset parallel fissures.
    ['gate',4.1,-26.4,48.1,1.9,.85], ['northElbow',5.6,-28.6,54.1,2.55,.82],
    ['rake',2.4,-29.6,57.6,1.55,1.13], ['cathedral',2.4,-27.6,66.8,6.75,1.07],
    ['flute',5.7,-23.7,74.4,2.45,1.32], ['chimney',4.2,-19.6,79,1.67,1.55],
    ['springHall',.5,-18.1,85.4,4.8,.83], ['seam',-5.6,-19.3,86.5,1.2,.78],
    ['oxbow',-9.1,-20.3,90.8,1.56,.78], ['blind',-8.4,-20.8,96.9,2.35,.61],
    // Eastern distributary: low clay galleries and a surveyed winding bypass.
    ['siltMouth',18.4,-20.6,28.7,1.9,.69], ['siltBed',24.1,-21.1,32,3.7,.62],
    ['siltHook',29.1,-21.5,35.3,1.6,.56], ['siltTail',29.5,-22.4,41.3,2.9,.68],
    ['split',24.8,-23,45.8,3.13,.85], ['pinch',23,-23.8,51.5,1.23,.84],
    ['sill',21,-24.3,56,1.7,.9], ['bridge',16.8,-24.6,60.2,3.05,1.18],
    ['splay',29.4,-24.4,48.2,1.9,.78], ['fault',33,-24.7,53.9,2.55,1.3],
    ['bypass',31.9,-23,59.5,2.18,.76], ['ledge',25.8,-23.8,62.5,2.35,.76],
    ['saddle',10.1,-25.7,62.6,1.83,.75], ['eastBlind',36.2,-22.8,58.4,1.3,1.1]
    ,['stair',-8,-30,48,2],['cistern',-50,-28,91,3.6],['cisternNeck',-56,-29,80,1.6],
    ['sillDeep',-30.4,-43.15,82.7,.78],['crack',-32,-46,92,1.05],['river',-33,-47,97,2.6],['riverWest',-46,-47,101,2.2],['riverEast',-18,-47,100,2.6],
    ['westRamp',-32,-21,35,2.3],['cloister',-51,-26,49,3.6],['arches',-65,-30,68,2.8],['organ',-76,-33,88,3.4],['westEnd',-90,-28,112,2.3],
    ['wash',51,-25,61,2.8],['meander',65,-28,83,2.2],['spindle',56,-32,107,2.4],['drum',44,-33,127,4.0],['eastEnd',62,-30,152,2.7],
    ['northSlope',-4,-23,113,2.3],['transept',-14,-27,135,3.1],['vaulted',-5,-32,156,3],['northEnd',10,-35,176,3]
    ,['benchEnd',-14,-30,45,2.6],['spill',-5,-27,54,2.1],['backbend',5,-26.4,51.3,2.3],
    ['flake',-15.65,-26.1,57.1,.76],['cleft',-18.1,-26.75,55.25,.64],['underlip',-20.7,-28,54.9,.75],
    ['switch',-24.35,-30.4,57.4,1.6],['fold',-24.8,-33.3,61.8,1.13],
    ['skirt',-20.9,-34.25,63.2,1.12],['toe',-21.5,-35.6,65.1,.73],['sole',-24.4,-35.6,65.5,.66],
    ['book',-25.6,-36.8,68.4,.7],['stitch',-22.4,-37.8,71.35,.77],['crosscut',-23.8,-39.45,75.05,.86],
    ['blade',-27.1,-40.75,75.8,.77],['deepElbow',-27.8,-41.5,80.2,.8],['shutter',-28.9,-44.35,86.5,.72],
    ['finder',-31.35,-45.5,89.7,.69],['ledgeEnd',-28.6,-33.0,62.5,1.65],['ledgeHeel',-29.6,-32.6,67.2,.94],
    ['chalkPlug',-32.3,-33.15,69.4,.56],['toeBlind',-19.55,-35.8,68.1,.63],
    ['blindSpine',-19.8,-37.55,73,.71],['twinCut',-20.9,-39.1,77.8,.72],['lowerFold',-24.1,-41.6,80.6,.67],
    ['blindKeel',-33.5,-43.2,84.3,.62],
    ['spall',-20.3,-27.3,59.6,.62],['siltPlug',-22.6,-27.9,62,.55],
    ['slotHigh',-26.6,-29.6,53.4,.75],['slotTurn',-30,-30.7,54.2,.65],['slotLow',-29,-32.1,59.9,.82],
    ['blindFlake',-6.1,-29.4,49.6,.70],['blindToe',-6.65,-32.8,52.2,.58]
  ].map(([id,x,y,z,r,stretch=1])=>({id,x,y,z,r,stretch}));
  const byId = Object.fromEntries(nodes.map(n=>[n.id,n]));
  const edges = [
    ['pool','entry'],['entry','jamb'],['jamb','hinge'],['hinge','drop'],['drop','landing'],['landing','hall'],['hall','finPass'],['finPass','elbow'],['elbow','gallery'],
    ['hall','apron'],['apron','sunBench'],['sunBench','upperLip'],['upperLip','elbow'],
    ['gallery','bend'],['bend','bottom'],['gallery','side'],['side','shell'],['shell','east'],
    ['east','drift'],['drift','bottom'],['gallery','shelf'],['shelf','overlook'],
    ['gallery','alcove'],['alcove','slot'],['slot','turn'],['turn','squeeze'],
    ['squeeze','lip'],['lip','vault'],['vault','dome'],
    ['dome','notch'],['notch','rift'],['rift','rising'],['rising','bellRoom'],
    ['vault','archway'],['archway','ankle'],['ankle','pothole'],['pothole','moon'],
    ['moon','rill'],['rill','narrows'],['narrows','cathedral'],
    ['bottom','gate'],['gate','northElbow'],['northElbow','rake'],['rake','cathedral'],
    ['cathedral','flute'],['flute','chimney'],['chimney','springHall'],
    ['springHall','seam'],['seam','oxbow'],['oxbow','blind'],
    ['shell','siltMouth'],['siltMouth','siltBed'],['siltBed','siltHook'],['siltHook','siltTail'],
    ['siltTail','split'],['split','pinch'],['pinch','sill'],['sill','bridge'],
    ['split','splay'],['splay','fault'],['fault','bypass'],['bypass','ledge'],['ledge','bridge'],
    ['bridge','saddle'],['saddle','cathedral'],['fault','eastBlind']
  ];
  for(const route of [
    ['bottom','stair','benchEnd'],['stair','spill','backbend','gate'],['stair','blindFlake','blindToe'],
    ['pothole','flake','cleft','underlip','switch','fold','ledgeEnd','ledgeHeel','chalkPlug'],
    ['fold','skirt','toe','sole','book','stitch','crosscut','blade','deepElbow','sillDeep','shutter','finder','crack','river'],
    ['toe','toeBlind'],['stitch','blindSpine'],['crosscut','twinCut','lowerFold','deepElbow'],['sillDeep','blindKeel'],
    ['arches','cisternNeck','cistern'],
    ['riverWest','river','riverEast'],['cleft','spall','siltPlug'],['switch','slotHigh','slotTurn','slotLow','fold'],
    ['vault','westRamp','cloister','arches','organ','westEnd'],
    ['eastBlind','wash','meander','spindle','drum','eastEnd'],
    ['blind','northSlope','transept','vaulted','northEnd']
  ])for(let i=1;i<route.length;i++)edges.push([route[i-1],route[i]]);
  // Long galleries follow successive fracture planes. Each offset produces a blind
  // shoulder in the sightline, even when the passage ultimately carries on.
  const outer=new Set('westRamp cloister arches organ westEnd wash meander spindle drum eastEnd northSlope transept vaulted northEnd'.split(' '));
  for(let i=edges.length-1;i>=0;i--){
    const [from,to]=edges[i],a=byId[from],b=byId[to];
    if(!outer.has(to))continue;
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    if(len<12)continue;
    const count=Math.ceil(len/9),chain=[from];
    const seed=to.charCodeAt(0)+to.length*11;
    for(let j=1;j<count;j++){
      const t=j/count,swing=Math.sin(seed*.71+j*1.72)*Math.sin(Math.PI*t)*2.9;
      const id=to+'Joint'+j,n={id,x:a.x+(b.x-a.x)*t+(b.z-a.z)*swing/len,
        y:a.y+(b.y-a.y)*t+.71*Math.sin(seed+j),z:a.z+(b.z-a.z)*t-(b.x-a.x)*swing/len,
        r:1.3+.8*(1+Math.sin(seed+1.8*j)),stretch:.87};
      nodes.push(n);byId[id]=n;chain.push(id);
    }
    chain.push(to);edges.splice(i,1,...chain.slice(1).map((n,j)=>[chain[j],n]));
  }
  const hidden = new Set(('entry jamb hinge flake cleft underlip spall siltPlug slotHigh slotTurn slotLow blindFlake blindToe apron sunBench upperLip shelf overlook alcove slot turn squeeze lip vault dome notch rift rising bellRoom archway ankle pothole moon rill narrows rake cathedral flute chimney springHall seam oxbow blind siltMouth siltBed siltHook siltTail pinch sill saddle eastBlind').split(' '));
  const pocket = {x:-22,y:-8,z:53,r:5.6};
  const inPocket = p => Math.hypot(p.x-pocket.x,p.z-pocket.z)<pocket.r && p.y>pocket.y-5;
  const dryPocket = p => inPocket(p) && p.y>=pocket.y;
  const edgeKey = (a,b)=>a<b?a+'|'+b:b+'|'+a;
  const edgeKeys = new Set(edges.map(([a,b])=>edgeKey(a,b)));
  // Narrow eastern shortcut; a separate western and eastern route both remain navigable.
  const rockfall = {x:23,y:-23.8,z:51.5,r:1.7, rocks:[
    {x:23,y:-23.95,z:51.5,rx:1.65,ry:1.13,rz:.94,delay:.55,drop:2.5},
    {x:22.5,y:-23.25,z:51.1,rx:1.0,ry:.65,rz:.72,delay:.28,drop:1.7},
    {x:23.72,y:-23.5,z:52.1,rx:.82,ry:.83,rz:.98,delay:.04,drop:1.7},
    {x:23.2,y:-24.35,z:50.65,rx:.72,ry:.51,rz:.61,delay:.88,drop:2.5}
  ]};
  // The deposits follow the floor of the low eastern bedding plane.
  const sediment = ['siltMouth','siltBed','siltHook','siltTail','split','moon','ankle'].map(id=>byId[id]);
  const landmarks=[];
  const bedding=new Set(['alcove','slot','turn','squeeze','ankle','moon','rill','narrows','siltMouth','siltBed','siltHook','siltTail','seam','oxbow','blind','ledge']);
  const incised=new Set(['hall','elbow','gate','northElbow','rake','flute']);
  const sectionKind=(a,b)=>bedding.has(a)||bedding.has(b)?'bed':incised.has(a)||incised.has(b)?'keyhole':'oval';
  function sectionDistance(kind,r,horizontal2,vertical){
    if(kind==='bed'){
      // A dissolution joint opens along a bedding plane, with an almost level roof and floor.
      const v=vertical*(vertical>0 ? 1.18 : 1.1),v2=v*v;
      return Math.sqrt(Math.sqrt(horizontal2*horizontal2+v2*v2));
    }
    if(kind==='keyhole' && vertical<0){
      // A younger, narrow floor trench below the older rounded conduit.
      const u=Math.min(1,Math.max(0,(-vertical/r-.12)/.43));
      const width=1-.43*u*u*(3-2*u);
      return Math.sqrt(horizontal2/(width*width)+vertical*vertical);
    }
    return Math.sqrt(horizontal2+vertical*vertical);
  }
  const pillar={x:-.45,y:-27.6,z:70.15,room:'cathedral'};
  function pillarClearance(x,y,z){
    const dx=x-pillar.x,dz=z-pillar.z,dy=y-pillar.y;
    if(Math.abs(dx)>3.1 || Math.abs(dz)>3 || Math.abs(dy)>9)return Infinity;
    const bx=dx-.25*Math.sin(dy*.45),bz=dz-.18*Math.sin(dy*.67);
    const radius=.97+Math.min(.83,dy*dy*.017)+.09*Math.sin(dy*2.8+bx*.65);
    return Math.sqrt(bx*bx+bz*bz*1.5)-radius;
  }
  const segments = edges.map(([a,b])=>{
    a=byId[a]; b=byId[b];
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    return {a,b,dx,dy,dz,kind:sectionKind(a.id,b.id),len2:dx*dx+dy*dy+dz*dz,dr:b.r-a.r,stretch:(a.stretch+b.stretch)/2};
  });
  // Sample one continuous rock surface for the mesh, swimming collisions and software view.
  const grain=new Float32Array(32*32*32);
  let seed=74913;
  for(let i=0;i<grain.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;grain[i]=seed/4294967296;
  }
  function rockNoise(x,y,z){
    const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z);
    let u=x-a,v=y-b,w=z-c;u*=u*(3-2*u);v*=v*(3-2*v);w*=w*(3-2*w);
    const i=a&31,j=(a+1)&31,k=(b&31)*32,l=((b+1)&31)*32,m=(c&31)*1024,n=((c+1)&31)*1024;
    const row=(o)=>grain[i+o]+(grain[j+o]-grain[i+o])*u;
    const f=row(k+m)*(1-v)+row(l+m)*v,g=row(k+n)*(1-v)+row(l+n)*v;
    return f+(g-f)*w;
  }
  function finishedWall(x,y,z,value,r){
    const pillarDistance=pillarClearance(x,y,z);
    if(pillarDistance<value){value=pillarDistance;r=2.25;}
    const fade=Math.min(1,(1.8-Math.abs(value))*2.5,(-.4-y)*.8);
    if(fade<=0)return value;
    const fold=rockNoise(x*.31+4,y*.39,z*.32);
    const angular=rockNoise(x*.93+.26*y,y*.8-.37*z,z*.91+.21*x);
    const bed=y*.91+.12*x-.075*z+.53*fold+.13*angular;
    const part=bed-Math.floor(bed);
    // Uneven ledges break off sharply at the bedding contact, then recede into a joint.
    const ledge=Math.min(1,part*8,(1-part)*4.3);
    const joint=x*.32+z*.37-y*.11+fold*.87+.15*angular;
    const crack=Math.max(0,1-7*Math.abs(joint-Math.round(joint)));
    const amplitude=Math.min(1,Math.max(.12,(r-.56)*.53));
    // Intersect a tilted bed with two oblique joint families. The eroded edges
    // recede into rock, preserving the swim clearance of thin passages.
    const across=x*.42-z*.23+y*.13+.51*fold,along=z*.36+x*.17-y*.11+.69*angular;
    const breakA=Math.abs(across-Math.round(across)),breakB=Math.abs(along-Math.round(along));
    const jointDepth=Math.max(0,1-5.3*breakA,1-6.2*breakB);
    const bedFace=Math.max(0,1-Math.abs(part-.38)*4.2);
    const fractured=Math.min(1,Math.max(0,(fold-.18)*2.9));
    const facets=fractured*(jointDepth*(.28+.48*bedFace)+.24*bedFace);
    return value+fade*facets*Math.min(1,.42+.38*r)+amplitude*fade*((fold-.49)*1.27+(angular-.51)*.73+(.58-ledge)*.49+crack*crack*.46);
  }
  const geology=CaveGeology.build({byId,segments,sectionDistance,finishedWall,rockNoise,edgeKey});
  // Small local water cuts from the connectivity bake of this fixed survey. At these
  // fracture tips the relief mesh had one or two solid vertices detached from bedrock.
  const waterCuts=[
    [.72,-11.52,18.36],[1.08,-11.52,18.36],[-5.40,-27.36,64.80],[-5.40,-27.36,65.16],
    [2.88,-7.92,12.96],[-6.84,-19.80,28.08],[.36,-12.96,29.88],[28.08,-22.68,34.20],
    [27.72,-22.68,34.56],[-14.76,-19.08,35.28],[-10.80,-21.60,37.44],[-19.08,-20.52,37.44],
    [21.24,-23.76,60.12],[15.48,-25.92,63.36],[-5.76,-27.72,66.60],[5.40,-20.16,66.96],
    [3.24,-16.20,82.08],[3.96,-16.20,82.44],[-1.80,-14.76,83.52],
    [-2.52,-9.72,2.16],[-2.52,-9.72,2.52],[7.56,-15.12,11.88],[7.56,-15.12,12.24],
    [4.32,-8.64,16.56],[-4.68,-13.32,23.04],[-0.72,-12.6,26.28],[4.32,-18.72,27.36],
    [1.08,-14.04,30.6],[19.8,-23.04,32.4],[23.76,-22.68,33.84],[-19.8,-23.4,37.8],
    [-19.8,-21.6,38.16],[-19.8,-21.24,38.16],[-46.08,-20.88,41.4],[-20.52,-20.88,42.48],
    [-10.8,-16.2,42.84],[-57.6,-23.76,54],[-16.92,-25.2,55.08],[-57.24,-29.16,57.24],
    [-57.24,-29.16,57.6],[-18.72,-27,57.6],[33.84,-23.4,58.68],[3.96,-30.24,59.4],
    [-19.8,-26.64,59.76],[-19.8,-26.64,60.12],[-20.16,-26.64,60.48],[17.28,-22.68,61.92],
    [17.64,-22.68,61.92],[1.8,-20.16,61.92],[-7.92,-28.8,63],[9.72,-30.24,63.36],
    [-49.32,-26.28,64.44],[-65.16,-31.32,72.36],[6.12,-28.8,73.08],[-72.72,-29.16,84.96],
    [-57.24,-21.24,87.12],[-0.72,-20.88,87.12],[-85.68,-25.2,88.2],[-31.68,-49.32,96.84],
    [-48.24,-22.32,101.16],[47.52,-35.64,120.96],[47.16,-35.64,121.32],[-11.88,-29.16,122.4],
    [48.6,-27.72,123.12],[33.48,-29.88,126.36],[46.44,-26.64,133.2],[46.8,-26.64,133.2],
    [47.16,-26.64,133.2],[-11.52,-31.32,146.52],[-11.16,-30.96,147.24],[-10.8,-27.72,147.6],
    [-11.52,-30.96,149.04],[-5.04,-35.64,156.96],[-4.68,-35.64,156.96],
    [3.24,-13.68,34.92],[-11.52,-27.36,46.44],[-5.76,-30.24,48.6],
    [-5.76,-29.88,48.6],[-5.4,-29.88,48.6],[12.96,-29.88,178.2]
  ];
  const cutBins=new Map();
  const cutKey=(x,z)=>Math.floor(x/2)*256+Math.floor(z/2);
  for(const cut of waterCuts){
    for(let x=Math.floor((cut[0]-.62)/2);x<=Math.floor((cut[0]+.62)/2);x++)
      for(let z=Math.floor((cut[2]-.62)/2);z<=Math.floor((cut[2]+.62)/2);z++){
        const k=x*256+z;
        if(!cutBins.has(k))cutBins.set(k,[]);
        cutBins.get(k).push(cut);
      }
  }
  function clearance(x,y,z){
    const shaft=Math.min(1.58-Math.hypot(x,z+2),y+19.45);
    let gap=Math.max(shaft,Math.min(geology.envelope(x,y,z),-6.6-y));
    if(gap> -1.1)gap=Math.min(gap,geology.blocksClearance(x,y,z));
    if(z>89 && z<96 && x<-25 && x>-39 && y<-41){
      const axis=-31.5-(z-90)*.18+(y+46)*.24;
      const throat=1.02-Math.abs(x-axis)+.10*Math.sin(z*2+y);
      gap=Math.min(gap,throat+Math.max(0,92-z)*.9);
    }
    if(gap>=.62)return gap;
    const cuts=cutBins.get(cutKey(x,z));
    if(cuts)for(const c of cuts)gap=Math.max(gap,.62-Math.hypot(x-c[0],y-c[1],z-c[2]));
    return gap;
  }
  // Look for opposing rock faces. Grazing one wall in a broad hall is still open water.
  const sectionAxes=[[0,1,0],[1,0,0],[0,0,1],[.7071,0,.7071],[.7071,0,-.7071],
    [.45,.893,0],[-.45,.893,0],[0,.893,.45],[0,.893,-.45]];
  function confined(p){
    const span=2.9, open=clearance(p.x,p.y,p.z);
    if(open>1.85)return false;
    function reach(axis,sign,limit){
      let d=0,v=open;
      while(d<limit){
        const prev=d;
        d=Math.min(limit,d+Math.max(.09,Math.min(.46,v*.70)));
        const next=clearance(p.x+axis[0]*sign*d,p.y+axis[1]*sign*d,p.z+axis[2]*sign*d);
        if(next<=0)return prev+(d-prev)*v/(v-next);
        v=next;
      }
      return Infinity;
    }
    return sectionAxes.some(axis=>{
      const near=reach(axis,1,span);
      return near<span && reach(axis,-1,span-near)<Infinity;
    });
  }
  // Set each fall trajectory between the actual roof and bed of the new passage.
  for(const rock of rockfall.rocks){
    let floor=rock.y,roof=rock.y;
    while(floor>rock.y-8 && clearance(rock.x,floor,rock.z)>0)floor-=.035;
    while(roof<rock.y+8 && clearance(rock.x,roof,rock.z)>0)roof+=.035;
    rock.y=floor+rock.ry*.74;
    rock.drop=roof+rock.ry*1.22-rock.y;
  }
  function fallOffset(rock,age){
    const t=Math.min(1,Math.max(0,(age-rock.delay)/.85));
    return rock.drop*(1-t*t);
  }
  function rockClearance(x,y,z,age) {
    if(age<0 || Math.abs(z-rockfall.z)>3 || Math.abs(x-rockfall.x)>3) return Infinity;
    let clearance=Infinity;
    for(const rock of rockfall.rocks){
      if(age<rock.delay)continue;
      const height=rock.y+fallOffset(rock,age);
      const distance=Math.hypot((x-rock.x)/rock.rx,(y-height)/rock.ry,(z-rock.z)/rock.rz);
      clearance=Math.min(clearance,(distance-1)*Math.min(rock.rx,rock.ry,rock.rz));
    }
    return clearance;
  }
  function slide(p,dx,dy,dz,age=-1){
    const free = (x,y,z)=>clearance(x,y,z)>.31 && rockClearance(x,y,z,age)>.22;
    dy=Math.min(dy,.48-p.y);
    if(free(p.x+dx,p.y+dy,p.z+dz)){p.x+=dx;p.y+=dy;p.z+=dz;return;}
    for(const [k,d] of [['x',dx],['y',dy],['z',dz]]){
      p[k]+=d;
      if(!free(p.x,p.y,p.z))p[k]-=d;
    }
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const nearest=p=>nodes.reduce((a,b)=>distance(p,b)<distance(p,a)?b:a);
  return {nodes,edges,landmarks,byId,segments,hidden,clearance,confined,slide,nearest,distance,edgeKey,edgeKeys,pocket,inPocket,dryPocket,rockfall,fallOffset,rockClearance,sediment,sectionKind,sectionDistance,pillar,geology};
})();
