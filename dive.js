'use strict';
window.DiveComputer = (() => {
  const profiles = {
    easy: {label:'Easy',tank:270,reel:140,lamp:1.65,silt:.50,squeeze:1.50,description:'A brighter lamp, more gas and line, and easier passage through silt and squeezes.'},
    medium: {label:'Medium',tank:185,reel:80,lamp:1,silt:1,squeeze:.92,description:'The original survey. Keep an eye on your gas, your line and the way home.'},
    hard: {label:'Hard',tank:160,reel:55,lamp:1,silt:1.55,squeeze:.92,description:'A tight gas margin, a short reel, heavier silt and an occasionally unsteady lamp.'},
    observer: {label:'Observer',tank:Infinity,reel:Infinity,lamp:1.65,silt:0,speedScale:1.35,description:'Explore naturally lit caves with clear water, faster swimming through tight passages, and unlimited gas and line.'}
  };
  const stopDepth = 6;
  const depthAt = y => Math.max(0, -y);
  const ambientAt = depth => 1 + depth / 10;
  const stopBand = depth => depth >= stopDepth - 1 && depth <= stopDepth + 2;
  const newDive = (profile=profiles.medium) => ({bar:profile.tank, time:0, load:0, deepest:0, stop:false});

  // Time and loading are tuned for the game. They do not model a diver or a real gas plan.
  function step(dive, depth, effort, dt, dryPocket = false) {
    if(depth <= .15) return;
    const ambient = ambientAt(depth);
    dive.time += dt;
    dive.deepest = Math.max(dive.deepest, depth);
    if(!dryPocket) dive.bar = Math.max(0, dive.bar - (.105 + effort * .115) * ambient * dt);
    const uptake = Math.max(0, depth - 14) * .072;
    const release = stopBand(depth) ? 1.9 : depth < 12 && !dive.stop ? .28 : 0;
    dive.load = Math.max(0, dive.load + (uptake - release) * dt);
    if (dive.load >= 18) dive.stop = true;
    if (dive.stop && dive.load <= 1.9) { dive.stop = false; dive.load = 0; }
  }

  function remaining(dive, depth) {
    return depth > 14 ? Math.max(0, Math.ceil((18 - dive.load) / ((depth - 14) * .072))) : null;
  }
  const stopTime = dive => Math.ceil(dive.load / 1.9);
  return {profiles, stopDepth, depthAt, ambientAt, stopBand, newDive, step, remaining, stopTime};
})();
