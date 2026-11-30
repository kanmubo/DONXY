// The waterline must meet enclosing rock everywhere; its edge must never end in open water.
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['geology','world','dive-sites','site-world','dive'])require('../'+file+'.js');

for(const world of [SurveyWorld,ExpeditionWorld.create(DiveSites.sound)]){
  const bell=world.pocket;
  for(let i=0;i<180;i++){
    const a=i*Math.PI/90,x=bell.x+bell.r*Math.cos(a),z=bell.z+bell.r*Math.sin(a);
    for(let y=bell.y;y<bell.top;y+=.25)assert.ok(world.clearance(x,y,z)<-.15,'Water edge in open space');
  }
  for(let dx=-bell.r;dx<=bell.r;dx+=.55)for(let dz=-bell.r;dz<=bell.r;dz+=.55){
    if(dx*dx+dz*dz>=bell.r*bell.r)continue;
    assert.ok(world.clearance(bell.x+dx,bell.top,bell.z+dz)<-.15,'Air volume cuts through open ceiling');
  }
  const site=world.scene?DiveSites.sound:DiveSites.well;
  const camera={x:bell.x,y:bell.y-.7,z:bell.z},dive=DiveComputer.newDive();
  assert.equal(world.dryPocket(camera),false);
  for(let i=0;i<20;i++)world.slide(camera,0,.05,0);
  assert.ok(world.dryPocket(camera));
  const pressure=dive.bar;
  DiveComputer.step(dive,-camera.y,0,1,world.dryPocket(camera));
  assert.equal(dive.bar,pressure);
  for(let i=0;i<21;i++)world.slide(camera,0,-.05,0);
  assert.equal(world.dryPocket(camera),false);
  DiveComputer.step(dive,-camera.y,0,1,world.dryPocket(camera));
  assert.ok(dive.bar<pressure);
  assert.equal(world.dryPocket({...camera,y:1}),false);
  console.log(site.name+' air bell is enclosed, reachable and submersible.');
}
