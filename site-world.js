'use strict';
(() => {
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const smooth=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo),0,1);return t*t*(3-2*t);};
  const noise=CaveGeology.rockNoise;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const xyz=p=>[p.x,p.y,p.z];

  // Bathymetry and land are one surface. Tunnel volumes breaking through this field
  // create real mouths; the swim test and both renderers see the same opening.
  function terrain(scene){
    function sample(x,z){
      const grain=noise(x*.11,scene,z*.12)-.5;
      const ridge=noise(x*.045,4+scene,z*.043);
      const coast=13.0+2.6*Math.sin(.17*x)+2.1*Math.sin(.38*x+.55);
      if(scene===1){
        const shore=smooth(coast-3,coast+2.4,z)*(.25+.75*smooth(-14,-5,x))*(1-smooth(36,52,x));
        const stack=(cx,cz,rx,rz,h)=>h*(1-smooth(.53,1.08,Math.hypot((x-cx)/rx,(z-cz)/rz)+.14*grain));
        return -7.8+1.2*grain+1.45*Math.sin(.13*x+.08*z)+shore*(12.7+4.1*ridge+1.35*grain)
          +11.0*smooth(44,59,Math.hypot(x,z))+stack(-16,4,6.1,4.2,15)+stack(21,6,3.8,5.4,12.3)+stack(49,31,8,9,15);
      }
      if(scene===2){
        const offset=1.05*Math.sin((z+2)*.36);
        const pool=Math.hypot((x-offset)/4.9,(z-1.4)/9.1)+.08*grain;
        const far=smooth(13,46,Math.hypot(x,z));
        const ridgeLine=Math.abs(Math.sin(x*.108-z*.042+ridge*2.2));
        return -9.5+smooth(.55,1.15,pool)*11.0+grain*.62
          +far*(2.9*ridge+6.7*Math.pow(ridgeLine,5)+17*Math.max(0,1-Math.hypot((x-14)/34,(z-72)/25)));
      }
      const rad=Math.hypot((x+.7)/10,(z-.8)/13)+.12*grain;
      const rim=7*Math.exp(-((rad-2.45)**2)*.9);
      const cone=Math.max(0,1-Math.hypot((x+25)/36,(z-55)/39));
      return -8.5+10.5*smooth(.43,1.18,rad)+rim*(.63+ridge*.65)+grain*1.2+cone*(19+6*ridge);
    }
    // Regular 2-D samples keep the rock mesh and software ray marcher inexpensive.
    const radius=96,step=.5,side=2*radius/step+1,heights=new Float32Array(side*side);
    for(let j=0;j<side;j++)for(let i=0;i<side;i++)heights[j*side+i]=sample(i*step-radius,j*step-radius);
    return (x,z)=>{
      const u=clamp((x+radius)/step,0,side-1.001),v=clamp((z+radius)/step,0,side-1.001);
      const i=Math.floor(u),j=Math.floor(v),a=j*side+i,fx=u-i,fz=v-j;
      const low=heights[a]+fx*(heights[a+1]-heights[a]),high=heights[a+side]+fx*(heights[a+side+1]-heights[a+side]);
      return low+(high-low)*fz;
    };
  }

  function makePassage(a,b,seed,scene){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,L=Math.hypot(dx,dy,dz);
    const fx=dx/L,fy=dy/L,fz=dz/L,horizontal=Math.hypot(fx,fz);
    const sx=horizontal?fz/horizontal:1,sz=horizontal?-fx/horizontal:0;
    const ux=fy*sz,uy=fz*sx-fx*sz,uz=-fy*sx;
    // Unequal bulges on the two banks break the survey line's silhouette.
    // Sample longitudinal variation once; the mesher visits each passage many times.
    const count=Math.max(6,Math.ceil(L/.55)),profile=[];
    for(let i=0;i<=count;i++){
      const t=i/count,along=t*L, envelope=4*t*(1-t);
      const variation=(speed,channel)=>2*noise(along*speed,channel,seed*.71)-1;
      const w=a.r+(b.r-a.r)*t,h=a.h+(b.h-a.h)*t;
      profile.push([
        (variation(.11,3)*.58+variation(.32,7)*.14)*w*envelope,
        (variation(.12,5)*.40+variation(.31,2)*.10)*h*envelope,
        w*(1+envelope*(.19+.45*variation(.18,9))),
        w*(1+envelope*(.11+.51*variation(.14,1))),
        h*(1+envelope*(.13+.48*variation(.15,8))),
        h*(1+envelope*(.12+.46*variation(.10,17))),
        .42*variation(.08,13)+.13*variation(.26,11)
      ]);
    }
    const pad=Math.max(a.r,a.h,b.r,b.h)*2.4+2;
    const A=xyz(a),B=xyz(b);
    return {bounds:A.map((n,i)=>[Math.min(n,B[i])-pad,Math.max(n,B[i])+pad]),at(x,y,z){
      x-=a.x;y-=a.y;z-=a.z;
      const along=x*fx+y*fy+z*fz,t=clamp(along/L,0,1),end=along-t*L;
      const k=t*count,i=Math.min(count-1,Math.floor(k)),f=k-i;
      const left=profile[i],right=profile[i+1];
      const sample=j=>left[j]+(right[j]-left[j])*f;
      const side=x*sx+z*sz-sample(0),up=x*ux+y*uy+z*uz-sample(1);
      const w=sample(side<0?2:3),h=sample(up>0?4:5),lean=sample(6);
      let u=side/w,v=up/h,section;
      if(scene===1){
        // Intersect joint faces with a dipping roof. A softer bed opens along one bank.
        v-=(.18+lean*.54)*u;
        const notch=Math.max(0,1-Math.abs(v+.22-lean)*2.1);
        section=Math.max(u-.30*notch,-u+.20*v, v+.22*Math.max(0,-u-.28),
          -v+.31*Math.max(0,u+.12),.72*Math.abs(u)+.47*Math.abs(v));
      }else if(scene===2){
        // An older meander closes overhead; its incised lower slot is laterally offset.
        u-=lean*v+.26*v*v;
        const cut=Math.max(Math.abs((u+.29+.24*v)*1.55)+.12*Math.abs(v+.36),-v*.84,v+.33);
        const upper=Math.hypot(u*.93,(v-.26)*1.34);
        section=Math.min(upper,cut);
      }else{
        // One stranded bank protrudes at the former flow level. It breaks up along bends.
        u-=.24*lean*v;
        const bench=Math.max(0,1-Math.abs(v+.37-lean*.48)*3.7);
        const bank=u*clamp(lean*7,-1,1);
        const crown=Math.hypot(u+.13*v,Math.max(0,v+.11*u));
        const drain=Math.max(0,1-Math.abs(u+.31)*1.8);
        section=Math.max(crown,bank+bench*(.30+Math.abs(lean)*.32),-v-.31*drain+.14*u);
      }
      const scale=Math.min(w,h);
      return scale*(1-Math.sqrt(section*section+(end/scale)**2));
    }};
  }

  function makeRoom(node,w,h,l,yaw,scene){
    const c=Math.cos(yaw),s=Math.sin(yaw),extent=1.68*Math.max(w,l)+1;
    return {bounds:[[node.x-extent,node.x+extent],[node.y-2*h-2,node.y+2*h+2],[node.z-extent,node.z+extent]],at(x,y,z){
      x-=node.x;y-=node.y;z-=node.z;
      const u=(c*x-s*z)/w,v=(s*x+c*z)/l,b=(y-.09*x+.085*z)/h;
      let wall;
      if(scene===1){
        // A bed parting ends at two intersecting oblique joints.
        const roof=b+.23*u+.24*Math.max(0,v-.18);
        const flank=Math.max(.78*u+.48*v,-.83*u+.41*v,.70*v-.30*u,-v+.21*u);
        wall=Math.max(roof,-b+.18*v,flank,.77*Math.abs(u+.28*v)+.28*Math.abs(b));
      }else if(scene===2){
        const slip=u-.43*b+.22*v*v;
        const roof=Math.hypot(slip*.93,v*.86,(b-.22)*1.31);
        const keel=Math.max(Math.abs(slip+.38+.33*v)*1.83+.20*Math.abs(b),Math.abs(v)*1.14,-b*.81,b+.32);
        wall=Math.min(roof,keel);
      }else{
        const arch=Math.hypot(u+.19*v,v*.91,Math.max(0,b+.22*u));
        const terrace=Math.max(0,1-Math.abs(b+.37+.12*v)*3.0)*(.42+.16*v);
        wall=Math.max(arch,-b+.22*u-.15*v,u+terrace);
      }
      return Math.min(w,h,l)*(1-wall);
    }};
  }

  // Adjacent voids intersect the surveyed passages partway up a wall or below
  // a roof. They end on different joint planes, leaving rock bridges between cuts.
  const sideCuts={
    1:[['arch',-3.8,.30,1.9,3.0,.89,5.1,.80],['window',2.5,-.58,1,3.3,.90,4.3,-.54],
       ['nave',-4,.46,-2.0,3.3,1.1,6.3,.66],['dome',2.6,-1.15,.8,2.2,.87,3.8,.36],
       ['step',1.2,.31,1.6,1.9,.61,3.4,-.91],['shelf',-1.8,-.32,.75,2.8,.65,3.8,.48]],
    2:[['under',1.25,.88,1.0,.73,3.25,4.8,-.36],['hinge',2.4,2.15,.72,1.1,3.05,5.2,.52],
       ['mirrorRoom',-2.3,.94,1.1,.95,4.3,4.0,-.33],['moulin',-1.8,-2.4,.7,1.55,3.2,3.5,.17],
       ['loft',1.9,1.3,1.1,1.05,3.6,4.8,-.71],['lower',-1.1,-1.6,1.1,1.05,2.9,4.2,.48]],
    3:[['lip',1.7,.58,.6,2.3,1.20,3.4,.56],['trough',1.8,-.19,2.2,2.6,1.25,5.4,.85],
       ['blister',2.4,1.20,-.6,2.8,2.20,3.1,-.4],['drum',-3.3,1.30,1.8,3.6,1.7,4.3,.66],
       ['sump',2.6,.6,-1.2,2.9,1.28,3.9,-.94],['underpass',2.5,-.85,1.1,2.3,1.5,4.2,.5]]
  };

  // Each footprint starts inside the open room and is traced to a solid bed or
  // roof. The buried root continues below the exposed lip even on a sloping bed.
  function attachedFaces(scene,byId,bedrock){
    const placements={
      // Station, horizontal offset, width, length, exposed height, strike, bank.
      // Negative height hangs from the ceiling.
      1:[['arch',2.8,-1.5,1.55,2.7,1.55,.55,-.27],['arch',1.35,-3.1,1.16,1.48,.82,.74,.21],
         ['fan',1.35,.62,1.18,1.8,-.73,.42,.15],['nave',3.1,-1.6,2.0,3.4,-1.65,-.44,.22],
         ['nave',2.8,-2.0,1.42,2.7,1.65,-.2,-.35],['window',1.9,-.62,1.37,2.3,1.15,.47,.34],
         ['mid',-.93,1.37,1.03,1.7,.94,.65,-.29],['dome',-1.72,-1.5,1.15,2.3,1.63,.78,.21]],
      2:[['under',1.14,-.25,.49,2.7,-2.03,-.51,.15],['fin',-.95,.56,.52,2.2,1.85,-.36,-.11],
         ['hinge',2.2,-1.3,.8,3.4,-3.66,.5,.15],['loft',-2.1,-.65,.65,2.8,2.35,-.3,.19],
         ['moulin',1.68,-.4,.66,2.4,-3.8,.3,.22],['mirrorRoom',1.84,-1.2,.86,3.8,3.3,.73,.28]],
      3:[['lip',-1.55,-.45,1.11,1.48,.92,-.42,.39],['upper',.95,3.12,1.65,2.35,1.57,-.42,.50],
         ['upper',2.66,3.70,1.22,1.56,1.12,-.7,-.41],['trough',.63,1.96,1.22,2.7,.99,.21,.49],
         ['drum',3.74,.38,1.8,2.6,1.65,.54,.45],['drum',3.73,2.21,1.3,1.5,.95,.77,-.33],
         ['sump',2.86,-.75,1.38,2.35,1.56,-.42,-.57],['underpass',-1.8,1.3,1.10,1.95,1.28,-.39,.49]]
    };
    const faces=[];
    for(const [id,dx,dz,w,l,height,yaw,bank] of placements[scene]){
      const n=byId[id],cx=n.x+dx,cz=n.z+dz,sign=Math.sign(height);
      if(bedrock(cx,n.y,cz)<=0)continue;
      let root=n.y;
      while(Math.abs(root-n.y)<14 && bedrock(cx,root,cz)>0)root-=sign*.09;
      if(bedrock(cx,root,cz)>0)continue;
      const c=Math.cos(yaw),s=Math.sin(yaw),rise=Math.abs(height),reach=w+l+1;
      const bounds=[[cx-reach,cx+reach],[root-rise-4,root+rise+4],[cz-reach,cz+reach]];
      faces.push({bounds,at(x,y,z){
        const level=(y-root)*sign,u=(c*(x-cx)-s*(z-cz))/w,v=(s*(x-cx)+c*(z-cz))/l;
        const bevel=.24*u+.10*v;
        const taper=scene===2?.58:.16;
        const flank=Math.max(Math.abs(u-.18*level/rise)+taper*level/rise,
          Math.abs(v+.12*u),.81*Math.abs(u)+.65*Math.abs(v+.16*u));
        return Math.max((flank-1)*Math.min(w,l),level-rise+bank*u*w+bevel*v,-3-level);
      }});
    }
    return CaveGeology.index(faces,1);
  }

  function create(site){
    const {scene}=site,height=terrain(scene);
    const nodes=site.stations.map(([id,x,y,z,r,h])=>({id,x,y,z,r,h,stretch:h/r}));
    const byId=Object.fromEntries(nodes.map(n=>[n.id,n])),edges=[],shells=[];
    for(const route of site.routes){
      const ids=route.split(' ');
      for(let i=1;i<ids.length;i++){
        edges.push([ids[i-1],ids[i]]);
        shells.push(makePassage(byId[ids[i-1]],byId[ids[i]],edges.length+scene*7,scene));
      }
    }
    for(const [id,w,h,l,yaw] of site.rooms)shells.push(makeRoom(byId[id],w,h,l,yaw,scene));
    for(const [id,dx,dy,dz,w,h,l,yaw] of sideCuts[scene]){
      const n=byId[id];
      shells.push(makeRoom({x:n.x+dx,y:n.y+dy,z:n.z+dz},w,h,l,yaw,scene));
    }
    const near=CaveGeology.index(shells,1.6);
    function bedrock(x,y,z){
      const top=y< -13?-3:(y-height(x,z))*.66;
      const local=near(x,y,z);
      if(!local.length)return top;
      let wall=-4;
      for(const shell of local)wall=Math.max(wall,shell.at(x,y,z));
      if(Math.abs(wall)<1.6){
        const fold=noise(.43*x,.32*y,.39*z)-.5,chip=noise(1.11*x,.85*y,1.06*z)-.5;
        const fade=Math.min(1,2*(1.6-Math.abs(wall)));
        let relief;
        if(scene===1){
          const bed=y+.17*x-.12*z+.36*fold;
          const bedset=bed*.55+.34*Math.sin(bed*.86)+.17*Math.sin(bed*1.77);
          const recess=1-smooth(.055,.24,Math.abs(bedset-Math.round(bedset)));
          const joint=x*.31+z*.19+.08*y+fold*.13;
          const split=1-smooth(.018,.13,Math.abs(joint-Math.round(joint)));
          relief=.53*fold+.17*chip+.56*recess+.31*split-.15;
        }else if(scene===2){
          const scallop=Math.cos(x*1.31+z*.59+fold)*Math.sin(y*1.69+z*.32+fold);
          relief=.40*fold+.045*chip+.14*scallop;
        }else{
          const roll=Math.sin(y*4.8+.47*x+.34*z+1.7*fold);
          relief=.44*fold+.23*chip+.13*roll;
        }
        wall+=fade*relief;
      }
      if(scene===3 && z>32&&z<42&&x>-5&&x<8&&y>-40&&y<-32){
        // The spill ran over a ledge and cooled in overlapping lobes, fused to bedrock.
        const u=.69*(x-.70)+.72*(z-38.16),v=y+36.0,front=-.72*(x-4)+.69*(z-35);
        const stem=u+.21*v+.19*Math.sin(v*1.32);
        const toe=-2.0+.24*Math.cos(4.9*stem)+.15*stem;
        const edge=1-smooth(1.26,2.25,Math.abs(stem)+.14*v);
        const sheet=edge*smooth(toe-.34,toe+.31,v)*(1-smooth(1.65,2.52,v))*smooth(.85,2.48,front);
        const lobe=.5+.5*Math.cos(stem*6.4+.46*Math.sin(v*1.43));
        wall-=sheet*(.30+.38*lobe+.38*Math.exp(-((v-.83)**2)*3.1)+.27*Math.exp(-((v-toe-.25)**2)*4));
      }
      if(scene===3&&x<-29&&x>-35&&z>38&&z<46&&y< -16){
        // Hexagonal columns rise directly from the floor of the upper drum.
        for(let i=0;i<8;i++){
          const dx=x-(-32.6+.87*(i%3)),dz=z-(40.3+1.03*Math.floor(i/3)+.34*(i%2));
          const hex=Math.max(Math.abs(dx),Math.abs(.5*dx+.866*dz),Math.abs(.5*dx-.866*dz))-.60;
          wall=Math.min(wall,Math.max(hex,y+18.46-.72*Math.sin(i*2.01)));
        }
      }
      return Math.max(top,wall);
    }
    const nearbyFaces=attachedFaces(scene,byId,bedrock);
    function clearance(x,y,z){
      let gap=bedrock(x,y,z);
      if(gap<-.65)return gap;
      for(const face of nearbyFaces(x,y,z))gap=Math.min(gap,face.at(x,y,z));
      return gap;
    }
    const rockClearance=()=>Infinity;
    function hardware(x,y,z){
      const post=Math.max(Math.hypot(x,z+1.65)-.15,y-1.28,.28-y);
      const deck=Math.max(Math.abs(x)-1.22,z+1.38,-7.0-z,y-.39,-.27-y);
      return Math.min(post,deck);
    }
    const nearest=p=>nodes.reduce((a,b)=>distance(p,b)<distance(p,a)?b:a);
    const hidden=new Set(nodes.filter(n=>Math.min(n.r,n.h)<1.7).map(n=>n.id));
    const inPocket=p=>!!site.pocket && Math.hypot(p.x-site.pocket.x,p.z-site.pocket.z)<site.pocket.r && p.y>site.pocket.y-4.5;
    const subjects=site.subjects.map(subject=>{
      const origin=byId[subject.station],dir=subject.direction,len=Math.hypot(...dir);
      const [ox,oy,oz]=subject.offset||[0,0,0];
      const point=t=>({x:origin.x+ox+t*dir[0]/len,y:origin.y+oy+t*dir[1]/len,z:origin.z+oz+t*dir[2]/len});
      let d=0;
      while(d<12){const p=point(d);if(clearance(p.x,p.y,p.z)<=0)break;d+=.035;}
      const surface=point(d),aim=point(d-.10);
      if(subject.lift)aim.y+=subject.lift;
      return {...subject,surface,aim};
    });
    const recorder=scene===1?subjects[0].surface:null;
    function hookClearance(x,y,z){
      let gap=clearance(x,y,z);
      if(y>-.6&&z<-.9&&z>-7.6)gap=Math.min(gap,hardware(x,y,z));
      if(recorder&&Math.abs(z-recorder.z)<1){
        const body=Math.max(Math.hypot(x-recorder.x,z-recorder.z)-.25,recorder.y+.51-y,y-recorder.y-1.36);
        gap=Math.min(gap,body);
      }
      return gap;
    }
    const movement=CaveGeology.movement(hookClearance,rockClearance);
    return {site,scene,nodes,byId,edges,height,clearance,hookClearance,rockClearance,nearest,hidden,distance,subjects,
      geology:{shells},sediment:site.deposits.map(id=>byId[id]),pocket:site.pocket,inPocket,
      dryPocket:p=>inPocket(p)&&p.y>=site.pocket.y, ...movement};
  }
  window.ExpeditionWorld={create};
})();
