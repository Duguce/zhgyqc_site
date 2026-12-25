import {Box3,Frustum,Matrix4,FrontSide} from 'three';
import {V} from '../core/studio.js';
import {doorZ} from './grid.js';

// A ray from the bridge can reach furniture through the moon window or
// the sliding leaves. Project each box onto the wider, rectangular reveal.
// Test the bounds of the opening, never just the centre of an object.
export function throughOpening({x,y,z},gap,{min:a,max:b}){
  if(x>=-4.7)return true;
  if(z<0&&(a.y<3.72||y<3.72)&&(-z)*(b.x+1.56)+(x+1.56)*a.z>=0)return true;
  if(!gap)return false;
  const d=-4.7-x,w=gap*.914+.035;
  const near=z-doorZ-w,far=z-doorZ+w;
  return (a.z-doorZ-w)*d+near*((near<0?b:a).x+4.7)<=0
      && (b.z-doorZ+w)*d+far*((far<0?a:b).x+4.7)>=0;
}

export function sightlines(building,desk,pet){
  const panes=[],fixtures=[],view=new Frustum(),clip=new Matrix4();
  // The enclosing sphere of an entire pitched roof or long rail extends
  // well below the eaves. Use tighter bounds on the rigid batches only.
  building.updateMatrixWorld(true);
  building.traverse(o=>{
    if(!o.isMesh||o.isSkinnedMesh)return;
    if(o.parent!==building&&o.matrixAutoUpdate)return;
    const bounds=new Box3().setFromObject(o);
    // Foundation blocks also lie inside the plan. They remain visible
    // from below the sill and must never be treated as furniture.
    if(o.parent===building&&bounds.min.y>0&&bounds.min.z>.12&&bounds.max.z<7.4&&
       bounds.min.x>-4.4&&bounds.max.x<4.4){
      fixtures.push([o,bounds.expandByScalar(.025)]);
      return;
    }
    if(bounds.min.y>2.95||bounds.max.y<.05)panes.push([o,bounds.expandByScalar(.16)]);
  });
  const body=new Box3();
  for(const root of [desk.table,...desk.shelves,pet.root]){
    root.updateMatrixWorld(true);
    const animal=root===pet.root;
    let whole;
    root.traverse(o=>{
      if(!o.isMesh&&!o.isSprite&&!o.isPoints)return;
      if(o.isSprite&&!animal)whole??=new Box3().setFromObject(root).expandByScalar(.095);
      const box=animal?body:o.isSprite?whole:new Box3().setFromObject(o).expandByScalar(.065);
      fixtures.push([o,box]);
    });
  }
  const centre=V(),extent=V(.66,.8,.725);
  let active=false;
  return (camera,opening,entry)=>{
    if(!entry&&!active)return;
    active=entry;
    if(entry){
      view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      centre.set(pet.actor.loc.x,0,pet.actor.loc.z).multiplyScalar(.168).add(pet.root.position);
      body.min.copy(centre).sub(extent);body.max.copy(centre).add(extent);
    }
    // Only layer zero is used by the moving eye. Leave every light and
    // the independent optical exposures alone. Restore all shadow casters
    // for the initial bake and any change in solar position.
    for(const [o,b] of panes){
      if(!entry||view.intersectsBox(b))o.layers.enable(0);
      else o.layers.disable(0);
    }
    for(const [o,b] of fixtures){
      if(!entry||throughOpening(camera.position,opening,b))o.layers.enable(0);
      else o.layers.disable(0);
    }
  };
}

// For rigid, single-sided triangles only. The dot product is largest
// at the corner of the approach volume selected by the face normal.
// Keep grazing faces and anything whose shader moves the vertices.
const approachBox=new Box3(V(-19,1,-12.2),V(-4.7,5.8,3.3));
const base=V(),a=V(),b=V();
function turnedAway(p,index,i){
  base.fromBufferAttribute(p,index[i]);
  a.fromBufferAttribute(p,index[i+1]).sub(base);
  b.fromBufferAttribute(p,index[i+2]).sub(base);
  const {x,y,z}=a.cross(b);
  const {min,max}=approachBox;
  return x*((x>0?max:min).x-base.x)+y*((y>0?max:min).y-base.y)+z*((z>0?max:min).z-base.z)<-1e-7;
}

// One stable counting sort per rigid batch. A common invisible prefix
// and the two areas behind the roof ridge occupy disjoint index ranges.
// No new GPU buffers or materials and no per-frame traversal of faces.
export function shelter(tiles,walk,house,trim){
  const batches=[],wedge=1.08,heel=-4.7;
  for(const root of [tiles,tiles.parent,walk,house,trim])for(const part of root.children){
    if(!part.isMesh||part.matrixAutoUpdate)continue;
    const g=part.geometry,p=g.attributes.position;
    if(!g.index||g.index.count<3000)continue;
    const rigid=part.material.side===FrontSide&&!g.attributes.cut;
    const roof=root===tiles||root===tiles.parent,bridge=root===walk;
    const index=g.index.array,n=index.length;
    const bins=new Uint8Array(n/3),count=[0,0,0,0];
    for(let i=0;i<n;i+=3){
      let band=roof?3:bridge?2:1;
      if(rigid&&turnedAway(p,index,i))band=0;
      for(let j=i;band>1&&j<i+3;j++){
        const v=index[j],x=p.getX(v),z=p.getZ(v);
        // Keep the outer ends and rolled returns outside the cut.
        const far=z>3.94&&x>heel+wedge*(z-3.75);
        const under=x> -4.32&&Math.abs(z-3.75)<4&&p.getY(v)>4.18;
        band=Math.min(band,bridge?1+(x< -8.27):far?3:1+under);
      }
      count[band]+=3;
      bins[i/3]=band;
    }
    if(count[1]===n)continue;
    const offset=[0,count[0],count[0]+count[1],n-count[3]],copy=index.slice();
    for(let i=0;i<n;i++)index[offset[bins[Math.floor(i/3)]]++]=copy[i];
    batches.push([g,offset[0],offset[1],offset[2],bridge]);
  }
  const view=new Frustum(),clip=new Matrix4();
  const path=new Box3(V(-19,-4,1),V(-8.26,3,8));
  return (camera,warm)=>{
    const {x,y,z}=camera.position;
    const approach=!warm&&approachBox.containsPoint(camera.position);
    const low=!warm&&x> -8.2&&x< -4.5&&y<1.87&&z>2.51&&z<3.17;
    const high=!warm&&z< -7&&y<5.65&&x< -5&&x>heel+wedge*(z-3.75);
    view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const passed=!warm&&!view.intersectsBox(path);
    for(const [g,back,edge,face,bridge] of batches){
      const begin=approach?back:0;
      const end=(bridge?passed:low)?edge:high?face:Infinity;
      g.setDrawRange(begin,end-begin);
    }
  };
}
