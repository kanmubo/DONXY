'use strict';
// The slate contains only the diver's marks. Coordinates are relative to the paper.
window.SurveyChart={
  mount(canvas,notes,changed){
    const ctx=canvas.getContext('2d');canvas.width=900;canvas.height=470;
    function draw(){
      ctx.fillStyle='#eee9da';ctx.fillRect(0,0,900,470);
      ctx.strokeStyle='#d7d5c8';ctx.lineWidth=1;ctx.beginPath();
      for(let x=18;x<900;x+=25){ctx.moveTo(x,0);ctx.lineTo(x,470);}
      for(let y=20;y<470;y+=25){ctx.moveTo(0,y);ctx.lineTo(900,y);}ctx.stroke();
      ctx.strokeStyle='#334b49';ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';
      for(const stroke of notes){
        ctx.beginPath();stroke.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
      }
    }
    let active=null;
    const point=e=>{const b=canvas.getBoundingClientRect();return [Math.round((e.clientX-b.left)*900/b.width),Math.round((e.clientY-b.top)*470/b.height)];};
    canvas.onpointerdown=e=>{if(active!==null)return;active=e.pointerId;canvas.setPointerCapture(active);const p=point(e);notes.push([p,[p[0]+1,p[1]]]);draw();};
    canvas.onpointermove=e=>{if(active!==e.pointerId)return;const p=point(e),last=notes.at(-1).at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])>2){notes.at(-1).push(p);draw();}};
    canvas.onlostpointercapture=()=>{if(active!==null)changed();active=null;};draw();return draw;
  }
};
