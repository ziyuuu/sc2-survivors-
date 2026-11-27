// Original UI symbols. The shared steel plate separates the white shape from the painting.
export const branches={
  armed:{name:'武装支援',label:'翼形空投舱',shape:`
    <path d="m6 14 12 4v5l-9-3Zm4 9 8 3v4l-5-2Zm32-9-12 4v5l9-3Zm-4 9-8 3v4l5-2Z"/>
    <path fill-rule="evenodd" d="m24 9 4 5v16l-4 7-4-7V14Zm-1.5 8v7h3v-7Z"/>`},
  doomsday:{name:'末日兵器',label:'双联重炮',shape:`
    <path d="m17 22 11-13 3 2-10 13Zm6 2L35 9l3 2-12 15Z"/>
    <path d="m10 25 5-7 6 1 2 5 6 1 3 5H9Z"/>
    <path fill-rule="evenodd" d="M8 31h27l-4 6H12Zm5 2 1.4 2h14.8l1.4-2Z"/>`},
  bio:{name:'生化协同',label:'双螺旋',shape:`
    <g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="square">
      <path d="M15 9c0 7 4 11 10 15s9 8 9 15M33 9c0 4-2 7-5 10M20 28c-3 3-5 6-5 11"/>
      <path stroke-width="2.8" d="M15.8 12.2h16.5M18.2 17.1h11.7M18.1 32h12.2M15.8 36.8h17.4"/>
    </g>`},
  'zerg-swarm':{name:'虫群增殖',label:'三枚虫卵',shape:`
    <path fill-rule="evenodd" d="M24 6c-4 0-8 8-8 13a8 8 0 0 0 16 0c0-5-4-13-8-13Zm0 6c2 3 3 6 3 9h-3c1-3 1-6 0-9ZM12 23c-4 0-7 7-7 11a7 7 0 0 0 14 0c0-4-3-11-7-11Zm24 0c-4 0-7 7-7 11a7 7 0 0 0 14 0c0-4-3-11-7-11Z"/>`},
  'zerg-evolution':{name:'基因进化',label:'蜕壳翼爪',shape:`
    <path d="M9 36 15 20 35 7 26 21l12-6-8 12 9-3-11 11-9 2-4 6 1-11 8-11-11 9Z"/>`},
  'zerg-plague':{name:'瘟疫侵蚀',label:'蚀孔毒滴',shape:`
    <path fill-rule="evenodd" d="M24 5c-3 9-15 17-15 25a15 13 0 0 0 30 0c0-9-12-18-15-25Zm-4 19a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/>`},
  'protoss-psionic':{name:'灵能掌控',label:'断环闪电',shape:`
    <path d="M28 5 12 27h10l-3 16 17-24H25Z"/><path d="M13 13a16 16 0 0 0-2 21m24 0a16 16 0 0 0 2-20" fill="none" stroke="currentColor" stroke-width="4"/>`},
  'protoss-archaeology':{name:'辉煌神灵',label:'阶坛石门',shape:`
    <path d="m24 6 17 10H7ZM10 19h7v13h-7Zm21 0h7v13h-7ZM8 34h32v4H8Zm-3 6h38v3H5Z"/>`},
  'protoss-unity':{name:'意念合一',label:'三棱合心',shape:`
    <path d="m24 5 7 12-7 8-7-8Zm-2 23-2 8-16 2 7-14Zm4 0 11-4 7 14-16-2Z"/>`},
} as const;
export type Branch=keyof typeof branches;

export function branchMark(branch:Branch){
  return `<svg class="branch-mark" data-branch="${branch}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path d="M7 1h40v39l-7 7H1V7Z" fill="#101b22" fill-opacity=".96" stroke="#a3adb0" stroke-width="1.4"/>
    <path d="M8 3h35M3 8v31" fill="none" stroke="#677a82" stroke-width="1"/>
    <g fill="currentColor">${branches[branch].shape}</g>
  </svg>`;
}
