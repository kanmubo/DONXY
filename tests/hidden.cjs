// Run with node tests/hidden.cjs. Exercise turns and test the space between graph edges.
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['geology','dive-sites','site-world'])require('../'+file+'.js');

function sightline(world,a,b){
  const samples=Math.ceil(world.distance(a,b)/.07);
  let gap=Infinity;
  for(let i=0;i<=samples;i++){
    const t=i/samples;
    gap=Math.min(gap,world.clearance(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t));
  }
  return gap;
}

function swim(world,player,points){
  for(const p of points){
    const ticks=Math.ceil(world.distance(player,p)/.05)+10;
    for(let i=0;i<ticks && world.distance(player,p)>.06;i++){
      const step=.05/world.distance(player,p);
      world.slide(player,(p.x-player.x)*step,(p.y-player.y)*step,(p.z-player.z)*step,-1);
    }
    assert.ok(world.distance(player,p)<.08,'Blocked near '+p.id);
  }
}

const turns=[
  ['sound','pebbles shingleLip leeNotch backwash scour meander','end'],
  ['rift','blind crease upfold iceBalcony blueBell','bladeTip'],
  ['cinder','thimble crustLip toeSlot gutter sideTube low','pinch']
];
for(const [id,path,tip] of turns){
  const world=ExpeditionWorld.create(DiveSites[id]),points=path.split(' ').map(name=>world.byId[name]);
  const [approach,lip,bend,beyond]=points;
  assert.ok(sightline(world,approach,beyond)<-.20,'Visible through the supposed corner at '+lip.id);
  assert.ok(sightline(world,bend,beyond)>.31,'Exit still blocked after turning at '+bend.id);
  const end=world.byId[tip],pastTip=.75/world.distance(approach,end);
  assert.ok(world.clearance(end.x+(end.x-approach.x)*pastTip,end.y+(end.y-approach.y)*pastTip,
    end.z+(end.z-approach.z)*pastTip)<0,'Former blind tip opened at '+tip);
  const player={x:approach.x,y:approach.y,z:approach.z};
  swim(world,player,points.slice(1));
  swim(world,player,points.slice(0,-1).reverse());
  console.log(world.site.name+' hidden turn is occluded on approach and swimmable both ways.');
}

// Starting at the photo subject, search actual swimmable water after plugging
// just the middle of one shaft. Any seam into an adjacent mapped void or the
// open sea beyond this bounding box would make the shaft optional.
function assertSealed(world,subject,mouth,exit,bounds){
  const step=.36,[xmin,xmax,ymin,ymax,zmin,zmax]=bounds;
  const width=Math.ceil((xmax-xmin)/step)+1,height=Math.ceil((ymax-ymin)/step)+1;
  const depth=Math.ceil((zmax-zmin)/step)+1,plane=width*height;
  const cx=(mouth.x+exit.x)/2,cy=(mouth.y+exit.y)/2,cz=(mouth.z+exit.z)/2;
  const seen=new Uint8Array(plane*depth),queue=[];
  const start=Math.round((subject.x-xmin)/step)+Math.round((subject.y-ymin)/step)*width+
    Math.round((subject.z-zmin)/step)*plane;
  queue.push(start);seen[start]=1;
  for(let qi=0;qi<queue.length;qi++){
    const index=queue[qi],i=index%width,j=Math.floor(index/width)%height,k=Math.floor(index/plane);
    const x=xmin+i*step,y=ymin+j*step,z=zmin+k*step;
    assert.ok(i>0&&i<width-1&&j>0&&j<height-1&&k>0&&k<depth-1,'Reached outside the objective galleries');
    assert.ok(Math.hypot(x-mouth.x,y-mouth.y,z-mouth.z)>1,'Found a physical bypass at '+mouth.id);
    for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const next=index+dx+dy*width+dz*plane;
      if(seen[next])continue;
      seen[next]=1;
      const nx=x+dx*step,ny=y+dy*step,nz=z+dz*step;
      if(Math.abs(ny-cy)<.46&&Math.hypot(nx-cx,nz-cz)<2.1)continue;
      if(world.clearance(nx,ny,nz)>.31)queue.push(next);
    }
  }
  assert.ok(queue.length>2000,'Photo chamber must contain a swimmable region');
}

const gates=[
  {id:'sound',path:'step sleeve roofLip roofKey hangingBed',tip:'barTip',sign:1,bounds:[-12,25,-38,-10,47,90]},
  {id:'cinder',path:'spillHall scoriaShelf toeUndercut floorJoint lowerToe',tip:'clinkerEnd',sign:-1,bounds:[-7,16,-46,-29,25,45]}
];
for(const {id,path,tip,sign,bounds} of gates){
  const world=ExpeditionWorld.create(DiveSites[id]);
  const [approach,shoulder,mouth,exit,after]=path.split(' ').map(key=>world.byId[key]);
  const pitch=Math.atan2(exit.y-mouth.y,Math.hypot(exit.x-mouth.x,exit.z-mouth.z));
  assert.ok(sign*pitch>Math.PI/3,'Swim direction must turn more than 60 degrees from horizontal');
  assert.ok(sightline(world,approach,exit)<-.35 && sightline(world,shoulder,after)<-.20,'Gate visible from level approach');
  assert.ok(sightline(world,mouth,exit)>.31,'A diver at the lip cannot see the passage');
  const blind=world.byId[tip];
  assert.ok(sightline(world,blind,exit)<-.35,'The false lead has a clear view into the shaft');
  const player={...approach};
  swim(world,player,[shoulder,mouth,exit,after,exit,mouth,shoulder,approach]);
  assertSealed(world,world.byId[world.subjects[0].station],mouth,exit,bounds);
  console.log(world.site.name+' objective requires the '+Math.round(sign*pitch*180/Math.PI)+' degree '+(sign>0?'rise':'drop')+'.');
}
