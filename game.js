'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const sites = window.DiveSites;
  const computer = window.DiveComputer;
  const journal = window.SurveyJournal;
  const screen = byId('dive-screen');
  const splash = byId('splash');
  let canvas = byId('view');
  const $watch = byId('wrist');
  const $interact = byId('interact');
  const $notice = byId('notice');
  const camera={x:0,y:0,z:0,yaw:0,pitch:0,time:0,torch:true,fov:66},keys=new Set();
  const baseSaveKey='donxy-under-slab-survey',colors=['Amber','Turquoise','Rose'];
  const profiles=computer.profiles;
  let difficulty='medium',siteKey='well';
  try{
    const chosen=localStorage.getItem('donxy-dive-mode');
    if(Object.hasOwn(profiles,chosen))difficulty=chosen;
    const storedSite=localStorage.getItem('donxy-dive-site');
    if(Object.hasOwn(sites,storedSite))siteKey=storedSite;
  }catch{}
  let site=sites[siteKey],world=getWorld(),subjects=getSubjects(),profile=getProfile();
  function getWorld(){return site.scene?ExpeditionWorld.create(site):window.SurveyWorld;}
  function getSubjects(){return world.subjects||site.subjects.map(s=>({...s,aim:world.byId[s.station]}));}
  function getProfile(){return difficulty==='hard'&&site.hardTank?{...profiles.hard,tank:site.hardTank}:profiles[difficulty];}
  const saveKey=()=>siteKey==='well'?(difficulty==='medium'?baseSaveKey:baseSaveKey+'-'+difficulty):'donxy-site-'+siteKey+'-'+difficulty;
  const fresh=()=>({terrainVersion:site.terrainVersion,dives:0,lines:[],notes:[],charted:false,complete:false,photo:'',collapsed:false});
  function restore(){
    try{
      const saved=localStorage.getItem(saveKey());
      const legacy=!saved && siteKey==='well' && difficulty==='medium'?localStorage.getItem('donxy-well-fracture-survey'):null;
      const previous=JSON.parse(saved||legacy||'null');
      if(!previous)return fresh();
      if(saved && previous.terrainVersion===site.terrainVersion)return {...fresh(),...previous};
      // Import the old field book and the spans that still have real tie-offs.
      const lines=[];
      for(const run of previous.lines){
        let chain=null;
        for(let i=0;i<run.points.length;i++){
          const anchor=refitHook(run.roots[i],run.points[i]);
          if(!anchor){chain=null;continue;}
          const {point:p,root}=anchor;
          const from=chain?.points.at(-1);
          if(from && !clearSpan(from,p,-1))chain=null;
          if(!chain){chain={color:run.color,points:[],roots:[]};lines.push(chain);}
          chain.points.push(p);chain.roots.push(root);
        }
      }
      if(saved)return {...fresh(),...previous,terrainVersion:site.terrainVersion,lines};
      return {...fresh(),dives:previous.dives,notes:previous.notes,charted:previous.charted,collapsed:previous.collapsed,lines};
    }catch{return fresh();}
  }
  const casebooks=new Map();
  let survey=restore(), lines=[],notes=[],photo='',phase='bank',jump=0,reel=null,color=0,remaining=profile.reel;
  let reached=false,noticed=new Set(),plates={},swept=0,messageTimer=0,hudUpdate=0;
  let environment=CaveEnvironment.create(false,profile.silt,world),dive=computer.newDive(profile),renderer,software=false,active=false,watch=false,target=null;
  let sound=true,audio,gain,mouse=null,stick=null,stickX=0,stickY=0;
  function save(){try{localStorage.setItem(saveKey(),JSON.stringify(survey));}catch{notify('Browser storage is full. Records are available in this session.');}}
  const reelLabel=()=>Number.isFinite(remaining)?Math.floor(remaining)+' m':'∞';
  function lineUI(){
    byId('reel').textContent='Hook · '+reelLabel()+' [R]';
    byId('color').textContent=colors[color]+' [V]';
    byId('color').style.setProperty('--line',['#efb04d','#60dfd5','#ed87a5'][color]);
  }
  function hookClearance(x,y,z){
    if(world.hookClearance)return world.hookClearance(x,y,z);
    if(y>.55)return Math.max(y-1.12,1.58-Math.hypot(x,z+2),Math.hypot(x,z+2)-1.99);
    return world.clearance(x,y,z);
  }
  function refitHook(root,point){
    if(Math.abs(hookClearance(...root))<.055 && hookClearance(...point)>.025)return {root,point};
    const normal=point.map((v,i)=>v-root[i]),length=Math.hypot(...normal);
    if(!length)return null;
    const at=t=>root.map((v,i)=>v+t*normal[i]/length);
    // Follow the original pin direction to the closest exposed face in this bed.
    let best=Infinity,tie=null,was=hookClearance(...at(-1));
    for(let t=-.95;t<=1;t+=.05){
      const gap=hookClearance(...at(t));
      if(was<=0 && gap>0){
        const depth=t-.05*gap/(gap-was);
        if(Math.abs(depth)<best && hookClearance(...at(depth+length))>.025){
          best=Math.abs(depth);tie={root:at(depth),point:at(depth+length)};
        }
      }
      was=gap;
    }
    return tie;
  }
  const separation=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
  function clearSpan(a,b,fallAge=environment.age){
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/.075);
    for(let i=1;i<=count;i++){
      const p=a.map((v,k)=>v+(b[k]-v)*i/count);
      if(hookClearance(...p)<.025 || world.rockClearance(...p,fallAge)<.025)return false;
    }
    return true;
  }
  function hookTarget(){
    const cp=Math.cos(camera.pitch),dir=[cp*Math.sin(camera.yaw),Math.sin(camera.pitch),cp*Math.cos(camera.yaw)];
    const eye=[camera.x,camera.y,camera.z],at=t=>eye.map((v,k)=>v+dir[k]*t);
    const reach=phase==='bank'?4.7:2.9;
    let near=0;
    while(near<reach){
      const far=Math.min(reach,near+Math.min(.22,Math.max(.035,hookClearance(...at(near))*.65)));
      if(world.rockClearance(...at(far),environment.age)<0)return null;
      if(hookClearance(...at(far))<=0){
        let lo=near,hi=far;
        for(let i=0;i<9;i++){const mid=(lo+hi)/2;if(hookClearance(...at(mid))>0)lo=mid;else hi=mid;}
        const root=at(lo),normal=root.map((_,k)=>{
          const plus=root.slice(),minus=root.slice();plus[k]+=.045;minus[k]-=.045;
          return hookClearance(...plus)-hookClearance(...minus);
        });
        if(site.scene && phase==='bank'&&Math.hypot(root[0],root[2]+1.65)<.18 && root[1]>.39){
          return {root:[0,.92,-1.50],point:[0,.92,-1.355]};
        }
        const len=Math.hypot(...normal)||1;
        const point=root.map((v,k)=>v+.145*normal[k]/len);
        return hookClearance(...point)>.028?{root,point}:null;
      }
      near=far;
    }
    return null;
  }
  function toggleReel(){
    if(!active||phase==='jump'||swept)return;
    const hit=hookTarget();
    if(!hit){notify('Aim at solid rock within reach.');return;}
    for(const run of lines)for(let i=0;i<run.points.length;i++){
      if(separation(hit.root,run.roots[i])<.30){
        reel=run.points[i];notify('Reel clipped to this hook. Aim at the next tie-off.');return;
      }
    }
    if(!reel && (lines.length || (phase!=='bank' && camera.y< -1.5))){
      notify(lines.length?'Aim at an existing hook to continue its line.':'Set your first hook on the '+site.anchor+'.');return;
    }
    const len=reel?separation(reel,hit.point):0;
    if(len>remaining){notify('Insufficient line. Return with a fresh reel.');return;}
    if(reel&&!clearSpan(reel,hit.point)){notify('Rock blocks the line. Place a hook before the corner.');return;}
    const previous=lines.at(-1);
    if(reel && previous && previous.points.at(-1)===reel && previous.color===color){
      previous.points.push(hit.point);previous.roots.push(hit.root);
    }else{
      let points=[hit.point],roots=[hit.root];
      if(reel){
        const run=lines.find(line=>line.points.includes(reel));
        roots.unshift(run.roots[run.points.indexOf(reel)]);points.unshift(reel);
      }
      lines.push({color,points,roots});
    }
    reel=hit.point;remaining-=len;camera.lineVersion++;lineUI();beep(630);
    notify(len?'Hook set · '+len.toFixed(1)+' m of line':'First hook set.');
  }
  function changeColor(){color=(color+1)%colors.length;lineUI();}

  function notify(message) {
    $notice.textContent = message;
    $notice.classList.add('shown');
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => $notice.classList.remove('shown'), 4200);
  }

  function soundscape() {
    if(audio || !sound) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if(!Audio) return;
    audio = new Audio();
    gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(audio.destination);
    const length = audio.sampleRate * 6;
    const buf = audio.createBuffer(1,length,audio.sampleRate);
    const samples = buf.getChannelData(0);
    for(let i=0;i<length;i++) samples[i] = .75 * (Math.random()*2-1);
    const water = audio.createBufferSource(), low = audio.createBiquadFilter(), ripple = audio.createGain();
    water.buffer = buf; water.loop = true;
    low.type = 'lowpass'; low.frequency.value = 165;
    ripple.gain.value = .8;
    water.connect(low); low.connect(ripple); ripple.connect(gain); water.start();
    const tremor = audio.createOscillator(), pulse = audio.createGain();
    tremor.frequency.value = .22; pulse.gain.value = .08;
    tremor.connect(pulse); pulse.connect(ripple.gain); tremor.start();
  }

  function audioLevel() {
    if(!audio) return;
    gain.gain.setTargetAtTime(active && sound && !journal.isOpen() ? (camera.y>=0 || environment.dry ? .115 : .24) : 0, audio.currentTime, .16);
  }

  function beep(frequency = 530) {
    if(!sound || !audio) return;
    const osc = audio.createOscillator(), envelope = audio.createGain();
    const time = audio.currentTime;
    osc.frequency.setValueAtTime(frequency,time);
    envelope.gain.setValueAtTime(.065,time);
    envelope.gain.exponentialRampToValueAtTime(.001,time + .16);
    osc.connect(envelope);envelope.connect(audio.destination);
    osc.start();osc.stop(time + .18);
  }

  function splashSound(descending) {
    if(!sound || !audio) return;
    const at=audio.currentTime, duration=.48;
    const buffer=audio.createBuffer(1,Math.floor(audio.sampleRate*duration),audio.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*(1-i/samples.length)**2;
    const source=audio.createBufferSource(),level=audio.createGain(),filter=audio.createBiquadFilter();
    source.buffer=buffer;
    filter.type='lowpass';
    filter.frequency.setValueAtTime(descending ? 1300 : 460,at);
    filter.frequency.exponentialRampToValueAtTime(descending ? 290 : 1750,at+duration);
    level.gain.value=.24;
    source.connect(filter);filter.connect(level);level.connect(audio.destination);
    source.start();
  }

  function show(view){
    keys.clear();stickX=stickY=0;
    const mapRef=view==='pause'?SurveyMarks.nearest(siteKey,world,camera):null;
    journal.open(view,{notes,profile,difficulty,site,mapRef,photo:survey.photo,plates:survey.plates,dives:survey.dives,explored:survey.explored,laid:survey.lines.some(run=>run.points.some(site.insideLine)),reading:'Depth '+Math.max(0,-camera.y).toFixed(1)+' m · Bearing '+((Math.round(camera.yaw*180/Math.PI)%360+360)%360)+'°'},action=>{
      if(action==='start')return startDive();
      if(action==='guide')return show('guide');
      if(action==='discard'){active=false;return show('failed');}
      if(action==='title'){journal.close();active=false;screen.hidden=true;splash.hidden=false;updatePlayButton();audioLevel();return;}
      if(view==='guide')return show('pause');
      journal.close();audioLevel();
    });audioLevel();
  }
  function updatePlayButton(){
    byId('play').querySelector('span').textContent=survey.complete?'View report':survey.dives?site.revisit:'Open field notes';
    byId('mode-description').textContent=profile.description;
    byId('site-intro').querySelectorAll('p').forEach((p,i)=>p.textContent=site.intro[i]);
  }

  function toggleWatch(next = !watch) {
    watch = next;
    if(watch) updateWatch(computer.depthAt(camera.y));
    $watch.hidden = !watch;
    byId('watch-btn').setAttribute('aria-expanded', String(watch));
    byId('watch-btn').setAttribute('aria-controls', 'wrist');
  }

  function toggleTorch() {
    camera.torch = !camera.torch;
    byId('torch-btn').setAttribute('aria-pressed', String(camera.torch));
  }

  function bindCanvas() {
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();useSoftware();notify('Compatibility view active.');
    });
    canvas.addEventListener('pointerdown', event => {
      if(!active || journal.isOpen() || event.button !== 0) return;
      mouse = {id:event.pointerId,x:event.clientX,y:event.clientY};
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if(!mouse || event.pointerId !== mouse.id || journal.isOpen())return;
      const scale = event.pointerType === 'touch' ? .008 : .0055;
      turn((event.clientX-mouse.x)*scale,(mouse.y-event.clientY)*scale);
      mouse.x = event.clientX;mouse.y = event.clientY;
    });
    for(const kind of ['pointerup','pointercancel','lostpointercapture']){
      canvas.addEventListener(kind, event => {if(mouse?.id === event.pointerId) mouse = null;});
    }
  }

  function useSoftware() {
    renderer?.dispose?.();software=true;
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;bindCanvas();
    renderer = window.SoftwareCave.create(canvas,world);
  }

  function startDive() {
    journal.close();
    splash.hidden = true;screen.hidden = false;
    canvas.tabIndex=-1;canvas.focus({preventScroll:true});
    if(!renderer){
      try {renderer = software?window.SoftwareCave.create(canvas,world):window.CaveView.create(canvas,world);}
      catch(error){console.info('WebGL unavailable; using software cave renderer.',error.message);useSoftware();}
    }
    active = true;
    dive = computer.newDive(profile);
    lines=structuredClone(survey.lines);notes=structuredClone(survey.notes);photo='';
    phase='bank';jump=0;swept=0;remaining=profile.reel;reel=null;target=null;noticed=new Set();reached=false;plates={};
    camera.lines=lines;camera.lineVersion=(camera.lineVersion||0)+1;lineUI();
    environment=CaveEnvironment.create(survey.collapsed,profile.silt,world);
    lampTimer=difficulty==='hard'?nextLampDip():Infinity;
    Object.assign(camera,{observer:difficulty==='observer',silt:0,clouds:[],flakes:environment.flakes,dryPocket:false,collapse:environment.age,lampPower:profile.lamp});
    const [x,y,z,pitch]=site.launch;
    const yaw=site.scene?Math.atan2(-x,-1.65-z):0;
    Object.assign(camera,{x,y,z,pitch,yaw,time:0,torch:true});
    byId('torch-btn').setAttribute('aria-pressed','true');
    toggleWatch(false);
    soundscape();audio?.resume().catch(()=>{});audioLevel();
    keys.clear();updateObjective();updateInteraction();
    screen.classList.toggle('inside-pocket',false);screen.classList.toggle('restricted',false);screen.classList.add('at-surface');
    notify('Aim at the '+site.anchor+' and press R to set a hook. E to enter the water.');
  }

  function updateObjective() {
    byId('run-number').textContent=profile.label.toUpperCase()+' / DIVE '+String(survey.dives+1).padStart(2,'0');
    const count=subjects.filter(s=>plates[s.id]||survey.plates?.[s.id]).length;
    let objective=survey.charted?site.investigate:site.explore;
    if(subjects.length>1 && count){
      objective=count===subjects.length?site.takeHome:site.investigate+' · '+count+'/'+subjects.length;
    }
    if(subjects.length===1 && (photo||survey.photo))objective=photo?site.takeHome:'Finish the survey sketch';
    byId('objective').textContent=phase==='bank'?site.name:objective;
  }

  function canPhotograph(subject){
    const lip=subject.aim,dx=lip.x-camera.x,dy=lip.y-camera.y,dz=lip.z-camera.z;
    const d=Math.hypot(dx,dy,dz);
    if(d>subject.range || d<.06)return false;
    const gaze=(dx*Math.sin(camera.yaw)+dz*Math.cos(camera.yaw))*Math.cos(camera.pitch)+dy*Math.sin(camera.pitch);
    if(gaze<d*.85)return false;
    const steps=Math.ceil(d/.09);
    for(let i=1;i<steps;i++){
      const t=i/steps;
      if(world.clearance(camera.x+dx*t,camera.y+dy*t,camera.z+dz*t)<=0)return false;
    }
    return true;
  }
  function visibleSubject(){
    return subjects.find(s=>!plates[s.id] && !(subjects.length>1&&!survey.complete&&survey.plates?.[s.id]) && canPhotograph(s));
  }

  function selectTarget(){
    if(phase==='bank')return 'jump';
    if(phase!=='water'||swept)return null;
    if(camera.y>=-.18 && Math.hypot(camera.x-site.splash[0],camera.z-site.splash[2])<site.exitRadius)return 'surface';
    return visibleSubject()?'photo':null;
  }
  function updateInteraction(){
    target=selectTarget();$interact.hidden=!target;byId('callout').hidden=true;
    if(target)$interact.textContent=(target==='photo'?visibleSubject().action:target==='jump'?site.jump:site.exit)+'  [E]';
  }
  function interact(){
    if(!active||journal.isOpen())return;
    const t=selectTarget();
    if(t==='jump'){phase='jump';jump=0;updateObjective();updateInteraction();}
    if(t==='photo'){
      const subject=visibleSubject();
      renderer.draw(camera);
      const frame=document.createElement('canvas');frame.width=640;frame.height=Math.max(1,Math.round(640*canvas.height/canvas.width));
      frame.getContext('2d').drawImage(canvas,0,0,frame.width,frame.height);photo=frame.toDataURL('image/jpeg',.78);
      plates[subject.id]=photo;
      byId('flash').classList.remove('expose');void byId('flash').offsetWidth;byId('flash').classList.add('expose');
      notify(subject.label+' recorded. Bring the camera back to '+site.returnTo+'.');updateObjective();updateInteraction();
    }
    if(t==='surface'){
      if(dive.stop){toggleWatch(true);return show('returnEarly');}
      const alreadyComplete=survey.complete;
      survey.explored=!!(survey.explored || reached || survey.photo || photo);
      const first=!survey.charted && survey.explored && lines.some(run=>run.points.some(site.insideLine)) && notes.some(path=>path.length>=3);
      survey.charted=survey.charted||first;survey.dives++;survey.lines=lines;survey.notes=notes;
      survey.collapsed=environment.age>=0;
      const paired=subjects.length>1;
      if(paired)survey.plates={...survey.plates,...plates};
      else if(photo)survey.photo=photo;
      const evidence=paired?subjects.every(s=>survey.plates[s.id]):!!survey.photo;
      survey.complete=survey.charted&&evidence;save();active=false;updatePlayButton();
      const partial=paired&&subjects.some(s=>survey.plates[s.id]);
      show(alreadyComplete?'findings':survey.complete?'ending':partial||(!survey.charted&&survey.photo)?'documented':first?'survey':survey.charted?'findings':'unfinished');
    }
  }

  const updateText = (id,value) => {const element=byId(id);if(element.textContent!==value) element.textContent=value;};
  const seconds = time => String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time)%60).padStart(2,'0');

  function updateWatch(depth) {
    const degrees = (Math.round(camera.yaw*180/Math.PI)+36000)%360;
    const direction = ['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8];
    const remaining = computer.remaining(dive,depth);
    const bar = Math.ceil(dive.bar);
    updateText('pressure',Number.isFinite(bar)?String(bar):'∞');
    updateText('depth',depth.toFixed(1));
    updateText('ambient',computer.ambientAt(depth).toFixed(1));
    updateText('run-time',seconds(dive.time));
    updateText('bearing',direction+' '+String(degrees).padStart(3,'0')+'°');
    updateText('deco-caption',dive.stop ? 'Required stop' : 'No-stop time');
    updateText('deco-value',dive.stop ? '6 m / '+computer.stopTime(dive)+' s'
      : remaining === null ? '—' : remaining+' s');
    updateText('deco-tip',dive.stop ? computer.stopBand(depth) ? 'Holding at stop' : 'Return to 6 m'
      : remaining === null ? 'Shallow water' : 'At current depth');
    byId('pressure-bar').style.width = (Number.isFinite(bar)?100*dive.bar/profile.tank:100)+'%';
    $watch.dataset.alert=String(dive.stop || bar<35);
  }

  function turn(dx,dy) {
    camera.yaw = (camera.yaw+dx)%(Math.PI*2);
    camera.pitch = Math.max(-1.46,Math.min(1.46,camera.pitch+dy));
  }

  function environmentEvent(event) {
    if(event==='grit'){
      beep(155);notify('Grit rattles overhead.');
    } else if(event==='fall'){
      
      stoneSound();
      notify('Rockfall. Look for another passage.');
    } else {
      splashSound(event==='submerge');
      if(event==='air') notify('Air pocket. Tank pressure holds.');
      updateObjective();audioLevel();
    }
  }

  function stoneSound(){
    if(!audio||!sound)return;
    for(const [delay,freq] of [[.04,95],[.29,64],[.56,45],[.91,86]]){
      const at=audio.currentTime+delay, osc=audio.createOscillator(), g=audio.createGain();
      osc.type='triangle';osc.frequency.setValueAtTime(freq*1.7,at);
      osc.frequency.exponentialRampToValueAtTime(freq*.55,at+.38);
      g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.23,at+.016);
      g.gain.exponentialRampToValueAtTime(.0001,at+.55);
      osc.connect(g);g.connect(audio.destination);osc.start(at);osc.stop(at+.56);
    }
  }

  // Count lit, submerged seconds only. Each incident consists of two soft dips.
  let lampTimer=Infinity;
  const nextLampDip=()=>35-90*Math.log(1-Math.random());
  function tickLamp(dt){
    camera.lampPower=profile.lamp;
    if(difficulty!=='hard'||!camera.torch||camera.y>=0||environment.dry)return;
    lampTimer-=dt;
    if(lampTimer>0)return;
    const elapsed=-lampTimer;
    if(elapsed>=.84){lampTimer=nextLampDip();return;}
    const dip=(center,width)=>Math.max(0,1-Math.abs(elapsed-center)/width);
    camera.lampPower*=1-.46*dip(.18,.18)-.32*dip(.64,.20);
  }

  function swim(dt) {
    const held = code => Number(keys.has(code));
    turn((held('ArrowRight')-held('ArrowLeft'))*dt*1.65,(held('ArrowUp')-held('ArrowDown'))*dt*1.4);
    if(phase==='bank')return 0;
    if(phase==='jump'){
      const duration=site.scene===2?1.38:site.scene===3?1.15:.92;
      jump=Math.min(1,jump+dt/duration);
      camera.x=site.launch[0]+(site.splash[0]-site.launch[0])*jump;
      if(site.scene===1)camera.x+=.65*Math.sin(Math.PI*jump); // Roll past the bow fitting.
      camera.z=site.launch[2]+(site.splash[2]-site.launch[2])*jump;
      const drop=site.scene===2?jump*(.55+.45*jump):jump*jump;
      const lift=site.scene===2?.04:site.scene===3?.21:.56;
      camera.y=site.launch[1]+lift*Math.sin(Math.PI*jump)+(site.splash[1]-site.launch[1])*drop;
      if(jump===1){phase='water';splashSound(true);notify(site.submerged);}
      return Math.max(0,-camera.y);
    }
    if(swept){swept+=dt;camera.z+=dt*2;camera.y-=dt*.48;camera.yaw+=dt*.65;
      if(swept>1){active=false;show('current');}return -camera.y;}
    const forward=held('KeyW')-held('KeyS')+stickY, strafe=held('KeyD')-held('KeyA')+stickX;
    const lift=held('Space')-held('KeyC');
    const s=Math.sin(camera.yaw), c=Math.cos(camera.yaw);
    const sp=Math.sin(camera.pitch), cp=Math.cos(camera.pitch);
    const dx=s*cp*forward+c*strafe,dy=sp*forward+lift,dz=c*cp*forward-s*strafe;
    const sprint=held('ShiftLeft')||held('ShiftRight');
    const narrow=!camera.observer && world.clearance(camera.x,camera.y,camera.z)<1.06 &&
      world.hidden.has(world.nearest(camera).id);
    const speed=narrow ? profile.squeeze : (sprint ? 3.1 : 2.15)*(profile.speedScale ?? 1);
    const distance=speed*dt/Math.max(1,Math.hypot(dx,dy,dz));
    const wasSurface = camera.y>=0;
    let vertical=dy*distance;
    if(world.inPocket(camera))vertical=Math.min(vertical,Math.max(0,world.pocket.y+.50-camera.y));
    world.slide(camera,dx*distance,vertical,dz*distance,environment.age);
    if(wasSurface !== (camera.y>=0)) {
      splashSound(wasSurface);
      updateObjective();audioLevel();
    }
    screen.classList.toggle('restricted',narrow);
    screen.classList.toggle('at-surface',camera.y>=0);
    
    if(!reached && site.inside(camera)){reached=true;if(!survey.charted)notify(site.fieldNote);}
    const subject=visibleSubject();
    if(subject && !noticed.has(subject.id)){
      noticed.add(subject.id);notify(subject.note);
    }
    if(siteKey==='well' && camera.z>93.5 && world.distance(camera,world.byId.river)<4.6){swept=.01;notify('The current has caught you.');}
    const depth=computer.depthAt(camera.y);
    const stroke=Math.min(1,Math.hypot(forward,strafe,lift));
    const effort=stroke*(sprint && !narrow ? 1.9 : 1);
    const hadStop=dive.stop, oldBar=dive.bar;
    CaveEnvironment.update(environment,camera,stroke*(sprint?1.9:1),dt,environmentEvent);
    tickLamp(dt);
    Object.assign(camera,{silt:environment.silt,clouds:environment.clouds,flakes:environment.flakes,collapse:environment.age,dryPocket:environment.dry});
    computer.step(dive,depth,effort,dt,environment.dry);
    screen.classList.toggle('inside-pocket',environment.dry);
    if(dive.stop && !hadStop) beep(400);
    if(hadStop && !dive.stop) {beep(790);notify('Watch: stop cleared.');}
    if(oldBar>30&&dive.bar<=30)beep(330);
    if(watch && Math.ceil(oldBar)!==Math.ceil(dive.bar)) updateWatch(depth);
    byId('stress').style.opacity = dive.bar<12 ? (.14+.25*(1-dive.bar/12)) : 0;
    if(dive.bar<=0) {active=false;show('failed');}
    return depth;
  }

  let lastTime=performance.now();
  function loop(timestamp) {
    const dt=Math.min(.05,(timestamp-lastTime)/1000);
    lastTime=timestamp;
    if(active && !journal.isOpen()){
      let depth=computer.depthAt(camera.y);
      if(!document.hidden) depth=swim(dt);
      camera.time+=dt;
      renderer.draw(camera);
      if(timestamp>hudUpdate){
        hudUpdate=timestamp+100;
        if(watch)updateWatch(depth);
        updateInteraction();
      }
    }
    requestAnimationFrame(loop);
  }

  const moveKeys = new Set(['KeyW','KeyA','KeyS','KeyD','Space','KeyC','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
  document.addEventListener('keydown', event => {
    if(!active || journal.isOpen())return;
    const code = event.code;
    if(moveKeys.has(code)){
      if(code === 'Space' && event.target.closest('button:focus-visible')) return;
      event.preventDefault();keys.add(code);return;
    }
    if(event.repeat)return;
    if(code === 'KeyR')toggleReel();
    if(code === 'KeyV')changeColor();
    if(code === 'KeyE')interact();
    if(code === 'KeyQ')toggleWatch();
    if(code === 'KeyF')toggleTorch();
    if(code === 'KeyM')show('map');
    if(code === 'Escape'){event.preventDefault();show('pause');}
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => {keys.clear();stickX=stickY=0;});
  document.addEventListener('visibilitychange', () => {
    if(document.hidden && active && !journal.isOpen()) show('pause');
  });
  bindCanvas();

  const pad = byId('stick'), knob = pad.firstElementChild;
  function padMove(event) {
    if(event.pointerId !== stick)return;
    const box=pad.getBoundingClientRect();
    const nx=(event.clientX-box.x-box.width/2)/(box.width*.37);
    const ny=(event.clientY-box.y-box.height/2)/(box.height*.37);
    const div=Math.max(1,Math.hypot(nx,ny));
    stickX=nx/div;stickY=-ny/div;
    knob.style.transform='translate('+stickX*box.width*.29+'px,'+(-stickY*box.height*.29)+'px)';
  }
  pad.addEventListener('pointerdown',event=>{stick=event.pointerId;pad.setPointerCapture(stick);padMove(event);});
  pad.addEventListener('pointermove',padMove);
  for(const kind of ['pointerup','pointercancel','lostpointercapture']){
    pad.addEventListener(kind,event=>{
      if(stick !== event.pointerId)return;
      stick=null;stickX=stickY=0;knob.style.transform='';
    });
  }
  for(const [id,key] of [['up','Space'],['down','KeyC']]){
    const button=byId(id);
    button.addEventListener('pointerdown',event=>{button.setPointerCapture(event.pointerId);keys.add(key);});
    for(const kind of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(kind,()=>keys.delete(key));
  }

  const chooser=byId('difficulty');
  const siteChooser=byId('site');
  for(const [id,s] of Object.entries(sites))siteChooser.add(new Option(s.name,id));
  siteChooser.value=siteKey;
  for(const [id,settings] of Object.entries(profiles))chooser.add(new Option(settings.label,id));
  chooser.value=difficulty;
  chooser.onchange=siteChooser.onchange=()=>{
    casebooks.set(saveKey(),survey);
    if(siteKey!==siteChooser.value){
      renderer?.dispose?.();renderer=null;
      siteKey=siteChooser.value;site=sites[siteKey];world=getWorld();subjects=getSubjects();
    }
    difficulty=chooser.value;profile=getProfile();survey=casebooks.get(saveKey())??restore();notes=survey.notes;
    try{localStorage.setItem('donxy-dive-mode',difficulty);localStorage.setItem('donxy-dive-site',siteKey);}catch{}
    updatePlayButton();
  };
  byId('play').onclick = () => show(survey.complete?'ending':'brief');
  byId('reel').onclick=toggleReel;byId('color').onclick=changeColor;
  byId('map-btn').onclick = () => show('map');
  byId('pause-btn').onclick = () => show('pause');
  byId('watch-btn').onclick = () => toggleWatch();
  byId('watch-close').onclick = () => toggleWatch(false);
  byId('torch-btn').onclick = toggleTorch;
  $interact.onclick = interact;
  updatePlayButton();
  requestAnimationFrame(loop);
})();
