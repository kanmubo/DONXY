'use strict';
// The compatibility view ray-marches the same passages and fallen rocks used for swimming.
window.SoftwareCave = {
  create(canvas,world) {
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('浏览器未提供画布');
    const scene=world.scene||0,scenery=scene?CaveView.siteChunks(world):CaveView.courtyardChunks();
    const flakes=scene?CaveView.looseFlakes(world):[];
    const palette=[
      [102,104,40],[73,69,31],[158,64,41],[140,153,153],[243,185,37],[29,35,38],[75,101,102],
      [141,124,85],[84,71,60],[77,85,79],[229,90,32],[96,166,186],[73,55,46],[216,234,237]
    ];
    const villageColors={33:[91,77,62],34:[173,158,127],35:[68,75,72],36:[43,37,31],37:[60,75,77],
      38:[91,65,55],39:[79,82,58],40:[168,129,100],44:[139,104,62],
      60:[50,78,66],61:[102,94,76],62:[86,66,45],63:[144,118,94]};
    // Keep a small copy of the same rock scan for browsers using the software renderer.
    let rockPixels=null;
    const photo=new Image();
    photo.onload=()=>{
      const tile=document.createElement('canvas');tile.width=tile.height=256;
      const paint=tile.getContext('2d',{willReadFrequently:true});
      if(!paint)return;
      paint.drawImage(photo,0,0,256,256);
      rockPixels=paint.getImageData(0,0,256,256).data;lastTime=-1;
    };
    if(window.SurveyRockMaterial?.color)photo.src=window.SurveyRockMaterial.color;
    const flakeColor=scene===2?[83,161,187]:scene===3?[105,84,77]:[131,126,99];
    // The software view samples the same outcrop centres and fabric directions
    // as the rock shader. Multipliers retain the beam falloff and unlit shadows.
    function outcrop(x,y,z,rx,ry,rz){
      const d=x*x/(rx*rx)+y*y/(ry*ry)+z*z/(rz*rz);
      const t=Math.min(1,Math.max(0,(d-.32)/.68));return 1-t*t*(3-2*t);
    }
    function clastRadius(u,v){
      const warp=.36*Math.sin(v*1.32+Math.sin(u*.52));
      v+=.30*Math.sin(u*1.59+v*.43);u+=warp+.5*(Math.floor(v)&1);
      const i=Math.floor(u),j=Math.floor(v);
      const hash=Math.sin(i*63.43+j*17.17)*4958.31,seed=hash-Math.floor(hash);
      const dv=v-j-.5-.17*Math.sin(9.8*seed+i);
      const du=u-i-.5-.17*Math.sin(4.7*seed+j)+dv*(.69-seed);
      return Math.hypot(.92*du,(1.13+.34*seed)*dv)/(.07+.23*seed);
    }
    function tintStrata(pixels,k,x,y,z){
      if(y>-3)return;
      let r=1,g=1,b=1;
      if(scene===1){
        const lag=outcrop(x-19,y+15,z-28,18,12,22),iron=outcrop(x-6,y+25,z-64,18,10,17);
        if(lag>.002){
          const radial=clastRadius((x*.73+z*.62)*3.6,(y+.17*x-.11*z)*4.2);
          const bed=CaveGeology.rockNoise(x*.21,y*.43,z*.21);
          const pebble=Math.max(0,Math.min(1,(1.15-radial)*1.64))*Math.min(1,Math.max(0,(bed-.22)*2.12));
          r+=lag*(.19+.24*bed-.48*pebble);g-=lag*(.01+.21*pebble);b-=lag*(.19+.11*pebble);
        }
        if(iron>.002){
          const bed=Math.floor((y+.12*x)*.64+.08);
          const lamina=.5+.5*Math.sin((y-.29*z+.15*x)*12+3.8*Math.sin(z*.22+bed));
          r+=iron*(.09+.53*lamina);g-=iron*(.40-.27*lamina);b-=iron*(.59-.19*lamina);
        }
      }else if(scene===2){
        const milky=outcrop(x+21,y+13,z-36,16,9,17),scour=outcrop(x+4,y+30,z-52,17,12,18);
        if(milky>.002){
          const ribbon=.5+.5*Math.sin((y+.31*x-.23*z+.43*Math.sin(.22*z))*5);
          r+=milky*(.86+.73*ribbon);g+=milky*(.12+.19*ribbon);b+=milky*.03*ribbon;
        }
        if(scour>.002){
          const u=x*.78+z*.42,v=y-.24*z+.13*x;
          const melt=CaveGeology.rockNoise(u*.34,v*1.32,.51);
          const slip=CaveGeology.rockNoise(u*.14+melt*.31,v*1.9,.87);
          const crest=Math.max(0,1-Math.abs(melt-.49)*9.5)*Math.max(0,Math.min(1,(slip-.34)*2.94));
          r-=scour*(.29-.15*crest);g-=scour*(.22-.14*crest);b-=scour*(.08-.09*crest);
        }
      }else if(scene===3){
        const slag=outcrop(x+23,y+16,z-33,21,11,20),glass=outcrop(x+10,y+32,z-31,22,9,18);
        if(slag>.002){
          const radial=clastRadius((x*.77+z*.64)*5.7,y*5.7);
          const porous=CaveGeology.rockNoise(x*.31,y*.42,z*.27);
          const pit=Math.min(1,Math.max(0,(.99-radial)*1.5))*Math.min(1,Math.max(0,(porous-.26)*2.38));
          r+=slag*(.34+.18*porous-.61*pit);g-=slag*(.15+.23*pit);b-=slag*(.39+.18*pit);
        }
        if(glass>.002){
          const fold=.5+.5*Math.sin(4.2*z+2.1*x+2.9*Math.sin(.49*x+.17*z)+.72*y+3.9*CaveGeology.rockNoise(x*.31,y*.42,z*.27));
          r-=glass*(.51-.19*fold);g+=glass*(.04+.25*fold);b+=glass*(.33+.34*fold);
        }
      }else{
        const west=outcrop(x+14.5,y+20,z-40,14,9,16),east=outcrop(x-1,y+23,z-77,14,14,18);
        if(west>.002){
          const radial=clastRadius((x*.7+z*.6)*1.18,(y+.14*x-.13*z)*2.12);
          const lens=west*Math.max(0,Math.min(1,(1.08-radial)*4.2))*Math.max(0,Math.sin((y+.18*x-.13*z)*3.7));
          r-=.65*lens;g-=.58*lens;b-=.51*lens;
        }
        if(east>.002){
          const rib=.5+.5*Math.cos(x*4.2+z*2.5+.54*Math.sin(y*.60));
          r+=east*(.23+.33*rib);g+=east*(.18+.28*rib);b+=east*.17*rib;
        }
      }
      pixels[k]*=r;pixels[k+1]*=g;pixels[k+2]*=b;
    }
    function inside(x,y,z,age){
      const rock=Math.min(world.clearance(x,y,z),world.rockClearance(x,y,z,age));
      if(scene)return rock;
      if(y<.55)return rock;
      const r=Math.hypot(x,z+2);
      return Math.max(rock,Math.min(y-.56,Math.max(r-1.99,y-1.12)));
    }

    // Broad world-space light for the Observer's field view. Side lighting keeps
    // opposite faces distinct when the hand lamp is switched off.
    function observerFill(nx,ny,nz,distance){
      const key=Math.max(0,-.48*nx+.76*ny+.43*nz);
      return (.47+.43*key)*(.70+.30/(1+.055*distance));
    }

    // Rasterise the same meshes used by WebGL for the entry gear, kelp and
    // recorder. Per-pixel depth keeps a subject behind rock from showing through.
    function drawProps(p,w,h,f,c,s,cp,sp,lamp,pixels,depths,stone){
      const focal=h/(2*f);
      function view(props,i,rise){
        const dx=props[i]-p.x,dy=props[i+1]+rise-p.y,dz=props[i+2]-p.z,flat=dx*s+dz*c;
        return [dx*c-dz*s,dy*cp-flat*sp,flat*cp+dy*sp];
      }
      function fill(a,b,c,color,light){
        const v=[a,b,c].map(([x,y,z])=>[w*.5+x*focal/z,h*.5-y*focal/z,1/z]);
        const [A,B,C]=v,edge=(P,Q,x,y)=>(Q[0]-P[0])*(y-P[1])-(Q[1]-P[1])*(x-P[0]);
        const area=edge(A,B,C[0],C[1]);if(Math.abs(area)<.045)return;
        const x0=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))),x1=Math.min(w-1,Math.ceil(Math.max(A[0],B[0],C[0])));
        const y0=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))),y1=Math.min(h-1,Math.ceil(Math.max(A[1],B[1],C[1])));
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
          const u=edge(B,C,x+.5,y+.5)/area,v=edge(C,A,x+.5,y+.5)/area,r=1-u-v;
          if(u<0||v<0||r<0)continue;
          const i=y*w+x,d=1/(u*A[2]+v*B[2]+r*C[2]);if(d>=depths[i]+.015)continue;
          depths[i]=d;stone[i]=0;
          for(let k=0;k<3;k++)pixels[i*4+k]=2+light*color[k];
        }
      }
      for(let chunk=0;chunk<scenery.length+flakes.length;chunk++){
        const k=chunk-scenery.length;
        const {center,radius,data:props}=k<0?scenery[chunk]:flakes[k];
        const rise=k<0?0:p.flakes?.[k]?.offset||0;
        const dx=center[0]-p.x,dy=center[1]+rise-p.y,dz=center[2]-p.z,flat=dx*s+dz*c,z=flat*cp+dy*sp;
        if(z< -radius||z>34+radius||Math.abs(dx*c-dz*s)>Math.max(0,z)*f*w/h+radius*Math.hypot(1,f*w/h)||
          Math.abs(dy*cp-flat*sp)>Math.max(0,z)*f+radius*Math.hypot(1,f))continue;
        for(let i=0;i<props.length;i+=21){
          const a=view(props,i,rise),b=view(props,i+7,rise),c=view(props,i+14,rise);
          if(Math.max(a[2],b[2],c[2])<.08||Math.min(a[2],b[2],c[2])>34)continue;
          if([a,b,c].every(v=>Math.abs(v[0])>Math.max(0,v[2])*w/(2*focal)+3) && a[0]*b[0]>0 && a[0]*c[0]>0)continue;
          const material=Math.floor(props[i+6]);
          const color=k>=0?flakeColor:scene?palette[material-45]:villageColors[material];
          const x=props[i],y=props[i+1]+rise,z=props[i+2];
          const distance=Math.hypot(x-p.x,y-p.y,z-p.z)||.01;
          const lambert=Math.abs((props[i+3]*(p.x-x)+props[i+4]*(p.y-y)+props[i+5]*(p.z-z))/distance);
          let light=(.19+.81*lambert)*lamp/(1+.036*distance*distance);
          if(y>=0)light=.69+.21*Math.abs(props[i+4]);
          else{
            if(scene&&y>world.height(x,z)-.55)light+=.41*Math.exp(.09*y);
            if(p.observer)light+=observerFill(props[i+3],props[i+4],props[i+5],distance);
          }
          if(Math.min(a[2],b[2],c[2])>=.08){fill(a,b,c,color,light);continue;}
          const ring=[a,b,c],clipped=[];
          for(let j=0;j<3;j++){
            const A=ring[j],B=ring[(j+1)%3];if(A[2]>=.08)clipped.push(A);
            if((A[2]<.08)!==(B[2]<.08)){
              const t=(.08-A[2])/(B[2]-A[2]);clipped.push([A[0]+t*(B[0]-A[0]),A[1]+t*(B[1]-A[1]),.08]);
            }
          }
          for(let j=2;j<clipped.length;j++)fill(clipped[0],clipped[j-1],clipped[j],color,light);
        }
      }
    }
    let last='',lastTime=-1;
    return {draw(p){
      const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      const w=Math.min(216,Math.max(78,Math.round(216*aspect))),h=Math.max(62,Math.round(w/Math.max(.2,aspect)));
      const observer=Boolean(p.observer),age=p.collapse??-1,silt=observer?0:p.silt||0;
      const plumes=!observer&&p.clouds?.length?CaveEnvironment.visibleClouds(p.clouds,p):[];
      const lamp=p.torch?(p.lampPower??1):0;
      const pose=[p.x,p.y,p.z,p.yaw,p.pitch,w,h,lamp,silt,age,Number(observer),...(p.flakes||[]).map(f=>f.offset)].map(n=>n.toFixed(2)).join('/');
      const elapsed=p.time-lastTime;
      if(elapsed>=0 && (elapsed<.065 || (pose===last && elapsed<.6)))return;
      last=pose;lastTime=p.time;
      if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
      const img=ctx.createImageData(w,h),pixels=img.data,depths=new Float32Array(w*h);
      const hit=new Float32Array(w*h*3),stone=new Uint8Array(w*h);
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
      const f=Math.tan(33*Math.PI/180),pocket=world.pocket;
      const above=p.y>=0,exterior=scene&&p.y>-12 && p.y>world.height(p.x,p.z)-1;
      const nearBell=pocket && Math.hypot(p.x-pocket.x,p.z-pocket.z)<pocket.r+29;
      const interfaces=nearBell?new Float32Array(w*h):null;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const u=(2*x-w)/h*f,v=(h-2*y)/h*f,n=1/Math.sqrt(1+u*u+v*v);
        const dx=(s*(cp-v*sp)+c*u)*n,dy=(sp+v*cp)*n,dz=(c*(cp-v*sp)-s*u)*n;
        let d=.07,found=false;
        for(let k=0;k<(exterior?85:40)&&d<(exterior?82:28);k++){
          const open=inside(p.x+dx*d,p.y+dy*d,p.z+dz*d,age);
          if(open<.04){found=true;break;}
          d+=Math.max(.05,Math.min(exterior?2.8:1.25,open*.65));
        }
        let X=p.x+d*dx,Y=p.y+d*dy,Z=p.z+d*dz;
        const plane=Math.abs(dy)<.001?-1:-p.y/dy;
        const ht=plane>0 && plane<d ? Math.hypot(p.x+plane*dx,p.z+plane*dz+(scene?0:2)):Infinity;
        const index=y*w+x,px=index*4;
        if(nearBell && Math.abs(dy)>.00001){
          const t=(pocket.y-p.y)/dy;
          if(t>.001 && t<d && Math.hypot(p.x+t*dx-pocket.x,p.z+t*dz-pocket.z)<pocket.r)interfaces[index]=t*n;
        }
        let red,green,blue;
        if(ht<(scene?120:1.58)){
          d=plane;X=p.x+d*dx;Z=p.z+d*dz;
          const wav=.6+.22*Math.sin(X*2+Z*3+p.time*1.4)+.16*Math.cos(X*3-Z*4+p.time*.3);
          red=18+54*wav*.95;green=49+100*wav*.95;blue=56+96*wav*.95;
          if(scene===2){red+=10;blue+=26;}else if(scene===3){red*=.82;green*=.73;blue*=.65;}
        }else if(scene&&!found){
          const sky=p.y>=0;red=sky?(scene===3?185:166):7;green=sky?186:25;blue=sky?(scene===3?156:201):31;d=95;
        }else if(!scene && above && dy>0){
          const horizon=.14+.08*Math.sin(Math.atan2(dx,dz)*3)+.04*Math.cos(Math.atan2(dx,dz)*7);
          const sky=dy>horizon;
          red=sky?129+30*dy:37;green=sky?166+26*dy:69;blue=sky?168+22*dy:63;
          d=40;
        }else{
          stone[index]=1;hit[index*3]=X;hit[index*3+1]=Y;hit[index*3+2]=Z;
          const bedding=Math.sin(Y*6+1.4*Math.sin(Z*.87)+.65*Math.sin(X*2.2));
          const rock=scene===2?.57+.29*CaveGeology.rockNoise(X*.42,Y*.66,Z*.4):
            .66+.15*bedding+.12*Math.sin(X*15+Z*7+Y*17)+.09*Math.cos(X*4-Y*2+Z*2);
          const beam=(.23+.77*Math.exp(-2.8*(u*u+v*v)))*Math.exp(-.081*d)*rock*lamp;
          const light=scene?(Y>=0?.92:Y>world.height(X,Z)-.72?.78*Math.exp(.09*Y):0):
            above ? .84 : Math.max(0,Math.min(1,(Y+12)/12))*(Math.hypot(X,Z+2)<1.73?1:0);
          const ambient=observer&&Y<0?.54*rock/(1+.016*d):0;
          red=1+(147+31*light)*beam+17*light;green=2+(142+39*light)*beam+26*light;blue=2+(123+36*light)*beam+25*light;
          red+=128*ambient;green+=143*ambient;blue+=147*ambient;
          if(scene===2){
            const band=.40+.23*CaveGeology.rockNoise((X+Z)*.15,(Y+.24*X-.18*Z)*1.46,Z*.16)+.08*rock;
            const brightness=beam+.58*light+ambient;
            red=3+(Y>=0?204:117*band)*brightness;green=5+(Y>=0?221:144+49*band)*brightness;blue=7+(Y>=0?237:179+51*band)*brightness;
            for(const [k,subject] of world.subjects.entries()){
              const a=subject.aim,dist=Math.hypot(X-a.x,Y-a.y,Z-a.z);
              const level=Y-a.y+.31*(X-a.x)-.12*(Z-a.z)+.23*Math.sin((Z-a.z)*1.4);
              if(dist<4.8&&(Math.abs(level)<.14||Math.abs(level-(k?-.35:.35))<.053)){
                const ash=.24+.76*Math.min(1,Math.max(0,(dist-2.7)/2.1));red*=ash;green*=ash;blue*=ash;
              }
            }
          }
        }
        depths[index]=d*n;
        pixels[px]=red;pixels[px+1]=green;pixels[px+2]=blue;pixels[px+3]=255;
      }
      const useRockScan=Boolean(rockPixels)&&scene!==2;
      if(useRockScan||observer){
        const lap=(x,y)=>4*((x&255)+256*(y&255));
        for(let iy=1;iy<h;iy++)for(let ix=1;ix<w;ix++){
          const i=iy*w+ix;
          if(!stone[i]||!stone[i-1]||!stone[i-w])continue;
          const k=i*3,X=hit[k],Y=hit[k+1],Z=hit[k+2];
          const ax=hit[k-3]-X,ay=hit[k-2]-Y,az=hit[k-1]-Z;
          const bx=hit[k-w*3]-X,by=hit[k-w*3+1]-Y,bz=hit[k-w*3+2]-Z;
          let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
          const len=Math.hypot(nx,ny,nz)||1;nx/=len;ny/=len;nz/=len;
          if(nx*(p.x-X)+ny*(p.y-Y)+nz*(p.z-Z)<0){nx=-nx;ny=-ny;nz=-nz;}
          const k4=i*4;
          if(!useRockScan){
            // The ice pass also contains the dark ash bands. Shade that colour in place.
            if(Y<0){
              const shade=observerFill(nx,ny,nz,depths[i])/.56;
              pixels[k4]*=shade;pixels[k4+1]*=shade;pixels[k4+2]*=shade;
            }
            continue;
          }
          const layerY=Y+.09*X-.061*Z;
          const side=Math.abs(nx)>Math.abs(nz);
          const top=Math.abs(ny)>Math.max(Math.abs(nx),Math.abs(nz));
          const tx=Math.floor((top?X:side?Z:X)*102.4),ty=Math.floor((top?-Z:-layerY)*102.4);
          const sample=lap(tx,ty);
          const lpX=p.x+.40*c-X,lpY=p.y-.20-Y,lpZ=p.z-.40*s-Z;
          const d=Math.hypot(lpX,lpY,lpZ)||.1;
          const diffuse=Math.max(0,(nx*lpX+ny*lpY+nz*lpZ)/d);
          const grain=rockPixels[sample+1],edge=grain-rockPixels[lap(tx+2,ty-1)+1];
          const local=Math.max(.14,Math.min(1.1,.18+.82*diffuse+edge*.009));
          const u=(2*ix-w)/h*f,v=(h-2*iy)/h*f;
          const beam=(.16+1.55*Math.exp(-2.8*(u*u+v*v)))*local*lamp/(1+.036*d*d);
          const light=scene?(Y>=0?.54:Y>world.height(X,Z)-.72?.29*Math.exp(.09*Y):.012):
            above ? .20 : .007+.18*Math.max(0,Math.min(1,(Y+12)/12))*(Math.hypot(X,Z+2)<1.73?1:0);
          const ambient=observer&&Y<0?observerFill(nx,ny,nz,d)*(scene===3?1.40:1):0;
          pixels[k4]=1+(grain*.8+rockPixels[sample]*.2)*(beam+light+ambient*.92)*1.38;
          pixels[k4+1]=2+grain*(beam+light*1.45+ambient)*1.34;
          pixels[k4+2]=2+(grain*.80+rockPixels[sample+2]*.20)*(beam+light*1.46+ambient*1.07)*1.22;
        }
      }
      if(scene || p.y>.55)drawProps(p,w,h,f,c,s,cp,sp,lamp,pixels,depths,stone);
      const reflectBell=nearBell && Math.abs(p.y-pocket.y)<7 && Math.hypot(p.x-pocket.x,p.z-pocket.z)<pocket.r+6;
      const bellView=reflectBell?pixels.slice():null;
      // Tint only the affected outcrop. Apply silt to each sightline up to its first hit.
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=y*w+x,k=4*i;
        if(stone[i]){
          const X=hit[i*3],Y=hit[i*3+1],Z=hit[i*3+2];
          if(nearBell && Y<pocket.top && Math.hypot(X-pocket.x,Z-pocket.z)<pocket.r){
            const contrast=.84+.25*Math.min(1,Math.max(0,(Y-pocket.y+.025)*10));
            pixels[k]*=contrast;pixels[k+1]*=contrast;pixels[k+2]*=contrast;
          }
          if(scene===3){
            const bead=.76+.13*Math.sin(Y*9+Z*1.9+X*.64+1.8*Math.sin(X*.57+Z*.33));
            pixels[k]*=bead;pixels[k+1]*=bead*.82;pixels[k+2]*=bead*.77;
          }else if(scene===1){
            pixels[k]*=.84;pixels[k+1]*=1.04;pixels[k+2]*=1.01;
          }else if(!scene && Math.hypot(X,Z+2)<2.12&&Y>-18.85){
            const row=Math.floor((Y+.22)/.33),angle=Math.atan2(X,Z+2)*3.183+(row%2)*.5;
            const mortar=Math.abs(angle-Math.round(angle))<.04||Math.abs((Y+.22)/.33-Math.round((Y+.22)/.33))<.055;
            pixels[k]*=mortar?.45:1.14;pixels[k+1]*=mortar?.44:.94;pixels[k+2]*=mortar?.44:.79;
          }else if(!scene && Y<0 && ((Z<5 && Y>-8 && Math.abs(X)<7) || (Math.abs(X-7)<3.6 && Math.abs(Z-8)<3.8 && Math.abs(Y+11)<3))){
            const film=.21+.16*Math.sin(.9*X+.7*Z+Y);
            pixels[k]*=1-film*.56;pixels[k+1]*=1+film*.15;pixels[k+2]*=1-film;
          }else if(!scene && X>12 && X<39 && Math.abs(Z-33)<15){
            const layer=Math.max(0,Math.sin((Y+.1*X-.12*Z)*2.4))*Math.max(0,Math.sin(X+Z*.6));
            pixels[k]*=1+layer*.26;pixels[k+1]*=1-layer*.19;pixels[k+2]*=1-layer*.43;
          }else if(!scene && ((X<0 && Math.abs(Z-31)<10) || Z>65)){
            const bed=(Y+.22*X-.135*Z+.33*Math.sin(Z*.72))*.47;
            const vein=Math.max(0,1-Math.abs(bed-Math.floor(bed)-.5)*27);
            pixels[k]+=32*vein*lamp;pixels[k+1]+=27*vein*lamp;pixels[k+2]+=20*vein*lamp;
          }
          tintStrata(pixels,k,X,Y,Z);
        }
        if(nearBell && interfaces[i]>0 && interfaces[i]<depths[i]){
          // Water is translucent. Retain both the rock behind it and the depth of
          // nearer props. An approaching diver can see it before entering the bell.
          const depth=interfaces[i],u=(2*x-w)/h*f,v=(h-2*y)/h*f;
          const dy=(sp+v*cp),dist=depth*Math.hypot(1,u,v);
          const X=p.x+depth*(s*(cp-v*sp)+c*u),Z=p.z+depth*(c*(cp-v*sp)-s*u);
          const wave=Math.sin(2.6*X+.8*Z+p.time*.53)+.6*Math.cos(3.5*Z-.8*X+p.time*.35);
          const incidence=Math.min(1,Math.abs(dy*depth/dist+.035*wave));
          const mirror=p.y<pocket.y?Math.min(1,Math.max(0,(.74-incidence)/.13)):Math.pow(1-incidence,4.8);
          const reflect=.17+.73*mirror;
          const lit=Math.max(.016+lamp,.85*Number(observer));
          const strip=(.75+.16*wave)*lit,highlight=incidence**14*lamp*75/(1+.14*dist*dist);
          const tint=(p.y<pocket.y?21:29)+14*mirror;
          let red=tint*.70*strip+highlight,green=tint*1.26*strip+highlight,blue=tint*1.23*strip+highlight*.82;
          if(bellView){
            const inv=depth/dist,dx=(s*(cp-v*sp)+c*u)*inv,dz=(c*(cp-v*sp)-s*u)*inv;
            const nx=.040*Math.sin(5.5*X+2.4*Z-p.time*.9),nz=.045*Math.cos(5.1*Z-1.85*X+p.time*.8);
            const dot=(dx*nx+dy*inv+dz*nz)/(1+nx*nx+nz*nz);
            const reach=pocket.r*.70;
            const rx=dx*(dist+reach)-2*nx*dot*reach,ry=dy*inv*(dist+reach)-2*dot*reach,rz=dz*(dist+reach)-2*nz*dot*reach;
            const flat=rx*s+rz*c,forward=flat*cp+ry*sp;
            if(forward>.05){
              const qx=w*.5+(rx*c-rz*s)*h/(2*f*forward),qy=h*.5-(ry*cp-flat*sp)*h/(2*f*forward);
              const border=Math.min(qx/w,qy/h,1-qx/w,1-qy/h);
              if(border>.01){
                const weight=Math.min(1,(border-.01)/.13)*(.28+.66*mirror);
                const j=4*(Math.floor(qy)*w+Math.floor(qx));
                red+=(bellView[j]*.78-red)*weight;green+=(bellView[j+1]*.91-green)*weight;blue+=(bellView[j+2]*.92-blue)*weight;
              }
            }
          }
          pixels[k]+=reflect*(red-pixels[k]);pixels[k+1]+=reflect*(green-pixels[k+1]);pixels[k+2]+=reflect*(blue-pixels[k+2]);
        }
        if(!plumes.length||!lamp)continue;
        const u=(2*x-w)/h*f,v=(h-2*y)/h*f,n=1/Math.sqrt(1+u*u+v*v);
        const dx=(s*(cp-v*sp)+c*u)*n,dy=(sp+v*cp)*n,dz=(c*(cp-v*sp)-s*u)*n;
        let column=0;
        for(const cloud of plumes)column+=CaveEnvironment.column(cloud,p,dx,dy,dz,depths[i]/n);
        if(column<=0)continue;
        const veil=1-Math.exp(-.78*column),beam=lamp*Math.exp(-2.8*(u*u+v*v));
        pixels[k]=pixels[k]*(1-veil)+(32+68*beam)*veil;
        pixels[k+1]=pixels[k+1]*(1-veil)+(32+54*beam)*veil;
        pixels[k+2]=pixels[k+2]*(1-veil)+(27+37*beam)*veil;
      }
      ctx.putImageData(img,0,0);
      function project(o){
        const dx=o.x-p.x,dy=o.y-p.y,dz=o.z-p.z,flat=dx*s+dz*c,depth=flat*cp+dy*sp;
        if(depth<.22 || depth>19-12*silt)return;
        const x=w/2+(dx*c-dz*s)*h/(2*f*depth),y=h/2-(dy*cp-flat*sp)*h/(2*f*depth);
        if(x<0 || x>=w || y<0 || y>=h || depth>depths[Math.floor(y)*w+Math.floor(x)]+.27)return;
        if(plumes.length){
          const len=Math.hypot(dx,dy,dz);
          if(plumes.reduce((sum,cloud)=>sum+CaveEnvironment.column(cloud,p,dx/len,dy/len,dz/len,len),0)>1.75)return;
        }
        return {x,y,depth};
      }
      ctx.globalAlpha=Math.max(.18,1-silt*.83);
      ctx.strokeStyle=p.torch?'#d6ab69':'#6e7262';ctx.lineWidth=.9;
      for(const run of p.lines||[]){
        const span=run.points;ctx.strokeStyle=["#efb04d","#60dfd5","#ed87a5"][run.color];
        let pen=false;
        ctx.beginPath();
        for(let k=0;k<span.length;k++){
          const a=span[Math.max(0,k-1)],b=span[k],n=Math.max(1,Math.ceil(Math.hypot(...a.map((v,i)=>v-b[i]))/.14));
          for(let j=1;j<=n;j++){
            const point=a.map((v,i)=>v+(b[i]-v)*j/n),pos=project({x:point[0],y:point[1],z:point[2]});
            if(!pos){pen=false;continue;}
            if(pen)ctx.lineTo(pos.x,pos.y);else ctx.moveTo(pos.x,pos.y);
            pen=true;
          }
          const anchor=project({x:b[0],y:b[1],z:b[2]});
          if(anchor){const radius=Math.max(.8,3.8/anchor.depth);ctx.moveTo(anchor.x+radius,anchor.y);ctx.arc(anchor.x,anchor.y,radius,0,2*Math.PI);pen=false;}
        }
        ctx.stroke();
      }
      ctx.globalAlpha=1;
    }};
  }
};
