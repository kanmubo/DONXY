'use strict';
// The survey describes where divers went. Water volumes and rock bodies describe what they saw.
window.CaveGeology=(()=>{
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
  const pos=n=>[n.x,n.y,n.z];
  const at=(p,n)=>p[0]*n[0]+p[1]*n[1]+p[2]*n[2]-n[3];
  function frame(yaw=0,tilt=0,bank=0){
    const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const long=unit([s,tilt,c]),horizontal=[c,0,-s],vertical=cross(long,horizontal);
    const across=unit(horizontal.map((v,i)=>v+bank*vertical[i]));
    const up=unit(cross(long,across));
    return [unit(cross(up,long)),up,long];
  }
  function plane(center,basis,x,y,z,d){
    const v=[0,1,2].map(i=>basis[0][i]*x+basis[1][i]*y+basis[2][i]*z);
    const length=Math.hypot(...v);
    return [...v.map(n=>n/length),(d+dot(center,v))/length];
  }
  // Intersect geological planes, retaining the polygon on each exposed face. The very
  // same planes drive collision. No rounded bevel is applied to an entire block.
  function hull(id,center,basis,planes,tag){
    const sides=planes.map(p=>plane(center,basis,...p)),points=[],faces=[];
    for(let i=0;i<sides.length;i++)for(let j=i+1;j<sides.length;j++)for(let k=j+1;k<sides.length;k++){
      const a=sides[i],b=sides[j],c=sides[k],bc=cross(b,c),det=dot(a,bc);
      if(Math.abs(det)<.0001)continue;
      const ca=cross(c,a),ab=cross(a,b);
      const v=bc.map((t,n)=>(t*a[3]+ca[n]*b[3]+ab[n]*c[3])/det);
      if(sides.some(p=>at(v,p)>.0001)||points.some(p=>Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])<.0002))continue;
      points.push(v);
    }
    for(const side of sides){
      const pts=points.filter(p=>Math.abs(at(p,side))<.0002);
      if(pts.length<3)continue;
      const middle=[0,1,2].map(i=>pts.reduce((s,p)=>s+p[i],0)/pts.length);
      const a=unit(cross(side,Math.abs(side[1])<.8?[0,1,0]:[1,0,0])),b=cross(side,a);
      const angle=p=>Math.atan2(dot(p,b)-dot(middle,b),dot(p,a)-dot(middle,a));
      pts.sort((p,q)=>angle(p)-angle(q));
      faces.push({points:pts,normal:side.slice(0,3)});
    }
    const bounds=[0,1,2].map(i=>[Math.min(...points.map(p=>p[i])),Math.max(...points.map(p=>p[i]))]);
    return {id,tag,center,basis,planes:sides,points,faces,bounds};
  }
  function signed(s,x,y,z){
    let d=-Infinity;
    for(const p of s.planes)d=Math.max(d,p[0]*x+p[1]*y+p[2]*z-p[3]);
    return d;
  }
  function perimeter(polygon,lean=0){
    return polygon.map(([x,z],i)=>{
      const [X,Z]=polygon[(i+1)%polygon.length],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
      return [dz/len,lean*Math.sin(i*2.44),-dx/len,(dz*x-dx*z)/len];
    });
  }
  const cell=5;
  const bin=(x,y,z)=>(x+128)*65536+(y+128)*256+z+128;
  function index(shapes,pad){
    const bins=new Map();
    for(const s of shapes){
      const [[ax,bx],[ay,by],[az,bz]]=s.bounds.map(([a,b])=>[Math.floor((a-pad)/cell),Math.floor((b+pad)/cell)]);
      for(let x=ax;x<=bx;x++)for(let y=ay;y<=by;y++)for(let z=az;z<=bz;z++){
        const key=bin(x,y,z);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(s);
      }
    }
    const empty=[];
    return (x,y,z)=>bins.get(bin(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell)))||empty;
  }
  function build(world){
    const {byId,segments,sectionDistance,finishedWall,rockNoise}=world;
    const shells=[],blocks=[],rooms={},joints=new Map();
    let bedNumber=0;
    // The polygons are surveyed footprints. The roof and floor dip on independent planes.
    function chamber(id,roof,floor,roofX,roofZ,floorX,floorZ,outline){
      const center=pos(byId[id]);
      const planes=[[-roofX,1,-roofZ,roof],[floorX,-1,floorZ,floor],...perimeter(outline,.16)];
      const h=hull(id,center,frame(),planes,'chamber');rooms[id]=h;h.radius=byId[id].r;shells.push(h);
    }
    chamber('hall',5.3,3.5,-.30,.085,-.14,-.24,[[-7,-4],[-3,-7],[2,-7],[6.7,-3],[8,2.7],[6,7.4],[1,10],[-4.4,7.1],[-7.9,1.2]]);
    chamber('sunBench',5.4,4.4,.16,-.31,-.22,.12,[[-5.9,-3],[-2.8,-6.0],[3.8,-6.4],[7.2,-2.4],[6.9,3.7],[1.0,7.8],[-4.5,6.2],[-6.6,1.2]]);
    chamber('gallery',5.5,4.7,.28,-.16,.08,-.19,[[-7.6,-2.3],[-4.4,-7],[2,-6.8],[7.8,-3],[8.5,1.4],[4.6,6.6],[-2.5,7.3],[-7.2,4.1]]);
    chamber('vault',4.8,4.6,-.28,.16,.10,-.06,[[-4.8,-4.3],[-1.5,-6],[4.3,-3.2],[5.5,1.1],[2.6,5.6],[-3.7,6.7],[-6.5,2.1]]);
    chamber('siltBed',1.65,2.45,-.09,.12,.06,-.14,[[-6,-2.4],[-2,-4.5],[4,-3.7],[6,.4],[3.3,3.7],[-3,3.1]]);
    chamber('cathedral',6.7,5.8,.33,-.17,.15,-.10,[[-8.3,-2.7],[-4.1,-7.3],[2.8,-7.8],[8.6,-3.4],[7.6,4.5],[1.8,8],[-6.3,6.8],[-8.9,2.1]]);
    chamber('bridge',3.65,2.8,-.25,.11,.18,-.08,[[-4.3,-1.4],[-2.7,-3.2],[2,-3.6],[5,.3],[3.3,3.5],[-3,3.8]]);
    chamber('springHall',3.7,3.4,.19,-.16,-.15,.06,[[-5.7,-2.2],[-2,-4.7],[2,-5],[5.6,-.5],[3.2,5.5],[-3.7,4.8]]);
    // A small recess in the approach exposes the front face of the fallen slab.
    chamber('fold',1.92,1.69,-.11,.16,-.09,-.17,[[-4.9,-1.7],[-2.1,-3.0],[2.6,-2.0],[4.5,1],[3.9,3.6],[.7,5.0],[-3.9,4.6],[-4.7,2.1]]);
    for(const [id,w,l,dip] of [['cistern',11,14,-.27],['cloister',7,18,.33],['organ',14,8,-.24],['drum',11,11,.17],['transept',6,17,-.32]]){
      chamber(id,5.4,4.0,dip,.12,.09,-.11,[[-w,-l*.32],[-w*.7,-l*.8],[w*.18,-l],[w*.8,-l*.67],[w,.8],[w*.55,l*.8],[-2,l],[-w*.95,l*.53]]);
    }
    const seamIds=new Set('alcove slot turn squeeze lip ankle moon rill narrows siltMouth siltBed siltHook siltTail splay ledge saddle seam oxbow blind overlook shelf apron upperLip'.split(' '));
    // Half-width and half-height in the joint's local plane. Low partings turn into
    // near-vertical joints, including on blind branches, before the river cuts across.
    const deepSections={
      skirt:[1.38,1.10],toe:[1.15,.76],sole:[1.33,.62],book:[.78,1.12],
      stitch:[1.12,.77],crosscut:[.81,1.23],blade:[1.27,.67],deepElbow:[.93,.96],
      sillDeep:[1.15,.73],shutter:[.75,1.09],finder:[1.18,.69],crack:[.80,.94],
      ledgeEnd:[1.79,1.46],ledgeHeel:[1.07,.92],chalkPlug:[1.10,.63],toeBlind:[1.09,.63],
      blindSpine:[.72,1.11],twinCut:[1.11,.65],lowerFold:[.76,1.13],blindKeel:[.68,1.13]
    };
    const faultIds=new Set('stair benchEnd spill backbend westRamp cloister arches organ westEnd wash meander spindle drum eastEnd northSlope transept vaulted northEnd cistern sillDeep crack landing drop hall finPass elbow gallery bend gate northElbow rake flute chimney notch rift rising archway pothole fault eastBlind bridge bypass cathedral'.split(' '));
    // A blind seam can remain visible in the torchlight beyond the last point
    // a diver can occupy. Width and height die out at different rates.
    const pinchEnds={
      // entry half-width, height, runout, sideways offset, rise, bedding tilt
      blindToe:[.99,1.34,2.2,-.46,-.26,.19], siltPlug:[1.30,.70,2.7,.53,.26,-.15],
      chalkPlug:[1.19,.77,3.6,-.80,.15,.24], toeBlind:[1.16,.95,2.1,.38,-.41,-.21],
      blindSpine:[.80,1.27,2.35,.42,.50,.11], blindKeel:[.74,1.22,3.0,-.63,-.33,-.23],
      eastEnd:[2.75,2.12,8.0,2.35,-.9,.16]
    };
    const endRooms={
      // main vault and its off-axis recess, in passage coordinates
      overlook:[[.65,.35,1.1,3.4,2.7,4.1],[-1.6,.45,3.8,2.6,1.55,2.1]],
      benchEnd:[[-.55,.25,1.4,3.9,3.05,4.6],[-3.7,-.45,3.8,3.6,1.8,2.85]],
      westEnd:[[1.15,.20,2.0,4.9,3.4,5.7],[4.4,-.75,5.1,3.9,2.0,3.15]],
      northEnd:[[-.75,1.2,1.9,4.3,4.8,5.5],[-2.15,4.65,3.6,2.9,3.6,2.7]]
    };
    // Cleave a prism along the local joint. One side can overhang, the other can step
    // back, and the roof can meet the floor obliquely. End caps overlap at survey turns.
    for(const s of segments){
      const {a,b}=s,A=pos(a),B=pos(b),L=Math.sqrt(s.len2);
      if(a.id==='pool')continue; // Shaft and stone floor are cut separately.
      if(pinchEnds[b.id] || endRooms[b.id]){
        const axis=unit([s.dx,s.dy,s.dz]),side=unit([axis[2],0,-axis[0]]),up=cross(axis,side);
        if(pinchEnds[b.id]){
          const [width,height,tail,bend,rise,tilt]=pinchEnds[b.id];
          const end=B.map((v,i)=>v+axis[i]*tail+side[i]*bend+up[i]*rise);
          const pad=Math.max(width,height)+2;
          shells.push({id:b.id,tag:'pinch',origin:A,side,up,axis,length:L,width,height,tail,bend,rise,tilt,
            bounds:A.map((v,i)=>[Math.min(v,B[i],end[i])-pad,Math.max(v,B[i],end[i])+pad])});
          continue;
        }
        for(const [offset,lift,along,w,h,l] of endRooms[b.id]){
          const center=B.map((v,i)=>v+side[i]*offset+up[i]*lift+axis[i]*along);
          const pad=Math.max(w,h,l)*1.45;
          shells.push({id:b.id,tag:'vaultEnd',center,axis,side,up,w,h,l,
            bounds:center.map(v=>[v-pad,v+pad])});
        }
      }
      if(b.id==='benchEnd'||b.id==='overlook'){
        // An older elliptical bore over a younger, offset floor canyon.
        const axis=unit([s.dx,s.dy,s.dz]),side=unit([axis[2],0,-axis[0]]);
        const pad=Math.max(a.r,b.r)*1.8;
        shells.push({...s,tag:'keyhole',side,up:cross(axis,side),axis,length:L,
          bounds:A.map((v,i)=>[Math.min(v,B[i])-pad,Math.max(v,B[i])+pad])});
        continue;
      }
      const deep=deepSections[b.id];
      const slit=!!deep||['entry','jamb','hinge','flake','cleft','underlip','spall','siltPlug','slotHigh','slotTurn','slotLow','blindFlake','blindToe'].some(id=>a.id===id||b.id===id);
      const bed=seamIds.has(a.id)||seamIds.has(b.id);
      const fault=faultIds.has(a.id)||faultIds.has(b.id)||a.id.includes('Joint')||b.id.includes('Joint');
      if((!bed&&!fault&&!slit)||a.id==='pool'||b.id==='bellRoom'||a.id==='split'&&b.id==='pinch'||a.id==='pinch'||b.id==='entry'){
        const pad=Math.max(a.r,b.r)*Math.max(1,s.stretch);
        s.bounds=[0,1,2].map(i=>[Math.min(A[i],B[i])-pad,Math.max(A[i],B[i])+pad]);s.tag='conduit';shells.push(s);continue;
      }
      const axis=unit([s.dx,s.dy,s.dz]),side=unit([axis[2],0,-axis[0]]),up=cross(axis,side);
      const mid=A.map((v,i)=>(v+B[i])*.5);
      const r=Math.min(2.8,(a.r+b.r)*.5);
      const hash=[...a.id,...b.id].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,17);
      const skew=((hash%17)-8)*.035,tilt=((hash%13)-6)*.05;
      const upright=['flake','cleft','slotTurn','blindToe'].some(id=>a.id===id||b.id===id);
      const wide=deep?deep[0]:slit?(upright?.72:1.32):bed?Math.max(1.14,r*1.78):Math.max(.90,r*.89);
      const high=deep?deep[1]:slit?(upright?1.41:.57):bed?Math.max(.74,r*.59):Math.max(1.8,r*1.42);
      const taper=Math.min(.095,Math.max(-.095,(b.r-a.r)*.09));
      const planes=[[1,skew,-taper,wide*.78],[-1,-skew*.55,-taper,wide*1.22],
        [-tilt,1,.038,high*.90],[tilt*.52,-1,-.033,high*1.10],
        [.64,.61,-.035,(wide*.78+high*.82)*.56],[-.49,-.74,.025,(wide+high)*.56],
        [.19,.04,1,L*.5+1.38],[-.13,-.05,-1,L*.5+1.38]];
      const body=hull(a.id+'|'+b.id,mid,[side,up,axis],planes,bed?'bedding':'fault');
      body.radius=slit?.70:Math.min(r,1.39);shells.push(body);joints.set(world.edgeKey(a.id,b.id),body);
    }

    // Massive, detached panels alternate with in-situ shelves. Dimensions are half-extents
    // in the rock's own bedding frame. A chipped end has a different dip from the top.
    function slab(site,center,size,yaw,dip,roll,seed,feature=true){
      const [w,h,l]=size;
      let n=seed>>>0;const rand=()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;};
      const outline=[[-w,-l*(.50+rand()*.34)],[-w*(.42+rand()*.40),-l],[w*(.39+rand()*.46),-l],
        [w,-l*(.43+rand()*.38)],[w,l*(.38+rand()*.47)],[w*(.22+rand()*.46),l],[-w*(.45+rand()*.34),l],[-w,l*(.22+rand()*.54)]];
      const planes=[[.08*(rand()-.5),1,.10*(rand()-.5),h],[(rand()-.5)*.19,-1,(rand()-.5)*.13,h],
        ...perimeter(outline,.20),[.73,.60,.035,.73*w+.60*h-Math.min(.66,h*.43)],[-.18,-.75,.55,.55*l+.75*h-Math.min(.49,h*.35)]];
      const basis=frame(yaw,dip,roll),phase=(bedNumber++*41%97)*.17;
      function addPiece(cuts){
        const rock=hull(site,center,basis,planes.concat(cuts),'block');
        rock.feature=feature;rock.phase=phase;blocks.push(rock);
      }
      // Split most exposed beds along oblique joints. Unequal shoulders and offset
      // bedding planes leave a ledge on one side and a tapered splinter on the other.
      if(feature && w+l>3.8 && site!=='fold' && seed%7!==0){
        const skew=.22+rand()*.49,dipJoint=(rand()-.5)*.65;
        const offset=w*(rand()-.47)*.78,lip=.14+rand()*.13;
        addPiece([[1,dipJoint,skew,offset-lip]]);
        const other=[-1,-dipJoint,-skew,-offset-lip];
        if(l>2.1){
          const tip=l*(rand()-.5)*.95;
          addPiece([other,[-.31,.44,1,tip-.13]]);
          addPiece([other,[.31,-.36,-1,-tip-.17]]);
        }else addPiece([other]);
      }else addPiece([]);
    }
    // Entrance breakdown: a lodged roof plate, a central fallen blade and two exposed
    // benches across the open room. The mainline doglegs around the blade's broken nose.
    slab('hall',[1.65,-14.25,12.05],[1.34,2.55,2.40],-24,.21,-.35,21);
    slab('hall',[2.45,-9.10,11.4],[4.95,.83,3.15],-22,-.16,-.30,83);
    slab('hall',[-5.25,-12.65,9.85],[1.35,2.95,4.4],-25,-.12,.47,27);
    slab('hall',[-4.65,-15.55,12.6],[3.15,.80,3.0],-27,-.23,-.18,61);
    slab('hall',[4.3,-15.78,6.1],[4.25,.85,2.0],-32,-.21,.22,115);
    slab('hall',[5.15,-14.72,6.6],[2.75,.38,1.34],-27,-.17,.24,58);
    slab('hall',[-3.85,-9.45,4.75],[3.25,.75,2.15],15,.17,.25,302);
    slab('gallery',[-2.95,-15.15,20.85],[2.2,2.0,4.15],-18,-.22,-.25,76);
    slab('gallery',[5.35,-12.85,24.1],[4.2,1.03,4.95],-35,-.25,.31,170);
    slab('gallery',[4.2,-19.85,24.75],[3.1,.82,3.75],-35,-.06,.32,73);
    slab('gallery',[-4.95,-17.2,27.55],[3.35,.65,2.8],-20,-.13,.16,20);
    slab('gallery',[-5.8,-21.8,25.7],[3.85,1.04,2.75],-22,-.14,.12,30);
    slab('gallery',[.60,-20.75,29.4],[2.90,.76,2.4],-26,-.18,.16,93);
    slab('vault',[-18.5,-17.15,37.7],[2.80,1.08,3.15],-46,.43,.15,36);
    slab('vault',[-12.4,-22.6,41.75],[3.2,.90,2.60],-41,-.28,.13,155);
    slab('siltBed',[21.4,-19.18,34.2],[4.1,.60,2.4],38,.04,-.14,235);
    slab('siltBed',[25.7,-23.75,34.8],[3.8,.59,1.9],34,-.055,-.13,85);
    slab('cathedral',[8.95,-31.2,67.45],[2.0,3.35,3.45],27,.22,-.51,142);
    slab('cathedral',[2.20,-22.40,66.65],[5.70,1.10,2.42],31,.31,-.35,79);
    slab('cathedral',[-3.10,-30.55,65.8],[3.1,1.15,2.35],24,-.28,.18,91);
    slab('cathedral',[-4.2,-29.2,69.35],[1.80,1.55,2.7],27,.36,.16,201);
    slab('bridge',[18.85,-21.75,61.4],[1.58,1.35,2.8],-40,.23,.25,74);
    slab('springHall',[-2.75,-18.85,89.45],[2.08,1.85,2.4],9,.28,-.29,63);

    slab('sunBench',[11.25,-7.4,13.3],[4.80,.95,3.7],-36,-.31,-.24,501);
    slab('sunBench',[12.0,-13.55,12.1],[3.4,.90,4.4],-29,.12,-.32,508);
    slab('sunBench',[12.9,-12.55,12.5],[2.3,.41,3.15],-31,.05,-.27,509);
    slab('sunBench',[6.7,-13.6,7.6],[2.8,.73,1.55],-42,-.27,-.26,514);
    // A fan of angular talus lies against the foot of the main blade, with a second
    // scatter below the north chamber's roof scar. Sizes decrease away from the scar.
    const talus=[
      ['hall',[1.8,-16.38,10.0],[1.6,.80,.92],33,-.21,.25],
      ['hall',[3.45,-16.52,10.7],[1.02,.69,1.20],10,.39,-.19],
      ['hall',[.20,-16.16,9.75],[.91,.58,.72],-48,.31,.21],
      ['hall',[-.55,-16.15,9.02],[.48,.26,.42],14,.55,-.18],
      ['hall',[-2.55,-15.55,7.55],[.64,.35,.81],-33,.22,.10],
      ['hall',[-2.97,-15.12,7.89],[.43,.36,.45],-18,.07,.45],
      ['hall',[-4.97,-14.8,6.5],[1.5,.48,1.74],-40,.14,.18],
      ['gallery',[3.42,-20.95,22.62],[1.48,.65,.94],38,-.2,.12],
      ['gallery',[2.2,-21.09,22.35],[.79,.38,.56],17,.1,-.22],
      ['cathedral',[4.75,-31.94,65.0],[2.2,.76,1.71],18,.28,-.13],
      ['cathedral',[3.05,-32.35,64.7],[1.32,.46,.75],-21,-.24,.24],
      ['cathedral',[1.84,-32.20,63.92],[.73,.33,.64],69,.19,-.41]
    ];
    talus.forEach(([site,center,size,yaw,dip,roll],i)=>slab(site,center,size,yaw,dip,roll,340+i,false));
    // Two halves of the same faulted bed have matching oblique break faces. The east
    // half settled lower; a diver can look up the crack, pass through it and look back.
    const faultCenter=[1.54,-15.38,19.95],faultFrame=frame(-20,.06,-.14);
    const plateFoot=[[-4.7,-2],[-2.8,-3.6],[2.6,-3.1],[4.5,-1.5],[4.3,2.3],[2.4,3.6],[-2.6,3.8],[-4.6,1.25]];
    const bedPlanes=[[.09,1,-.08,3.6],[-.14,-1,.035,3.05],...perimeter(plateFoot,.18),[.49,-.12,1,1.48],[-.28,.09,-1,2.25]];
    for(const sign of [-1,1]){
      const center=faultCenter.map((n,i)=>n+sign*1.33*faultFrame[0][i]+(i===1&&sign>0?-.72:0));
      const cut=[-sign,-sign*.20,sign*.14,0];
      const body=hull('gallery',center,faultFrame,[...bedPlanes,cut],'block');
      body.feature=true;body.phase=(bedNumber++*41%97)*.17;blocks.push(body);
    }
    // Paired overlapping roof and floor plates show the broken ends at the well mouth.
    slab('jamb',[2.90,-13.86,-2.32],[2.20,.44,1.30],73,.04,.24,736);
    slab('jamb',[3.14,-16.74,-2.70],[2.15,.50,1.39],66,-.10,.19,735);
    slab('flake',[-17.3,-26.15,60.5],[1.22,1.82,1.64],-36,.23,-.28,821);
    slab('switch',[-23.6,-25.72,56.4],[2.2,.8,2.7],42,.16,-.34,824);
    // The heel is buried in the west wall; the broken east toe hangs over the
    // traversable bedding seam. Its dark underside is reached sideways from below.
    slab('fold',[-25.28,-33.24,66.24],[3.40,1.24,3.10],-11,.075,.07,742);
    slab('fold',[-27.5,-35.30,65.45],[1.18,1.07,2.57],-18,.08,.22,743);
    slab('cistern',[-58.9,-26.8,91],[3.8,3.2,5.3],24,-.42,.37,825);
    slab('cistern',[-47,-25.1,96.3],[3.4,1.36,4.7],-57,.33,-.15,826);
    slab('organ',[-84,-35.6,85.2],[4.4,2.55,4.1],16,-.29,.37,831);
    slab('drum',[50.8,-34.9,125.2],[3.5,2.35,4.7],-31,.2,-.38,832);
    for(let i=0;i<29;i++){
      const a=i*2.39996,r=1.55*Math.sqrt(i/29),w=.31+.37*((i*7)%13)/12;
      slab('well bed',[r*Math.cos(a),-19.41+.48*(1-r/1.65),-2+r*Math.sin(a)],
        [w,.32+w*.34,w*.89],i*37,.48*Math.sin(i),.55*Math.cos(i*3),910+i);
    }
    // A broken ledge sits at the turn into the side bowl, and a low bedding
    // shelf extends from the floor into the wider western end chamber.
    slab('benchEnd',[-17.65,-32.15,42.55],[1.82,.82,1.55],-47,.21,-.18,1201);
    slab('westEnd',[-89.1,-30.50,116.6],[2.80,.74,2.10],23,-.15,.22,1207);
    blocks.forEach(s=>{s.scale=Math.min(1,(s.bounds[1][1]-s.bounds[1][0])*.41);});
    const shellAt=index(shells,2.05),blocksAt=index(blocks,1.75);
    function envelope(x,y,z){
      let best=-5,radius=1,relief=1;
      for(const s of shellAt(x,y,z)){
        let v,r,detail=1;
        if(s.tag==='pinch'){
          const p=[x-s.origin[0],y-s.origin[1],z-s.origin[2]],zLocal=dot(p,s.axis);
          const tail=Math.max(0,Math.min(1,(zLocal-s.length)/s.tail));
          const t=Math.max(0,Math.min(1,zLocal/(s.length+s.tail)));
          const side=dot(p,s.side)-s.bend*tail*tail;
          const h=dot(p,s.up)-s.rise*tail-side*s.tilt;
          const flat=s.width>s.height;
          const w=s.width*(1-Math.pow(t,flat?2.6:1.2));
          const height=s.height*(1-Math.pow(t,flat?1.2:2.6));
          // Sloping shoulders give an irregular six-sided section. Both lips
          // converge before the axial end plane can present a flat face.
          v=Math.min(w-Math.abs(side),height-Math.abs(h),.72*(w+height)-Math.abs(.70*side+.72*h),
            zLocal+1.25,s.length+s.tail-zLocal);
          r=.85;detail=.12+.88*(1-t);
        }else if(s.tag==='vaultEnd'){
          const p=[x-s.center[0],y-s.center[1],z-s.center[2]],side=dot(p,s.side),along=dot(p,s.axis);
          const h=dot(p,s.up)-.16*side+.08*along;
          r=Math.min(s.w,s.h,s.l);
          v=r*(1-Math.hypot(side/s.w,h/s.h,along/s.l));
        }else if(s.tag==='conduit'){
          const ax=x-s.a.x,ay=y-s.a.y,az=z-s.a.z,t=Math.max(0,Math.min(1,(ax*s.dx+ay*s.dy+az*s.dz)/s.len2));
          const ex=ax-s.dx*t,ez=az-s.dz*t;r=s.a.r+s.dr*t;
          v=r-sectionDistance(s.kind,r,ex*ex+ez*ez,(ay-s.dy*t)/s.stretch);
        }else if(s.tag==='keyhole'){
          const p=[x-s.a.x,y-s.a.y,z-s.a.z],along=dot(p,s.axis);
          const t=Math.max(0,Math.min(1,along/s.length)),cap=along-t*s.length;
          r=s.a.r+s.dr*t;
          const h=dot(p,s.up),side=dot(p,s.side);
          const bore=r-Math.hypot(side/.99,(h-.32*r)/.63,cap);
          const slot=Math.min(.44*r-Math.abs(side+.16*h-.09*r),h+1.12*r,.52*r-h,.79*r-Math.abs(cap));
          v=Math.max(bore*.63,slot);
          r=Math.min(r,1.38);
        }else{v=-signed(s,x,y,z);r=s.radius;}
        if(v>best){best=v;radius=r;relief=detail;}
      }
      return best+relief*(finishedWall(x,y,z,best,radius)-best);
    }
    function blocksClearance(x,y,z){
      let best=Infinity;
      for(const rock of blocksAt(x,y,z)){
        const [[x0,x1],[y0,y1],[z0,z1]]=rock.bounds;
        const bound=Math.max(x0-x,x-x1,y0-y,y-y1,z0-z,z-z1);
        if(bound>1.10){best=Math.min(best,bound);continue;}
        let first=-Infinity,second=-Infinity;
        for(const p of rock.planes){
          const d=p[0]*x+p[1]*y+p[2]*z-p[3];
          if(d>first){second=first;first=d;}else if(d>second)second=d;
        }
        if(first>=best+.85)continue;
        if(Math.abs(first)>=1.05){best=Math.min(best,first);continue;}
        const k=rock.phase,n=rock.basis[1],yBed=n[0]*x+n[1]*y+n[2]*z;
        const fold=rockNoise(x*.49+k,y*.53,z*.45-k);
        const chip=rockNoise(x*1.49+.24*y,y*.90+k,z*1.25);
        const level=yBed*1.09+fold*.76+k*.56;
        const seam=Math.abs(level-Math.round(level));
        const recess=Math.max(0,1-seam*4.5)*(.13+.32*chip);
        const pockets=Math.max(0,.56-Math.abs(chip-.58)*2.9)*Math.max(0,fold-.33);
        const bevel=.18+.30*fold,edge=Math.max(0,bevel-first+second);
        const relief=(fold-.49)*.76+(chip-.51)*.33+recess-.09+pockets*.67;
        best=Math.min(best,first+rock.scale*Math.min(1,(1.05-Math.abs(first))*3.5)*(relief+edge*edge/(4*bevel)));
      }
      return best;
    }
    return {shells,blocks,rooms,joints,envelope,blocksClearance};
  }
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
  function movement(clearance,rockClearance){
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
    function slide(p,dx,dy,dz,age=-1){
      const free = (x,y,z)=>clearance(x,y,z)>.31 && rockClearance(x,y,z,age)>.22;
      dy=Math.min(dy,.48-p.y);
      if(free(p.x+dx,p.y+dy,p.z+dz)){p.x+=dx;p.y+=dy;p.z+=dz;return;}
      for(const [k,d] of [['x',dx],['y',dy],['z',dz]]){
        p[k]+=d;
        if(!free(p.x,p.y,p.z))p[k]-=d;
      }
    }
    return {confined,slide};
  }
  return {build,rockNoise,movement,index,meshStep:.36};
})();
