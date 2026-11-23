'use strict';
// The compatibility view ray-marches the same passages and fallen rocks used for swimming.
window.SoftwareCave = {
  create(canvas,world) {
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('浏览器未提供画布');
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
      if(y<.55)return rock;
      const r=Math.hypot(x,z+2);
      return Math.max(rock,Math.min(y-.56,Math.max(r-1.99,y-1.12)));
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
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const u=(2*x-w)/h*f,v=(h-2*y)/h*f,n=1/Math.sqrt(1+u*u+v*v);
        const dx=(s*(cp-v*sp)+c*u)*n,dy=(sp+v*cp)*n,dz=(c*(cp-v*sp)-s*u)*n;
        let d=.07;
        for(let k=0;k<40&&d<28;k++){
          const open=inside(p.x+dx*d,p.y+dy*d,p.z+dz*d,age);
          if(open<.04)break;
          d+=Math.max(.05,Math.min(1.25,open*.65));
        }
        let X=p.x+d*dx,Y=p.y+d*dy,Z=p.z+d*dz;
        const plane=Math.abs(dy)<.001?-1:(waterY-p.y)/dy;
        const ht=plane>0 && plane<d ? Math.hypot(p.x+plane*dx-(water?.x||0),p.z+plane*dz-(water?.z??-2)):Infinity;
        const index=y*w+x,px=index*4;
        let red,green,blue;
        if(ht<(water?.r??1.58)){
          d=plane;X=p.x+d*dx;Z=p.z+d*dz;
          const wav=.6+.22*Math.sin(X*2+Z*3+p.time*1.4)+.16*Math.cos(X*3-Z*4+p.time*.3);
          const shade=pocket ? .47 : .95;
          red=18+54*wav*shade;green=49+100*wav*shade;blue=56+96*wav*shade;if(pocket&&!lamp){red=1;green=2;blue=2;}
        }else if(!pocket && p.y>=0 && dy>0){
          const horizon=.14+.08*Math.sin(Math.atan2(dx,dz)*3)+.04*Math.cos(Math.atan2(dx,dz)*7);
          const sky=dy>horizon;
          red=sky?129+30*dy:37;green=sky?166+26*dy:69;blue=sky?168+22*dy:63;
          d=40;
        }else{
          stone[index]=1;hit[index*3]=X;hit[index*3+1]=Y;hit[index*3+2]=Z;
          const bedding=Math.sin(Y*6+1.4*Math.sin(Z*.87)+.65*Math.sin(X*2.2));
          const rock=.66+.15*bedding+.12*Math.sin(X*15+Z*7+Y*17)+.09*Math.cos(X*4-Y*2+Z*2);
          const beam=(.23+.77*Math.exp(-2.8*(u*u+v*v)))*Math.exp(-.081*d)*rock*lamp;
          const light=above&&!pocket ? .84 : Math.max(0,Math.min(1,(Y+12)/12))*(Math.hypot(X,Z+2)<1.73?1:0);
          red=1+(147+31*light)*beam+17*light;green=2+(142+39*light)*beam+26*light;blue=2+(123+36*light)*beam+25*light;
        }
        depths[index]=d*n;
        pixels[px]=red;pixels[px+1]=green;pixels[px+2]=blue;pixels[px+3]=255;
      }
      if(rockPixels){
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
          const light=above&&!pocket ? .20 : .007+.18*Math.max(0,Math.min(1,(Y+12)/12))*(Math.hypot(X,Z+2)<1.73?1:0);
          const k4=i*4;
          pixels[k4]=1+(grain*.8+rockPixels[sample]*.2)*(beam+light)*1.38;
          pixels[k4+1]=2+grain*(beam+light*1.45)*1.34;
          pixels[k4+2]=2+(grain*.80+rockPixels[sample+2]*.20)*(beam+light*1.46)*1.22;
        }
      }
      // Tint only the affected outcrop. Apply silt to each sightline up to its first hit.
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=y*w+x,k=4*i;
        if(stone[i]){
          const X=hit[i*3],Y=hit[i*3+1],Z=hit[i*3+2];
          if(Math.hypot(X,Z+2)<2.12&&Y>-18.85){
            const row=Math.floor((Y+.22)/.33),angle=Math.atan2(X,Z+2)*3.183+(row%2)*.5;
            const mortar=Math.abs(angle-Math.round(angle))<.04||Math.abs((Y+.22)/.33-Math.round((Y+.22)/.33))<.055;
            pixels[k]*=mortar?.45:1.14;pixels[k+1]*=mortar?.44:.94;pixels[k+2]*=mortar?.44:.79;
          }else if(Y<0 && ((Z<5 && Y>-8 && Math.abs(X)<7) || (Math.abs(X-7)<3.6 && Math.abs(Z-8)<3.8 && Math.abs(Y+11)<3))){
            const film=.21+.16*Math.sin(.9*X+.7*Z+Y);
            pixels[k]*=1-film*.56;pixels[k+1]*=1+film*.15;pixels[k+2]*=1-film;
          }else if(X>12 && X<39 && Math.abs(Z-33)<15){
            const layer=Math.max(0,Math.sin((Y+.1*X-.12*Z)*2.4))*Math.max(0,Math.sin(X+Z*.6));
            pixels[k]*=1+layer*.26;pixels[k+1]*=1-layer*.19;pixels[k+2]*=1-layer*.43;
          }else if((X<0 && Math.abs(Z-31)<10) || Z>65){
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
      if(p.y>.6){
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
