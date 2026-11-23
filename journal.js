'use strict';
window.SurveyJournal=(()=>{
 const dialog=document.querySelector('#dialog'),sheet=document.querySelector('#sheet');
 const pages={
  brief:['Before you enter','There is no survey of this well. Find a way below the masonry, sketch the passage, and bring your notes back. The villagers want to know where the extra water comes from.'],
  guide:['Field notes','Your watch and gas use are simplified for this game.'],
  map:['Survey slate','Draw what you see. Mark turns, line colours and depths to recognise the way home.'],
  pause:['Dive paused',''],
  unfinished:['At the wellhead','For the first survey, take your line through the gap, explore beyond the well, and draw the passage on your slate. Your work from this dive is saved.'],
  findings:['Back at the well','A fresh cylinder and reel are ready. Your lines and slate carry over.'],
  survey:['The first sketch','The miller turns your drawing to match the well. “So it goes on under the houses.” Follow the deeper flow and bring back a photograph of its source.'],
  documented:['The photograph came back','The miller recognises the sound of rushing water as soon as he sees your picture. He keeps it dry inside his coat. The surveyor still needs a route back to the opening.'],
  ending:['The water below','The miller lays your photograph beside the sketch. With one finger he follows your pencil line from the well to the break in the limestone. “That’s what I heard last night.” By dusk, the villagers have boarded up the well. Your drawing goes to the district surveyor with a chalk mark at the house nearest the river.'],
  failed:['Out of gas','The dive is over. Restart from the last surface report.'],
  current:['Taken by the river','Beyond the lip your fins find no purchase. The current pulls you away from the well. This dive is lost.'],
  returnEarly:['Stop outstanding','Your computer still shows a stop. Return to the water or abandon this dive and its new records.']
 };
 const btn=(key,label)=>'<button class="outlined" data-act="'+key+'">'+label+'</button>';
 function open(view,d,act){
  const [title,body]=pages[view];let extra='',buttons='';
  if(view==='brief'||view==='guide'){
   const gas=d.difficulty==='observer'?'Your cylinder and reel are unlimited. Your watch still tracks depth and required stops.':d.difficulty==='hard'?'Start with '+d.profile.tank+' bar. Survey in stages and save your lines. On the source dive, budget for both the return and the stop.':'Budget a third out, a third back and a third in reserve. From '+d.profile.tank+' bar, plan to turn by about '+Math.ceil(d.profile.tank*2/3)+' bar.';
   extra='<p><b>Return line</b><br>Aim at the stone rim and press R for your first hook. Underwater, aim at a wall and press R to connect it to the last hook. Place hooks before bends. Aim back at an existing hook to start a branch. V selects the next span’s colour.</p><p><b>'+d.profile.label+' · Gas and reel</b><br>'+gas+' '+(Number.isFinite(d.profile.reel)?d.profile.reel+' m of line per dive. ':'')+'Q opens your watch.</p><p><b>Your slate</b><br>M opens a blank sheet. Trace the passage by hand. Use E for actions, including jumping in, taking a photo and reporting back.</p>';
  }
  if(view==='map')extra='<p>'+d.reading+'</p><canvas class="slate" aria-label="Draw your cave sketch"></canvas><div class="notebook-tools">'+btn('undo','Undo stroke')+'</div>';
  if(view==='ending'||view==='documented'){
   extra='<figure class="report-photo"><img class="field-photo" alt="Your photograph of the river opening"><figcaption>River opening · Photograph recovered at the wellhead</figcaption></figure>';
   if(view==='ending')extra+='<p class="case-file">Filed with the district surveyor · '+d.dives+' surface report'+(d.dives===1?'':'s')+'</p>';
  }
  if(view==='documented'||view==='unfinished'){
   const tasks=[[d.explored,'Explore beyond the well'],[d.laid,'Secure a return line inside the cave'],[d.notes.some(path=>path.length>=3),'Draw the passage on the slate (M)']];
   extra+='<ul class="survey-tasks">'+tasks.map(([done,label])=>'<li>'+ (done?'✓ Recorded':'Still needed')+' · '+label+'</li>').join('')+'</ul>';
  }
  const options={brief:[['start','Walk to the well'],['title','Change mode']],guide:[['close','Back']],map:[['close','Stow slate']],pause:[['close','Resume'],['guide','Field notes'],['title','Leave dive']],returnEarly:[['close','Back to water'],['discard','Abandon dive']],ending:[['title','Close casebook'],['start','Free dive']],current:[['start','Retry dive']],failed:[['start','Retry dive']]};
  for(const [k,v] of options[view]||[['start','Refill and return'],['title','Title']])buttons+=btn(k,v);
  sheet.innerHTML=(view==='ending'?'<p class="case-status">Survey complete</p>':view==='survey'?'<p class="case-status">First survey complete</p>':'')+'<h2>'+title+'</h2><p class="page-intro">'+body+'</p>'+extra+'<div class="page-actions">'+buttons+'</div>';
  if((view==='ending'||view==='documented')&&d.photo)sheet.querySelector('img').src=d.photo;
  if(!dialog.open)dialog.showModal();
  let draw;if(view==='map')draw=SurveyChart.mount(sheet.querySelector('canvas'),d.notes,()=>{});
  sheet.onclick=e=>{const k=e.target.closest('[data-act]')?.dataset.act;if(k==='undo'){d.notes.pop();draw();}else if(k)act(k);};
  dialog.oncancel=e=>{e.preventDefault();if(['map','guide','pause','returnEarly'].includes(view))act('close');};
 }
 return {open,close:()=>dialog.close(),isOpen:()=>dialog.open};
})();
