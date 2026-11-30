// Run with node tests/sites.cjs. Use the game's real rock, swimming and gas rules.
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['geology','world','dive-sites','site-world','dive','survey-marks'])require('../'+file+'.js');

function shortestRoute(world,from,to){
  const distances=new Map([[from,0]]),parent=new Map(),visited=new Set();
  while(!visited.has(to)){
    const next=[...distances.keys()].filter(id=>!visited.has(id)).sort((a,b)=>distances.get(a)-distances.get(b))[0];
    assert.ok(next,'Disconnected station '+to);
    visited.add(next);
    for(const [a,b] of world.edges){
      const neighbour=a===next?b:b===next?a:null;
      if(!neighbour)continue;
      const cost=distances.get(next)+world.distance(world.byId[next],world.byId[neighbour]);
      if(cost<(distances.get(neighbour)??Infinity)){distances.set(neighbour,cost);parent.set(neighbour,next);}
    }
  }
  const path=[to];
  while(path[0]!==from)path.unshift(parent.get(path[0]));
  return path;
}

function checkGeometry(world){
  for(const [from,to] of world.edges){
    const a=world.byId[from],b=world.byId[to];
    if(Math.min(b.r,b.h)<.31)continue; // Intentional blind tip, narrower than the player.
    for(let i=0;i<=80;i++){
      const t=i/80,gap=world.clearance(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
      assert.ok(gap>.31,from+' to '+to+' pinches off');
    }
  }
}

for(const [siteKey,site] of Object.entries(DiveSites)){
  const world=site.scene?ExpeditionWorld.create(site):SurveyWorld;
  const {prefix,stations}=SurveyMarks[siteKey];
  for(const [i,id] of stations.entries()){
    const station=world.byId[id];
    assert.ok(station,'Missing map reference '+id);
    const ref=SurveyMarks.nearest(siteKey,world,station);
    assert.equal(ref.code,prefix+String(i+1).padStart(2,'0'));
    assert.equal(ref.distance,0);
  }
  if(!site.scene)continue;
  const dt=.05,player={...world.byId.pool};
  const dive=DiveComputer.newDive({tank:site.hardTank});
  checkGeometry(world);
  function step(effort){
    DiveComputer.step(dive,-player.y,effort,dt,world.dryPocket(player));
    assert.ok(dive.bar>0,'Hard gas exhausted in '+site.name);
  }
  function swimTo(p){
    let ticks=0;
    while(world.distance(player,p)>.13){
      assert.ok(ticks++<1600,'Blocked while swimming to '+(p.id||'surface'));
      const narrow=world.clearance(player.x,player.y,player.z)<1.06&&world.hidden.has(world.nearest(player).id);
      const speed=narrow?DiveComputer.profiles.hard.squeeze:2.15;
      const scale=speed*dt/world.distance(player,p);
      world.slide(player,(p.x-player.x)*scale,(p.y-player.y)*scale,(p.z-player.z)*scale,-1);
      step(1);
    }
  }
  const stops=['pool',...world.subjects.map(s=>s.station),'pool'];
  let stopped=false;
  for(let i=1;i<stops.length;i++){
    const leg=shortestRoute(world,stops[i-1],stops[i]);
    for(const id of leg.slice(1)){
      if(stops[i]==='pool'&&world.byId[id].y>-5&&dive.stop){
        swimTo({x:site.splash[0],y:-6,z:site.splash[2]});
        while(dive.stop)step(0);
        stopped=true;
      }
      swimTo(world.byId[id]);
    }
    if(stops[i]!=='pool'){
      const target=world.subjects[i-1];
      assert.ok(world.distance(player,target.aim)<target.range,'Photo out of range');
      if(target.id==='upperAsh'||target.id==='lowerAsh'){
        const pitch=Math.atan2(target.aim.y-player.y,Math.hypot(target.aim.x-player.x,target.aim.z-player.z));
        assert.ok((target.id==='upperAsh'?pitch:-pitch)>Math.PI/5,'Ash exposure must be above or below eye level');
      }
      for(let j=1;j<50;j++){
        const t=j/50,p=target.aim;
        assert.ok(world.clearance(player.x+(p.x-player.x)*t,player.y+(p.y-player.y)*t,player.z+(p.z-player.z)*t)>0,'Photo behind rock');
      }
      for(let j=0;j<60;j++)step(0);
    }
  }
  swimTo({x:site.splash[0],y:.1,z:site.splash[2]});
  assert.ok(stopped&&!dive.stop,'Missing decompression stop');
  assert.ok(dive.bar<.18*site.hardTank,'Hard reserve no longer tight');
  console.log(site.name+' passed with '+dive.bar.toFixed(1)+' bar at the surface.');
}
