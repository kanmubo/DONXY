// Run with node tests/loose-flakes.cjs after changing the cave surfaces.
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['geology','dive-sites','site-world','cave-render','environment'])require('../'+file+'.js');

function checkContact(world,bed,offset){
  let buried=false,visible=false;
  for(let i=0;i<bed.data.length;i+=7){
    const gap=world.clearance(bed.data[i],bed.data[i+1]+offset,bed.data[i+2]);
    if(gap<=0)buried=true;
    if(gap>.005)visible=true;
  }
  assert.ok(buried&&visible,'Missing contact or wholly buried fragment at '+bed.station);
}

for(const site of Object.values(DiveSites).filter(s=>s.scene)){
  const world=ExpeditionWorld.create(site),env=CaveEnvironment.create(false,1,world);
  const advance=(p,effort,ticks)=>{
    for(let i=0;i<ticks;i++)CaveEnvironment.update(env,p,effort,.05,()=>{});
  };
  const stations=new Set(env.flakes.map(f=>f.bed.station));
  assert.ok(stations.size>=2,'Missing release beds on '+site.name);
  for(const station of stations){
    const p={...world.byId[station],yaw:0,pitch:0};
    const nearby=env.flakes.filter(f=>f.bed.station===station);
    advance(p,0,10);
    for(const {bed,offset} of nearby){
      assert.equal(offset,0);
      assert.equal(Math.sign(bed.travel),site.scene===2?1:-1);
      checkContact(world,bed,0);
      checkContact(world,bed,bed.travel);
    }
    advance(p,1,22);
    assert.ok(nearby.some(f=>f.offset!==0&&f.offset!==f.bed.travel));
    advance(p,0,400);
    assert.ok(nearby.every(f=>f.offset===f.bed.travel));
    advance(p,1,3);
    assert.ok(nearby.every(f=>f.offset===f.bed.travel));
  }
  console.log(site.name+': '+env.flakes.length+' fragments attach, move and settle.');
}
