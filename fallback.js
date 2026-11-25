'use strict';
// The compatibility view ray-marches the same passages and fallen rocks used for swimming.
window.SoftwareCave = {
  create(canvas,world) {
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('浏览器未提供画布');
    const scene=world.scene||0,scenery=scene?CaveView.siteChunks(world):null;
    const palette=[
      [102,104,40],[73,69,31],[158,64,41],[140,153,153],[243,185,37],[29,35,38],[75,101,102],
      [141,124,85],[84,71,60],[77,85,79],[229,90,32],[96,166,186],[73,55,46],[216,234,237]
    ];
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
    function inside(x,y,z,age){
      const rock=Math.min(world.clearance(x,y,z),world.rockClearance(x,y,z,age));
      if(scene)return rock;
      if(y<.55)return rock;
      const r=Math.hypot(x,z+2);
      return Math.max(rock,Math.min(y-.56,Math.max(r-1.99,y-1.12)));
    }

    // Rasterise the same meshes used by WebGL for the entry gear, kelp and
    // recorder. Per-pixel depth keeps a subject behind rock from showing through.
    function drawProps(p,w,h,f,c,s,cp,sp,lamp,pixels,depths,stone){
      const focal=h/(2*f);
      function view(props,i){
        const dx=props[i]-p.x,dy=props[i+1]-p.y,dz=props[i+2]-p.z,flat=dx*s+dz*c;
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
      for(const {center,radius,data:props} of scenery){
        const dx=center[0]-p.x,dy=center[1]-p.y,dz=center[2]-p.z,flat=dx*s+dz*c,z=flat*cp+dy*sp;
        if(z< -radius||z>34+radius||Math.abs(dx*c-dz*s)>Math.max(0,z)*f*w/h+radius*Math.hypot(1,f*w/h)||
          Math.abs(dy*cp-flat*sp)>Math.max(0,z)*f+radius*Math.hypot(1,f))continue;
        for(let i=0;i<props.length;i+=21){
          const a=view(props,i),b=view(props,i+7),c=view(props,i+14);
          if(Math.max(a[2],b[2],c[2])<.08||Math.min(a[2],b[2],c[2])>34)continue;
          if([a,b,c].every(v=>Math.abs(v[0])>Math.max(0,v[2])*w/(2*focal)+3) && a[0]*b[0]>0 && a[0]*c[0]>0)continue;
          const color=palette[Math.floor(props[i+6])-45],x=props[i],y=props[i+1],z=props[i+2];
          const distance=Math.hypot(x-p.x,y-p.y,z-p.z)||.01;
          const lambert=Math.abs((props[i+3]*(p.x-x)+props[i+4]*(p.y-y)+props[i+5]*(p.z-z))/distance);
          let light=(.19+.81*lambert)*lamp/(1+.036*distance*distance);
          if(y>=0)light=.69+.21*Math.abs(props[i+4]);
          else if(y>world.height(x,z)-.55)light+=.41*Math.exp(.09*y);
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
      const age=p.collapse??-1,silt=p.silt||0;
      const plumes=p.clouds?.length?CaveEnvironment.visibleClouds(p.clouds,p):[];
      const lamp=p.torch?(p.lampPower??1):0;
      const pose=[p.x,p.y,p.z,p.yaw,p.pitch,w,h,lamp,silt,age].map(n=>n.toFixed(2)).join('/');
      const elapsed=p.time-lastTime;
      if(elapsed>=0 && (elapsed<.065 || (pose===last && elapsed<.6)))return;
      last=pose;lastTime=p.time;
      if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
      const img=ctx.createImageData(w,h),pixels=img.data,depths=new Float32Array(w*h);
      const hit=new Float32Array(w*h*3),stone=new Uint8Array(w*h);
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
      const f=Math.tan(33*Math.PI/180),water=world.inPocket(p)?world.pocket:null;
      const waterY=water?water.y:0, above=p.y>=waterY, pocket=!!water;
      const exterior=scene&&!pocket&&p.y>-12 && p.y>world.height(p.x,p.z)-1;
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
        const plane=Math.abs(dy)<.001?-1:(waterY-p.y)/dy;
        const ht=plane>0 && plane<d ? Math.hypot(p.x+plane*dx-(water?.x||0),p.z+plane*dz-(water?.z??-2)):Infinity;
        const index=y*w+x,px=index*4;
        let red,green,blue;
        if(ht<(water?.r??(scene?120:1.58))){
          d=plane;X=p.x+d*dx;Z=p.z+d*dz;
          const wav=.6+.22*Math.sin(X*2+Z*3+p.time*1.4)+.16*Math.cos(X*3-Z*4+p.time*.3);
          const shade=pocket ? .47 : .95;
          red=18+54*wav*shade;green=49+100*wav*shade;blue=56+96*wav*shade;if(pocket&&!lamp){red=1;green=2;blue=2;}
          if(scene===2){red+=10;blue+=26;}else if(scene===3){red*=.82;green*=.73;blue*=.65;}
        }else if(scene&&!found){
          const sky=p.y>=0;red=sky?(scene===3?185:166):7;green=sky?186:25;blue=sky?(scene===3?156:201):31;d=95;
        }else if(!scene && !pocket && p.y>=0 && dy>0){
          const horizon=.14+.08*Math.sin(Math.atan2(dx,dz)*3)+.04*Math.cos(Math.atan2(dx,dz)*7);
          const sky=dy>horizon;
          red=sky?129+30*dy:37;green=sky?166+26*dy:69;blue=sky?168+22*dy:63;
          d=40;
        }else{
          stone[index]=1;hit[index*3]=X;hit[index*3+1]=Y;hit[index*3+2]=Z;
          const bedding=Math.sin(Y*6+1.4*Math.sin(Z*.87)+.65*Math.sin(X*2.2));
          const rock=.66+.15*bedding+.12*Math.sin(X*15+Z*7+Y*17)+.09*Math.cos(X*4-Y*2+Z*2);
          const beam=(.23+.77*Math.exp(-2.8*(u*u+v*v)))*Math.exp(-.081*d)*rock*lamp;
          const light=scene?(Y>=0?.92:Y>world.height(X,Z)-.72?.78*Math.exp(.09*Y):0):
            above&&!pocket ? .84 : Math.max(0,Math.min(1,(Y+12)/12))*(Math.hypot(X,Z+2)<1.73?1:0);
          red=1+(147+31*light)*beam+17*light;green=2+(142+39*light)*beam+26*light;blue=2+(123+36*light)*beam+25*light;
          if(scene===2){
            const band=.46+.13*Math.sin((Y+.24*X-.18*Z)*4+.9*Math.sin(Z*.27))+.08*rock;
            const brightness=beam+.58*light;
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
      if(rockPixels && scene!==2){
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
            above&&!pocket ? .20 : .007+.18*Math.max(0,Math.min(1,(Y+12)/12))*(Math.hypot(X,Z+2)<1.73?1:0);
          const k4=i*4;
          pixels[k4]=1+(grain*.8+rockPixels[sample]*.2)*(beam+light)*1.38;
          pixels[k4+1]=2+grain*(beam+light*1.45)*1.34;
          pixels[k4+2]=2+(grain*.80+rockPixels[sample+2]*.20)*(beam+light*1.46)*1.22;
        }
      }
      if(scenery)drawProps(p,w,h,f,c,s,cp,sp,lamp,pixels,depths,stone);
      // Tint only the affected outcrop. Apply silt to each sightline up to its first hit.
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=y*w+x,k=4*i;
        if(stone[i]){
          const X=hit[i*3],Y=hit[i*3+1],Z=hit[i*3+2];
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
      if(!scene && p.y>.6){
        for(const [x,z,color] of [[-2.55,-.6,'#47595c'],[1.9,.2,'#664c42'],[3.2,-1.1,'#61654c']]){
          const head=project({x,y:2.13,z}),foot=project({x,y:.57,z});
          if(!head||!foot)continue;
          const size=Math.abs(foot.y-head.y);ctx.fillStyle=color;ctx.fillRect(head.x-size*.13,head.y+size*.08,size*.26,size*.74);
          ctx.fillStyle='#ad886d';ctx.beginPath();ctx.arc(head.x,head.y,size*.085,0,Math.PI*2);ctx.fill();
        }
      }
      ctx.globalAlpha=1;
    }};
  }
};
