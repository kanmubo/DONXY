'use strict';
window.ExpeditionScenery = {
  build(world,field,tools){
    const {triangle,ringTube,ellipsoid,wallPoint,footing,seeded,axes}=tools;
    const out=[],rand=seeded(10873+world.scene*1881),tau=Math.PI*2;
    const quad=(a,b,c,d,m)=>{triangle(out,a,b,c,m);triangle(out,a,c,d,m);};
    const tube=(points,widths,sides,m)=>ringTube(out,points,widths,sides,m);
    const ball=(p,r,m,res=10)=>ellipsoid(out,p,axes,r,m,res);
    const box=(x,y,z,w,h,l,m)=>{
      const bottom=[[x-w,y,z-l],[x+w,y,z-l],[x+w,y,z+l],[x-w,y,z+l]];
      const top=bottom.map(([X,Y,Z])=>[X,Y+h,Z]);
      for(let i=0;i<4;i++){const j=(i+1)%4;quad(bottom[i],bottom[j],top[j],top[i],m);}
      quad(...top,m);quad(...bottom.reverse(),m);
    };
    // Every entry has a real water-facing eye on a post at the lip of the landing.
    box(0,-.27,-4.19,1.22,.66,2.81,world.scene===1?51:world.scene===2?52:53);
    tube([[0,.28,-1.65],[0,1.28,-1.65]],[.15,.15],12,54);
    tube([[0,.98,-1.65],[0,1.14,-1.65]],[.156,.156],12,55);
    ball([0,1.27,-1.65],[.15,.045,.15],54);
    const eye=[];
    for(let i=0;i<=16;i++){const a=i*tau/16;eye.push([.10*Math.sin(a),.92+.10*Math.cos(a),-1.49]);}
    tube(eye,eye.map(()=>.021),7,48);
    for(const x of [-.76,-.35]){
      tube([[x,.47,-1.58],[x,.47,-1.21],[x,-1.85,-1.10]],[.042,.042,.042],8,48);
    }
    for(const y of [-.23,-.64,-1.05,-1.46])tube([[-.77,y,-1.15],[-.34,y,-1.15]],[.039,.039],8,48);

    if(world.scene===1){
      for(const side of [-1,1]){
        tube([[side*1.16,.38,-1.48],[side*1.33,.54,-2.8],[side*1.34,.52,-5.8],[side*.87,.70,-7.75]],
          [.17,.19,.19,.12],12,50);
        quad([side*1.16,-.16,-1.48],[side*1.24,-.20,-5.85],[side*.87,.64,-7.75],[side*1.16,.44,-1.48],51);
      }
      box(0,.39,-6.16,.89,.43,.37,52);
      // Long stipes and separate crinkled blades, all rooted on sunlit rock.
      for(let patch=0;patch<64;patch++){
        const x=(rand()-.50)*31,z=-7+rand()*19;
        const h=world.height(x,z);
        if(h>-.95||Math.hypot(x,z+3.8)<2.6||Math.abs(x+1)<1.1&&z>3)continue;
        const root=footing([x,h+1.45,z],field,2.9,.18);
        if(!root)continue;
        for(let stem=0;stem<2;stem++){
          const tall=Math.min(-root[1]-.26,1.1+rand()*5.5),a=rand()*tau;
          if(tall<.65)continue;
          const axis=t=>[x+.09*stem+(.55*t*t+.14*Math.sin(8*t+a)*t)*Math.cos(a),root[1]-.07+t*tall,z+.41*t*t+.27*t*Math.sin(a)];
          const joints=Array.from({length:7},(_,i)=>axis(i/6));
          tube(joints,joints.map((_,i)=>.043-.003*i),5,46);
          for(let j=0;j<10;j++){
            const t=.13+.091*j+rand()*.032,p=axis(t),angle=a+2.37*j,cs=Math.cos(angle),sn=Math.sin(angle);
            const reach=(.52+rand()*.92)*Math.min(1,tall/2.2),lift=.18+rand()*.40;
            if(j>5)ball([p[0]+.055*cs,p[1]+.015,p[2]+.055*sn],[.031,.068,.031],46,7);
            let prev;
            for(let k=0;k<=7;k++){
              const f=k/7,width=(.09+.045*Math.sin(5*f+a))*Math.pow(Math.sin(Math.PI*f),.7);
              const length=reach*f, ruffle=.033*Math.sin(13*f+j)*f;
              const curl=.13*f*Math.sin(5.7*f+j);
              const cx=p[0]+cs*length+.29*f*f-sn*curl,cy=p[1]+lift*f+.13*Math.sin(f*3.1)-.26*f*f,cz=p[2]+sn*length+.21*f*f+cs*curl;
              const row=[[cx-sn*width,cy+ruffle,cz+cs*width],[cx,cy+.033*Math.sin(f*3.14),cz],
                [cx+sn*width,cy-ruffle,cz-cs*width]];
              if(prev)for(let side=0;side<2;side++){
                const m=45+.80*(k-1)/7,next=45+.80*f;
                triangle(out,prev[side],prev[side+1],row[side+1],[m,m,next]);
                triangle(out,prev[side],row[side+1],row[side],[m,next,next]);
              }
              prev=row;
            }
          }
        }
      }
      // Filter-feeding fans, fastened to cave faces beyond the last of the kelp.
      for(const id of ['arch','fan','window','nave','mid','shelf','cradle']){
        const n=world.byId[id];
        for(let i=0;i<5;i++){
          const a=rand()*tau,dx=Math.cos(a),dz=Math.sin(a);
          const p=wallPoint([n.x,n.y+(rand()-.5)*.8,n.z],[dx,0,dz],field,11);if(!p)continue;
          const size=.35+rand()*.56,base=[p[0]+.06*dx,p[1],p[2]+.06*dz];
          for(let b=-3;b<=3;b++){
            const f=b/3, tip=[base[0]-dx*size*.41-dz*f*size*.77,base[1]+size*(1.02-.40*Math.abs(f)),base[2]-dz*size*.41+dx*f*size*.77];
            const mid=base.map((v,i)=>v+(tip[i]-v)*.52);
            tube([base,mid,tip],[.037,.023,.008],5,47);
            for(const sign of [-1,1])tube([mid,[tip[0]-dz*.09*sign,tip[1]-.05,tip[2]+dx*.09*sign]],[.015,.005],4,47);
          }
        }
      }
      const r=world.subjects[0].surface,base=[r.x,r.y,r.z];
      for(let j=0;j<3;j++){
        const x=r.x+.67*Math.cos(j*tau/3),z=r.z+.67*Math.sin(j*tau/3);
        const foot=wallPoint([x,r.y+1.1,z],[0,-1,0],field,3);
        if(foot)tube([[foot[0],foot[1]-.12,foot[2]],[r.x,r.y+.92,r.z]],[.065,.054],7,48);
      }
      const body=(y)=>[base[0],base[1]+y,base[2]];
      tube([body(.51),body(.63),body(1.24),body(1.32)],[.18,.25,.25,.17],14,49);
      for(const y of [.64,.73,1.14])tube([body(y),body(y+.055)],[.254,.254],14,50);
      ball(body(1.37),[.14,.13,.14],50);tube([body(1.43),body(1.78)],[.034,.028],7,48);
    }else if(world.scene===2){
      // A wind pole and a survey tent mark the return opening from the surface.
      for(const [x,z] of [[-5.3,1.8],[4.2,-2.4],[-4.1,9.2]]){
        const h=world.height(x,z);if(h<-.4)continue;
        tube([[x,h-.16,z],[x,h+2.25,z]],[.042,.030],7,48);
        triangle(out,[x,h+2.22,z],[x+.85,h+1.97,z+.20],[x,h+1.73,z],55);
      }
      const tx=7.7,tz=4.5,ty=world.height(tx,tz)-.17;
      for(const dx of [-1,1])quad([tx+dx*1.7,ty,tz-1.6],[tx+dx*1.7,ty,tz+1.6],[tx,ty+1.9,tz+1.4],[tx,ty+1.9,tz-1.4],55);
      for(const dz of [-1,1])triangle(out,[tx-1.7,ty,tz+dz*1.6],[tx+1.7,ty,tz+dz*1.6],[tx,ty+1.9,tz+dz*1.4],51);
      for(let j=0;j<20;j++){
        const x=-8.2+rand()*6.5,z=14+rand()*6.7,h=world.height(x,z),w=.48+rand()*.87;
        const top=h+1+rand()*2.0;
        // Ice slabs tilt as a group, leaving blue joints between white upper faces.
        const foot=[[x-w,h-.65,z-w],[x+w,h-.65,z-w*.91],[x+w,h-.65,z+w],[x-w,h-.65,z+w*.73]];
        const face=foot.map(([X,Y,Z])=>[X+.48,top+.21*(Z-z)+.12*(X-x),Z+.18]);
        for(let k=0;k<4;k++)quad(foot[k],foot[(k+1)%4],face[(k+1)%4],face[k],56);
        quad(...face,58);
      }
      // Short scalloped ice ribs grow out of the underside, grouped at bends.
      for(const id of ['under','hinge','loft','chandelier','mirrorRoom','moulin','lower','deepFace']){
        const n=world.byId[id];
        for(let j=0;j<15;j++){
          const x=n.x+(rand()-.5)*4.5,z=n.z+(rand()-.5)*3.9;
          const hit=wallPoint([x,n.y,z],[0,1,0],field,9);if(!hit)continue;
          const h=.22+rand()*.73,w=.11+rand()*.24;
          tube([[x,hit[1]+.19,z],[x+.10,hit[1]-.24*h,z+.02],[x+.15,hit[1]-h,z-.05]],[w,w*.82,.017],6,56);
        }
      }
    }else{
      for(const x of [-1.12,1.12]){
        tube([[x,.37,-6.5],[x,1.27,-6.5],[x,1.27,-2.8],[x,.37,-2.8]],[.044,.044,.044,.044],8,48);
      }
      // Accreted lava drips and a knotted skin on the frozen fall.
      for(const id of ['upper','trough','drum','blister','low','sump','turn']){
        const n=world.byId[id];
        for(let j=0;j<12;j++){
          const x=n.x+(rand()-.5)*4.6,z=n.z+(rand()-.5)*4.3;
          const p=wallPoint([x,n.y,z],[0,1,0],field,9);if(!p)continue;
          const h=.25+rand()*.64,w=.11+rand()*.17;
          tube([[x,p[1]+.14,z],[x,p[1]-.29*h,z],[x+.05,p[1]-.85*h,z],[x+.075,p[1]-h,z+.01]],
            [w,w*.84,w*.29,.019],7,57);
        }
      }
      // The exposed hexagonal columns continue around the far side of the landing.
      for(let j=0;j<22;j++){
        const x=7.5+(rand()-.5)*4.2,z=10.4+(rand()-.5)*3.4,w=.37+rand()*.32;
        const h=world.height(x,z),top=h+.81+rand()*1.8,base=h-2.8;
        const edge=(k,y,r)=>[x+r*Math.cos(k*tau/6),y,z+r*Math.sin(k*tau/6)];
        for(let k=0;k<6;k++){
          quad(edge(k,base,w),edge(k+1,base,w),edge(k+1,top,w*.85),edge(k,top,w*.85),57);
          triangle(out,[x,top,z],edge(k,top,w*.85),edge(k+1,top,w*.85),57);
        }
      }
    }
    return out;
  }
};
