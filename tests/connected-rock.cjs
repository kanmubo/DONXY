// Offline check of the static rock surface on the same lattice as the WebGL mesh.
// A solid vertex inside a tetrahedron belongs to the bed if a solid edge reaches it.
global.window=global;
for(const name of ['geology','world','dive-sites','site-world'])require('../'+name+'.js');

function detachedVertices(world){
  const step=CaveGeology.meshStep;
  const bounds=['x','y','z'].map(axis=>{
    const positions=world.nodes.map(n=>n[axis]);
    return [Math.floor((Math.min(...positions)-10)/step),Math.ceil((Math.max(...positions)+10)/step)];
  });
  // One empty border simplifies edge traversal. Mark all solid box faces as
  // bedrock, then look for solid vertices water isolates inside the surveyed area.
  const [width,height,depth]=bounds.map(([low,high])=>high-low+3);
  const layer=width*height,size=layer*depth;
  const solid=new Uint8Array(size),queue=new Int32Array(size);
  let count=0;
  for(let k=1;k<depth-1;k++)for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
    const x=i-1+bounds[0][0],y=j-1+bounds[1][0],z=k-1+bounds[2][0];
    if(world.clearance(x*step,y*step,z*step)>0)continue;
    const n=k*layer+j*width+i;
    if(i===1||i===width-2||j===1||j===height-2||k===1||k===depth-2)queue[count++]=n;
    else solid[n]=1;
  }
  const offsets=[1,width,layer,1+width,1+layer,width+layer,1+width+layer].flatMap(d=>[d,-d]);
  for(let i=0;i<count;i++){
    for(const delta of offsets){
      const n=queue[i]+delta;
      if(!solid[n])continue;
      solid[n]=0;queue[count++]=n;
    }
  }
  const isolated=[];
  for(let n=0;n<size;n++)if(solid[n]){
    isolated.push([n%width-1+bounds[0][0],Math.floor(n/width)%height-1+bounds[1][0],Math.floor(n/layer)-1+bounds[2][0]]);
  }
  return isolated;
}

for(const site of Object.values(DiveSites)){
  const world=site.scene?ExpeditionWorld.create(site):SurveyWorld;
  const isolated=detachedVertices(world);
  console.log(site.name+': '+isolated.length+' disconnected solid vertices');
  if(isolated.length){
    console.log('Lattice coordinates (first 32): '+JSON.stringify(isolated.slice(0,32)));
    process.exitCode=1;
  }
}
