const orangeCards=['O01','O02','O03'] as const;
export type OrangeShort=typeof orangeCards[number];
/** The first card keeps the historical clock origin stored by its branch. */
export type OrangeStarts=Partial<Record<OrangeShort,number>>;

export function isOrangeShort(id:string):id is OrangeShort{
 return id==='O01'||id==='O02'||id==='O03';
}

export function hasOrangeRank(ranks:object,prefix:string){
 return orangeCards.some(id=>Object.hasOwn(ranks,prefix+id));
}

export function validOrangeStarts(starts:OrangeStarts|undefined,ranks:object,prefix:string,active:number,first:number){
 const owned=orangeCards.filter(id=>Object.hasOwn(ranks,prefix+id));
 if(starts===undefined)return owned.length<=1;
 if(!starts||typeof starts!=='object'||Array.isArray(starts))return false;
 const entries=Object.entries(starts);
 return owned.length>1&&entries.length===owned.length-1
  &&entries.every(([id,at])=>isOrangeShort(id)&&owned.includes(id)&&Number.isFinite(at)&&at>=first&&at<=active);
}
