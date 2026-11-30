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
    if(world.scene===1)box(0,-.27,-4.19,1.22,.66,2.81,51);
    tube([[0,.28,-1.65],[0,1.28,-1.65]],[.15,.15],12,54);
    tube([[0,.98,-1.65],[0,1.14,-1.65]],[.156,.156],12,55);
    ball([0,1.27,-1.65],[.15,.045,.15],54);
    const eye=[];
    for(let i=0;i<=16;i++){const a=i*tau/16;eye.push([.10*Math.sin(a),.92+.10*Math.cos(a),-1.49]);}
    tube(eye,eye.map(()=>.021),7,48);
    if(world.scene===1){
      for(const x of [-.76,-.35]){
        tube([[x,.47,-1.58],[x,.47,-1.21],[x,-1.85,-1.10]],[.042,.042,.042],8,48);
      }
      for(const y of [-.23,-.64,-1.05,-1.46])tube([[-.77,y,-1.15],[-.34,y,-1.15]],[.039,.039],8,48);
      for(const side of [-1,1]){
        tube([[side*1.16,.38,-1.48],[side*1.33,.54,-2.8],[side*1.34,.52,-5.8],[side*.87,.70,-7.75]],
          [.17,.19,.19,.12],12,50);
        quad([side*1.16,-.16,-1.48],[side*1.24,-.20,-5.85],[side*.87,.64,-7.75],[side*1.16,.44,-1.48],51);
      }
      box(0,.39,-6.16,.89,.43,.37,52);
      // Rope tub, gunwale fenders and a working pot beside the skipper's seat.
      for(let i=0;i<5;i++){
        const ring=[];
        for(let j=0;j<=24;j++){
          const a=tau*j/24;
          ring.push([-.64+(.36-.032*i)*Math.cos(a),.425+.023*i,-2.7+(.46-.035*i)*Math.sin(a)]);
        }
        tube(ring,ring.map(()=>.028),6,52);
      }
      tube([[-.34,.44,-2.63],[-.50,.42,-2.27],[-.46,.42,-1.75],[-.70,.47,-1.6]],[.028,.028,.028,.028],6,52);
      for(const z of [-2.34,-4.52,-5.89]){
        tube([[-1.15,.48,z],[-1.36,.36,z],[-1.43,.18,z]],[.026,.026,.026],6,52);
        ball([-1.42,.013,z],[.12,.32,.13],58);
      }
      box(-.78,.39,-3.78,.33,.42,.42,51);
      for(const x of [-1.03,-.79,-.53])tube([[x,.44,-4.21],[x,.84,-4.21],[x,.84,-3.35],[x,.44,-3.35]],[.022,.022,.022,.022],6,48);
      // Moored sea mark off the port bow: a ballast chain and a striped float.
      const bx=-3.65,bz=5.95,bed=world.height(bx,bz);
      tube([[bx,.02,bz],[bx-.09,-1.2,bz+.17],[bx-.48,bed-.15,bz+.34]],[.034,.032,.047],6,50);
      ball([bx,.045,bz],[.34,.46,.34],55);
      tube([[bx,.32,bz],[bx,.79,bz],[bx,.96,bz]],[.075,.06,.04],8,58);
      // Clumps of salt grass follow the landward edge and break the bluff silhouette.
      const shoreRand=seeded(2741);
      for(let patch=0;patch<72;patch++){
        const x=-19+shoreRand()*47,z=13+shoreRand()*11,h=world.height(x,z);
        if(h<1.35||Math.abs(h-world.height(x+.45,z))>.42||Math.abs(h-world.height(x,z+.45))>.42)continue;
        for(let j=0;j<14;j++){
          const X=x+(shoreRand()-.5)*.92,Z=z+(shoreRand()-.5)*.56,Y=world.height(X,Z)-.035;
          const a=shoreRand()*tau,w=.025+shoreRand()*.028,len=.20+shoreRand()*.45;
          const tip=[X+.19+.11*Math.cos(a),Y+len,Z+.09*Math.sin(a)];
          triangle(out,[X-w*Math.cos(a),Y,Z+w*Math.sin(a)],[X+w*Math.cos(a),Y,Z-w*Math.sin(a)],tip,45.42);
        }
      }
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
      // A low hooped shelter with stitched panels, a zipped door, and guy lines.
      const tx=7.9,tz=4.5,ty=world.height(tx,tz)-.20;
      const hoop=(i,j)=>{
        const a=Math.PI*j/8,end=Math.abs(i-2)/2;
        return [tx+(1.7-.35*end)*Math.cos(a),ty+(1.84-.33*end)*Math.sin(a),tz+(i-2)*.84];
      };
      for(let i=0;i<=4;i++){
        const arch=Array.from({length:9},(_,j)=>hoop(i,j));
        tube(arch,arch.map(()=>.045),6,50);
        if(i<4)for(let j=0;j<8;j++)quad(arch[j],arch[j+1],hoop(i+1,j+1),hoop(i+1,j),j===0||j===7?50:55);
        if(i===0||i===4){
          for(let j=0;j<8;j++)triangle(out,[tx,ty,tz+(i-2)*.84],arch[j],arch[j+1],55);
          for(const side of [-1,1]){
            const x=tx+side*2.05,z=tz+(i-2)*1.13;
            const y=world.height(x,z);
            tube([hoop(i,side>0?2:6),[x,y+.05,z]],[.021,.014],5,54);
          }
        }
      }
      triangle(out,[tx-.81,ty,tz-1.70],[tx+.64,ty,tz-1.70],[tx+.21,ty+1.33,tz-1.70],50);
      // A field sled and sample cases on the level ice beside the shelter.
      const sledX=5.25,sledZ=6.6,sy=world.height(sledX,sledZ);
      for(const x of [sledX-.42,sledX+.42])tube([[x,sy-.13,sledZ-.96],[x,sy+.02,sledZ+.78],[x,sy+.25,sledZ+1.04]],[.075,.065,.045],6,50);
      box(sledX,sy+.01,sledZ,.55,.15,.86,52);
      box(sledX,sy+.16,sledZ-.13,.37,.37,.48,54);
      for(const z of [sledZ-.40,sledZ+.12])tube([[sledX-.38,sy+.18,z],[sledX-.38,sy+.55,z],[sledX+.38,sy+.55,z],[sledX+.38,sy+.18,z]],[.032,.032,.032,.032],6,55);
      for(let j=0;j<20;j++){
        const x=-8.2+rand()*6.5,z=14+rand()*6.7,h=world.height(x,z),w=.48+rand()*.87;
        const top=h+1+rand()*2.0;
        // Ice slabs tilt as a group, leaving blue joints between white upper faces.
        const foot=[[x-w,h-.65,z-w],[x+w,h-.65,z-w*.91],[x+w,h-.65,z+w],[x-w,h-.65,z+w*.73]];
        const face=foot.map(([X,Y,Z])=>[X+.48,top+.21*(Z-z)+.12*(X-x),Z+.18]);
        for(let k=0;k<4;k++)quad(foot[k],foot[(k+1)%4],face[(k+1)%4],face[k],56);
        quad(...face,58);
      }
    }else{
      // The shore shelf continues back under rough, overlapping flow plates.
      for(const [x,z,yaw] of [[1.7,-3.2,.32],[2.8,-4.45,-.24],[3.9,-3.4,.47],[4.5,-5.35,.30]]){
        const c=Math.cos(yaw),s=Math.sin(yaw),base=[],top=[];
        for(const [u,v] of [[-.79,-.43],[.32,-.66],[.9,-.2],[.71,.40],[-.47,.59],[-.95,.12]]){
          const X=x+c*u-s*v,Z=z+s*u+c*v,h=world.height(X,Z);
          base.push([X,h-.22,Z]);top.push([X,h+.095+.037*u,Z]);
        }
        for(let i=0;i<6;i++){const j=(i+1)%6;quad(base[i],base[j],top[j],top[i],57);}
        for(let i=1;i<5;i++)triangle(out,top[0],top[i],top[i+1],53);
      }
      // Staff gauge bolted to the rock nose; its enamel ticks continue below water.
      const gx=.94,gz=-1.41,base=world.height(gx,gz);
      box(gx,base-.18,gz,.075,1.63,.065,58);
      for(let j=0;j<10;j++)box(gx+.002,base+j*.15,gz-.069,.071,j%2?.034:.071,.012,50);
      // A battered field tripod on the opposite terrace silhouettes against the rim.
      const tx=-8.1,tz=11.5,top=world.height(tx,tz)+2.12;
      for(let j=0;j<3;j++){
        const a=.26+tau*j/3,x=tx+.76*Math.cos(a),z=tz+.76*Math.sin(a);
        tube([[x,world.height(x,z)-.16,z],[tx,top,tz]],[.046,.064],7,52);
      }
      box(tx,top-.03,tz,.18,.15,.19,54);
      tube([[tx-.28,top+.22,tz],[tx+.32,top+.22,tz]],[.12,.105],10,55);
      // Low fractured column ends emerge from the sloping shore in unequal clusters.
      for(const [cx,cz,count] of [[-6.9,9.7,14],[-10.7,5.3,10],[4.1,-5.8,7]]){
        for(let i=0;i<count;i++){
          const x=cx+(i%4)*.58,z=cz+Math.floor(i/4)*.57+(i%2)*.16;
          const w=.36+.05*Math.sin(i*2.7),verts=[],top=[];
          const h=world.height(x,z)+.42+.56*Math.abs(Math.sin(i*.71+cx));
          for(let k=0;k<6;k++){
            const a=k*tau/6,X=x+w*Math.cos(a),Z=z+w*Math.sin(a);
            verts.push([X,world.height(X,Z)-.55,Z]);top.push([X+.06,h+.18*(X-x)-.12*(Z-z),Z]);
          }
          for(let k=0;k<6;k++){const j=(k+1)%6;quad(verts[k],verts[j],top[j],top[k],57);}
          for(let k=1;k<5;k++)triangle(out,top[0],top[k],top[k+1],53);
        }
      }
      // Localised patches where molten lining dripped from a low ceiling.
      for(const id of ['blister','low','turn']){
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
