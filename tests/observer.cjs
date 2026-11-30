// Even a collapse in a silty squeeze must leave Observer water clear.
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['geology','world','dive','environment'])require('../'+file+'.js');

const w=SurveyWorld;
for(const mode of ['observer','medium']){
  const env=CaveEnvironment.create(false,DiveComputer.profiles[mode].silt,w);
  const p={...w.rockfall,pitch:0,yaw:0};
  const events=[];
  for(let i=0;i<30;i++){
    p.x+=.002;
    CaveEnvironment.update(env,p,1.9,.05,event=>events.push(event));
  }
  assert.ok(events.includes('fall') && env.age>.8);
  if(mode==='observer'){
    assert.equal(env.clouds.length,0);
    assert.equal(env.silt,0);
    assert.equal(env.probe,null);
  }else assert.ok(env.clouds.length>0 && env.silt>0);
}
console.log('Observer water stays clear during the rockfall; Medium still produces silt.');
