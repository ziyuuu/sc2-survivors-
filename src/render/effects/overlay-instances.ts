import * as THREE from 'three';
import type {Point3} from '../../simulation/combat/hero-attack-upgrades';

type Batch={mesh:THREE.InstancedMesh;data:THREE.InstancedBufferAttribute;count:number;cells:number};
const along=new THREE.Vector3(),across=new THREE.Vector3(),normal=new THREE.Vector3(),observed=new THREE.Vector3();
const basis=new THREE.Matrix4(),color=new THREE.Color();

export function faceCameraSprite(object:THREE.Object3D,camera:THREE.Camera,point:Point3,size:number,angle:number){
 object.position.set(point.x,point.y,point.z);
 object.quaternion.copy(camera.quaternion);
 object.rotateZ(angle);
 object.scale.set(size,size,1);
}

function alignGunRibbon(object:THREE.Object3D,camera:THREE.Camera,tail:Point3,head:Point3,width:number){
 along.set(head.x-tail.x,head.y-tail.y,head.z-tail.z);
 const length=along.length();
 if(length<.001)return;
 along.divideScalar(length);
 object.position.set((tail.x+head.x)/2,(tail.y+head.y)/2,(tail.z+head.z)/2);
 normal.copy(camera.position).sub(object.position).normalize();
 across.crossVectors(along,normal).normalize();
 normal.crossVectors(across,along).normalize();
 object.quaternion.setFromRotationMatrix(basis.makeBasis(across,along,normal));
 object.scale.set(width,length,1);
 return observed.set(0,1,0).applyQuaternion(object.quaternion).dot(along);
}

export const gunDepthBias=(key:string)=>key==='arc'?.06:key==='fire'||key==='fireTrail'?.12:0;
export function drawGunRibbon(object:THREE.Object3D,camera:THREE.Camera,batch:Batch|undefined,key:string,
 orientation:{count:number;minimumAlignment:number},tail:Point3,head:Point3,width:number,tint:number,
 opacity:number,frame:number,neutralize:boolean,intensity:number){
 const alignment=alignGunRibbon(object,camera,tail,head,width);
 if(alignment===undefined)return;
 orientation.minimumAlignment=Math.min(orientation.minimumAlignment,alignment);
 orientation.count++;
 drawOverlayInstance(batch,object,camera,tint,opacity,frame,neutralize,intensity,gunDepthBias(key));
}

export function drawOverlayInstance(batch:Batch|undefined,object:THREE.Object3D,camera:THREE.Camera,
 tint:number,opacity:number,frame:number,neutralize:boolean,intensity:number,depthBias=0){
 if(!batch||batch.count>=batch.mesh.instanceMatrix.count||opacity<=.001)return;
 if(depthBias)object.position.addScaledVector(normal.copy(camera.position).sub(object.position).normalize(),depthBias);
 object.updateMatrix();
 const index=batch.count++;
 batch.mesh.setMatrixAt(index,object.matrix);
 batch.mesh.setColorAt(index,color.set(tint));
 batch.data.setXYZW(index,Math.max(0,Math.min(batch.cells-1,Math.floor(frame))),opacity,neutralize?1:0,intensity);
}

export function placePooledSprite(group:THREE.Group,pool:THREE.Sprite[],index:number,material:THREE.SpriteMaterial,point:Point3,size:number){
 let sprite=pool[index];
 if(!sprite){sprite=new THREE.Sprite(material);group.add(sprite);pool.push(sprite);}
 sprite.material=material;
 sprite.position.copy(point);
 sprite.scale.setScalar(size);
 sprite.visible=true;
}
