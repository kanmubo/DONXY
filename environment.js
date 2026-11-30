'use strict';
window.CaveEnvironment = (() => {
  const maxVisible=12;
  function create(collapsed,siltScale=1,world=window.SurveyWorld){
    const flakes=world.scene?CaveView.looseFlakes(world).map(bed=>({bed,time:-1,offset:0})): [];
    return {world,flakes,age:collapsed&&world.rockfall?12:-1,siltScale,clouds:[],emission:0,silt:0,warned:false,dry:false,
      last:null,probe:null,confined:false,kickSide:1};
  }

  function addCloud(env,x,y,z,mass,radius,eddy=false){
    const world=env.world;
    const nearby=env.clouds.find(c=>c.eddy===eddy && world.distance(c,{x,y,z})<(eddy?.44:1.12) &&
      world.clearance((c.x+x)*.5,(c.y+y)*.5,(c.z+z)*.5)>.05);
    mass*=env.siltScale;
    if(nearby){
      nearby.mass=Math.min(1.65*env.siltScale,nearby.mass+mass);
    }else{
      env.clouds.push({x,y,z,mass,radius,eddy,life:0,extent:radius,cy:y});
    }
  }

  // Both renderers use the same ellipsoids. Only the part of a sightline in silty
  // water before its first opaque surface contributes to extinction.
  function visibleClouds(clouds,p){
    const cp=Math.cos(p.pitch),fx=Math.sin(p.yaw)*cp,fy=Math.sin(p.pitch),fz=Math.cos(p.yaw)*cp;
    const range=c=>Math.hypot(c.x-p.x,c.y-p.y,c.z-p.z)-c.extent;
    return clouds.filter(c=>range(c)<21 && (c.x-p.x)*fx+(c.cy-p.y)*fy+(c.z-p.z)*fz>=-c.extent)
      .sort((a,b)=>range(a)-range(b)).slice(0,maxVisible);
  }
  function column(c,p,dx,dy,dz,distance){
    const x=p.x-c.x,y=(p.y-c.cy)*1.55,z=p.z-c.z,vy=dy*1.55;
    const speed=dx*dx+vy*vy+dz*dz,mid=-(x*dx+y*vy+z*dz)/speed;
    const r2=c.extent*c.extent;
    const h2=(r2-(x*x+y*y+z*z-mid*mid*speed))/speed;
    if(h2<=0)return 0;
    const h=Math.sqrt(h2),a=Math.max(-h,-mid),b=Math.min(h,distance-mid);
    return b>a?c.mass*speed/r2*(b-a)*(h2-(a*a+a*b+b*b)/3):0;
  }

  function updateFlakes(env,p,effort,dt){
    for(const flake of env.flakes){
      const bed=flake.bed;
      if(flake.time<0){
        if(!effort||env.dry)continue;
        const n=env.world.byId[bed.station],dx=n.x-p.x,dy=n.y-p.y,dz=n.z-p.z;
        const dist=Math.hypot(dx,dy,dz);
        if(dist>4.8 || dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)<-.10)continue;
        // A second passage can pass very close to the release point behind a wall.
        let exposed=true;
        for(let t=.15;t<1;t+=.15){
          if(env.world.clearance(p.x+dx*t,p.y+dy*t,p.z+dz*t)<.08){exposed=false;break;}
        }
        if(!exposed)continue;
        flake.time=0;
      }
      if(flake.offset===bed.travel)continue;
      flake.time+=dt;
      const t=Math.min(1,Math.max(0,(flake.time-bed.delay)/bed.duration));
      flake.offset=bed.travel*t*t*(2-t);
    }
  }

  function update(env,p,effort,dt,onEvent){
    const world=env.world;
    const wasDry=env.dry;
    env.dry=world.dryPocket(p);
    if(wasDry!==env.dry)onEvent(env.dry?'air':'submerge');
    updateFlakes(env,p,effort,dt);
    const fallDistance=world.rockfall?world.distance(p,world.rockfall):Infinity;
    if(env.age<0 && !env.warned && fallDistance<9.2){env.warned=true;onEvent('grit');}
    if(env.age<0 && fallDistance<4.95){env.age=0;onEvent('fall');}
    if(env.age>=0){
      const previous=env.age;
      env.age=Math.min(12,env.age+dt);
      if(env.siltScale>0 && previous<.8 && env.age>=.8){
        const f=world.rockfall;addCloud(env,f.x,f.y,f.z,1.65,3.2);
      }
    }

    if(env.siltScale===0)return;
    env.emission=Math.max(0,env.emission-dt);
    const moving=env.last && world.distance(p,env.last)>.03*dt;
    if(!env.dry && p.y<0 && moving && effort>.08 && env.emission===0){
      if(!env.probe || world.distance(env.probe,p)>.28){
        env.probe={x:p.x,y:p.y,z:p.z};
        env.confined=world.confined(p);
      }
      const deposit=world.sediment.some(n=>Math.hypot(p.x-n.x,p.z-n.z)<n.r+1.8 &&
        p.y<n.y-n.r*n.stretch+(effort>1.2?2.8:1.25) && p.y>n.y-n.r*n.stretch-1.1);
      if(env.confined || deposit){
        // Kick up a pocket behind and below the fins, staying on the water side of the rock.
        const length=world.distance(p,env.last);
        const dx=(env.last.x-p.x)/length,dy=(env.last.y-p.y)/length,dz=(env.last.z-p.z)/length;
        let step=.62;
        while(step>.04 && world.clearance(p.x+dx*step,p.y+(dy-.75)*step,p.z+dz*step)<.16)step*=.5;
        addCloud(env,p.x+dx*step,p.y+(dy-.75)*step,p.z+dz*step,
          (deposit?.61:.47)*Math.min(1.6,effort),deposit?1.48:1.12);
        // A small return current lifts silt alongside the swimmer into the light.
        // Its source stays in the passage as the diver swims through it.
        const power=Math.max(0,Math.min(1,(effort-1)/.9));
        const reach=.90+.28*power,side=env.kickSide*(.34+.12*power);
        const ox=-dx*reach+dz*side,oy=-dy*reach-.30,oz=-dz*reach-dx*side;
        let fraction=1;
        while(fraction>.08 && (world.clearance(p.x+ox*fraction,p.y+oy*fraction,p.z+oz*fraction)<.14 ||
          world.clearance(p.x+ox*fraction*.5,p.y+oy*fraction*.5,p.z+oz*fraction*.5)<.14))fraction*=.5;
        addCloud(env,p.x+ox*fraction,p.y+oy*fraction,p.z+oz*fraction,
          (.24+.32*power)*Math.min(1,effort),.68+.24*power,true);
        env.kickSide*=-1;
        env.emission=.43-.10*power;
      }
    }
    env.last={x:p.x,y:p.y,z:p.z};
    let concentration=0;
    for(const c of env.clouds){
      c.life+=dt;
      c.mass*=Math.exp(-dt/(c.eddy?3.2:24));
      c.extent=c.radius+(c.eddy?.34:1.03)*(1-Math.exp(-c.life/(c.eddy?1.2:8)));
      c.cy=c.y+.17*(1-Math.exp(-c.life/3))-.28*(1-Math.exp(-c.life/32));
      const d2=((p.x-c.x)**2+((p.y-c.cy)*1.55)**2+(p.z-c.z)**2)/(c.extent*c.extent);
      concentration+=c.mass*Math.max(0,1-d2);
    }
    env.clouds=env.clouds.filter(c=>c.mass>.035);
    const goal=env.dry?0:Math.min(1,concentration);
    env.silt+=(goal-env.silt)*(1-Math.exp(-dt*3));
  }
  return {create,update,visibleClouds,column};
})();
