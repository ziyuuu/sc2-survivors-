const widths=new Map([[5120,1],[5121,1],[5122,2],[5123,2],[5124,4],[5125,4],[5126,4],[5131,2]]);

export function splitExactBindings(vertices, columns){
 const representatives=[], indices=new Uint32Array(vertices), seen=new Map();
 for(let vertex=0;vertex<vertices;vertex++){
  const bytes=columns.map(({bytes,stride,size})=>String.fromCharCode(...bytes.subarray(vertex*stride,vertex*stride+size))).join('');
  let group=seen.get(bytes);
  if(group===undefined){group=representatives.length;representatives.push(vertex);seen.set(bytes,group);}
  indices[vertex]=group;
 }
 return {representatives,indices};
}

// Copy bytes from the GL buffers bound at actual draws. The original VAO
// descriptors govern normalization, component type, striding and divisor.
export function prepareExactBindings(gl,input,vertices){
 const old=gl.getParameter(gl.ARRAY_BUFFER_BINDING), columns=[];
 const offsets={skinIndex:4,skinWeight:4,unitUpper:1};
 for(const name of ['skinIndex','skinWeight'])if(!input.attribs[name])throw Error('Missing live vertex groups input '+name);
 try{
  for(const [name,a] of Object.entries(input.attribs)){
   if(!offsets[name]){
    if(a.divisor!==1)throw Error('Unexpected non-instance input '+name);
    continue;
   }
   const component=widths.get(a.type);
   if(!component||a.divisor!==0||a.size!==4)throw Error('Unhandled live vertex groups binding '+name);
   const width=a.size*component, stride=a.stride||width, size=offsets[name]*component;
   const bytes=new Uint8Array((vertices-1)*stride+width);
   gl.bindBuffer(gl.ARRAY_BUFFER,a.buffer);gl.getBufferSubData(gl.ARRAY_BUFFER,a.offset,bytes);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Could not read actual binding bytes for '+name);
   columns.push({name,a,bytes,stride,size,width});
  }
  const {representatives,indices}=splitExactBindings(vertices,columns), owned=[];
  const packed={...input,attribs:{...input.attribs}};
  try{
   for(const {name,a,bytes,stride,width} of columns){
    const data=new Uint8Array(representatives.length*width);
    for(const [group,vertex] of representatives.entries())data.set(bytes.subarray(vertex*stride,vertex*stride+width),group*width);
    const buffer=gl.createBuffer();owned.push({buffer,bytes:data.byteLength});
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    packed.attribs[name]={...a,buffer,stride:0,offset:0};
   }
   return {packed,indices,groups:representatives.length,bytes:owned.reduce((sum,x)=>sum+x.bytes,0),dispose(){for(const {buffer} of owned)gl.deleteBuffer(buffer);}};
  }catch(error){for(const {buffer} of owned)gl.deleteBuffer(buffer);throw error;}
 }finally{gl.bindBuffer(gl.ARRAY_BUFFER,old);}
}

export function mapRows(layout,indices,maxSize){
 const height=Math.ceil(indices.length/(layout.width*4));
 if(layout.height+height>maxSize)throw RangeError('Group map exceeds actual RGBA32F height');
 const data=new Float32Array(layout.width*height*4);
 data.set(indices);
 return {groupRow:layout.height,height,data};
}

export function groupTextureLayout(groups,instances,maxSize){
 const width=groups*4, height=instances;
 if(!Number.isInteger(groups)||!Number.isInteger(instances)||width<=0||height<=0||width>maxSize||height>maxSize||width*height>0x7fffffff)
  throw RangeError('Invalid per-instance group row layout');
 return {vertices:groups,instances,width,height,bytes:width*height*16};
}

export function glbGroupCounts(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw Error('Expected GLB v2');
 const jsonLength=view.getUint32(12,true), doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+jsonLength)));
 const bin=bytes.subarray(28+jsonLength);
 return doc.meshes.flatMap(mesh=>mesh.primitives.map(primitive=>{
  const columns=['JOINTS_0','WEIGHTS_0'].map(name=>{
   const attr=doc.accessors[primitive.attributes[name]], buf=doc.bufferViews[attr.bufferView];
   if(attr.type!=='VEC4'||attr.sparse||buf.buffer!==0)throw Error('Unsupported original GLB layout '+name);
   const size=4*widths.get(attr.componentType),stride=buf.byteStride??size,offset=(buf.byteOffset??0)+(attr.byteOffset??0);
   return {bytes:bin.subarray(offset,offset+attr.count*stride),stride,size,count:attr.count,component:attr.componentType,normalized:!!attr.normalized};
  });
  const vertices=columns[0].count;
  if(!columns.every(x=>x.count===vertices))throw Error('Joint and weight counts differ');
  const {representatives}=splitExactBindings(vertices,columns);
  return {vertices,groups:representatives.length,components:columns.map(({component,normalized})=>[component,normalized])};
 }));
}
