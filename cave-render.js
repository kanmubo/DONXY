/* Browser-local karst geometry, survey hardware, mineral lighting and suspended sediment. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const add = (a, b) => a.map((n, i) => n + b[i]);
  const sub = (a, b) => a.map((n, i) => n - b[i]);
  const mul = (a, k) => a.map(n => n * k);
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const norm = a => mul(a, 1 / (Math.hypot(...a) || 1));
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const mix = (a, b, t) => add(a, mul(sub(b, a), t));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const xyz = p => [p.x, p.y, p.z];

  function seeded(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  const ROCK_STEP=CaveGeology.meshStep, CHUNK_CELLS=13, CHUNK_METERS=ROCK_STEP*CHUNK_CELLS;
  const binId=(x,y,z)=>(x+512)*1048576+(y+512)*1024+z+512;
  function noise3(x,y,z) {
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
    x-=ix;y-=iy;z-=iz;
    const smooth=t=>t*t*(3-2*t), u=smooth(x),v=smooth(y),w=smooth(z);
    const hash=(a,b,c)=>{
      let n=Math.imul(a,1597334677)^Math.imul(b,3812015801)^Math.imul(c,2798796415);
      n=Math.imul(n^(n>>>16),2246822519);return ((n^(n>>>13))>>>0)/4294967296;
    };
    const row=(j,k)=>{const a=hash(ix,iy+j,iz+k);return a+(hash(ix+1,iy+j,iz+k)-a)*u;};
    const a=row(0,0)*(1-v)+row(1,0)*v,b=row(0,1)*(1-v)+row(1,1)*v;
    return a+(b-a)*w;
  }
  function makeField(world){
    const bins=new Map();
    function register(bounds){
      const b=bounds.map(([a,z])=>[Math.floor((a-1.75)/CHUNK_METERS),Math.floor((z+1.75)/CHUNK_METERS)]);
      for(let i=b[0][0];i<=b[0][1];i++)for(let j=b[1][0];j<=b[1][1];j++)for(let k=b[2][0];k<=b[2][1];k++)bins.set(binId(i,j,k),{i,j,k});
    }
    world.geology.shells.forEach(shell=>register(shell.bounds));
    if(world.scene){
      // Eight central tiles across. Polygonise the shore here so cave mouths
      // actually open into the seabed or ice, with no terrain sheet across them.
      for(let i=-4;i<4;i++)for(let k=-4;k<4;k++){
        let low=Infinity,high=-Infinity;
        for(let a=0;a<=6;a++)for(let b=0;b<=6;b++){
          const h=world.height((i+a/6)*CHUNK_METERS,(k+b/6)*CHUNK_METERS);
          low=Math.min(low,h);high=Math.max(high,h);
        }
        for(let j=Math.floor((low-1)/CHUNK_METERS);j<=Math.floor((high+1)/CHUNK_METERS);j++)bins.set(binId(i,j,k),{i,j,k});
      }
    }else register([[-2.5,2.5],[-20.5,.7],[-4.6,.7]]);
    return {at:(x,y,z)=>world.clearance(x,y,z),bins};
  }
  // Polygonise local cells only. Shared edge intersections are reused by each tetrahedron.
  // Each GPU buffer covers one spatial chunk, so distant or offscreen chambers can be culled.
  function surface(field,bins,commit) {
    const cells=CHUNK_CELLS, width=cells+3, plane=width*width;
    const cs=[0,1,width+1,width,plane,plane+1,plane+width+1,plane+width];
    const tet=[[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6],[0,5,1,6]];
    const table=Array.from({length:256},(_,mask)=>{
      const tris=[];
      const edge=(i,j)=>Math.min(i,j)*8+Math.max(i,j);
      for(const t of tet){
        const ia=t.filter(i=>mask&(1<<i)),ib=t.filter(i=>!(mask&(1<<i)));
        if(!ia.length||!ib.length)continue;
        if(ia.length===2){
          const a=edge(ia[0],ib[0]),b=edge(ia[0],ib[1]),c=edge(ia[1],ib[0]),d=edge(ia[1],ib[1]);
          tris.push(a,b,c,c,b,d);
        }else{const one=ia.length===1?ia:ib,other=ia.length===1?ib:ia;for(const j of other)tris.push(edge(one[0],j));}
      }
      return tris;
    });
    const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
    const vals=new Float32Array(width**3), cache=new Float32Array(64*7), stamp=new Int32Array(64);
    let version=0;
    for(const {i,j,k} of bins.values()){
      const ox=i*CHUNK_METERS,oy=j*CHUNK_METERS,oz=k*CHUNK_METERS;
      const verts=[];let idx=0,positive=false,negative=false;
      for(let z=-1;z<=cells+1;z++)for(let y=-1;y<=cells+1;y++)for(let x=-1;x<=cells+1;x++){
        const v=field(ox+x*ROCK_STEP,oy+y*ROCK_STEP,oz+z*ROCK_STEP);
        vals[idx++]=v;if(v>0)positive=true;else negative=true;
      }
      if(!positive||!negative)continue;
      for(let z=0;z<cells;z++)for(let y=0;y<cells;y++)for(let x=0;x<cells;x++){
        const start=x+1+(y+1)*width+(z+1)*plane;
        let mask=0;for(let t=0;t<8;t++)if(vals[start+cs[t]]>0)mask|=1<<t;
        if(!mask||mask===255)continue;
        version++;
        for(const e of table[mask]){
          const offset=e*7;
          if(stamp[e]!==version){
            stamp[e]=version;
            const u=e>>3,v=e%8,A=start+cs[u],B=start+cs[v],t=vals[A]/(vals[A]-vals[B]);
            const au=corners[u],bv=corners[v];
            cache[offset]=ox+(x+au[0]+(bv[0]-au[0])*t)*ROCK_STEP;
            cache[offset+1]=oy+(y+au[1]+(bv[1]-au[1])*t)*ROCK_STEP;
            cache[offset+2]=oz+(z+au[2]+(bv[2]-au[2])*t)*ROCK_STEP;
            let lensq=0;
            for(let a=0;a<3;a++){
              const jump=a===0?1:a===1?width:plane;
              const n=(vals[A+jump]-vals[A-jump])*(1-t)+(vals[B+jump]-vals[B-jump])*t;
              cache[offset+3+a]=n;lensq+=n*n;
            }
            const inv=1/Math.sqrt(lensq||1);
            for(let a=3;a<6;a++)cache[offset+a]*=inv;
            // Estimate cavity shade from the already sampled curvature of the field.
            const curvature=k=>vals[k-1]+vals[k+1]+vals[k-width]+vals[k+width]+vals[k-plane]+vals[k+plane]-6*vals[k];
            cache[offset+6]=-clamp(-(curvature(A)*(1-t)+curvature(B)*t)/ROCK_STEP*.52,0,1);
          }
          for(let a=0;a<7;a++)verts.push(cache[offset+a]);
        }
      }
      if(verts.length)commit(verts,[ox+CHUNK_METERS*.5,oy+CHUNK_METERS*.5,oz+CHUNK_METERS*.5]);
    }
  }

  function triangle(out, a,b,c, material, normals) {
    const n=norm(cross(sub(b,a),sub(c,a)));
    [a,b,c].forEach((p,i)=>out.push(...p,...(normals?normals[i]:n),Array.isArray(material)?material[i]:material));
  }

  function ringTube(out, centers, radii, sides, material) {
    let last;
    centers.forEach((c,i)=>{
      const prev=centers[Math.max(0,i-1)], next=centers[Math.min(i+1,centers.length-1)];
      const axis=norm(sub(next,prev));
      const secondary=Math.abs(axis[1])<.86?[0,1,0]:[1,0,0];
      const bx=norm(cross(axis,secondary)), by=norm(cross(axis,bx));
      const ring=Array.from({length:sides},(_,j)=>{
        const f=TAU*j/sides;
        const n=add(mul(bx,Math.cos(f)),mul(by,Math.sin(f)));
        return {p:add(c,mul(n,radii[i])),n};
      });
      if(last) for(let j=0;j<sides;j++){
        const k=(j+1)%sides, a=last[j],b=last[k],d=ring[j],e=ring[k];
        triangle(out,a.p,d.p,b.p,material,[a.n,d.n,b.n]);
        triangle(out,b.p,d.p,e.p,material,[b.n,d.n,e.n]);
      }
      last=ring;
    });
  }

  function ellipsoid(out,c,axes,r,material,res=10) {
    const point=(u,v)=>{
      const q=[Math.sin(u)*Math.cos(v),Math.sin(v),Math.cos(u)*Math.cos(v)];
      let p=c, n=[0,0,0];
      axes.forEach((axis,i)=>{p=add(p,mul(axis,r[i]*q[i])); n=add(n,mul(axis,q[i]/r[i]));});
      return {p,n:norm(n)};
    };
    const m=Math.ceil(res/2);
    for(let j=0;j<m;j++)for(let i=0;i<res;i++){
      const a=point(i/res*TAU,(j/m-.5)*Math.PI), b=point((i+1)/res*TAU,(j/m-.5)*Math.PI);
      const d=point(i/res*TAU,((j+1)/m-.5)*Math.PI),e=point((i+1)/res*TAU,((j+1)/m-.5)*Math.PI);
      triangle(out,a.p,b.p,d.p,material,[a.n,b.n,d.n]);triangle(out,b.p,e.p,d.p,material,[b.n,e.n,d.n]);
    }
  }

  // Cast to the curved cave surface to anchor natural formations rather than floating them.
  function wallPoint(origin, direction, field, far) {
    if(field(...origin)<=0)return null;
    let lo=0, hi=.1;
    while(field(...add(origin,mul(direction,hi)))>0){
      if(hi>=far)return null;
      lo=hi;hi=Math.min(far,hi+.18);
    }
    for(let i=0;i<6;i++){
      const t=(lo+hi)*.5;
      if(field(...add(origin,mul(direction,t)))>0)lo=t;else hi=t;
    }
    return add(origin,mul(direction,(lo+hi)*.5));
  }

  // Sample the exact tetrahedron used to draw a wall. Small props can otherwise
  // be attached to an analytic ridge too small to exist in the triangle mesh.
  function meshField(field){
    const samples=new Map(),s=ROCK_STEP;
    function grid(x,y,z){
      const key=binId(x,y,z);
      if(!samples.has(key))samples.set(key,field(x*s,y*s,z*s));
      return samples.get(key);
    }
    return (x,y,z)=>{
      const coords=[x/s,y/s,z/s],cell=coords.map(Math.floor),f=coords.map((n,i)=>n-cell[i]);
      const [a,b,c]=[0,1,2].sort((i,j)=>f[j]-f[i]);
      let value=(1-f[a])*grid(...cell);
      cell[a]++;value+=(f[a]-f[b])*grid(...cell);
      cell[b]++;value+=(f[b]-f[c])*grid(...cell);
      cell[c]++;return value+f[c]*grid(...cell);
    };
  }

  function footing(start,field,far,width){
    const hit=wallPoint(start,[0,-1,0],field,far);
    if(!hit)return null;
    // Opposite points under the footprint must both have rock beneath them.
    const reach=Math.max(.065,width*.40),depth=Math.max(.11,width*.39);
    for(const [dx,dz] of [[reach,0],[-reach,0],[0,reach],[0,-reach]]){
      if(field(hit[0]+dx,hit[1]-depth,hit[2]+dz)>0)return null;
    }
    return hit;
  }

  const axes=[[1,0,0],[0,1,0],[0,0,1]];
  function boulder(out,p,r,seed,material=7) {
    const rng=seeded(seed), rows=5,sides=9, bands=[];
    const roll=rng()*TAU,slant=(rng()-.5)*.50;
    for(let j=0;j<=rows;j++){
      const v=(j/rows-.5)*Math.PI,ring=[];
      for(let i=0;i<sides;i++){
        const ang=TAU*i/sides+roll+.12*Math.sin(j*2+i*1.7);
        const rough=(j===0||j===rows)?1:.78+.37*rng();
        const a=Math.cos(ang)*Math.cos(v)*rough,b=Math.sin(v)*(.91+.14*Math.cos(ang)*Math.cos(v)),c=Math.sin(ang)*Math.cos(v)*rough;
        ring.push([p[0]+(a+slant*b)*r[0],p[1]+b*r[1],p[2]+c*r[2]]);
      }
      bands.push(ring);
    }
    for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){
      const next=(i+1)%sides,a=bands[j][i],b=bands[j][next],c=bands[j+1][i],d=bands[j+1][next];
      const tri=(A,B,C)=>{
        let n=norm(cross(sub(B,A),sub(C,A)));if(dot(n,sub(A,p))<0)n=mul(n,-1);
        const normals=[A,B,C].map(q=>norm(add(n,mul(norm([ (q[0]-p[0])/r[0]**2,(q[1]-p[1])/r[1]**2,(q[2]-p[2])/r[2]**2 ]),.45))));
        triangle(out,A,B,C,material,normals);
      };
      tri(a,c,b);tri(b,c,d);
    }
  }

  // One surveyed column per fragment, shared by WebGL, the software view and the
  // dive simulation. Pin the two tips against both the collision field and its mesh.
  const looseBeds=new WeakMap();
  function looseFlakes(world){
    if(!world.scene)return [];
    if(looseBeds.has(world))return looseBeds.get(world);
    const ids=[[],['fan','rib'],['fin','lower'],['saddle','ropeBed']][world.scene];
    const field=meshField(world.clearance),flakes=[],rng=seeded(782+world.scene);
    const rockAndMesh=(x,y,z)=>Math.max(world.clearance(x,y,z),field(x,y,z));
    const rising=world.scene===2;
    for(const id of ids){
      const n=world.byId[id];
      for(let i=0;i<4;i++){
        const x=n.x+.20+.41*i,z=n.z+.12+.22*i+(i%2)*.22,origin=[x,n.y,z];
        const lower=wallPoint(origin,[0,-1,0],rockAndMesh,7);
        const upper=wallPoint(origin,[0,1,0],rockAndMesh,7);
        if(!lower||!upper||upper[1]-lower[1]<.75||upper[1]>-.6)continue;
        const r=.074+.087*rng(),h=r*(.45+.26*rng()),l=r*(.65+.50*rng());
        const bottom=lower[1]+h*.26,top=upper[1]-h*.30;
        const y=rising?bottom:top,travel=rising?top-bottom:bottom-top;
        const rim=[],data=[],count=5,angle=rng()*TAU;
        const apex=[x,y+h,z],keel=[x,y-h,z];
        for(let j=0;j<count;j++){
          const a=angle+j*TAU/count,rough=.8+rng()*.25;
          rim.push([x+Math.cos(a)*r*rough,y+(rng()-.5)*h*.47,z+Math.sin(a)*l*rough]);
        }
        for(let j=0;j<count;j++){
          const a=rim[j],b=rim[(j+1)%count];
          triangle(data,apex,b,a,0);triangle(data,keel,a,b,0);
        }
        // A thin roof chip may disappear inside an interpolated overhang.
        // Deploy only where both tips emerge visibly on both versions of the wall.
        if([y, y+travel].some(cy=>![cy-h,cy+h].some(t=>Math.min(field(x,t,z),world.clearance(x,t,z))>.011)))continue;
        flakes.push({station:id,center:[x,y,z],radius:Math.max(r,l),travel,
          delay:.18+i*.35+rng()*.27,duration:Math.abs(travel)/(rising?.62:1.34)+.35,
          data:new Float32Array(data)});
      }
    }
    looseBeds.set(world,flakes);return flakes;
  }

  function curtain(out,origin,width,height,angle,seed,field){
    const along=[Math.cos(angle),0,Math.sin(angle)],across=[-along[2],0,along[0]];
    const rand=seeded(seed),offset=rand()*6,waves=2.4+rand()*2.1,cols=38,rows=6;
    const vertices=[],roof=[];
    function edge(u,v){
      const wave=u*TAU*waves+offset+.44*v+.37*Math.sin(u*8.5);
      const ridge=.093*Math.sin(wave)+.021*Math.sin(2*wave+.31);
      return add(add(origin,mul(along,(u-.5)*width)),mul(across,width*ridge*(.46+.7*v)+v*.12));
    }
    for(let i=0;i<=cols;i++){
      const u=i/cols,axis=edge(u,0);
      // Follow the real sloping roof along the entire attachment of the drapery.
      const start=add(axis,[0,-Math.min(height+1.4,3.3),0]);
      const hit=field(...start)>0 ? wallPoint(start,[0,1,0],field,4.8) : null;
      const embed=hit && [.07,.035,.012].find(rise=>field(hit[0],hit[1]+rise,hit[2])<0);
      roof.push(embed?hit[1]+embed:null);
    }
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows;
      const rim=Math.pow(Math.sin(u*Math.PI),.61)*(.76+.22*Math.cos(u*13+offset));
      const q=edge(u,v);
      q[1]=roof[i]-(.07+height*(.10+rim))*v;
      vertices.push(q);
    }
    const idx=(i,j)=>j*(cols+1)+i;
    const normals=vertices.map((p,i)=>{
      const x=i%(cols+1),y=Math.floor(i/(cols+1));
      const du=sub(vertices[idx(Math.min(cols,x+1),y)],vertices[idx(Math.max(0,x-1),y)]);
      const dv=sub(vertices[idx(x,Math.min(rows,y+1))],vertices[idx(x,Math.max(0,y-1))]);
      return norm(cross(du,dv));
    });
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const a=idx(i,j),b=a+1,c=a+cols+1,d=c+1;
      if(roof[i]===null || roof[i+1]===null)continue;
      for(const n of [a,b,c,b,d,c])out.push(...vertices[n],...normals[n],13.56+.87*Math.floor(n/(cols+1))/rows);
    }
  }

  function formations(out,nodes,links,field) {
    const rng=seeded(240779);
    const axes=[[1,0,0],[0,1,0],[0,0,1]];
    // Fragments of wall stone settle on top of the larger blocks in the sump.
    const gravel=seeded(784);
    for(let i=0;i<48;i++){
      const a=i*2.39996,r=1.43*Math.sqrt((i+.5)/48);
      const x=r*Math.cos(a),z=-2+r*Math.sin(a),width=.08+.17*gravel();
      const base=footing([x,-17,z],field,3,width*1.6);
      if(base)boulder(out,add(base,[0,-width*.06,0]),[width*1.18,width*(.44+gravel()*.31),width*.76],854+i,6.58+.83*gravel());
    }
    for(const [a,b] of links) {
      const av=xyz(a), bv=xyz(b), distance=Math.hypot(...sub(bv,av));
      // Broken roof panels end in broad bare fracture faces. Mineral pendants cluster in
      // the older flooded rooms where they also act as landmarks.
      const decorated=['vault','dome','bellRoom','springHall','moon'].some(id=>a.id===id||b.id===id);
      const n=decorated?Math.max(3,Math.floor(distance*.95)):Math.floor(distance*.26);
      for(let k=0;k<n;k++){
        const t=(k+rng())/n, rad=a.r+(b.r-a.r)*t, start=mix(av,bv,t);
        if(rad<1.0 || start[1]>-6.3)continue;
        const ceiling=rng()<.57;
        const angle=rng()*TAU;
        const dir=norm([Math.cos(angle)*(.22+rng()),ceiling?.9:-.86,Math.sin(angle)*(.22+rng())]);
        const p=wallPoint(start,dir,field,rad*3+4);if(!p)continue;
        if(ceiling && !decorated)continue;
        if(ceiling) {
          if(rad>2.9 && rng()<.42 && (a.id==='vault'||b.id==='cathedral'||a.id==='springHall'||a.y>-16)){
            curtain(out,add(p,[0,.16,0]),.8+rng()*1.4,.6+rng()*1.25,angle,Math.floor(rng()*999999),field);continue;
          }
          const count=1+Math.floor(rng()*3);
          for(let j=0;j<count;j++){
            const width=Math.min(.48,rad*.1)*(.4+rng()), height=width*(1.6+2*rng());
            const top=wallPoint([p[0]+j*.17,p[1]-.38,p[2]+j*.05],[0,1,0],field,1.7);
            if(!top)continue;
            const c=add(top,[0,width*.20,0]);
            ringTube(out,[c,add(c,[.045,-height*.34,0]),add(c,[.06,-height*.78,-.02]),add(c,[.04,-height,0])],
              [width,width*.67,width*.22,.009],7,0);
          }
        }else{
          const size=.08+rng()*Math.min(.32,rad*.09);
          const seed=Math.floor(rng()*999999);
          const base=footing(add(p,[0,.40,0]),field,1.8,size*1.7);
          if(base)boulder(out,add(base,[0,-size*.09,0]),[size*1.7,size*.72,size*1.2],seed);
        }
      }
    }
  }

  function entrancePlants(out,field){
    const rand=seeded(64091);
    // Ribbon leaves are rooted in shallow shelves around the pool and its light slot.
    for(const [cx,y,cz,r,reach] of [[0,-1.2,-2,5.9,4.4],[0,-4.6,1.2,3.2,3.5],[7.4,-9.6,7.4,3.3,4.1]]){
      for(let patch=0;patch<22;patch++){
        const t=rand()*TAU,dist=(.51+.49*rand())*r;
        const x=cx+Math.sin(t)*dist,z=cz+Math.cos(t)*dist;
        const mother=footing([x,y,z],field,reach,.18);
        if(!mother)continue;
        for(let j=0;j<3;j++){
          const tip=[x+(rand()-.5)*.92,mother[1]+.52,z+(rand()-.5)*.92];
          const root=footing(tip,field,1.3,.09);
          if(!root)continue;
          const height=.25+rand()*.32,orientation=rand()*TAU;
          for(let blade=0;blade<4;blade++){
            const a=orientation+blade*2.39+.34*rand(),spread=.09+rand()*.22,h=height*(.47+.57*rand());
            const flow=[.09+Math.cos(a)*spread,0,.07+Math.sin(a)*spread];
            const width=.011+rand()*.022,side=[-Math.sin(a)*width,0,Math.cos(a)*width];
            const ribs=[];
            for(let k=0;k<=4;k++){
              const v=k/4,p=add(root,[flow[0]*v*v,h*v-.05,flow[2]*v*v]);
              const w=Math.sin(.04+v*(Math.PI-.08));
              ribs.push([sub(p,mul(side,w)),add(p,[.011*w,.012*w,.002*w]),add(p,mul(side,w))]);
            }
            for(let k=0;k<4;k++)for(let face=0;face<2;face++){
              const A=ribs[k],B=ribs[k+1],m=21+face*.20+k*.11;
              triangle(out,A[face],A[face+1],B[face],m);triangle(out,A[face+1],B[face+1],B[face],m);
            }
          }
        }
      }
    }
  }

  function courtyard(out,foregroundOnly=false){
    const quad=(a,b,c,d,m)=>{triangle(out,a,b,c,m);triangle(out,a,c,d,m);};
    const level=.56;
    const point=(r,a,y)=>[r*Math.sin(a),y,r*Math.cos(a)-2];
    if(!foregroundOnly)for(let i=0;i<80;i++){
      const a=i*TAU/80,b=(i+1)*TAU/80;
      quad(point(1.58,a,level),point(1.58,b,level),point(110,b,level),point(110,a,level),32);
      quad(point(1.58,a,1.12),point(1.58,b,1.12),point(1.99,b,1.12),point(1.99,a,1.12),33);
      for(const r of [1.58,1.99])quad(point(r,a,level-.15),point(r,b,level-.15),point(r,b,1.12),point(r,a,1.12),33);
    }
    function box(x,y,z,w,h,d,m){
      const corners=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([X,Z])=>[x+X,y,z+Z]);
      const roof=corners.map(([X,Y,Z])=>[X,Y+h,Z]);
      for(let i=0;i<4;i++){const j=(i+1)%4;quad(corners[i],corners[j],roof[j],roof[i],m);}
      quad(...roof,m);
    }
    function house(x,z,w,d,h,shutters){
      box(x,level,z,w,h,d,34);
      const eave=level+h;
      for(const side of [-1,1]){
        quad([x-w-.34,eave-.12,z+side*(d+.38)],[x+w+.34,eave-.12,z+side*(d+.38)],
          [x+w+.34,eave+1.18,z],[x-w-.34,eave+1.18,z],35);
        triangle(out,[x+side*w,eave,z-d],[x+side*w,eave,z+d],[x+side*w,eave+1.18,z],34);
        for(const offset of [-.64,.58]){
          const wx=x+offset*w,wz=z+side*(d+.035);
          box(wx,level+.91,wz,.40,.78,.034,36);
          box(wx,level+.87,wz,.48,.055,.098,61);
          box(wx,level+.91,wz+.04*side,.025,.78,.025,61);
          box(wx,level+1.31,wz+.045*side,.40,.025,.025,61);
          if(shutters)for(const sign of [-1,1])
            box(wx+.56*sign,level+.91,wz,.155,.77,.058,60);
        }
      }
      box(x,level,z-d-.05,.42,1.83,.04,36);
      box(x,level,z-d-.24,.54,.12,.22,61);
      box(x+w*.57,eave+.6,z+.08,.22,.99,.28,34);
      box(x+w*.57,eave+1.55,z+.08,.28,.12,.34,35);
    }
    house(-6,5,2.5,1.9,2.7,true);house(2.2,10,3.1,2,2.9,false);
    house(9,5,2.9,1.8,2.55,true);house(-11,-3,2,3,2.6,false);

    // The overflow followed the cart rut to the miller's doorstep. Only the
    // exposed crowns of the old cobbles stand above the damp ground.
    const stones=seeded(19167);
    for(let i=0;i<13;i++){
      const z=.22+i*.52,x=.27*z+.39*Math.sin(z*.78);
      for(const side of [-1,1]){
        if(stones()<.17)continue;
        const tread=.14+stones()*.23;
        boulder(out,[x+side*(.48+stones()*.27),level-.085,z+.12*stones()],
          [tread*1.38,.15+stones()*.04,tread],111+i*2+side,61);
      }
    }
    // Sagging rails, a stile, and a drying blanket frame the far end of the yard.
    const posts=[[-4.6,2.90],[-3.0,4.15],[-1.45,5.15]];
    for(const [x,z] of posts)
      ringTube(out,[[x,level-.09,z],[x+.045,level+1.11,z-.02]],[.067,.058],7,62);
    for(let i=1;i<posts.length;i++){
      const [x,z]=posts[i-1],[X,Z]=posts[i];
      for(const y of [.36,.74])
        ringTube(out,[[x,level+y,z],[(x+X)/2,level+y-.055,(z+Z)/2],[X,level+y+.02,Z]],
          [.049,.054,.047],6,62);
    }
    const cloth=(u,v,front)=>{
      const ripple=Math.sin(22*u+.5*v)*.05*v;
      return [-4.34+1.08*u+ripple,level+.76-.50*v-.045*Math.sin(Math.PI*u),
        3.10+.83*u+(front?.08:-.065)+.03*Math.sin(15*u)*v];
    };
    for(let i=0;i<14;i++){
      const a=i/14,b=(i+1)/14;
      for(const front of [true,false])quad(cloth(a,0,front),cloth(b,0,front),cloth(b,1,front),cloth(a,1,front),63);
      quad(cloth(a,0,false),cloth(b,0,false),cloth(b,0,true),cloth(a,0,true),63);
    }
    for(const [x,z,h,coat] of [[-2.55,-.6,1.71,37],[1.9,.20,1.64,38],[3.2,-1.1,1.78,39],[-3.45,-2.0,1.46,38]]){
      const f=norm([-x,0,-2-z]),r=[f[2],0,-f[0]];
      const at=(w,y,d)=>[x+r[0]*w+f[0]*d,level+y*h,z+r[2]*w+f[2]*d];
      for(const sign of [-1,1]){
        ringTube(out,[at(.11*sign,.06,0),at(.09*sign,.50,0)],[.088,.105],8,36);
        ellipsoid(out,at(sign*.11,.045,.06),axes,[.10,.068,.16],36,9);
        ringTube(out,[at(.19*sign,.78,0),at(.23*sign,.63,.07),at(.17*sign,.53,.13)],[.10,.079,.064],8,coat);
        ellipsoid(out,at(.17*sign,.52,.13),axes,[.058,.085,.061],40,8);
      }
      ringTube(out,[at(0,.45,0),at(0,.66,0),at(0,.80,0),at(0,.83,0)],[.23,.21,.234,.115],10,coat);
      ellipsoid(out,at(0,.92,0),axes,[.144,.172,.136],40,12);
      ellipsoid(out,at(0,.98,-.012),axes,[.153,.103,.146],36,12);
      for(const sign of [-1,1]){
        ellipsoid(out,at(sign*.045,.927,.122),[r,[0,1,0],f],[.011,.009,.009],36,7);
        ringTube(out,[at(sign*.068,.942,.116),at(sign*.029,.945,.131)],[.008,.006],5,36);
      }
      ringTube(out,[at(-.10,.806,.14),at(0,.757,.205),at(.10,.806,.14)],[.021,.024,.021],6,34);
      for(const y of [.56,.63,.71])ellipsoid(out,at(0,y,.218),axes,[.013,.013,.012],36,7);
      if(coat===37){
        ringTube(out,[at(0,.996,0),at(0,1.01,0),at(0,1.075,0)],[.31,.28,.045],16,44);
        const bx=x-.48,bz=z+.13;
        ringTube(out,[[bx,.57,bz],[bx,.91,bz]],[.14,.20],12,36);
        ringTube(out,[[bx-.18,.90,bz],[bx-.11,1.13,bz],[bx+.11,1.13,bz],[bx+.18,.90,bz]],[.013,.014,.014,.013],6,33);
      }
      ellipsoid(out,at(0,.91,.132),axes,[.032,.042,.032],40,8);
    }
    if(foregroundOnly)return;
    for(let i=0;i<100;i++){
      const a=i*TAU/100,b=(i+1)*TAU/100;
      const crest=t=>4+4*Math.pow(.5+.5*Math.sin(t*7+.6*Math.sin(t*3)),3)+2*Math.cos(t*5);
      quad(point(56,a,.5),point(56,b,.5),point(56,b,crest(b)),point(56,a,crest(a)),17);
    }
    const rand=seeded(9231);
    for(let i=0;i<58;i++){
      const a=rand()*TAU,r=16+rand()*33,x=Math.cos(a)*r,z=Math.sin(a)*r,h=3+rand()*5;
      ringTube(out,[[x,level,z],[x+.14,h,z]],[.22,.10],8,36);
      ellipsoid(out,[x,h,z],axes,[2.4,1.8,2.2],19,9);
    }
  }

  function siteChunks(world,field){
    const vertices=ExpeditionScenery.build(world,field,{triangle,ringTube,ellipsoid,wallPoint,footing,seeded,axes});
    return propChunks(vertices);
  }

  function propChunks(vertices){
    const bins=new Map();
    for(let i=0;i<vertices.length;i+=21){
      const x=Math.floor(vertices[i]/6),y=Math.floor(vertices[i+1]/6),z=Math.floor(vertices[i+2]/6),key=binId(x,y,z);
      let chunk=bins.get(key);
      if(!chunk){chunk={center:[x*6+3,y*6+3,z*6+3],radius:0,data:[]};bins.set(key,chunk);}
      for(let j=i;j<i+21;j+=7){
        const dx=vertices[j]-chunk.center[0],dy=vertices[j+1]-chunk.center[1],dz=vertices[j+2]-chunk.center[2];
        chunk.radius=Math.max(chunk.radius,dx*dx+dy*dy+dz*dz);
        for(let k=0;k<7;k++)chunk.data.push(vertices[j+k]);
      }
    }
    return Array.from(bins.values(),chunk=>({center:chunk.center,radius:Math.sqrt(chunk.radius)+.13,data:new Float32Array(chunk.data)}));
  }

  function outerTerrain(out,world){
    const step=CHUNK_METERS/3;
    const point=(i,k)=>[i*step,world.height(i*step,k*step),k*step];
    for(let i=-59;i<59;i++)for(let k=-59;k<59;k++){
      if(i>=-12&&i<12&&k>=-12&&k<12)continue;
      const a=point(i,k),b=point(i+1,k),c=point(i+1,k+1),d=point(i,k+1);
      triangle(out,a,d,b,0);triangle(out,b,d,c,0);
    }
    // Join the coarse landscape to the fine shore along each boundary edge.
    for(let i=-12;i<12;i++)for(const side of [-12,12])for(const swap of [false,true]){
      const p=t=>swap?point(side,t):point(t,side);
      const a=p(i),b=p(i+1);
      for(let j=0;j<5;j++){
        const t=j/5,u=(j+1)/5;
        triangle(out,mix(a,b,t),p(i+t),p(i+u),0);
        triangle(out,mix(a,b,t),p(i+u),mix(a,b,u),0);
      }
    }
  }

  function rockTexture(gl) {
    const size=256, rng=seeded(8300);
    const levels=[4,8,16,32,64,128,256].map(n=>({n,v:Float32Array.from({length:n*n},rng)}));
    const value=(x,y,{n,v})=>{
      const xx=x/size*n, yy=y/size*n;
      const ix=Math.floor(xx),iy=Math.floor(yy);
      let fx=xx-ix,fy=yy-iy;
      fx*=fx*(3-2*fx);fy*=fy*(3-2*fy);
      const g=(a,b)=>v[((iy+b)%n)*n+(ix+a)%n];
      return (g(0,0)*(1-fx)+g(1,0)*fx)*(1-fy)+(g(0,1)*(1-fx)+g(1,1)*fx)*fy;
    };
    const heights=new Float32Array(size*size), data=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      let h=0,a=.36;
      for(const lev of levels){h+=value(x,y,lev)*a;a*=.76;}
      heights[y*size+x]=h;
    }
    const h=(x,y)=>heights[((y+size)%size)*size+(x+size)%size];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      data[i]=clamp(128+1250*(h(x+1,y)-h(x-1,y)),0,255);
      data[i+1]=clamp(128+1250*(h(x,y+1)-h(x,y-1)),0,255);
      data[i+2]=clamp((h(x,y)-.37)*290,0,255);data[i+3]=255;
    }
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);return tex;
  }

  const transform=`
    uniform vec3 eye,forward,rightward,upward;
    uniform vec2 lens;
    vec4 project(vec3 p){
      vec3 v=p-eye;
      float d=dot(v,forward);
      return vec4(vec2(dot(v,rightward),dot(v,upward))*lens,d*1.00072-.09,d);
    }`;
  const vertex=`
    attribute vec3 position,normal;
    attribute float material;
    uniform float shift,clock;
    varying vec3 P,N;
    varying float M;
    ${transform}
    void main(){P=position+vec3(0.,shift,0.);
      if(material>=45.&&material<46.)P.xz+=vec2(.08,.052)*fract(material)*sin(clock*1.15+position.z*.72+position.y*.64);
      N=normal;M=material;gl_Position=project(P);}`;
  const fragment=`
    precision highp float;
    uniform sampler2D stone,photoColor,photoNormal,photoRelief,torchDepth;
    uniform vec3 eye,forward,rightward,upward,entryLamp,torchPos;
    uniform float shadowReady,siteType,observer;
    uniform sampler2D surfaceChart,bellView; uniform float bellReady; uniform vec2 lens;
    uniform vec3 subjectA,subjectB;
    uniform int cloudCount;
    uniform vec4 cloudShape[12];
    uniform float cloudMass[12];
    uniform vec4 pocket,deposit; uniform float pocketTop;
    uniform float clock,exposure,photoReady,silt,dry;
    varying vec3 P,N;
    varying float M;
    float g(vec2 uv){return texture2D(stone,uv).b;}
    float outcrop(vec3 center,vec3 span){
      vec3 delta=(P-center)/span;
      return 1.-smoothstep(.32,1.,dot(delta,delta));
    }
    // Sediment sorts unevenly along a bed. Stagger and warp its rows before
    // choosing individual clasts so their centres never form a square grid.
    vec2 clast(vec2 uv){
      uv+=vec2(.36*sin(uv.y*1.32+sin(uv.x*.52)),.30*sin(uv.x*1.59+uv.y*.43));
      uv.x+=.5*mod(floor(uv.y),2.);
      vec2 cell=floor(uv),local=fract(uv)-.5;
      float seed=fract(sin(dot(cell,vec2(63.43,17.17)))*4958.31);
      vec2 shift=.17*sin(vec2(4.7,9.8)*seed+cell.yx);
      local-=shift;
      local.x+=local.y*(.69-seed);
      float radius=length(local*vec2(.92,1.13+.34*seed));
      return vec2(radius/(.07+.23*seed),seed);
    }
    // Integrate a soft density profile along the viewing ray, ending at the rock.
    vec2 suspended(vec3 v,float end){
      vec3 ray=v*vec3(1.,1.55,1.);
      float speed=dot(ray,ray);vec2 total=vec2(0.);
      for(int i=0;i<12;i++){
        if(i>=cloudCount)break;
        vec4 shape=cloudShape[i];
        vec3 delta=(eye-shape.xyz)*vec3(1.,1.55,1.);
        float mid=-dot(delta,ray)/speed,r2=shape.w*shape.w;
        vec3 closest=delta+ray*mid;
        float h2=(r2-dot(closest,closest))/speed;
        if(h2<=0.)continue;
        float h=sqrt(h2),a=max(-h,-mid),b=min(h,end-mid);
        if(a>=b)continue;
        vec3 eddy=eye+v*(mid+(a+b)*.5);
        vec2 uv=eddy.xz*.15+eddy.y*vec2(.10,.22);
        float swirl=g(uv+vec2(.2*g(uv*.53-clock*.0004),clock*.0007));
        float curl=smoothstep(.29,.72,swirl*.76+.24*g(uv*2.3+swirl*.31));
        float local=cloudMass[i]*(.41+.99*curl)*speed/r2*(b-a)*(h2-(a*a+a*b+b*b)/3.);
        total+=vec2(local,local*(.31+.77*curl)/(1.+.035*max(0.,mid)));
      }
      return total;
    }
    vec3 materialSample(sampler2D tex,vec2 X,vec2 Y,vec2 Z,vec3 weights){
      return texture2D(tex,X).rgb*weights.x+texture2D(tex,Y).rgb*weights.y+texture2D(tex,Z).rgb*weights.z;
    }
    float shadowTap(vec2 uv,float depth){
      vec2 packedDepth=texture2D(torchDepth,uv).rg;
      float blocker=32.*(packedDepth.x+packedDepth.y/255.);
      return smoothstep(depth-.038,depth+.018,blocker);
    }
    float torchVisibility(vec3 ray,float incidence){
      float z=dot(ray,forward);
      if(shadowReady<.5 || z<.10 || z>31.)return 1.;
      vec2 uv=.5+.5*vec2(dot(ray,rightward),dot(ray,upward))/(z*.88);
      if(any(lessThan(uv,vec2(.003)))||any(greaterThan(uv,vec2(.997))))return 1.;
      float bias=.035+(.010*z+.009)/max(.16,incidence);
      vec2 tap=vec2(.76/512.,.76/512.);
      return .16+.21*(shadowTap(uv-tap,z-bias)+shadowTap(uv+tap,z-bias)
        +shadowTap(uv+vec2(tap.x,-tap.y),z-bias)+shadowTap(uv+vec2(-tap.x,tap.y),z-bias));
    }
    vec3 sky(vec3 v){
      float clouds=g(v.xz/(abs(v.y)+.28)*.18+clock*.00019);
      float sun=pow(max(0.,dot(v,normalize(vec3(-.46,.48,.64)))),55.);
      vec3 base=mix(vec3(.77,.82,.77),vec3(.23,.48,.59),smoothstep(-.05,.83,v.y));
      if(siteType>2.5)base=mix(vec3(.85,.68,.56),vec3(.32,.43,.51),smoothstep(-.1,.76,v.y));
      else if(siteType>1.5)base=mix(vec3(.86,.93,.96),vec3(.33,.54,.72),smoothstep(-.1,.74,v.y));
      return mix(base,vec3(.87,.88,.81),smoothstep(.36,.75,clouds)*.52)+vec3(.21,.16,.09)*sun;
    }
    vec3 waterFog(vec3 v){
      float a=clamp(.54+.45*v.y,0.,1.);
      if(siteType>2.5)return mix(vec3(.013,.023,.029),vec3(.053,.071,.078),a);
      if(siteType>1.5)return mix(vec3(.009,.038,.074),vec3(.030,.12,.18),a);
      if(siteType>.5)return mix(vec3(.011,.057,.064),vec3(.029,.139,.148),a);
      return mix(vec3(.009,.035,.049),vec3(.026,.091,.111),a);
    }
    float groundHeight(vec2 p){return texture2D(surfaceChart,clamp(p/192.+.5,0.,1.)).r*52.-12.;}
    float wetDepth(vec3 direction,float depth){
      float wet=depth;
      if(eye.y>=0. && P.y>=0.)return 0.;
      if(eye.y>0. || P.y>0.)wet*=clamp(-min(eye.y,P.y)/max(abs(P.y-eye.y),.001),0.,1.);
      if(pocket.w<=0. || max(P.y,eye.y)<=pocket.y || min(P.y,eye.y)>=pocketTop)return wet;

      // Clip the segment against the air volume. Its lateral and upper boundaries
      // are inside the walls; only the horizontal interface is exposed to the eye.
      vec2 delta=eye.xz-pocket.xz;
      float near=0.,far=depth,side=dot(direction.xz,direction.xz);
      if(side>.000001){
        float mid=-dot(delta,direction.xz)/side;
        float spanSq=mid*mid+(pocket.w*pocket.w-dot(delta,delta))/side;
        if(spanSq<=0.)return wet;
        float span=sqrt(spanSq);
        near=max(near,mid-span);far=min(far,mid+span);
      }else if(dot(delta,delta)>pocket.w*pocket.w)return wet;
      if(abs(direction.y)>.00001){
        float surface=(pocket.y-eye.y)/direction.y,lid=(pocketTop-eye.y)/direction.y;
        near=max(near,min(surface,lid));far=min(far,max(surface,lid));
      }
      return max(0.,wet-max(0.,far-near));
    }
    void main(){
      vec3 ray=P-eye;float d=length(ray);vec3 v=ray/max(d,.0001);float t=mod(clock,1000.);
      if(siteType<.5 && M<.5 && P.y>.55 && distance(P.xz,vec2(0.,-2.))<2.2)discard;
      if(M>9.5&&M<10.5){gl_FragColor=vec4(sky(v),1.);return;}
      if(M>16.5&&M<18.5){
        float noise=g(P.xz*.025+P.y*.055)+.35*g(P.xy*.11);
        vec3 ridge=mix(vec3(.16,.23,.19),vec3(.30,.37,.29),noise);
        gl_FragColor=vec4(mix(ridge,vec3(.55,.64,.62),M>17.5?.64:.37),1.);return;
      }
      if(M>8.5&&M<9.5){
        bool cave=P.y<-1.;
        vec2 uv=P.xz;
        vec2 n1=texture2D(stone,uv*.20+vec2(t*.005,-t*.003)).rg-0.5;
        vec2 n2=texture2D(stone,uv*.70+vec2(-t*.0063,t*.004)).rg-0.5;
        vec3 n=normalize(vec3(n1.x*.21+n2.x*.08,1.,n1.y*.21+n2.y*.08));
        float fres=pow(1.-max(.0,abs(dot(v,n))),4.8),sheen=pow(max(0.,dot(reflect(v,n),normalize(vec3(-.46,.48,.64)))),120.);
        vec3 reflected=reflect(v,eye.y>=P.y?n:-n);
        vec3 col;
        if(cave){
          float incidence=abs(dot(v,n));
          bool below=eye.y<P.y;
          float mirror=below?1.-smoothstep(.61,.74,incidence):fres;
          float ripple=g(uv*.75+n1+t*.006);
          float patch=g(reflected.xz*.82+P.xz*.11);
          vec3 tint=below?vec3(.046,.098,.096):vec3(.055,.13,.132);
          col=mix(tint,vec3(.13,.16,.135)*(.55+.70*patch),mirror);
          float glint=pow(max(0.,dot(reflected,-forward)),18.);
          col+=vec3(.34,.32,.24)*glint*(.5+.8*ripple)*exposure/(1.+.14*d*d);
          float power=max(.018+exposure,.85*observer);
          col*=power;
          if(bellReady>.5){
            // Reflect the visible rock and its torch-lit patches. At the screen
            // boundary fade back to the dim, off-screen part of the chamber.
            vec3 waveN=normalize(n+vec3(.040*sin(uv.x*5.5+uv.y*2.4-t*.9),
              0.,.045*cos(uv.y*5.1-uv.x*1.85+t*.8)));
            vec3 probe=ray+reflect(v,waveN)*max(1.5,pocket.w*.70);
            vec2 q=.5+.5*lens*vec2(dot(probe,rightward),dot(probe,upward))/max(.01,dot(probe,forward));
            vec2 edge=min(q,1.-q);
            float visible=smoothstep(.01,.14,min(edge.x,edge.y))*step(.05,dot(probe,forward));
            vec3 wall=texture2D(bellView,clamp(q,0.,1.)).rgb;
            col=mix(col,wall*vec3(.78,.91,.92),visible*(.28+.66*mirror));
          }
          gl_FragColor=vec4(col,.17+.73*mirror);return;
        }else{
          float horizon=.12+.20*g(vec2(atan(reflected.z,reflected.x)*.50,.43));
          float foliage=smoothstep(horizon-.055,horizon+.035,reflected.y);
          vec3 bank=mix(vec3(.083,.15,.116),vec3(.18,.24,.19),g(uv*.038+reflected.xz*.33));
          col=mix(vec3(.032,.195,.186),mix(bank,sky(reflected),foliage),.14+.85*fres);
          if(siteType>.5){
            vec3 base=siteType<1.5?vec3(.025,.24,.23):siteType<2.5?vec3(.055,.20,.32):vec3(.075,.12,.115);
            col=mix(base,sky(reflected),.18+.80*fres);
            col+=.030*(n1.x+n1.y)*vec3(.62,1.,1.);
          }
          col+=vec3(1.,.9,.62)*sheen*.43;
        }
        if(eye.y<P.y){
          float windowLight=smoothstep(.58,.82,v.y);
          col=mix(col,mix(vec3(.07,.30,.34),vec3(.62,.88,.89),windowLight),.76);
        }
        if(!cave && siteType>.5 && eye.y<P.y){
          float transmission=exp(-d*.081);
          col=mix(waterFog(v),col,transmission);
          gl_FragColor=vec4(col,1.-.20*transmission);return;
        }
        gl_FragColor=vec4(col,.32+fres*.57);return;
      }
      vec3 n=normalize(N),geometric=n;
      vec3 w=pow(abs(n),vec3(5.));w/=max(dot(w,vec3(1.)),.001);
      // The vertical axes of both wall projections follow the same geological bed.
      vec3 rockP=P+vec3(.08*P.y,.09*P.x-.061*P.z,0.);
      vec2 X=rockP.zy*.40,Y=rockP.xz*.40+.379,Z=rockP.xy*.40+.733;
      vec3 a=texture2D(stone,X*.48).rgb,b=texture2D(stone,Y*.48).rgb,c=texture2D(stone,Z*.48).rgb;
      float mineral=dot(vec3(a.b,b.b,c.b),w);
      float coarse=g(P.xz*.047+P.y*vec2(.029,.061)),fine=g(P.xz*.73+P.y*vec2(.17,.49));
      vec3 albedo;float wetRock=.7,occlusion=1.,roughness=.78;
      if(M>18.5&&M<19.5){
        float holes=g(P.xz*1.28+P.y*vec2(.52,.87))+.44*g(P.xy*.76+P.z*.45);
        if(holes<.37)discard;
        vec3 leaf=mix(vec3(.071,.126,.080),vec3(.33,.372,.197),clamp((holes-.42)*1.6,0.,1.));
        vec3 day=normalize(vec3(-.4,.75,.38));float brightness=.60+.46*abs(dot(normalize(N),day));
        gl_FragColor=vec4(mix(leaf*brightness,vec3(.64,.70,.66),min(.52,d*.011)),1.);return;
      }
      bool limestone=M<.5 || (M>6.5&&M<7.5) || (M>13.5&&M<14.5);
      if(limestone && siteType>.5){
        float shelf=groundHeight(P.xz),airside=smoothstep(-.55,.08,P.y);
        vec3 bump=vec3((b.g-.5)*w.y+(c.r-.5)*w.z,(a.r-.5)*w.x+(c.g-.5)*w.z,(a.g-.5)*w.x+(b.r-.5)*w.y);
        float grain=.5,rockDetail=.7;
        if(photoReady>.5 && (siteType<1.5 || siteType>2.5)){
          vec3 texel=materialSample(photoColor,X,Y,Z,w);
          grain=dot(texel,vec3(.27,.55,.18));
          vec3 relief=materialSample(photoRelief,X,Y,Z,w);
          rockDetail=clamp(relief.g*1.3-.24,.46,1.);
          vec3 nx=texture2D(photoNormal,X).rgb*2.-1.,ny=texture2D(photoNormal,Y).rgb*2.-1.,nz=texture2D(photoNormal,Z).rgb*2.-1.;
          bump+=w.x*vec3(0.,nx.y,nx.x)+w.y*vec3(ny.x,0.,ny.y)+w.z*vec3(nz.x,nz.y,0.);
        }
        if(siteType<1.5){
          float bed=P.y+.17*P.x-.12*P.z+.24*(coarse-.5);
          bed=.55*bed+.34*sin(.86*bed)+.17*sin(1.77*bed)+.045*fine;
          float stratum=1.-smoothstep(.022,.14,abs(fract(bed)-.5));
          albedo=mix(vec3(.16,.21,.20),vec3(.69,.68,.51),clamp(.84*grain+.32*coarse+.22*fine,0.,1.))*(1.-(.12+.20*coarse)*stratum);
          float washed=(1.-smoothstep(.0,1.3,abs(P.y+.12)))*smoothstep(.16,.72,coarse+fine*.38);
          albedo=mix(albedo,vec3(.115,.146,.094),washed*.77);
          float algae=smoothstep(-1.3,.2,P.y-shelf)*smoothstep(-.24,.75,n.y)*(1.-smoothstep(-.22,.92,P.y))*smoothstep(.32,.70,coarse+.27*fine);
          albedo=mix(albedo,vec3(.14,.21,.066)*(.79+.54*fine),algae*.75);
          float sand=smoothstep(.70,.97,n.y)*smoothstep(.45,.73,coarse+.11*mineral);
          albedo=mix(albedo,vec3(.59,.55,.39)*(.77+.52*fine),sand*.80);
          // The air-exposed face carries broken ochre beds and vertical tear seams.
          float dryFace=smoothstep(-.3,1.4,P.y);
          float broken=g(P.xz*.038+vec2(.19,.52));
          float runout=g(vec2(.24*P.x-.18*P.z,.036*P.y)+.29*broken);
          float film=smoothstep(.48,.65,runout+.15*fine)*smoothstep(.5,2.2,P.y);
          vec3 sandstone=mix(vec3(.31,.225,.155),vec3(.73,.60,.39),.23+.45*grain+.29*coarse);
          sandstone*=.80+.22*broken+.12*fine;
          sandstone=mix(sandstone,vec3(.22,.238,.17)*(.74+.38*grain),.53*film);
          float turf=smoothstep(.41,.87,geometric.y)*smoothstep(1.6,3.7,P.y)*smoothstep(.32,.60,broken+.24*coarse);
          albedo=mix(albedo,mix(sandstone,vec3(.24,.31,.15)*(.67+.47*coarse),turf*.81),dryFace*.95);
          roughness=.69;occlusion=rockDetail;
          // East shore cobble lag lithified in buff sandstone; iron-rich cross beds
          // crop out in the deep tidal run. Both fabric and torch response change.
          float gravel=outcrop(vec3(19.,-15.,28.),vec3(18.,12.,22.))*(1.-airside);
          vec2 pebble=clast(vec2((P.x*.73+P.z*.62)*3.6,(P.y+.17*P.x-.11*P.z)*4.2)+coarse*.38);
          float gravelBed=smoothstep(.22,.69,coarse+.16*sin(3.4*bed+.62*mineral));
          float rounded=(1.-smoothstep(.54,1.15,pebble.x))*gravelBed;
          vec3 matrix=mix(albedo,vec3(.57,.46,.31)*(.51+.35*fine+.49*grain),.59);
          vec3 stoneHue=mix(vec3(.26,.25,.21),vec3(.55,.51,.41),pebble.y);
          albedo=mix(albedo,mix(matrix,stoneHue*(.54+.56*grain),rounded),gravel*.89);
          occlusion*=1.-gravel*gravelBed*.19*(1.-smoothstep(.06,.29,abs(pebble.x-.97)));
          roughness=mix(roughness,.91-.43*rounded,gravel);
          float rust=outcrop(vec3(6.,-25.,64.),vec3(18.,10.,17.))*(1.-airside);
          float bedIndex=floor((P.y+.12*P.x)*.64+.16*coarse);
          float lamina=.5+.5*sin((P.y-.29*P.z+.15*P.x)*12.+3.8*sin(P.z*.22+bedIndex)+coarse*2.9);
          vec3 crossbed=mix(vec3(.29,.112,.065),vec3(.73,.46,.25),.29+.50*lamina+.16*grain);
          albedo=mix(albedo,crossbed,rust*.87);
          bump*=1.-.36*rust;

        }else if(siteType<2.5){
          float fold=P.y*.60+.14*P.x-.11*P.z+.84*sin(P.z*.17+P.x*.058)+coarse*.57;
          float thread=1.-smoothstep(.012,.11,abs(fract(fold)-.5));
          float drawn=g(vec2((P.x+P.z)*.075+fold*.24,fold*1.15));
          albedo=mix(vec3(.066,.27,.42),vec3(.40,.73,.80),.23+.47*coarse+.24*drawn);
          albedo+=vec3(.13,.16,.17)*thread*smoothstep(.22,.74,drawn);
          // An upper reach traps strings of bubbles; the lower water-cut ice has
          // dark blue, elongated scoops. Keep both exposures of ash legible.
          float milky=outcrop(vec3(-21.,-13.,36.),vec3(16.,9.,17.))*(1.-airside);
          float ribbon=.5+.5*sin((P.y+.31*P.x-.23*P.z+.43*sin(.22*P.z))*5.+.9*drawn);
          albedo=mix(albedo,vec3(.54,.72,.77)*(.73+.25*ribbon+.16*mineral),milky*.79);
          float scourZone=outcrop(vec3(-4.,-30.,52.),vec3(17.,12.,18.));
          vec2 flow=vec2(P.x*.78+P.z*.42,P.y-.24*P.z+.13*P.x);
          float meltDepth=g(flow*vec2(.056,.22)+vec2(.24*coarse,.18*drawn));
          float slip=g(flow*vec2(.023,.33)+meltDepth*.31);
          // A melted lip catches light on one side and fades along the flow.
          float crest=(1.-smoothstep(.014,.105,abs(meltDepth-.49)))*smoothstep(.34,.68,slip);
          vec3 scouredIce=mix(albedo,vec3(.056,.236,.36)*(.71+.53*meltDepth),.67);
          albedo=mix(albedo,scouredIce+vec3(.03,.067,.076)*crest,scourZone);
          bump+=scourZone*vec3(.06,.17,.09)*(meltDepth-.5+crest*.5);
          // Small lenses of trapped air follow the folded layers only in patches.
          vec2 plane=abs(n.y)>.77?P.xz:abs(n.x)>abs(n.z)?P.zy:P.xy;
          vec2 cell=plane*vec2(6.2,8.5)+.27*coarse,bin=floor(cell);
          vec2 offset=vec2(g(bin*.143),g(bin.yx*.199+.41))*.48+.26;
          float lens=length((fract(cell)-offset)*vec2(.86,1.62));
          float air=(1.-smoothstep(.034,.136,lens))*smoothstep(.52,.73,drawn+.13*thread);
          albedo+=vec3(.23,.20,.15)*air*(1.+2.8*milky);
          float fracture=abs(sin(P.y*.47-P.x*.54+P.z*.31+1.6*coarse+.6*sin(P.z*.42)));
          albedo+=vec3(.045,.10,.13)*(1.-smoothstep(.009,.035,fracture))*smoothstep(.28,.62,fine);
          bool upperFace=distance(P,subjectA)<distance(P,subjectB);
          vec3 delta=upperFace?P-subjectA:P-subjectB;
          float span=1.-smoothstep(2.7,5.,length(delta));
          float seam=delta.y+.31*delta.x-.12*delta.z+.23*sin(delta.z*1.4)+.14*(fine-.5);
          float ash=1.-smoothstep(.09,.17,abs(seam));
          ash=max(ash,.78*(1.-smoothstep(.023,.066,abs(seam-(upperFace?.35:-.35)-.08*sin(delta.x*1.3)))));
          albedo=mix(albedo,vec3(.078,.11,.14)*(.56+fine),span*ash);
          float snow=airside*smoothstep(-.06,.74,geometric.y+coarse*.32);
          float wind=P.z*.86-P.x*.24+.62*sin(.45*P.x)+.48*(coarse-.5);
          float scour=pow(.5+.5*cos(wind),5.)*(.35+.65*coarse);
          float breakLine=abs(.31*P.z+.11*P.x-2.+.37*(coarse-.5));
          float blueIce=max(scour,.85*(1.-smoothstep(.045,.27,breakLine)));
          vec3 surfaceIce=mix(vec3(.75,.84,.89)*(.84+.12*mineral),vec3(.33,.57,.68)*(.89+.16*fine),blueIce);
          albedo=mix(albedo,surfaceIce,snow);
          bump*=.13+.14*drawn;roughness=.22+.44*snow+.17*milky-.07*scourZone;wetRock=1.84;
        }else{
          float run=P.z*.66+P.x*.37;
          float rope=sin(P.y*11.0+run*2.8+2.4*sin(P.x*.69+P.z*.47)+coarse*4.);
          float ribs=smoothstep(.10,.92,rope)*smoothstep(.23,.58,coarse);
          float crust=smoothstep(.35,.73,fine+.23*coarse);
          albedo=mix(vec3(.101,.112,.14),vec3(.36,.284,.234),.43*grain+.42*coarse+.14*ribs);
          float iron=smoothstep(.39,.72,coarse+.18*mineral)*smoothstep(.24,.68,g(P.xy*.10+P.z*.031));
          albedo=mix(albedo,vec3(.40,.201,.117)*(.77+.43*grain),iron*.64);
          albedo*=.78+.31*crust+.21*ribs;
          bump+=vec3(.065,.12,.074)*rope;roughness=.32+.47*crust;wetRock=1.48;occlusion=rockDetail;
          // An oxidised vesicular crust and a younger, glassy drained floor
          // expose opposite sides of a former flow. Vesicles have shadowed rims.
          float slag=outcrop(vec3(-23.,-16.,33.),vec3(21.,11.,20.))*(1.-airside);
          vec2 faceUV=abs(geometric.y)>.68?P.xz:vec2(P.x*.77+P.z*.64,P.y);
          vec2 voidCell=clast(faceUV*5.7+.16*fine);
          float porous=smoothstep(.26,.68,coarse+.20*(rockDetail-.6)+.15*sin(run*.95+.6*mineral));
          float pits=(1.-smoothstep(.32,.99,voidCell.x))*porous;
          float lip=(1.-smoothstep(.07,.32,abs(voidCell.x-.90)))*porous;
          vec3 scoriaColor=mix(vec3(.26,.14,.095),vec3(.54,.275,.135),.12+.50*grain+.30*coarse);
          vec3 rind=mix(albedo,scoriaColor,.51+.36*porous)*(.65+.27*grain+.25*rockDetail);
          albedo=mix(albedo,rind*(1.-.44*pits)+lip*vec3(.038,.020,.009),slag);
          roughness=mix(roughness,.93,slag);
          occlusion*=1.-.50*pits*slag;
          float glaze=outcrop(vec3(-10.,-32.,31.),vec3(22.,9.,18.));
          float folds=sin(4.2*P.z+2.1*P.x+2.9*sin(.49*P.x+.17*P.z)+.72*P.y+3.9*coarse+.85*fine);
          float edge=smoothstep(.59,.98,folds);
          vec3 glass=mix(vec3(.094,.138,.164),vec3(.27,.33,.34),.35*grain+.33*coarse+.19*edge);
          albedo=mix(albedo,glass,glaze*.83);
          bump=mix(bump,vec3(.21,.04,.34)*folds+.26*bump,glaze*.84);
          roughness=mix(roughness,.18+.21*fine,glaze);
          wetRock+=glaze*.67;

          vec3 fromFall=P-subjectA;
          float u=dot(fromFall.xz,vec2(.69,.72))+.20*fromFall.y+.19*sin(fromFall.y*1.32);
          float face=(1.-smoothstep(1.26,2.31,abs(u)+.14*fromFall.y))*(1.-smoothstep(1.55,2.52,abs(fromFall.y)))*(1.-smoothstep(.7,2.7,abs(dot(fromFall.xz,vec2(-.72,.69)))));
          float fold=sin(11.*u+.56*sin(fromFall.y*2.2)+.45*fine);
          albedo=mix(albedo,mix(vec3(.13,.15,.17),vec3(.35,.235,.17),.44+.20*fold+.23*fine)*(.79+.27*grain),face*.92);
          bump+=face*vec3(.19,.045,.16)*fold;roughness=mix(roughness,.22,face);
          float dryFace=smoothstep(-.25,.69,P.y);
          float clinker=g(P.xz*.13+.18*coarse);
          float oxidised=smoothstep(.31,.73,clinker+mineral*.22-.20*abs(geometric.y));
          vec3 basalt=mix(vec3(.255,.24,.228),vec3(.56,.245,.13),oxidised)*(.63+.54*grain+.13*coarse);
          float cooling=abs(sin(P.x*.67+P.z*.48+2.7*clinker+.88*coarse));
          basalt*=1.-.25*(1.-smoothstep(.014,.09,cooling))*smoothstep(.20,.82,geometric.y);
          albedo=mix(albedo,basalt,dryFace);
          bump*=1.-.61*dryFace;
        }
        n=normalize(n+bump*.79-n*dot(bump*.79,n));
      }else if(limestone){
        float fissure=abs(mineral-.44+.12*(coarse-.5));
        float cavity=1.-smoothstep(.015,.055,fissure);
        vec3 color=mix(vec3(.205,.202,.18),vec3(.49,.47,.41),clamp(.41*mineral+.69*coarse+.26*fine,0.,1.));
        vec3 bump=vec3((b.g-.5)*w.y+(c.r-.5)*w.z,(a.r-.5)*w.x+(c.g-.5)*w.z,(a.g-.5)*w.x+(b.r-.5)*w.y);
        if(photoReady>.5){
          float warp=(coarse-.50)*.14;
          X+=vec2(warp,warp*.42);Y+=vec2(-warp*.59,warp);Z+=vec2(-warp*.37,warp*.42);
          vec3 relief=materialSample(photoRelief,X,Y,Z,w);
          // A short parallax offset gives the openings in the scan visible depth at grazing angles.
          float depthOffset=clamp((.302-relief.r)*6.0,-.52,.52)*.115
            *(1.-smoothstep(3.8,11.,d))/max(.25,abs(dot(n,v)));
          vec3 offset=v*depthOffset;
          offset+=vec3(.08*offset.y,.09*offset.x-.061*offset.z,0.);
          X+=offset.zy*.40;Y+=offset.xz*.40;Z+=offset.xy*.40;
          relief=materialSample(photoRelief,X,Y,Z,w);
          vec3 scan=materialSample(photoColor,X,Y,Z,w);
          float grey=dot(scan,vec3(.30,.55,.15));
          color=mix(vec3(grey*1.02,grey*1.035,grey*1.025),scan,.32)*1.40;
          vec3 nx=texture2D(photoNormal,X).rgb*2.-1.,ny=texture2D(photoNormal,Y).rgb*2.-1.,nz=texture2D(photoNormal,Z).rgb*2.-1.;
          // Convert each tangent normal to a surface slope before blending projection planes.
          vec2 sx=nx.xy/max(.36,nx.z),sy=ny.xy/max(.36,ny.z),sz=nz.xy/max(.36,nz.z);
          vec3 slope=w.x*vec3(0.,sx.y,sx.x)+w.y*vec3(sy.x,0.,sy.y)+w.z*vec3(sz.x,sz.y,0.);
          bump=.18*bump+slope*1.04;
          occlusion=clamp((relief.g-.73)*4.6,.28,1.)*mix(1.,.50,clamp(-M,0.,1.));
          roughness=clamp(.60+3.0*(relief.b-.8)-1.10*(relief.r-.30),.31,.90);
        }
        n=normalize(n+bump-n*dot(bump,n));
        albedo=color*(.77+.44*coarse+.12*fine)*(1.-.13*cavity);
        if(M>6.5 && M<7.5 && P.y<-17.5 && distance(P.xz,vec2(0.,-2.))<1.85)
          albedo*=mix(vec3(.45,.39,.32),vec3(1.03,.99,.91),M-6.5);
        // Dark chert lenses interrupt lighter, granular limestone beds.
        float bedHeight=P.y*.61+P.x*.14-.095*P.z+.31*coarse;
        float lens=abs(fract(bedHeight)-.5);
        float chert=(1.-smoothstep(.06,.18,lens))*smoothstep(.28,.66,g(rockP.xz*.16+bedHeight*.06));
        albedo=mix(albedo,vec3(.095,.105,.115)*(.58+.82*fine),chert*.83);
        roughness=mix(roughness,.36,chert);
        float calcite=smoothstep(.67,.81,coarse+.14*mineral)*smoothstep(.49,.78,fine);
        albedo=mix(albedo,vec3(.59,.52,.37),calcite*.26);
        // Sparse, interrupted bedding seams follow one gently dipping plane across a room.
        float bedding=P.y*.84+P.x*.115-P.z*.047+.30*coarse+.055*fine;
        float seam=abs(fract(bedding)-.5);
        float layer=(1.-smoothstep(.012,.065,seam))*smoothstep(.26,.67,coarse+.2*fine);
        albedo*=1.-.25*layer;
        float lip=(1.-smoothstep(.018,.083,abs(fract(bedding-.056)-.5)))*layer;
        albedo+=vec3(.051,.044,.033)*lip;
        // The spring exposes pale calcite, the eastern low beds carry iron,
        // and shallow shelves under the two openings support dull olive biofilm.
        float west=1.-smoothstep(.40,1.,length((P-vec3(-9.,-20.,31.))/vec3(15.,9.,17.)));
        float springBed=1.-smoothstep(.30,1.,length((P-vec3(2.,-22.,78.))/vec3(10.,15.,20.)));
        float east=1.-smoothstep(.38,1.,length((P-vec3(23.,-21.,33.))/vec3(17.,8.,20.)));
        float patch=smoothstep(.25,.60,coarse+.23*fine);
        if(west+springBed>.015){
          float plane=P.y+.22*P.x-.135*P.z+.33*sin(P.z*.72)+.38*coarse+.063*fine;
          float mainVein=abs(fract(plane*.47)-.5);
          float branch=abs(fract(plane*.47+.07*sin(P.x*1.2+P.z*.44)+.13*coarse)-.5);
          float seamFill=(1.-smoothstep(.009,.027,mainVein))+.59*(1.-smoothstep(.004,.014,branch));
          float vein=clamp(seamFill*patch*(.79*west+springBed),0.,.88);
          albedo=mix(albedo,vec3(.69,.65,.54)*(.71+.38*fine),vein);
          roughness=mix(roughness,.32,vein);
        }
        if(east>.01){
          float run=g(vec2(P.z*.47+P.x*.29,P.y*.049+coarse*.42));
          float contact=fract((P.y+.10*P.x-.12*P.z+.55*coarse)*.38);
          float stain=east*smoothstep(.28,.70,run+.27*fine)*(1.-smoothstep(.16,.73,contact));
          albedo=mix(albedo,vec3(.385,.175,.070)*(.62+.60*mineral),stain*.78);
          albedo*=1.-east*.20*(1.-smoothstep(.016,.062,abs(contact-.04)));
        }
        float poolLight=1.-smoothstep(.20,1.,length((P-vec3(.1,-2.9,-1.))/vec3(7.1,5.4,8.3)));
        
        float film=poolLight*smoothstep(-.22,.66,geometric.y)
          *smoothstep(.29,.66,coarse+.28*fine)*smoothstep(.06,.6,-P.y);
        albedo=mix(albedo,vec3(.135,.197,.071)*(.70+.52*fine),film*.84);
        roughness=mix(roughness,.43,film*.67);
        if(M>13.5){
          if(dot(n,v)>0.)n=-n;
          float growth=smoothstep(13.57,14.01,M);
          vec3 calciteColor=mix(vec3(.32,.255,.176),vec3(.71,.62,.48),mineral*.68+coarse*.3);
          albedo=mix(albedo,calciteColor,growth*.82);
          n=normalize(mix(n,dot(geometric,v)>0.?-geometric:geometric,growth*.72));
          wetRock=1.35;roughness=mix(roughness,.39,growth);occlusion=mix(occlusion,1.,.45*growth);
        }
        // Pale fluted calcite below springHall and flint nodules in the
        // western vault leave different silhouettes in the beam at close range.
        float flint=outcrop(vec3(-14.5,-20.,40.),vec3(14.,9.,16.));
        vec2 nodule=clast(vec2((P.x*.7+P.z*.6)*1.18,(P.y+.14*P.x-.13*P.z)*2.12)+coarse*.31);
        float row=smoothstep(.28,.77,sin((P.y+.18*P.x-.13*P.z)*3.7+coarse));
        float nodules=flint*row*(1.-smoothstep(.84,1.08,nodule.x));
        albedo=mix(albedo,vec3(.16,.17,.17)*(.59+.51*fine+.28*coarse),nodules*.72);
        roughness=mix(roughness,.28,nodules);
        float flutes=outcrop(vec3(1.,-23.,77.),vec3(14.,14.,18.));
        float rib=.5+.5*cos(P.x*4.2+P.z*2.5+.54*sin(P.y*.60)+coarse*2.6);
        float coat=flutes*(.37+.46*rib)*smoothstep(.18,.64,mineral+.24*coarse);
        albedo=mix(albedo,vec3(.77,.70,.54)*(.80+.22*fine),coat);
        n=normalize(mix(n,normalize(geometric+vec3(.09,.015,.08)*(rib-.5)),coat*.72));
        roughness=mix(roughness,.27,coat);
        float floorFactor=smoothstep(.54,.92,n.y);
        float bed=1.-smoothstep(deposit.w*.55,deposit.w*1.72,distance(P.xz,deposit.xz));
        bed*=1.-smoothstep(deposit.w*.85,deposit.w*1.65,abs(P.y-deposit.y));
        float sediment=floorFactor*(.06+.78*bed);
        albedo=mix(albedo,vec3(.42,.35,.265)*(.71+.43*mineral),sediment);
        n=normalize(mix(n,geometric,sediment*.85));
        roughness=mix(roughness,.95,sediment);
        if(distance(P.xz,pocket.xz)<pocket.w){
          float tideMark=1.-smoothstep(.012,.11,abs(P.y-pocket.y-.045-(mineral-.5)*.075));
          albedo=mix(albedo,vec3(.52,.48,.39),tideMark*.46*smoothstep(.24,.64,coarse));
        }
      }else if(M<3.5)albedo=vec3(.59,.106,.043)*(.86+.15*fine);
      else if(M<4.5)albedo=mix(vec3(.30,.148,.054),vec3(.21,.23,.205),mineral);
      else if(M<5.5)albedo=vec3(.82,.79,.57);
      else if(M<6.5)albedo=vec3(.16,.79,.68);
      else if(M<8.5)albedo=vec3(.72,.64,.45);
      else if(M<11.5)albedo=vec3(.85,.24,.057);
      else if(M<12.5)albedo=vec3(.92,.70,.31);
      else if(M>=21.){
        if(dot(n,v)>0.)n=-n;
        albedo=mix(vec3(.10,.172,.048),vec3(.38,.47,.16),clamp((M-21.)*1.25+fine*.21,0.,1.));
      }else if(M>19.5)albedo=mix(vec3(.12,.105,.077),vec3(.32,.29,.20),mineral);
      else albedo=mix(vec3(.13,.205,.087),vec3(.29,.35,.17),fine);
      bool brickLining=distance(P.xz,vec2(0.,-2.))<1.81 && P.y<.57 && P.y>-18.85;
      if((siteType<.5 && M<=0. && brickLining && abs(geometric.y)<.80) || M==33.){
        float course=(P.y+.22)/.33;
        float arc=atan(P.x,P.z+2.)*3.1831+.5*mod(floor(course),2.);
        vec2 joint=abs(fract(vec2(arc,course))-.5);
        float mortar=smoothstep(.425,.493,max(joint.x,joint.y));
        float tone=fract(sin(dot(vec2(floor(arc),floor(course)),vec2(12.71,33.41)))*437.17);
        vec3 brick=mix(vec3(.32,.272,.215)*(.78+.49*tone+.23*fine),vec3(.126,.134,.119),mortar);
        float seamHeight=P.y+15.17+.19*(P.z+2.4)+.075*sin(5.*P.z);
        float spall=(1.-smoothstep(.50,.96,abs(seamHeight)+.13*(fine-.5)))
                    *smoothstep(.38,1.45,P.x)*smoothstep(1.42,1.75,distance(P.xz,vec2(0.,-2.)));
        albedo=mix(brick,albedo,spall);
      }
      if(M==32.){
        vec2 path=P.xz-vec2(0.,-2.);
        float damp=(1.-smoothstep(2.1,3.4,length(path)+coarse*.63))*.54;
        damp+=.42*exp(-4.*abs(path.x-.41*path.y+.38*sin(path.y*.9)))*step(0.,path.y);
        albedo=mix(vec3(.30,.29,.228)*(.64+.62*coarse+.25*fine),vec3(.14,.19,.16),damp);
        vec2 yard=P.xz*vec2(1.,1.3);
        float foot=min(min(length(yard-vec2(-2.55,-.78)),length(yard-vec2(1.9,.26))),
                      min(length(yard-vec2(3.2,-1.43)),length(yard-vec2(-3.45,-2.6))));
        albedo*=.58+.42*smoothstep(.12,.64,foot);
      }
      if(M==60.)albedo=vec3(.14,.245,.20)*(.84+.18*fine+.09*sin(P.x*41.));
      if(M==61.)albedo=vec3(.38,.345,.266)*(.72+.35*coarse+.18*fine);
      if(M==62.)albedo=vec3(.28,.205,.138)*(.75+.34*fine);
      if(M==63.)albedo=mix(vec3(.54,.45,.36),vec3(.33,.245,.19),.4*smoothstep(.58,.69,fract(P.x*5.8)));
      if(M==44.)albedo=vec3(.52,.39,.20)*(.85+.20*sin(P.y*180.));
      if(M==34.){
        float tidemark=.93+.06*coarse+.018*fine;
        float plaster=smoothstep(tidemark-.035,tidemark+.018,P.y);
        albedo=mix(vec3(.38,.35,.26),vec3(.66,.60,.47),plaster)*(.76+.28*coarse+.12*fine);
      }
      if(M==35.)albedo=vec3(.20,.238,.229)*(.78+.24*fract(P.x*4.));
      if(M==36.)albedo=vec3(.105,.086,.072);
      if(M==37.)albedo=vec3(.215,.299,.31);
      if(M==38.)albedo=vec3(.34,.229,.185);
      if(M==39.)albedo=vec3(.29,.328,.20);
      if(M==40.)albedo=vec3(.65,.45,.33);
      if(M>=41. && M<=43.)albedo=M<41.5?vec3(.98,.69,.18):M<42.5?vec3(.16,.83,.8):vec3(.94,.34,.55);
      if(M>=45. && M<46.)albedo=mix(vec3(.15,.18,.045),vec3(.55,.46,.13),.23+.44*fine+.19*sin(P.y*12.+P.z*6.));
      if(M==46.)albedo=vec3(.25,.23,.086);
      if(M==47.)albedo=mix(vec3(.44,.125,.086),vec3(.76,.32,.19),fine);
      if(M==48.)albedo=vec3(.41,.47,.46)*(.76+.32*fine);
      if(M==49.)albedo=vec3(.99,.68,.07)*(.88+.16*fine);
      if(M==50.)albedo=vec3(.07,.095,.11);
      if(M==51.)albedo=vec3(.27,.37,.37);
      if(M==52.)albedo=vec3(.54,.49,.35)*(.77+.28*g(P.xz*vec2(.32,2.5)));
      if(M==53.)albedo=vec3(.29,.25,.22)*(.71+.43*mineral);
      if(M==54.)albedo=vec3(.25,.29,.28);
      if(M==55.)albedo=vec3(.91,.32,.085);
      if(M==56.){albedo=vec3(.32,.60,.71)*(.85+.28*fine);wetRock=1.75;roughness=.23;}
      if(M==58.)albedo=vec3(.81,.90,.93)*(.91+.11*fine);
      if(M>=57. && M<58.){albedo=mix(vec3(.14,.14,.16),vec3(.48,.27,.17),mineral*.73+fract(M)*.31);wetRock=1.7;roughness=.29;}
      if(M>=32. && dot(n,v)>0.)n=-n;
      bool outside=P.y>=-.025 && (siteType>.5 || M>=17. || distance(P.xz,entryLamp.xz)<24.);
      float wet=wetDepth(v,d);
      if(limestone && pocket.w>0. && distance(P.xz,pocket.xz)<pocket.w && P.y<pocketTop){
        float wetWall=1.-smoothstep(-.025,.072,P.y-pocket.y+(fine-.5)*.030);
        albedo*=mix(1.10,.84,wetWall);
        wetRock*=mix(.56,1.32,wetWall);
      }
      vec3 lightRay=P-torchPos;
      float lampDistance=length(lightRay);
      vec3 L=-lightRay/max(.001,lampDistance);
      float diffuse=max(0.,dot(n,L));
      float alignment=dot(-L,forward);
      float cone=smoothstep(.765,.971,alignment),hotspot=smoothstep(.953,.999,alignment);
      float shadow=exposure>.0?torchVisibility(lightRay,max(0.,dot(geometric,L))):1.;
      float beam=(.09+1.88*cone+.68*hotspot)*exposure*shadow/(1.+.030*lampDistance*lampDistance);
      vec3 light=(outside?vec3(.15,.15,.14):vec3(.012,.017,.019))*(.81+.19*n.y)*occlusion
        +beam*vec3(1.07,1.01,.89)*(.065+.935*diffuse)*mix(occlusion,1.,.49);
      float sunlight=(1.-smoothstep(1.53,1.72,distance(P.xz,entryLamp.xz)))*smoothstep(-12.,-.2,P.y);
      if(siteType>.5)sunlight=smoothstep(-1.1,.18,P.y-groundHeight(P.xz))*exp(min(0.,P.y)*.095);
      vec3 key=normalize(vec3(-.38,.80,.48));
      if(outside){
        light=vec3(.47,.51,.53)+vec3(.95,.87,.70)*(.1+.90*max(0.,dot(n,key)));
      }else{
        float ca=abs(g(P.xz*.25+P.y*.062+t*.004)+g(P.xz*.30-P.y*.088-t*.005)-.85);
        float caustic=1.-smoothstep(.009,.053,ca);
        light+=vec3(.19,.52,.53)*sunlight*(.20+.8*max(0.,dot(n,key)))*(1.+.55*caustic);
        if(siteType>.5)light+=vec3(.24,.35,.34)*sunlight*(.37+.63*max(0.,n.y));
        if(observer>.5){
          // World-space fill stays on the same side of a ledge as the diver turns.
          // Blend its broad silhouette normal with the fine rock relief for grazing light.
          vec3 face=normalize(.6*n+.4*geometric);
          float side=max(0.,dot(face,normalize(vec3(-.74,.51,.44))));
          float bounce=.5+.5*dot(face,normalize(vec3(.70,-.24,-.67)));
          float cavity=mix(.57,1.,occlusion)*(1.-.27*clamp(-M,0.,1.));
          vec3 fill=vec3(.36,.42,.44)+vec3(.93,.96,.93)*side+vec3(.19,.16,.13)*bounce;
          // Dark basalt absorbs most of the fill. Lift the rock faces while
          // preserving the darker water in the passages between them.
          float lift=siteType>2.5 && limestone?1.85:1.;
          light+=fill*cavity*(1.-.65*sunlight)*lift;
        }
      }
      vec3 rgb=albedo*light;
      if(M>=41. && M<=43.)rgb+=albedo*.12*exposure;
      if(limestone){
        vec3 halfVector=normalize(L-v);
        float exponent=mix(88.,9.,roughness);
        float shine=pow(max(0.,dot(n,halfVector)),exponent);
        rgb+=vec3(.90,.95,.88)*shine*(.105-.073*roughness)*wetRock*beam*diffuse*occlusion;
      }
      float spec=pow(max(0.,dot(n,normalize(-v+key))),26.);
      rgb+=vec3(.205,.245,.216)*wetRock*spec*(outside?.22:sunlight);
      if(M>5.5&&M<6.5)rgb+=vec3(.05,.32,.26);
      if(M>11.5&&M<12.5)rgb+=vec3(.18,.11,.022)*(.2+hotspot*exposure);
      if(M>3.5&&M<4.5)rgb+=vec3(.63,.67,.57)*pow(diffuse,21.)*.22*beam;
      float turb=clamp(silt,0.,1.),fog=1.-exp(-wet*mix(.047,.032,observer));
      vec3 water=waterFog(v)*(.07+.38*exposure+.91*observer)+vec3(.056,.15,.135)*sunlight;
      rgb=mix(rgb,water,fog);
      rgb+=vec3(.022,.034,.029)*cone*(1.-exp(-wet*.19))*exposure*(.62+turb*1.32);
      if(outside)rgb=mix(rgb,vec3(.61,.68,.65),(1.-exp(-d*.028))*.45);
      if(cloudCount>0 && wet>.01){
        vec2 column=suspended(v,d);
        float veil=1.-exp(-column.x*.71);
        float scatter=column.y/max(.001,column.x);
        vec3 mud=vec3(.058,.071,.065)*(.05+.95*exposure)+vec3(.32,.267,.174)*exposure*(.16+.84*cone)*scatter;
        rgb=mix(rgb,mud,veil);
      }
      gl_FragColor=vec4(pow(max(rgb,vec3(0.)),vec3(.88)),1.);
    }`;

  const dustVertex=`
    precision highp float; attribute vec3 position;
    uniform float clock,pixels,silt,debris,age,dry,exposure;
    uniform vec4 pocket; uniform float pocketTop; uniform vec3 source,plume;
    varying float alpha; varying float cloud;
    ${transform}
    void main(){
      cloud=debris;
      vec3 p=position+vec3(.09*sin(clock*.17+position.z),.10*sin(clock*.2+position.x),.12*cos(clock*.16+position.y));
      if(debris>.5){float t=max(0.,age-.2);p=source+position*(.37+min(2.9,t*1.15))+vec3(sin(t+position.x)*.28,min(.75,t*.17),t*.12);}
      if(debris>1.5){
        float life=plume.z;
        p=source+position*plume.y*vec3(.77,.43,.77)+vec3(.07*sin(life*.31+position.z),.06*cos(life*.23+position.x),.07*sin(life*.20+position.y));
        if(debris>2.5){
          float turn=life*1.8+source.z+position.y*4.;
          p+=vec3(.095*cos(turn),.073*sin(turn),.04*sin(turn+position.x));
        }
      }
      if(debris>3.5){
        float u=fract(clock*(.33+.09*position.x)+position.z);
        p=vec3(-32.7+position.x*.52+u*1.8,-46.3+position.y*.6+u*1.5,94.5-u*6.);
      }
      vec3 v=p-eye;float d=length(v);
      bool inAir=p.y>0.||(p.y>=pocket.y && p.y<pocketTop && distance(p.xz,pocket.xz)<pocket.w);
      alpha=(.032+(.17+silt*.34)*smoothstep(.76,.995,dot(normalize(v),forward)))*smoothstep(.25,1.2,d)*(1.-smoothstep(5.,14.,d));
      if(debris>.5)alpha=.12*smoothstep(.1,1.,age)*(1.-smoothstep(2.1,10.,age));
      if(debris>1.5)alpha=.12*plume.x*(.25+.75*smoothstep(.73,.99,dot(normalize(v),forward)))*smoothstep(.05,.45,d);
      if(debris>2.5)alpha=min(.67,plume.x*.88)*(.35+.65*smoothstep(.68,.98,dot(normalize(v),forward)))*smoothstep(.05,.32,d);
      if(debris>3.5)alpha=.28*smoothstep(.15,.7,d);
      alpha*=exposure;
      if(inAir)alpha=0.;
      gl_Position=project(p);gl_PointSize=debris>1.5?clamp(pixels*.010/(d+.48),1.,4.):debris>.5?clamp(pixels*.10/(d+.5),2.,20.):clamp(pixels*(.003+.003*silt)/(d+.35),1.,4.);
      if(debris>2.5)gl_PointSize=clamp(pixels*(.006+.006*abs(position.x))/(d+.48),1.,5.);
    }`;
  const dustFragment=`
    precision mediump float; varying float alpha,cloud;
    void main(){vec2 uv=gl_PointCoord-.5;float a=max(0.,1.-dot(uv,uv)*4.);
      vec3 grain=cloud>2.5?vec3(.75,.68,.51):mix(vec3(.61,.71,.64),vec3(.30,.24,.17),min(cloud,1.));
      gl_FragColor=vec4(grain,alpha*a*a);
    }`;

  const shadowVertex=`
    attribute vec3 position;
    uniform float shift;
    varying float lampDepth;
    ${transform}
    void main(){gl_Position=project(position+vec3(0.,shift,0.));lampDepth=gl_Position.w;}`;
  const shadowFragment=`
    precision highp float;
    varying float lampDepth;
    void main(){
      float code=clamp(lampDepth/32.,0.,1.)*255.;
      gl_FragColor=vec4(floor(code)/255.,fract(code),0.,1.);
    }`;
  function shadowTarget(gl){
    const texture=gl.createTexture(),buffer=gl.createFramebuffer(),depth=gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,512,512);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    const ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    return {texture,buffer,depth,ready};
  }

  function program(gl,vs,fs) {
    const shaders=[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].map(([t,src])=>{
      const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
      return s;
    });
    const p=gl.createProgram();shaders.forEach(s=>gl.attachShader(p,s));gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
    shaders.forEach(s=>gl.deleteShader(s));
    const uniforms={};
    for(const n of ['eye','forward','rightward','upward','lens','clock','exposure','entryLamp','pixels','stone','photoColor','photoNormal','photoRelief','torchDepth','torchPos','shadowReady','photoReady','pocket','pocketTop','bellView','bellReady','deposit','silt','shift','dry','source','debris','age','plume','cloudCount','cloudShape[0]','cloudMass[0]','siteType','surfaceChart','subjectA','subjectB','observer'])uniforms[n]=gl.getUniformLocation(p,n);
    return {p,u:uniforms,pos:gl.getAttribLocation(p,'position'),nor:gl.getAttribLocation(p,'normal'),mat:gl.getAttribLocation(p,'material')};
  }

  function create(canvas,world) {
    const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'}) ||
             canvas.getContext('experimental-webgl',{alpha:false,antialias:true});
    if(!gl)throw new Error('WebGL unavailable');
    const nodes=world.nodes,byId=new Map(nodes.map(n=>[n.id,n]));
    if(!nodes.length)throw new Error('Empty cave world');
    const links=world.edges.map(([a,b])=>[byId.get(a),byId.get(b)]).filter(pair=>pair.every(Boolean));
    const field=makeField(world),buffers=[];
    const buffer=(data)=>{
      const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data instanceof Float32Array?data:new Float32Array(data),gl.STATIC_DRAW);
      return {buffer:b,n:data.length/7};
    };
    const main=program(gl,vertex,fragment),specks=program(gl,dustVertex,dustFragment), chunks=[];
    surface(field.at,field.bins,(data,center)=>chunks.push({...buffer(data),center}));
    const geo=[],outdoors=[],water=[],drawnWall=meshField(field.at);
    if(world.scene){
      for(const {data,center,radius} of siteChunks(world,drawnWall))chunks.push({...buffer(data),center,radius});
      outerTerrain(outdoors,world);
      for(let i=0;i<64;i++){
        const a=i*TAU/64,b=(i+1)*TAU/64;
        const ring=(angle,y)=>[100*Math.cos(angle),y,100*Math.sin(angle)];
        triangle(outdoors,ring(a,-1),ring(b,-1),ring(b,39),10);
        triangle(outdoors,ring(a,-1),ring(b,39),ring(a,39),10);
      }
    }else{
      formations(geo,nodes,links,drawnWall);entrancePlants(geo,drawnWall);courtyard(outdoors);
    }
    function plane(out,y,r,m) {
      const a=[-r,y,-r],b=[r,y,-r],c=[r,y,r],d=[-r,y,r];
      triangle(out,a,b,d,m);triangle(out,b,c,d,m);
    }
    plane(outdoors,world.scene?39:26,200,10);
    const waterDisk=(x,y,z,r)=>{
      const p=[x,y,z], point=a=>[x+Math.cos(a)*r,y,z+Math.sin(a)*r];
      for(let i=0;i<64;i++)triangle(water,p,point(i*TAU/64),point((i+1)*TAU/64),9);
    };
    waterDisk(0,0,world.scene?0:-2,world.scene?125:1.57);
    const pocket=world.pocket||{x:-900,y:-100,z:-900,r:0,top:-100};
    if(world.pocket)waterDisk(pocket.x,pocket.y,pocket.z,pocket.r);
    const bellView=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,bellView);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    let bellWidth=0,bellHeight=0;
    const debris=(world.rockfall?.rocks||[]).map((r,i)=>{
      const data=[];boulder(data,[r.x,r.y,r.z],[r.rx,r.ry,r.rz],290+i,7);return {...r,mesh:buffer(data)};
    });
    const flakes=looseFlakes(world).map(f=>({...f,mesh:buffer(f.data)}));
    const staticGeometry=buffer(geo), exterior=buffer(outdoors), waterBuffer=buffer(water);
    const dust=[],rng=seeded(71020);
    for(const [a,b] of links) {
      const len=Math.hypot(...sub(xyz(b),xyz(a)));
      for(let i=0;i<Math.min(1200,len*16);i++){
        const t=rng(),r=a.r+(b.r-a.r)*t,center=mix(xyz(a),xyz(b),t);
        dust.push(...add(center,[(rng()-.5)*2*r,(rng()-.5)*2*r,(rng()-.5)*2*r]));
      }
    }
    const cloud=[];for(let i=0;i<190;i++)cloud.push(rng()*2-1,rng()*2-1,rng()*2-1);
    const db=buffer(dust), cloudB=buffer(cloud), tex=rockTexture(gl);let disposed=false,photoCount=0;
    const maps=['color','normal','relief'];
    const photos=maps.map(()=>gl.createTexture());
    const anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
    photos.forEach((texture,i)=>{
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(i?[128,128,255,255]:[98,96,84,255]));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      const src=window.SurveyRockMaterial?.[maps[i]];if(!src)return;
      const img=new Image();
      img.onload=()=>{
        if(disposed)return;
        try {
          gl.bindTexture(gl.TEXTURE_2D,texture);
          gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.generateMipmap(gl.TEXTURE_2D);
          if(anisotropy)gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
          photoCount++;
        } catch (_) { /* retain the procedural material for restricted image contexts */ }
      };
      img.src=src;
    });
    const chart=gl.createTexture(),chartSize=world.scene?256:1;
    const heights=new Uint8Array(chartSize*chartSize);
    if(world.scene)for(let v=0;v<chartSize;v++)for(let u=0;u<chartSize;u++){
      const h=world.height(((u+.5)/chartSize-.5)*192,((v+.5)/chartSize-.5)*192);
      heights[v*chartSize+u]=clamp(Math.round((h+12)*255/52),0,255);
    }
    gl.bindTexture(gl.TEXTURE_2D,chart);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,chartSize,chartSize,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,heights);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const entry=[0,-.15,world.scene?0:-2];
    const air=[pocket.x,pocket.y,pocket.z,pocket.r], deposits=world.sediment||[], collapse=world.rockfall;
    const lamp=program(gl,shadowVertex,shadowFragment),shadow=shadowTarget(gl);
    let oldW=0,oldH=0,previousShadow=null;
    function attribute(id,size,stride,offset){
      if(id<0)return;gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,size,gl.FLOAT,false,stride,offset);
    }
    function mesh(m,p=main) {
      gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);attribute(p.pos,3,28,0);attribute(p.nor,3,28,12);attribute(p.mat,1,28,24);
      gl.drawArrays(gl.TRIANGLES,0,m.n);
    }
    const playerLine={buffer:gl.createBuffer(),n:0};buffers.push(playerLine.buffer);
    let lineVersion=-1;
    function draw(view) {
      if(view.lineVersion!==lineVersion){
        const vertices=[];
        for(const run of view.lines||[]){
          for(let i=0;i<run.points.length;i++){
            const point=run.points[i],root=run.roots[i],normal=norm(sub(point,root));
            const side=norm(cross(normal,Math.abs(normal[1])>.85?[1,0,0]:[0,1,0]));
            const pin=add(root,mul(normal,-.09)),neck=add(point,mul(normal,-.048));
            ringTube(vertices,[pin,neck],[.035,.026],7,36);
            const eye=[];
            for(let j=0;j<=12;j++){const a=j*TAU/12;eye.push(add(point,add(mul(side,.061*Math.cos(a)),mul(normal,.052*Math.sin(a)))));}
            ringTube(vertices,eye,eye.map(()=>.014),6,41+run.color);
          }
          if(run.points.length>1)ringTube(vertices,run.points,run.points.map(()=>.029),5,41+run.color);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER,playerLine.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
        playerLine.n=vertices.length/7;lineVersion=view.lineVersion;
      }
      const rect=canvas.getBoundingClientRect(),w=rect.width||innerWidth,h=rect.height||innerHeight,aspect=w/h;
      const sf=Math.min(devicePixelRatio||1,1.4,1470/w);
      const width=Math.max(2,Math.round(w*sf)),height=Math.max(2,Math.round(h*sf));
      if(width!==oldW||height!==oldH){oldW=width;oldH=height;canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height);}
      const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch);
      const angle=view.fov?view.fov*Math.PI/180:1.16,eye=[view.x,view.y,view.z],forward=[sy*cp,sp,cy*cp],right=[cy,0,-sy],up=[-sy*sp,cp,-cy*sp], tan=Math.tan(angle*.5);
      const sand=view.observer?0:clamp(view.silt||0,0,1), age=view.collapse??-1,dry=Boolean(view.dryPocket||view.y>=0);
      function camera(p) {
        gl.useProgram(p.p);gl.uniform3fv(p.u.eye,eye);gl.uniform3fv(p.u.forward,forward);
        gl.uniform3fv(p.u.rightward,right);gl.uniform3fv(p.u.upward,up);gl.uniform2f(p.u.lens,1/(tan*aspect),1/tan);
        gl.uniform1f(p.u.clock,(view.time||0)%6000);gl.uniform1f(p.u.silt,sand);gl.uniform4fv(p.u.pocket,air);gl.uniform1f(p.u.pocketTop,pocket.top);
      }
      // A hand-held light has enough separation from the eyes to reveal rock relief.
      let spread=.49;
      const handOffset=add(add(right,mul(up,-.54)),mul(forward,.17));
      let torchPos=add(eye,mul(handOffset,spread));
      while(spread>.075 && (world.clearance(...torchPos)<.11 || world.rockClearance(...torchPos,age)<.08)){
        spread*=.52;torchPos=add(eye,mul(handOffset,spread));
      }
      function solids(p,origin,horizontal,vertical,far,ahead=forward,across=right,above=up){
        const hPlane=Math.hypot(1,horizontal),vPlane=Math.hypot(1,vertical);
        for(const chunk of chunks){
          const delta=sub(chunk.center,origin),z=dot(delta,ahead),rad=chunk.radius??CHUNK_METERS*.87;
          if(z< -rad||z>far+rad||Math.abs(dot(delta,across))>Math.max(0,z)*horizontal+rad*hPlane||Math.abs(dot(delta,above))>Math.max(0,z)*vertical+rad*vPlane)continue;
          mesh(chunk,p);
        }
        if(staticGeometry.n)mesh(staticGeometry,p);if(playerLine.n)mesh(playerLine,p);
        const seeSky=world.scene?view.y>-13:(view.y>-10 || Math.hypot(view.x,view.z+2)<1.7) && Math.hypot(view.x,view.z+2)<29;
        if(p===main && seeSky)mesh(exterior);
        for(const rock of debris){
          if(age<rock.delay)continue;
          gl.uniform1f(p.u.shift,world.fallOffset(rock,age));mesh(rock.mesh,p);
        }
        for(let i=0;i<flakes.length;i++){
          const flake=flakes[i],rise=view.flakes?.[i]?.offset||0;
          if(Math.hypot(flake.center[0]-origin[0],flake.center[1]+rise-origin[1],flake.center[2]-origin[2])>18)continue;
          gl.uniform1f(p.u.shift,rise);mesh(flake.mesh,p);
        }
        gl.uniform1f(p.u.shift,0);
      }
      const lampPower=view.torch===false?0:(view.lampPower??1);
      const cast=shadow.ready && view.torch!==false && view.y<0;
      if(cast){
        const pose=[...torchPos,...forward,Math.min(age,2.0),...(view.flakes||[]).map(f=>f.offset)];
        if(!previousShadow || pose.some((value,i)=>Math.abs(value-previousShadow[i])>.0001)){
          gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);
          gl.bindFramebuffer(gl.FRAMEBUFFER,shadow.buffer);gl.viewport(0,0,512,512);
          gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DITHER);
          gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
          camera(lamp);gl.uniform3fv(lamp.u.eye,torchPos);gl.uniform2f(lamp.u.lens,1/.88,1/.88);gl.uniform1f(lamp.u.shift,0);
          solids(lamp,torchPos,.88,.88,32);
          gl.disableVertexAttribArray(lamp.pos);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);
          gl.enable(gl.DITHER);previousShadow=pose;
        }
      }
      const openWater=world.scene&&view.y<0&&view.y>world.height(view.x,view.z)-.5;
      if(openWater)gl.clearColor(.032,.15,.18,1);
      else gl.clearColor(view.y>=0?.73:.002,view.y>=0?.80:.004,view.y>=0?.79:.005,1);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);camera(main);
      gl.uniform3fv(main.u.entryLamp,entry);
      gl.uniform1f(main.u.siteType,world.scene||0);
      gl.uniform1f(main.u.observer,view.observer?1:0);
      if(world.scene){
        gl.uniform3fv(main.u.subjectA,xyz(world.subjects[0].aim));
        gl.uniform3fv(main.u.subjectB,xyz((world.subjects[1]||world.subjects[0]).aim));
      }
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,chart);gl.uniform1i(main.u.surfaceChart,5);
      const plumes=!view.observer && view.clouds?.length?CaveEnvironment.visibleClouds(view.clouds,view):[];
      gl.uniform1i(main.u.cloudCount,plumes.length);
      if(plumes.length){
        gl.uniform4fv(main.u['cloudShape[0]'],plumes.flatMap(c=>[c.x,c.cy,c.z,c.extent]));
        gl.uniform1fv(main.u['cloudMass[0]'],plumes.map(c=>c.mass));
      }
      gl.uniform1f(main.u.exposure,lampPower);gl.uniform1f(main.u.shift,0);gl.uniform1f(main.u.dry,dry?1:0);
      gl.uniform1f(main.u.photoReady,photoCount===maps.length?1:0);
      const deposit=deposits.reduce((best,d)=>!best||Math.hypot(view.x-d.x,view.z-d.z)<Math.hypot(view.x-best.x,view.z-best.z)?d:best,null);
      if(deposit)gl.uniform4f(main.u.deposit,deposit.x,deposit.y,deposit.z,deposit.r);
      else gl.uniform4f(main.u.deposit,1e3,1e3,1e3,1);
      [tex,...photos].forEach((texture,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);});
      gl.uniform1i(main.u.stone,0);gl.uniform1i(main.u.photoColor,1);gl.uniform1i(main.u.photoNormal,2);gl.uniform1i(main.u.photoRelief,3);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,shadow.texture);
      gl.uniform1i(main.u.torchDepth,4);gl.uniform3fv(main.u.torchPos,torchPos);gl.uniform1f(main.u.shadowReady,cast?1:0);
      gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,bellView);gl.uniform1i(main.u.bellView,6);
      const nearBell=world.pocket && Math.abs(view.y-pocket.y)<7 && Math.hypot(view.x-pocket.x,view.z-pocket.z)<pocket.r+6;
      gl.uniform1f(main.u.bellReady,nearBell?1:0);
      solids(main,eye,tan*aspect,tan,view.y>=-.6||view.observer?70:40);
      if(nearBell){
        if(bellWidth!==width || bellHeight!==height){
          gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGBA,0,0,width,height,0);
          bellWidth=width;bellHeight=height;
        }else gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height);
      }
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);mesh(waterBuffer);
      gl.disableVertexAttribArray(main.pos);gl.disableVertexAttribArray(main.nor);gl.disableVertexAttribArray(main.mat);
      if(view.observer){
        gl.depthMask(true);gl.disable(gl.BLEND);
        return;
      }
      camera(specks);gl.uniform1f(specks.u.exposure,lampPower);gl.uniform1f(specks.u.pixels,height);
      gl.uniform1f(specks.u.debris,0);gl.uniform1f(specks.u.age,age);gl.uniform1f(specks.u.dry,dry?1:0);
      if(collapse)gl.uniform3f(specks.u.source,collapse.x,collapse.y,collapse.z);
      gl.bindBuffer(gl.ARRAY_BUFFER,db.buffer);attribute(specks.pos,3,12,0);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.drawArrays(gl.POINTS,0,dust.length/3);
      if(collapse && age>=0 && age<11) {
        gl.uniform1f(specks.u.debris,1);gl.bindBuffer(gl.ARRAY_BUFFER,cloudB.buffer);attribute(specks.pos,3,12,0);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.POINTS,0,cloud.length/3);
      }
      if(!world.scene && Math.hypot(view.x+32,view.y+46,view.z-92)<17){
        gl.uniform1f(specks.u.debris,4);gl.bindBuffer(gl.ARRAY_BUFFER,cloudB.buffer);attribute(specks.pos,3,12,0);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.drawArrays(gl.POINTS,0,cloud.length/3);
      }
      if(!dry && plumes.length){
        gl.bindBuffer(gl.ARRAY_BUFFER,cloudB.buffer);attribute(specks.pos,3,12,0);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        for(const puff of plumes){
          const v=[puff.x-view.x,puff.y-view.y,puff.z-view.z];
          if(dot(v,forward)<-puff.radius-2 || dot(v,v)>23*23)continue;
          gl.uniform1f(specks.u.debris,puff.eddy && view.torch!==false?3:2);
          gl.uniform3f(specks.u.source,puff.x,puff.cy,puff.z);
          gl.uniform3f(specks.u.plume,puff.mass,puff.extent,puff.life);
          gl.drawArrays(gl.POINTS,0,puff.eddy?cloud.length/3:80);
        }
      }
      gl.disableVertexAttribArray(specks.pos);gl.depthMask(true);gl.disable(gl.BLEND);
    }
    return {draw,dispose(){disposed=true;buffers.forEach(b=>gl.deleteBuffer(b));[tex,chart,bellView,...photos].forEach(t=>gl.deleteTexture(t));for(const target of [shadow]){gl.deleteTexture(target.texture);gl.deleteFramebuffer(target.buffer);gl.deleteRenderbuffer(target.depth);}gl.deleteProgram(lamp.p);gl.deleteProgram(main.p);gl.deleteProgram(specks.p);}};
  }

  function courtyardChunks(){
    const props=[];
    courtyard(props,true);
    return propChunks(props);
  }
  window.CaveView={create,courtyardChunks,looseFlakes,siteChunks:world=>siteChunks(world,meshField(world.clearance))};
})();
