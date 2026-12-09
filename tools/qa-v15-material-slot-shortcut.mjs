// QA only. Use the existing static classification, and return only when the
// destination already holds the same row object. It is never keyed by entity.
export function staticPlainInput(surface,pose,context){
 const barrier=context?.barrier;
 if(pose.attackClip!==undefined||!surface.staticClips.has(pose.clip)||context?.apparition!==undefined||
   context?.refit!==undefined||context?.venom!==undefined||(context?.activity??0)!==0||
   barrier!==undefined&&!(barrier.phase==='inactive'&&barrier.seconds===0))return false;
 const team=context?.teamColor;
 return team===undefined||team?.length===3&&team.every(Number.isFinite);
}

export function staticPlainMatches(entry,index,pose,context,surface){
 if(!entry||entry.rows!==surface.slotRows[index]||entry.clip!==pose.clip||entry.barrier!==!!context?.barrier)return false;
 const team=context?.teamColor;
 return entry.hasTeam===!!team&&(!team||entry.red===team[0]&&entry.green===team[1]&&entry.blue===team[2]);
}

export function readPlainEntry(index,pose,context,surface){
 const rows=surface.slotRows[index],team=context?.teamColor;
 return rows&&{clip:pose.clip,rows,barrier:!!context?.barrier,hasTeam:!!team,red:team?.[0],green:team?.[1],blue:team?.[2]};
}

export function createStaticSlotShortcut(write){
 const memo=new WeakMap();
 return function(index,pose,context){
  if(!Number.isInteger(index)||index<0||index>=this.capacity||!staticPlainInput(this,pose,context))return write.apply(this,arguments);
  if(staticPlainMatches(memo.get(this),index,pose,context,this))return;
  const result=write.apply(this,arguments);
  memo.set(this,readPlainEntry(index,pose,context,this));
  return result;
 };
}
