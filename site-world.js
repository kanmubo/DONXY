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
    const bend=Math.sin(seed*3.2)*Math.min(.8,L*.06,a.r*.39,b.r*.39);
    const pad=Math.max(a.r,a.h,b.r,b.h)+1.65;
    const A=xyz(a),B=xyz(b);
    return {bounds:A.map((n,i)=>[Math.min(n,B[i])-pad,Math.max(n,B[i])+pad]),at(x,y,z){
      x-=a.x;y-=a.y;z-=a.z;
      const along=x*fx+y*fy+z*fz,t=clamp(along/L,0,1),end=along-t*L;
      const bow=4*t*(1-t),w=a.r+(b.r-a.r)*t,h=a.h+(b.h-a.h)*t;
      const side=x*sx+z*sz-bend*bow,up=x*ux+y*uy+z*uz;
      const u=side/w;
      let v=up/h,section;
      if(scene===1){
        v-=.16*u+.13*bow;
        // An asymmetric wave notch with a dipping bedding-plane roof.
        section=Math.max(Math.abs(u+.10*v)*.96,Math.abs(v),.77*Math.abs(u)+.59*Math.abs(v+.18*u));
      }else if(scene===2){
        // Lens-shaped crevasses lean to one side and close into a keel at the floor.
        const lean=u-.20*v-.10*v*v;
        section=Math.max(.96*Math.abs(lean)+.34*Math.abs(v),.97*Math.abs(v)+.21*Math.abs(lean));
      }else{
        // Convex roof and broad floor benches beside the incised central drain.
        const roof=Math.sqrt(u*u+Math.max(0,v)**2);
        const floor=-v-.19*Math.max(0,1-Math.abs(u+.18)*2.7);
        section=Math.max(roof,floor,Math.abs(u)+.19*Math.max(0,-v-.38));
      }
      const scale=Math.min(w,h);
      return scale*(1-Math.sqrt(section*section+(end/scale)**2));
    }};
  }

  function makeRoom(node,w,h,l,yaw,scene){
    const c=Math.cos(yaw),s=Math.sin(yaw),extent=Math.max(w,l)*1.24;
    return {bounds:[[node.x-extent,node.x+extent],[node.y-h*1.38,node.y+h*1.38],[node.z-extent,node.z+extent]],at(x,y,z){
      x-=node.x;y-=node.y;z-=node.z;
      const u=(c*x-s*z)/w,v=(s*x+c*z)/l,b=(y-.09*x+.085*z)/h;
      let wall;
      if(scene===1)wall=Math.max(Math.abs(b+.18*u),Math.abs(u+.11*v)*.93,Math.sqrt(u*u*.81+v*v+.36*b*b));
      else if(scene===2)wall=Math.sqrt((u-.20*b*b)**2+v*v+(.82*b)**2)+.12*Math.abs(u*b);
      else wall=Math.max(Math.hypot(u,v,Math.max(0,b)),.91*(-b+.16*u)+.16*Math.abs(v));
      return Math.min(w,h,l)*(1-wall);
    }};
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
    const near=CaveGeology.index(shells,1.6);
    function clearance(x,y,z){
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
          const bed=(y+.17*x-.12*z)*1.17+fold*.82;
          relief=.48*fold+.22*chip+.18*(1-2*Math.abs(bed-Math.round(bed))*2);
        }else if(scene===2){
          const scallop=Math.cos(x*1.31+z*.59+fold)*Math.sin(y*1.69+z*.32+fold);
          relief=.22*fold+.045*chip+.082*scallop;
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
