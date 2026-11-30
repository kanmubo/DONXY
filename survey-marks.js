'use strict';
// Array order is the printed survey number. Append new marks so feedback on
// an existing landmark keeps the same reference when a passage is revised.
window.SurveyMarks={
  well:{prefix:'W',stations:[
    'pool','entry','gallery','vault','bellRoom','pothole','fold','sole','deepElbow','crack',
    'pinch','cathedral','westEnd','cistern','drum','eastEnd','springHall','northEnd'
  ]},
  sound:{prefix:'S',stations:[
    'pool','arch','fan','window','leeNotch','nave','dome','step','fork','shelf','sounder','cradle',
    'barTip','roofLip','roofKey','highRun'
  ]},
  rift:{prefix:'I',stations:[
    'pool','under','hinge','mirrorRoom','highStep','upperFace','blueThroat','moulin','lowerHinge',
    'upfold','blueBell','slot','lower','turn','deepFace','tip'
  ]},
  cinder:{prefix:'C',stations:[
    'pool','lip','upper','gallery','ropeBed','sump','trough','blister','drum','chimney',
    'low','underpass','toeSlot','rail','apron',
    'spillHall','clinkerEnd','toeUndercut','floorJoint'
  ]}
};

window.SurveyMarks.nearest=function(siteKey,world,p){
  const {prefix,stations}=this[siteKey];
  let closest=0,distance=Infinity;
  for(let i=0;i<stations.length;i++){
    const d=world.distance(world.byId[stations[i]],p);
    if(d<distance){closest=i;distance=d;}
  }
  return {code:prefix+String(closest+1).padStart(2,'0'),distance};
};
