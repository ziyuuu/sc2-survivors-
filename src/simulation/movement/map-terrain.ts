import {terrainFireClear} from '../combat/terrain-fire';
import type {Point,Body} from '../types';
import type {MapDefinition,TerrainQuery} from '../../data/map-definition';
import {AIR_HEIGHT} from '../../data/terrain';
const FOOTPRINT=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]] as const;
const NEIGHBOURS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);

/** Link each undirected edge once. Bit order follows NEIGHBOURS: E, W, S, N, SE, NE, SW, NW. */
export function buildMovementGraph(d: Pick<MapDefinition, 'walkWidth' | 'walkHeight' | 'cellSize'>,
 valid: Uint8Array, heights: Float64Array) {
 const width = d.walkWidth, height = d.walkHeight, size = valid.length;
 const edges = new Uint8Array(size), components = new Int32Array(size);
 const cardinal = d.cellSize * 1.15 + .035;
 const diagonal = Math.hypot(1, 1) * d.cellSize * 1.15 + .035;
 for (let y = 0, i = 0; y < height; y++) {
  const down = y + 1 < height, up = y > 0;
  for (let x = 0; x < width; x++, i++) {
   if (!valid[i]) continue;
   const z = heights[i], right = x + 1 < width, east = i + 1, south = i + width, north = i - width;
   let mask = edges[i];
   if (right && valid[east] && !(Math.abs(z - heights[east]) > cardinal)) {
    mask |= 1;
    edges[east] |= 2;
   }
   if (down && valid[south] && !(Math.abs(z - heights[south]) > cardinal)) {
    mask |= 4;
    edges[south] |= 8;
   }
   if (right && down && valid[east] && valid[south] && valid[south + 1] && !(Math.abs(z - heights[south + 1]) > diagonal)) {
    mask |= 16;
    edges[south + 1] |= 128;
   }
   if (right && up && valid[east] && valid[north] && valid[north + 1] && !(Math.abs(z - heights[north + 1]) > diagonal)) {
    mask |= 32;
    edges[north + 1] |= 64;
   }
   edges[i] = mask;
  }
 }
 const offsets = [1, -1, width, -width, width + 1, 1 - width, width - 1, -width - 1];
 const queue = new Int32Array(size);
 for (let seed = 0, component = 0; seed < size; seed++) {
  if (!valid[seed] || components[seed]) continue;
  let head = 0, tail = 1;
  queue[0] = seed;
  components[seed] = ++component;
  while (head < tail) {
   const current = queue[head++];
   // Visit only set bits, from lowest to highest, preserving seeded route order.
   for (let mask = edges[current]; mask; mask &= mask - 1) {
    const direction = 31 - Math.clz32(mask & -mask), next = current + offsets[direction];
    if (components[next]) continue;
    components[next] = component;
    queue[tail++] = next;
   }
  }
 }
 return {edges, components};
}
/** Original map coordinates and collision data, shared with rendering. Cached routes are simulation data. */
export class MapTerrain implements TerrainQuery {
 stage=1;readonly routes=new Map<string,Point[]>();private grids=new Map<number,Uint8Array>();private maxRoutes=512;private failedRoutes=new Set<string>();private graphs=new Map<number,{edges:Uint8Array;components:Int32Array}>();private cellHeights:Float64Array|undefined;
 private readonly maxTerrainHeight:number;
 // A search completes synchronously. Stamps avoid clearing the whole map for each route.
 private searchPrev?:Int32Array;private searchCost?:Float64Array;private searchSeen?:Uint32Array;private searchClosed?:Uint32Array;private searchGeneration=0;
 constructor(readonly definition:MapDefinition){if(definition.version!==1||definition.source.worldUnitsPerSc2Unit!==1)throw Error('Unsupported map scale');let high=-Infinity;for(const value of definition.heights){if(!Number.isFinite(value)){high=Infinity;break;}if(value>high)high=value;}this.maxTerrainHeight=high;}
 setStage(stage:number){if(this.stage===stage)return;this.stage=stage;this.routes.clear();this.grids.clear();this.failedRoutes.clear();this.graphs.clear();this.openingPrefix=undefined;}
 private openingPrefix?:Uint32Array;
 private openingSum(){
  if(this.openingPrefix)return this.openingPrefix;
  const d=this.definition,stride=d.walkWidth+1,prefix=new Uint32Array(stride*(d.walkHeight+1));
  for(let y=0;y<d.walkHeight;y++){let row=0;for(let x=0;x<d.walkWidth;x++){const at=y*d.walkWidth+x;row+=!d.opening[at]||d.opening[at]>this.stage?1:0;prefix[(y+1)*stride+x+1]=prefix[y*stride+x+1]+row;}}
  return this.openingPrefix=prefix;
 }
 private local(p:Point){return {x:p.x+this.definition.origin[0],y:this.definition.origin[1]-p.z};}
 private cell(p:Point){return this.cellAt(p.x,p.z);}
 private cellAt(px:number,pz:number){const d=this.definition,x=Math.floor((px+d.origin[0])/d.cellSize),y=Math.floor((d.origin[1]-pz)/d.cellSize);return x>=0&&y>=0&&x<d.walkWidth&&y<d.walkHeight?y*d.walkWidth+x:-1;}
 private center(i:number){const d=this.definition;return {x:(i%d.walkWidth+.5)*d.cellSize-d.origin[0],z:d.origin[1]-(Math.floor(i/d.walkWidth)+.5)*d.cellSize};}
 height(p:Point){const d=this.definition,x=Math.max(0,Math.min(d.width-1.00001,p.x+d.origin[0])),y=Math.max(0,Math.min(d.height-1.00001,d.origin[1]-p.z)),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,i=iy*d.width+ix;return (d.heights[i]*(1-fx)+d.heights[i+1]*fx)*(1-fy)+(d.heights[i+d.width]*(1-fx)+d.heights[i+d.width+1]*fx)*fy;}
 isOpen(p:Point){const i=this.cell(p);return i>=0&&this.definition.opening[i]>0&&this.definition.opening[i]<=this.stage;}
 region(p:Point){const q=this.local(p);return Math.floor(q.x/4)+Math.floor(q.y/4)*Math.ceil(this.definition.width/4);}
 flatHeight(a:Point,b:Point,r=0){if(distance(a,b)>4)return -1;const h=this.height(a);return this.canOccupy(a,r)&&this.canOccupy(b,r)&&Math.abs(h-this.height(b))<.005&&this.walkLine(a,b,r)?h:-1;}
 canOccupy(p:Point,r:number){const i=this.cell(p),d=this.definition;if(i<0||!d.opening[i]||d.opening[i]>this.stage||!d.walk[i]||d.clearance[i]<r+.12)return false;
  // Interior footprints cannot touch a closed sector: O(1) summed-area broad phase.
  // Near a boundary retain the exact eight original probes (do not reject legal corners).
  if(r<=.01)return true;
  const minX=Math.floor((p.x+d.origin[0]-r)/d.cellSize),maxX=Math.floor((p.x+d.origin[0]+r)/d.cellSize),
   minY=Math.floor((d.origin[1]-p.z-r)/d.cellSize),maxY=Math.floor((d.origin[1]-p.z+r)/d.cellSize);
  if(minX>=0&&minY>=0&&maxX<d.walkWidth&&maxY<d.walkHeight){const prefix=this.openingSum(),stride=d.walkWidth+1;
   if(prefix[(maxY+1)*stride+maxX+1]-prefix[minY*stride+maxX+1]-prefix[(maxY+1)*stride+minX]+prefix[minY*stride+minX]===0)return true;
  }

  if(r>.01)for(const [x,z] of FOOTPRINT){const j=this.cellAt(p.x+x*r,p.z+z*r);if(j<0||!d.opening[j]||d.opening[j]>this.stage)return false;}return true;}

 canStep(a:Point,b:Point,r:number){return this.canOccupy(b,r)&&Math.abs(this.height(a)-this.height(b))<=distance(a,b)*1.15+.035;}
 walkLine(a:Point,b:Point,r:number){
  const n=Math.max(1,Math.ceil(distance(a,b)/.4));let old=a,oldHeight:number|undefined;
  for(let j=1;j<=n;j++){const p={x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n};
   // Keep occupancy first, including on the first sample. Height is static during
   // this query, so the last accepted sample supplies the next segment's start.
   if(!this.canOccupy(p,r))return false;
   oldHeight??=this.height(old);const height=this.height(p);
   if(!(Math.abs(oldHeight-height)<=distance(old,p)*1.15+.035))return false;
   old=p;oldHeight=height;
  }return true;
 }
 sameContactLayer(a:Point,b:Point){return Math.abs(this.height(a)-this.height(b))<.8;}
 lineOfFire(a:Point,b:Point,airA=false,airB=false,melee=false){
  if(melee)return this.walkLine(a,b,0);
  if(airA&&airB)return true;
  // Height is bilinear between source vertices, so no point on the map can
  // exceed their global maximum. This exact bound skips dense ray samples
  // for airborne fire and shots from the highest ground.
  const ceiling=Math.max(airA?AIR_HEIGHT:this.height(a)+.75,airB?AIR_HEIGHT:this.height(b)+.75);
  if(this.maxTerrainHeight<=ceiling+.03)return true;
  return terrainFireClear(p=>this.height(p),a,b,airA,airB,AIR_HEIGHT);
 }
 bodyHeight(b:Pick<Body,'x'|'z'|'flying'>){return b.flying?AIR_HEIGHT:this.height(b);}
 /** Radius-aware A* with shared cached routes. Direct unobstructed movement never runs a search. */
 routeGoal(a:Point,b:Point,r:number,_half:number):Point {
  if(this.walkLine(a,b,r))return b;
  let from=this.cell(a);const rawTo=this.cell(b),d=this.definition;if(from<0||rawTo<0)return a;
  // Use the actual footprint; rounding the .9 anchor to 1.0 sealed valid passages.
  const grid=this.valid(r);let to=rawTo;
  if(!grid[to]||!this.walkLine(this.center(to),b,r)){
   let closest=Infinity;to=-1;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const x=rawTo%d.walkWidth+dx,y=Math.floor(rawTo/d.walkWidth)+dy,j=y*d.walkWidth+x;
    if(x<0||y<0||x>=d.walkWidth||y>=d.walkHeight||!grid[j])continue;const q=this.center(j),v=distance(q,b);if(v<closest&&this.walkLine(q,b,r)){closest=v;to=j;}}
   if(to<0)return a;
  }
  const components=this.graph(r).components;
  // Actual legal sub-cell positions can straddle a raster corner whose centre belongs
  // to a different island. Reconnect through a physically walkable nearby centre;
  // the returned route still moves continuously and cannot cross a cliff or wall.
  if(!grid[from]||components[from]!==components[to]||!this.walkLine(a,this.center(from),r)){
   const rawFrom=from;let best=Infinity;from=-1;
   // Search nearby rings only on this exceptional sub-cell recovery path.
   // Thin legal strips along raster edges may be several cells from a usable centre.
   for(let ring=1;ring<=8&&from<0;ring++)for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++){if(ring>1&&Math.abs(dx)<ring&&Math.abs(dy)<ring)continue;const x=rawFrom%d.walkWidth+dx,y=Math.floor(rawFrom/d.walkWidth)+dy,j=y*d.walkWidth+x;if(x<0||y<0||x>=d.walkWidth||y>=d.walkHeight||!grid[j]||components[j]!==components[to])continue;const q=this.center(j),v=distance(a,q);if(v<best&&this.walkLine(a,q,r)){best=v;from=j;}}
   if(from<0)return a;
  }
  const exact=`${this.stage}:${from}:${to}:${r}`,key=this.stage+':'+Math.floor(from/d.walkWidth/6)+':'+Math.floor(from%d.walkWidth/6)+':'+to+':'+r;
  // Terrain and footprint graphs are static within a stage. A failed search for these
  // exact cells cannot become successful just because another simulation tick ran.
  // Do not share negative results across a bucket: a nearby body may be across a wall.
  if(this.failedRoutes.has(exact))return a;
  if(components[from]&&components[from]!==components[to])return a;
  const remember=(cacheKey:string,route:Point[])=>{if(this.routes.size>=this.maxRoutes)this.routes.delete(this.routes.keys().next().value!);this.routes.set(cacheKey,route);return route;};
  const search=(cacheKey:string)=>{const route=this.path(from,to,r);if(!route.length){if(this.failedRoutes.size>=2048)this.failedRoutes.delete(this.failedRoutes.values().next().value!);this.failedRoutes.add(exact);}return remember(cacheKey,route.length?[this.center(from),...route]:route);};
  let path=this.routes.get(key),fresh=false;
  if(!path){path=search(key);fresh=true;}
  const visible=(route:Point[])=>{for(let j=route.length-1;j>=0;j--)if(distance(a,route[j])>.1&&this.walkLine(a,route[j],r))return route[j];return null;};
  let goal=visible(path);
  // Repair an unusable shared route using an exact-start cache, without oscillating
  // the shared entry between units standing on opposite sides of the same wall.
  if(!goal&&!fresh){const fallbackKey='exact:'+exact;goal=visible(this.routes.get(fallbackKey)??search(fallbackKey));}

  return goal??a;
 }

 private valid(r:number){let grid=this.grids.get(r);if(!grid){grid=new Uint8Array(this.definition.walk.length);for(let i=0;i<grid.length;i++)grid[i]=this.canOccupy(this.center(i),r)?1:0;this.grids.set(r,grid);}return grid;}
 private centerHeights(){return this.cellHeights??=Float64Array.from({length:this.definition.walk.length},(_,i)=>this.height(this.center(i)));}
 connectedLocations(origin:Point,r:number,space:number){
  const d=this.definition,W=d.walkWidth,start=this.cell(origin),result:Point[]=[];
  if(start<0)return result;
  const valid=this.valid(r),heights=this.centerHeights(),seen=new Uint8Array(valid.length),queue=[start];
  // Cardinal neighbours are one cell apart. valid already includes the destination footprint.
  const limit=d.cellSize*1.15+.035;seen[start]=1;
  const visit=(i:number,j:number)=>{
   if(!seen[j]&&valid[j]&&Math.abs(heights[i]-heights[j])<=limit){seen[j]=1;queue.push(j);}
  };
  for(let n=0;n<queue.length;n++){
   const i=queue[n],x=i%W,y=Math.floor(i/W);
   if(x%4===0&&y%4===0){const p=this.center(i);if(this.canOccupy(p,space))result.push(p);}
   // Preserve breadth-first discovery order: seeded spawns index the resulting list.
   if(x+1<W)visit(i,i+1);
   if(x>0)visit(i,i-1);
   if(y+1<d.walkHeight)visit(i,i+W);
   if(y>0)visit(i,i-W);
  }
  return result;
 }
 /** Cache the static radius-aware graph once per opened map. This also rejects disconnected
  * destinations without repeatedly flooding the whole map as bodies change start cells. */
 private graph(r:number){let graph=this.graphs.get(r);if(graph)return graph;
  graph=buildMovementGraph(this.definition,this.valid(r),this.centerHeights());this.graphs.set(r,graph);return graph;
 }
 private path(start:number,end:number,r:number):Point[]{const d=this.definition,W=d.walkWidth,N=d.walk.length;
  const prev=this.searchPrev??=new Int32Array(N),g=this.searchCost??=new Float64Array(N),seen=this.searchSeen??=new Uint32Array(N),closed=this.searchClosed??=new Uint32Array(N);
  if(++this.searchGeneration===0xffffffff){seen.fill(0);closed.fill(0);this.searchGeneration=1;}
  const generation=this.searchGeneration,valid=this.valid(r),edges=this.graph(r).edges;const heap:{i:number;f:number}[]=[];const push=(i:number,f:number)=>{let n=heap.length;heap.push({i,f});while(n){const parent=(n-1)>>1;if(heap[parent].f<=f)break;heap[n]=heap[parent];n=parent;}heap[n]={i,f};};const pop=()=>{const first=heap[0],last=heap.pop()!;if(heap.length){let n=0;while(n*2+1<heap.length){let c=n*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=last.f)break;heap[n]=heap[c];n=c;}heap[n]=last;}return first;};
  const goal=this.center(end);seen[start]=generation;g[start]=0;push(start,distance(this.center(start),goal));let visits=0;
  while(heap.length&&visits<N){const {i}=pop();if(closed[i]===generation)continue;closed[i]=generation;visits++;if(i===end){const path:Point[]=[];for(let n=end;n!==start&&n>=0;n=prev[n])path.push(this.center(n));return path.reverse();}const x=i%W,y=Math.floor(i/W),p=this.center(i);
   for(let k=0;k<NEIGHBOURS.length;k++){const [dx,dy]=NEIGHBOURS[k],nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=d.walkHeight)continue;const j=ny*W+nx,q=this.center(j);if(closed[j]===generation)continue;
    // An actor can occupy a legal sub-cell offset even when that cell's centre is invalid.
    if(valid[i]){if(!(edges[i]&(1<<k)))continue;}else if(!valid[j]||Math.abs(this.height(p)-this.height(q))>Math.hypot(dx,dy)*d.cellSize*1.15+.035||dx&&dy&&(!valid[y*W+nx]||!valid[ny*W+x]))continue;
    const cost=g[i]+Math.hypot(dx,dy)*d.cellSize;if(seen[j]===generation&&cost>=g[j])continue;seen[j]=generation;g[j]=cost;prev[j]=i;push(j,cost+distance(q,goal));}
  }return [];
 }
}
