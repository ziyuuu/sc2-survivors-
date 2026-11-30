import assert from 'node:assert/strict';
import {Vector3} from 'three';

/** Bind-space area and the original skin weights of each emitting face. */
export function emissionSurface(sections,parser,emitter){
 const read=ref=>sections.getSectionByReference(ref)?.content??[];
 const division=read(sections.model.divisions)[0],regions=read(division.regions),faces=read(division.faces);
 const lookup=read(sections.model.bone_lookup),inverse=read(sections.model.bone_rests);
 const bytes=sections.getSectionByReference(sections.model.vertices).rawBytes;
 const desc=parser.M3StructureDescription.getVertexDescription(sections.model.vertex_flags);
 const vertices=desc.instances(bytes,Math.floor(bytes.byteLength/desc.size));
 const surface={vertices:[],triangles:[]};
 let total=0;
 for(const regionId of emitter.emit_shape_regions){
  const region=regions[regionId],offset=surface.vertices.length;
  const local=vertices.slice(region.first_vertex_index,region.first_vertex_index+region.vertex_count);
  for(const v of local){
   const skin=[];
   for(let i=0;i<4;i++)if(v['weight'+i]){
    const bone=lookup[region.first_bone_lookup_index+v['lookup'+i]],m=inverse[bone].matrix,p=v.pos;
    const bind=['x','y','z'].map(k=>m.x[k]*p.x+m.y[k]*p.y+m.z[k]*p.z+m.w[k]);
    skin.push([bone,v['weight'+i]/255,...bind]);
   }
   assert.ok(skin.length,'Unbound emission vertex');surface.vertices.push(skin);
  }
  const pos=i=>new Vector3().copy(local[i].pos);
  for(let j=region.first_face_index;j<region.first_face_index+region.face_count;j+=3){
   const [a,b,c]=faces.slice(j,j+3),origin=pos(a);
   const weight=local[a].color?(local[a].color.r+local[b].color.r+local[c].color.r)/(3*255):1;
   const area=pos(b).sub(origin).cross(pos(c).sub(origin)).length()*.5*weight;
   if(area>0)surface.triangles.push([offset+a,offset+b,offset+c,total+=area]);
  }
 }
 assert.ok(total>0,'Empty original mesh emission surface');return surface;
}
