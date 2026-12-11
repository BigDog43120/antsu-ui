const $=s=>document.querySelector(s);
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const empty='Not reported';
const S={data:null, theme:localStorage.getItem('antsu-theme')||'night', navOpen:false, motion:localStorage.getItem('antsu-motion')!=='paused', showActors:localStorage.getItem('antsu-actors')!=='hidden', preview:{}, tab:{}, profileData:{}, sprites:{}, refreshError:false, lastSnapshot:'', auth:false, loginRequired:false, busy:false, message:''};
const DEMO_STATUS=['working','resting','ceased'];
const SECTION_LABELS={building:'TOWER OVERVIEW',machines:'MACHINE FLOOR',agents:'AGENT DOSSIER',profiles:'MEMORY ARCHIVE',characters:'CHARACTER STUDIO'};
const STATUS_LABEL={working:'Working',resting:'Resting',ceased:'Ceased',communicating:'Communicating',unknown:'Unknown'};
const ANIMATION_STATES=['working','resting','ceased'];
const PREVIEW_STATES=[...ANIMATION_STATES,'unknown'];
const ACTION={
  gibreal01:{working:'Standing · holographic command screen',resting:'Cola + movie · heart icon',ceased:'Seated · head lowered',communicating:'No separate animation; neutral still pose.'},
  gibreal02:{working:'Pad in hand · adjusting glasses',resting:'Seated · reading a projected page',ceased:'Standing · bowed back · unlit eyes',communicating:'No separate animation; neutral still pose.'},
  gibreal03:{working:'Neural cable · holographic screen',resting:'Checking server infrastructure',ceased:'Kneeling · head lowered',communicating:'No separate animation; neutral still pose.'},
  muv01:{working:'Seated terminal work · anger icon',resting:'Listening and speaking by the window',resting2:'Seated sleep loop · ZZZ',ceased:'Sleeping still · ZZZ',communicating:'No separate animation; neutral still pose.'},
  gibreal04:{working:'Seated at the terminal · shy glance and blink',resting:'Shy peek and blink on the left office floor',resting2:'Seated rest · slow head dip',ceased:'Seated · head lowered',communicating:'No separate animation; neutral still pose.'},
 gibreal05:{working:'Taps the terminal, draws back in surprise, then smiles',resting:'On leader desk · heart icon',ceased:'Lying on floor',communicating:'No separate animation; neutral still pose.'},
  bbmango01:{working:'Seated holographic work · confused · 12 sideways frames',resting:'Office chair · relaxed blinking',ceased:'Burned out · ghost icon',communicating:'No separate animation; neutral still pose.'},
  bbmango02:{working:'Checking paper files',resting:'Bored · gazing outside',ceased:'Face-down · glasses fallen',communicating:'No separate animation; neutral still pose.'},
  bbmango03:{working:'Facing holographic screen · drawing with stylus',resting:'Office chair · tablet · heart icon',ceased:'Office chair · eyes closed · purple forehead · ω smile and connected blood trickle',communicating:'No separate animation; neutral still pose.'}
};
const symbols={working:'✦',resting:'♡',ceased:'◌',communicating:'⇄',unknown:'·'};
const actorProps={working:'⌘',resting:'♡',ceased:'·',communicating:'↗',unknown:'?'};
const themeStorage=v=>{S.theme=v;localStorage.setItem('antsu-theme',v);document.body.dataset.sky=v;render();};
const fmt=(v,fallback=empty)=>{
  if(v===null||v===undefined||v==='')return fallback;
  if(Array.isArray(v))return v.length?escapeHTML(v.map(x=>typeof x==='object'?JSON.stringify(x):x).join(' · ')):'None';
  if(typeof v==='object')return escapeHTML(JSON.stringify(v));
  return escapeHTML(String(v));
};
const sizeGB=bytes=>Number.isFinite(bytes)&&bytes>=0?`${(bytes/1e9).toFixed(bytes<1e10?1:0)} GB`:'Not reported';
const capacity=(used,total)=>Number.isFinite(used)&&Number.isFinite(total)&&total>0&&used>=0&&used<=total?`${sizeGB(used)} / ${sizeGB(total)}`:'Not reported';
function storageRows(t){
 const internal=t.storage?.internal;
 const external=t.storage?.external;
 const externalText=Array.isArray(external)?external.length?external.map(d=>`${d.name?`${escapeHTML(d.name)}: `:''}${capacity(d.usedBytes,d.totalBytes)}`).join('<br>'):'None reported':'Not reported';
 return `<div class="fact-rows storage-facts"><div><span>RAM used / total</span><b>${capacity(t.memoryUsedBytes,t.memoryTotalBytes)}</b></div><div><span>Internal storage</span><b>${internal?capacity(internal.usedBytes,internal.totalBytes):'Not reported'}</b></div><div><span>External storage</span><b>${externalText}</b></div></div>`;
}
const machine=id=>S.data.machines.find(m=>m.id===id);
const agent=id=>S.data.agents.find(a=>a.id===id);
const agentsOf=id=>S.data.agents.filter(a=>a.machine===id);
const demoStatus=a=>{const m=machine(a.machine);return m.demoStatus||DEMO_STATUS[m.agents.indexOf(a.id)%DEMO_STATUS.length];};
const baseStatus=pose=>pose.replace(/\d+$/,'');
const canPreview=a=>S.data.demo&&a.source==='demo'&&machine(a.machine)?.connection==='demo';
const previewPose=a=>canPreview(a)&&S.preview[a.id]&&S.sprites?.[a.id]?.[S.preview[a.id]]&&baseStatus(S.preview[a.id])!==S.preview[a.id]?S.preview[a.id]:null;
function agentStatus(a){
 const status=canPreview(a)
  ?baseStatus(S.preview[a.id]||(S.data.artPreview?demoStatus(a):'unknown'))
  :!S.refreshError&&machine(a.machine)?.connection==='online'&&a.source==='live'?a.status:'unknown';
 return Object.hasOwn(STATUS_LABEL,status)?status:'unknown';
}
function animationVariants(a,status){
 const alternates=Object.keys(S.sprites?.[a.id]||{}).filter(pose=>pose!==status&&baseStatus(pose)===status);
 return [status,...alternates.sort((a,b)=>Number(a.slice(status.length))-Number(b.slice(status.length)))];
}
function animationLabel(a,pose){
 const status=baseStatus(pose),variants=animationVariants(a,status);
 return variants.length===1?STATUS_LABEL[status]:`${STATUS_LABEL[status]} ${String(variants.indexOf(pose)+1).padStart(2,'0')}`;
}
const ANIMATION_INTERVAL_MS=3*60*1000;
const animationCycles=new Map();
let roomAnimationTimer;
let animationPausedAt=S.motion?null:Date.now();
function roomAnimation(a,now){
 const status=agentStatus(a);
 if(status==='unknown'){
  animationCycles.delete(a.id);
  roomPositions.delete(a.id);
  return {};
 }
 const fixed=previewPose(a),variants=animationVariants(a,status);
 if(fixed||variants.length===1){
  animationCycles.delete(a.id);
  return {pose:fixed||status};
 }
 let cycle=animationCycles.get(a.id);
 if(cycle?.status!==status||cycle.source!==a.source){
  cycle={status,source:a.source,startedAt:now};
  animationCycles.set(a.id,cycle);
 }
 const elapsed=now-cycle.startedAt;
 return {pose:variants[Math.floor(elapsed/ANIMATION_INTERVAL_MS)%variants.length],nextIn:ANIMATION_INTERVAL_MS-elapsed%ANIMATION_INTERVAL_MS};
}
function roomAnimations(r){
 if(roomAnimationTimer!==undefined){clearTimeout(roomAnimationTimer);roomAnimationTimer=undefined;}
 const now=animationPausedAt??Date.now();
 const animations=new Map();
 let next=Infinity;
 for(const a of S.data.agents){
  const animation=roomAnimation(a,now);
  if(r.kind!=='machines'||a.machine!==r.id||!animation.pose)continue;
  animations.set(a.id,animation.pose);
  next=Math.min(next,animation.nextIn??Infinity);
 }
 if(S.motion&&S.showActors&&Number.isFinite(next))roomAnimationTimer=setTimeout(render,next);
 return animations;
}
function toggleMotion(){
 const now=Date.now();
 if(animationPausedAt===null)animationPausedAt=now;
 else{
  for(const cycle of animationCycles.values())cycle.startedAt+=now-animationPausedAt;
  animationPausedAt=null;
 }
 S.motion=animationPausedAt===null;
 localStorage.setItem('antsu-motion',S.motion?'playing':'paused');
 render();$('#motion-toggle')?.focus();
}
const statusTag=(a)=>{const st=agentStatus(a);return `<span class="status status-${st}"><span class="status-led"></span>${STATUS_LABEL[st]}${a.source==='live'?'':a.source==='stale'?' · no recent report':' · preview'}</span>`;};
const navTo=path=>{location.hash=path;S.navOpen=false;window.scrollTo({top:0,behavior:'instant'});render();};
const route=()=>{const s=(location.hash||'#/building').slice(1).split('/').filter(Boolean);return {kind:s[0]||'building',id:s[1]||''};};
const toplink=(label,href)=>`<a class="crumb-link" href="#${href}">${escapeHTML(label)}</a>`;
const normLine=v=>v===undefined||v===null||v===''?'—':fmt(v);

const localAsset=path=>typeof path==='string'&&/^\/assets\/[a-zA-Z0-9_./-]+$/.test(path)&&!path.includes('..');
const assetURL=path=>path.startsWith('/')?'.'+path:path;
function avatar(a,classes='nav-avatar',artSample=false){
 if(!artSample&&agentStatus(a)==='unknown')return '';
 const icon=S.sprites?.[a.id]?.icon;
 return `<span class="${classes} avatar-${a.machine} ${localAsset(icon)?'has-portrait':''}">${localAsset(icon)?`<img class="ui-portrait" src="${escapeHTML(assetURL(icon))}" alt="" loading="eager">`:escapeHTML(a.name.slice(-2))}</span>`;
}
function haloFigure(halo,index){
 const p=halo?.positions?.[index];
 if(!p||!localAsset(halo.src)||!Array.isArray(halo.crop)||halo.crop.length!==4)return '';
 if(![p.x,p.y,halo.width,halo.height,halo.imageWidth,halo.imageHeight,...halo.crop].every(Number.isFinite)||halo.width<=0||halo.height<=0)return '';
 return `<svg class="animation-halo" data-halo="${escapeHTML(halo.variant)}" x="${p.x}" y="${p.y}" width="${halo.width}" height="${halo.height}" viewBox="${halo.crop.join(' ')}" overflow="hidden" aria-hidden="true"><image href="${escapeHTML(assetURL(halo.src))}" width="${halo.imageWidth}" height="${halo.imageHeight}"/></svg>`;
}
function muv01Cue(st,p,anger){
 if(st==='working'&&(anger||p)){
  const x=anger?.x??p.x+112,y=anger?.y??p.y+13;
  return `<g class="muv-anger" transform="translate(${x} ${y})" fill="none" stroke="#ec7968" stroke-width="4" aria-hidden="true"><path d="M0 0H7V7M14 0H21V7M0 14H7V21M14 21V14H21"/></g>`;
 }
 if(st==='resting2'||st==='ceased')return '<g class="muv-sleep" fill="none" stroke="#c8e9ff" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path d="M233 43h8l-8 8h8m4-21h11l-11 11h11m4-27h14l-14 14h14"/></g>';
 return '';
}
function spriteDuration(sprite){
 return sprite.frameDurationsMs?.reduce((sum,ms)=>sum+ms,0)/1000||sprite.atlas.frames.length/Math.max(1,Math.min(12,Number(sprite.fps)||3));
}
function atlasFigure(a,st,sprite){
 const at=sprite.atlas;
 if(!at||!Array.isArray(at.frames))return '';
 const frameCount=at.frames.length;
 const timed=sprite.frameDurationsMs?.length===frameCount;
 if(![1,4,8,10,12].includes(frameCount)&&!(timed&&frameCount===16))return '';
 const numbers=[at.width,at.height,at.canvasWidth,at.canvasHeight];
 if(numbers.some(n=>!Number.isFinite(n)||n<=0||n>8192))return '';
 const valid=at.frames.every(f=>[f.x,f.y,f.width,f.height,f.offsetX??0,f.offsetY??0].every(Number.isFinite)&&f.x>=0&&f.y>=0&&f.width>0&&f.height>0&&f.x+f.width<=at.width&&f.y+f.height<=at.height);
 if(!valid)return '';
 const frames=at.frames,duration=spriteDuration(sprite);
 let elapsed=0;
 const timing=frames.map((_,i)=>{
  if(!sprite.frameDurationsMs)return `--frame-delay:${i===0?0:-(frames.length-i)*duration/frames.length}s`;
  const start=elapsed/(duration*10);
  elapsed+=sprite.frameDurationsMs[i];
  const end=elapsed/(duration*10);
  return `--frame-visibility:linear(${i===0?'1 0%':`0 0%,0 ${start}%,1 ${start}%`},1 ${end}%${i===frames.length-1?'':`,0 ${end}%,0 100%`})`;
 });
 // Individual frame viewports preserve alpha and avoid editing or resampling the source art.
 return `<svg class="actor-atlas ${frames.length===1||sprite.still?'atlas-static':'atlas-animated'} atlas-count-${frames.length}${sprite.frameDurationsMs?' atlas-timed':''} ${S.motion?'':'motion-paused'}" width="${at.canvasWidth}" height="${at.canvasHeight}" viewBox="0 0 ${at.canvasWidth} ${at.canvasHeight}" role="img" aria-label="${escapeHTML(a.name)} ${escapeHTML(st)} animation" style="--atlas-duration:${duration}s;--atlas-aspect:${at.canvasWidth}/${at.canvasHeight};--canvas-width:${at.canvasWidth}px;--canvas-height:${at.canvasHeight}px">
 ${frames.map((f,i)=>`<g class="atlas-frame atlas-frame-${i}" style="${timing[i]}"><g${sprite.flipX===true?` transform="translate(${at.canvasWidth} 0) scale(-1 1)"`:''}><svg x="${f.offsetX||0}" y="${f.offsetY||0}" width="${f.width}" height="${f.height}" viewBox="${f.x} ${f.y} ${f.width} ${f.height}" overflow="hidden"><image href="${escapeHTML(assetURL(sprite.src))}" width="${at.width}" height="${at.height}"/></svg></g>${haloFigure(sprite.halo,i)}${a.id==='muv01'?muv01Cue(st,sprite.halo?.positions[i],sprite.anger):''}</g>`).join('')}</svg>`;
}

function sidebar(){
  const cur=route();
  return `<aside aria-label="Main navigation" class="sidebar ${S.navOpen?'opened':''}">
    <a class="brand" href="#/building"><div class="brand-glyph">A<span>▟</span></div><div><b>ANTSU</b><small>MULTI-AGENT OPERATIONS</small></div></a>
    <div class="side-label">WORKSPACE</div>
    <a class="side-item ${cur.kind==='building'?'active':''}" href="#/building"><span class="ico">▦</span>Headquarters <span class="side-key">01</span></a>
    <div class="side-label extra">MACHINES <span>${String(S.data.machines.length).padStart(2,'0')}</span></div>
    ${S.data.machines.map(m=>`<a class="side-item ${cur.kind==='machines'&&cur.id===m.id?'active':''}" href="#/machines/${m.id}"><span class="ico">${m.id==='bbm'?'▥':'▣'}</span>${escapeHTML(m.name)} <span class="tiny-floor">F${String(m.floor).padStart(2,'0')}</span></a>`).join('')}
    <div class="side-label extra">AGENTS <span>${String(S.data.agents.length).padStart(2,'0')}</span></div>
    <label class="agent-search"><span>⌕</span><input id="agent-search" type="search" placeholder="Find an agent…" aria-label="Find an agent"></label><div class="agent-nav">${S.data.agents.map(a=>`<a class="side-item small ${cur.kind==='agents'&&cur.id===a.id?'active':''}" href="#/agents/${a.id}">${avatar(a)}<span>${escapeHTML(a.name)}</span>${a.isMain?'<span class="main-dot">●</span>':''}</a>`).join('')}</div>
    <div class="side-bottom"><div class="side-label">PIXEL WORLD / SKY</div><div class="theme-buttons"><button class="${S.theme==='day'?'chosen':''}" data-theme="day" aria-pressed="${S.theme==='day'}">☀ DAY</button><button class="${S.theme==='night'?'chosen':''}" data-theme="night" aria-pressed="${S.theme==='night'}">☾ NIGHT</button></div><small class="side-foot">ANTSU-UI01 <span>A/0</span></small></div>
  </aside>`;
}
function header(){
  const r=route();const name=r.kind==='building'?'Building / all floors':r.kind==='machines'?`${machine(r.id)?.name||'Unknown'} / room`:r.kind==='agents'?`${agent(r.id)?.name||'Unknown'} / profile`:r.kind==='characters'?`${agent(r.id)?.name||'Unknown'} / animations`:`${agent(r.id)?.name||'Unknown'} / memory`;
  const accessControl=typeof openPrivateAccess==='function'?`<button class="motion-toggle" id="private-access-button" type="button">${viewerKey?'Lock private view':'Private view'}</button>`:S.loginRequired?'<button class="logout" id="logout" title="Sign out">↪</button>':'';
  const connectionLabel=S.data.demo&&typeof openPrivateAccess==='function'?'PREVIEW':`${S.data.liveMachines} / ${S.data.machines.length} CONNECTED`;
  return `<header class="topbar"><button class="mobile-menu" id="menu-toggle" aria-label="Toggle navigation" aria-expanded="${S.navOpen}">☰</button><div class="breadcrumbs">${toplink('ANTSU','/building')}<span>/</span>${escapeHTML(SECTION_LABELS[r.kind]||'UNKNOWN')}<span>/</span><b>${escapeHTML(name)}</b></div><div class="top-actions"><span class="live-chip"><i class="live-dot"></i>${connectionLabel}</span><span class="top-date" id="clock">--:--:-- JST</span>${accessControl}</div></header>`;
}
function statbar(){return `<div class="statbar">
  <div><span>NETWORK</span><b>${S.data.liveMachines?`${S.data.liveMachines} CONNECTED`:(S.data.demo?'PUBLIC PREVIEW':'AWAITING REPORTS / OFFLINE')}</b></div>
  <div><span>MACHINES</span><b>${String(S.data.machines.length).padStart(2,'0')} <small>REGISTERED</small></b></div>
  <div><span>AGENTS</span><b>${String(S.data.agents.length).padStart(2,'0')} <small>REGISTERED</small></b></div>
  <div><span>SKY SIMULATION</span><b>${S.theme.toUpperCase()} MODE</b></div>
</div>`;}
function machineFacts(m){const t=m.telemetry||{};return `<div class="fact-rows">
  ${[['OpenClaw',t.openclawVersion],['Local LLM',t.localLLM],['Safety',t.safety],['Remote',t.remote],['Other AI',t.otherAI],['Cloud',t.cloud],['Tailscale',t.tailscale],['Memory system',t.memorySystem],['Other plugins',t.otherPlugins]].map(([k,v])=>`<div><span>${escapeHTML(k)}</span><b>${fmt(v)}</b></div>`).join('')}
  </div>`;}
// Artwork landmarks are normalized coordinates shared by both day/night images.
// The painted facade is illustrative; roster floor numbers remain authoritative.
const BUILDING_LANDMARKS={mac01:{x:43.6,y:42.1},mac02:{x:57.2,y:26.3},mac03:{x:65.5,y:36.2},bbm:{x:57.2,y:77.1}};
function tower(){
 return `<section class="world pixel-world ${S.theme} ${S.motion?'':'motion-paused'}" data-total-floors="${S.data.building.floors}" aria-label="ANTSU 51-floor headquarters, ${S.theme} pixel-art city">
  <img class="building-pixel-art" src="${assetURL(`/assets/scenes/building-pixel-${S.theme}-v1.png`)}" alt="ANTSU headquarters in a detailed pixel-art city, ${S.theme==='night'?'glowing windows, two moons and a planetary halo':'sunlit rooftops and distant spacecraft'}" width="1448" height="1086" fetchpriority="high">
  <div class="pixel-ambience" aria-hidden="true"><i class="roof-beacon"></i><i class="pixel-shuttle"></i><i class="water-glint glint-one"></i><i class="water-glint glint-two"></i><i class="water-glint glint-three"></i></div>
  ${S.data.machines.map(m=>{const pin=BUILDING_LANDMARKS[m.id];return `<a class="floor-marker marker-${m.id}" style="--pin-x:${pin.x}%;--pin-y:${pin.y}%" href="#/machines/${m.id}" aria-label="Open ${escapeHTML(m.name)} floor ${m.floor}"><span class="marker-node"></span><span class="marker-label"><small>F${String(m.floor).padStart(2,'0')} / ${escapeHTML(m.wing)}</small><b>${escapeHTML(m.name)} <em>↗</em></b></span><div class="marker-pop"><b>${escapeHTML(m.name)} / ${escapeHTML(m.label)}</b><span>${m.connection==='online'?'● ONLINE':m.connection==='offline'?'◌ NO RECENT REPORT':'◇ PREVIEW — NOT CONNECTED'}</span><span>${m.agents.map(id=>escapeHTML(agent(id).name)).join(' · ')}</span>${machineFacts(m)}<small>ENTER FLOOR ↗</small></div></a>`;}).join('')}
  <span class="art-caption">ANTSU DISTRICT <b>BUILDING ART / 01</b></span>
 </section>`;
}
function buildingPage(){
  return `<div class="page page-building"><div class="page-eyebrow"><span class="eyebrow-dot"></span> OPERATIONS / OVERVIEW</div><div class="page-title-row"><div><h1>Your agents. <span>One world.</span></h1><p>Welcome to ANTSU. A little city for everything your agents do.</p></div><div class="world-switch"><button data-theme="day" class="${S.theme==='day'?'chosen':''}" aria-pressed="${S.theme==='day'}">☀ Day</button><button data-theme="night" class="${S.theme==='night'?'chosen':''}" aria-pressed="${S.theme==='night'}">☾ Night</button></div></div>
  ${statbar()}<div class="building-layout"><div class="tower-panel"><div class="panel-title"><span>THE NEIGHBORHOOD</span><button class="motion-toggle" id="motion-toggle" aria-pressed="${S.motion}" aria-label="Ambient animation">${S.motion?'Ⅱ Pause motion':'▷ Play motion'}</button></div>${tower()}</div>
  <div class="tower-aside"><div class="panel-title"><span>FLOOR DIRECTORY</span><span class="muted">${String(S.data.machines.length).padStart(2,'0')} ROOMS</span></div>
    ${S.data.machines.map(m=>`<a href="#/machines/${m.id}" class="floor-card ${m.id}"><div class="floor-meta"><span>FLOOR ${String(m.floor).padStart(2,'0')} / ${escapeHTML(m.wing)}</span><span class="conn ${m.connection}">${m.connection==='online'?'● LIVE':m.connection==='offline'?'◌ NO RECENT REPORT':'◇ PREVIEW'}</span></div><h3>${escapeHTML(m.name)} <span>↗</span></h3><p>${escapeHTML(m.label)}</p><div class="mini-agents">${agentsOf(m.id).map(a=>`${avatar(a,'mini-avatar')}`).join('')}<small>${m.agents.length} AGENTS</small></div></a>`).join('')}
    <div class="info-box"><strong>A WORLD READY TO CONNECT</strong><p>Explore the rooms now. Connect a collector on each Mac when you’re ready to bring the building to life.</p><a href="#/machines/mac01">ENTER MAC01 ↗</a></div>
  </div></div></div>`;
}
function actorFigure(a,st){
 if(st==='unknown')return '';
 const sprite=S.sprites?.[a.id]?.[st];
 const path=typeof sprite==='string'?sprite:sprite?.src;
 const valid=localAsset(path);
 if(valid){
  if(sprite.atlas){const figure=atlasFigure(a,st,sprite);if(figure)return figure;}
  if(typeof sprite==='object'&&Number.isInteger(sprite.frames)&&sprite.frames>1&&sprite.frames<=64){
   const frames=sprite.frames, fps=Math.max(1,Math.min(30,Number(sprite.fps)||6));
   return `<span role="img" aria-label="${escapeHTML(a.name)} ${escapeHTML(st)}" class="actor-sheet" style="--sheet:url('${assetURL(path)}');--frames:${frames};--last-frame:${(frames-1)*112}px;--duration:${frames/fps}s"></span>`;
  }
  return `<img class="actor-sprite" src="${escapeHTML(assetURL(path))}" alt="${escapeHTML(a.name)} ${escapeHTML(st)} sprite">`;
 }
 return `<div class="actor-figure actor-${a.id} state-${st}" aria-hidden="true"><span class="actor-halo"></span><span class="actor-head"></span><span class="actor-body"></span><span class="actor-arm arm-left"></span><span class="actor-arm arm-right"></span><span class="actor-leg leg-left"></span><span class="actor-leg leg-right"></span><span class="actor-prop">${actorProps[st]}</span></div>`;
}
const ROOM_SLOTS={
 server:[{x:24,y:79},{x:50,y:70},{x:79,y:79}],
 office:[{x:50,y:59},{x:24,y:83},{x:78,y:83}],
 mango:[{x:24,y:51},{x:50,y:51},{x:77,y:51}]
};
// Coordinates follow the 1536×1024 room artwork, with feet as the anchor.
// These floor rectangles exclude furniture. Inset sampling also reserves a
// footprint around the shoes, so a sprite cannot land at a desk/chair edge.
const BBM_FLOOR_AREAS=[
 {id:'front-floor',left:30,right:61,top:84,bottom:94,width:21},
 {id:'rear-aisle',left:29,right:44,top:45.8,bottom:49.5,width:16}
];
const BBM_CHAIR={x:23.8,y:44.35,width:17.5,mode:'seated',area:'assigned-chair'};
const BBM03_FLOOR_AREAS=[
 {id:'front-right-floor',left:70,right:89,top:84,bottom:94,width:21},
 {id:'right-aisle',left:57,right:72,top:45.8,bottom:49.5,width:16}
];
function mangoChair(id,st){
 return id==='bbmango03'?{x:77.1,y:43.4,width:17.5,mode:'seated',area:'assigned-chair'}:{...BBM_CHAIR};
}
// BBMango02 uses the middle rear chair. Hip placement is shared by room and studio.
function bbmango02Chair(){
 const at=S.sprites.bbmango02.working.atlas,width=18,scale=1536*width/100/at.canvasWidth;
 const hip={x:160,y:260};
 return {x:(780+(at.canvasWidth/2-hip.x)*scale)/15.36,y:(388+(at.canvasHeight*.97-hip.y)*scale)/10.24,width,mode:'seated',area:'mango-center-chair'};
}
function presetPlacement([roomX,roomY],anchor,mode,area){
 return {x:roomX/15.36,y:roomY/10.24,anchor,mode,area};
}
const GIBREAL01_CHAIR=presetPlacement([328,558],[128,267],'seated','mac01-left-chair');
const GIBREAL01_BOWED=presetPlacement([328,558],[152,255],'seated','mac01-left-chair');
const GIBREAL02_CHAIR=presetPlacement([768,565],[163,252],'seated','mac01-center-chair');
const GIBREAL03_CHAIR=presetPlacement([1229,560],[164,251],'seated','mac01-right-chair');
const GIBREAL03_RACK=presetPlacement([1336,707],[200,383],'standing','mac01-right-rack');
const GIBREAL03_FLOOR=presetPlacement([1183,860],[180,340],'ground','mac01-front-right-floor');
const GIBREAL03_NEUTRAL=presetPlacement([1183,860],[468,948],'standing','mac01-front-right-floor');
const GIBREAL04_CHAIR=presetPlacement([213,690],[164,269],'seated','mac02-left-chair');
const GIBREAL04_WORK_CHAIR=presetPlacement([213,690],[142,263],'seated','mac02-left-chair');
const GIBREAL04_NEUTRAL={x:26,y:78,anchor:[454,865],mode:'standing',area:'mac02-left-terminal'};
const GIBREAL05_CHAIR=presetPlacement([1320,690],[207,265],'seated','mac02-right-chair');
const GIBREAL05_DESK=presetPlacement([930,390],[171,294],'seated','mac02-leader-desk');
const GIBREAL05_WINDOW=presetPlacement([1049,397],[196,390],'standing','mac02-right-window');
const GIBREAL05_FLOOR={x:73,y:90,anchor:[200,388],mode:'ground',area:'mac02-right-open-floor'};
const GIBREAL05_NEUTRAL={...GIBREAL05_FLOOR,anchor:[564,948],mode:'standing'};
const MUV01_SLEEP_CHAIR=presetPlacement([768,356.4],[180,267],'seated','mac02-leader-chair');
const MUV01_WINDOW=presetPlacement([476,430],[197,384],'standing','mac02-window');
const MUV01_WORK_CHAIR=presetPlacement([768,346],[180,267],'seated','mac02-leader-chair');
const MUV01_NEUTRAL={x:49,y:67,anchor:[490,870],mode:'standing',area:'mac02-command-floor'};
const roomPositions=new Map();

function gibreal03Connection(){
 return `<g class="neural-server-connection" data-server-port="1450,468" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path class="neural-wire" stroke="#080e1d" stroke-width="12"/><path class="neural-wire" stroke="#34495d" stroke-width="7"/><path class="neural-wire" stroke="#56849c" stroke-width="2"/><rect x="1438" y="454" width="25" height="28" rx="3" fill="#101b2b" stroke="#728b9b" stroke-width="3"/><rect x="1443" y="461" width="16" height="14" fill="#48cce7" stroke="#152b42" stroke-width="3"/><path d="M 1428 468 L 1447 468" stroke="#263e50" stroke-width="9"/><path d="M 1435 465 L 1442 465" stroke="#a2f6ff" stroke-width="3"/></g>`;
}
function updateNeuralWire(){
 const room=$('.room-neural-link'),actor=$('.scene-agent[data-placement="mac01-right-chair"] .actor-atlas');
 const roomMatrix=room?.getScreenCTM?.(),actorMatrix=actor?.getScreenCTM?.();
 if(!roomMatrix?.a||!actorMatrix?.a)return;
 // Convert the raster cable tip into room coordinates so the connection follows the fixed-size avatar.
 const tip=new DOMPoint(307,135).matrixTransform(actorMatrix).matrixTransform(roomMatrix.inverse());
 const bend=Math.min(1420,Math.max(tip.x+20,1340));
 const wire=`M ${tip.x} ${tip.y} C ${bend} ${tip.y} ${bend} 468 1450 468`;
 room.querySelectorAll('.neural-wire').forEach(path=>path.setAttribute('d',wire));
}
const neuralWireObserver=typeof ResizeObserver==='function'?new ResizeObserver(updateNeuralWire):null;
function watchNeuralWire(){
 neuralWireObserver?.disconnect();
 const room=$('.room-neural-link'),actor=$('.scene-agent[data-placement="mac01-right-chair"] .actor-atlas');
 if(!room||!actor)return;
 updateNeuralWire();
 neuralWireObserver?.observe(room);
 neuralWireObserver?.observe(actor);
}
function muv01DeskForeground(key){
 // Only the central desk/monitor covers the leader. The right desk edge stays
 // clear for GibReaL05's independently rendered resting pose.
 return `<defs><clipPath id="leader-desk-${key}"><path d="M640 380H667V304H744V347H792V380H840V480H640Z"/></clipPath></defs><g clip-path="url(#leader-desk-${key})"><image href="${assetURL('/assets/scenes/room-office-pixel-v1.png')}" width="1536" height="1024"/></g>`;
}
const GIBREAL04_REST_AREA={left:22,right:40,top:83,bottom:94};
const GIBREAL_FLOOR_AREAS=[
 {id:'mac01-left-aisle',left:18,right:39,top:70,bottom:94},
 {id:'mac01-center-aisle',left:42,right:66,top:70,bottom:94}
];
function gibrealStandingPlacement(a,st,random){
 const state=baseStatus(st),previous=roomPositions.get(a.id);
 const anchor=a.id==='gibreal01'
  ?st==='communicating'?[361,900]:[175,389]
  :st==='communicating'?[616,1216]:[213,428];
 if(previous?.state===state&&previous.mode==='standing')return {...previous,anchor};
 const other=roomPositions.get(a.id==='gibreal01'?'gibreal02':'gibreal01');
 // Keep the standing avatars apart on the floor.
 const clear=p=>other?.mode!=='standing'||(Math.abs(p.x-other.x)>=18&&Math.abs(p.y-other.y)>=6);
 let position;
 for(let attempt=0;attempt<24;attempt++){
  const area=GIBREAL_FLOOR_AREAS[Math.min(1,Math.floor(random()*2))];
  const candidate={x:area.left+4+random()*(area.right-area.left-8),y:area.top+1.2+random()*(area.bottom-area.top-2.4),area:area.id};
  if(clear(candidate)){position=candidate;break;}
 }
 // A bounded fallback also handles deterministic/random sources at an edge.
 if(!position)for(const x of [24,33,48,60]){
  for(const y of [71.2,82,92.8])if(clear({x,y})){
   position={x,y,area:x<40?'mac01-left-aisle':'mac01-center-aisle'};break;
  }
  if(position)break;
 }
 const result={...position,anchor,mode:'standing',state};
 roomPositions.set(a.id,result);
 return result;
}
// Chibi02 v01 lengths in head heights. Measure prone poses along the body axis.
// Each seiza reference is the accepted crown-to-knee span and its room scale.
const seizaHeads=2.40, chairHeads=2.60, extendedHeads=3.05;
const MAC03_PLACEMENTS={
 gibreal06:{
  seizaScale:1.05,
  working:[396,608,265,292,327,chairHeads,'seated','mac03-terminal-chair'],
  resting:[1063,544,240,340,304,seizaHeads,'seated','mac03-tea-table-center'],
  ceased:[520,841,213,418,385,extendedHeads,'standing','mac03-front-left-floor']
 },
 gibreal07:{
  seizaScale:1.10,
  working:[906,897,200,384,354,extendedHeads,'standing','mac03-front-right-floor'],
  resting:[818,634,236,340,289,seizaHeads,'seated','mac03-tea-table-left'],
  ceased:[906,897,240,268,361,extendedHeads,'ground','mac03-front-right-floor']
 },
 gibreal08:{
  seizaScale:1.17,
  working:[1410,551,220,464,447,extendedHeads,'standing','mac03-bookshelf'],
  resting:[1341,632,287,339,272,seizaHeads,'seated','mac03-tea-table-right'],
  // The bowed sleeping pose measures 261 px in the comparison and 1060 px in the export.
  ceased:[1341,632,650,1146,1060,seizaHeads*261/272,'seated','mac03-tea-table-right']
 }
};
function roomPlacement(m,a,index,st,random=Math.random){
 if(m.id==='mac03'){
  const profile=MAC03_PLACEMENTS[a.id];
  const pose=profile[st]||profile.working;
  const [x,y,anchorX,anchorY,sourceLength,heads,mode,area]=pose;
  const seizaHeight=profile.resting[4];
  const targetLength=seizaHeight*(heads/seizaHeads);
  const presetFactor=profile.seizaScale*(targetLength/sourceLength);
  return {...presetPlacement([x,y],[anchorX,anchorY],mode,area),presetFactor};
 }
 if(a.id==='bbmango02'&&m.room==='mango'){
  if(st==='working')return bbmango02Chair();
  if(st==='resting')return {x:60.5,y:46,width:18,mode:'standing',area:'mango-window-aisle'};
  if(st==='ceased')return {x:57,y:95,width:30,mode:'ground',area:'mango-front-center-floor'};
  return {x:50.5,y:49,width:23,mode:'standing',area:'mango-middle-aisle'};
 }
 if(a.id==='muv01'&&m.room==='office'){
  if(st==='resting2'||st==='ceased')return {...MUV01_SLEEP_CHAIR};
  if(st==='resting')return {...MUV01_WINDOW};
  if(st==='working')return {...MUV01_WORK_CHAIR};
  return {...MUV01_NEUTRAL};
 }
 if(a.id==='gibreal05'&&m.room==='office'){
  if(st==='working')return {...GIBREAL05_CHAIR};
  if(st==='resting')return {...GIBREAL05_DESK};
  if(st==='resting2')return {...GIBREAL05_WINDOW};
  return {...(st==='ceased'?GIBREAL05_FLOOR:GIBREAL05_NEUTRAL)};
 }
 if(a.id==='gibreal04'&&m.room==='office'){
  const previous=roomPositions.get(a.id);
  if(previous?.state===st)return previous;
  let position;
  if(st==='resting'){
   const area=GIBREAL04_REST_AREA;
   position={x:area.left+random()*(area.right-area.left),y:area.top+random()*(area.bottom-area.top),anchor:[214,422],mode:'standing',area:'mac02-left-open-floor'};
  }else if(st==='ceased'||st==='resting2')position={...GIBREAL04_CHAIR};
  else if(st==='working')position={...GIBREAL04_WORK_CHAIR};
  else position={...GIBREAL04_NEUTRAL};
  const result={...position,state:st};
  roomPositions.set(a.id,result);
  return result;
 }
 if(['gibreal01','gibreal02'].includes(a.id)&&m.room==='server'){
  const seated=baseStatus(st)==='resting'||(a.id==='gibreal01'&&st==='ceased');
  if(seated){
   const seat=a.id==='gibreal02'?GIBREAL02_CHAIR:st==='resting'?GIBREAL01_CHAIR:GIBREAL01_BOWED;
   roomPositions.set(a.id,{...seat,state:st});
   return {...seat};
  }
  return gibrealStandingPlacement(a,st,random);
 }
 if(a.id==='gibreal03'&&m.room==='server'){
  if(st==='working')return {...GIBREAL03_CHAIR};
  if(baseStatus(st)==='resting')return {...GIBREAL03_RACK};
  if(st==='ceased')return {...GIBREAL03_FLOOR};
  return {...GIBREAL03_NEUTRAL};
 }
 if(!['bbmango01','bbmango03'].includes(a.id)||m.room!=='mango')return {...ROOM_SLOTS[m.room][index],mode:'fixed'};
 const seated=st==='resting'||st==='ceased'||(a.id==='bbmango01'&&st==='working');
 const previous=roomPositions.get(a.id);
 const archivist=agent('bbmango02');
 const archiveState=agentStatus(archivist);
 const blocked=previous?.mode==='standing'&&((a.id==='bbmango03'&&archiveState==='resting'&&previous.area==='right-aisle')||(a.id==='bbmango01'&&archiveState==='ceased'&&previous.area==='front-floor'&&previous.x>41));
 if(previous?.state===st&&!blocked&&(!seated||previous.mode==='seated'))return previous;
 let position;
 if(seated)position=mangoChair(a.id,st);
 else{
  // Reserve BBMango02's window aisle and the floor around her fallen glasses.
  const areas=(a.id==='bbmango03'?BBM03_FLOOR_AREAS:BBM_FLOOR_AREAS)
   .filter(area=>!(a.id==='bbmango03'&&archiveState==='resting'&&area.id==='right-aisle'))
   .map(area=>a.id==='bbmango01'&&archiveState==='ceased'&&area.id==='front-floor'?{...area,right:45}:area);
  const area=areas[Math.floor(random()*areas.length)];
  const insetX=4,insetY=1.2;
  position={x:area.left+insetX+random()*(area.right-area.left-2*insetX),
   y:area.top+insetY+random()*(area.bottom-area.top-2*insetY),
   width:area.width*(a.id==='bbmango03'&&st==='working'?360/320:1),mode:'standing',area:area.id};
 }
 const result={...position,state:st};
 roomPositions.set(a.id,result);
 return result;
}
const ROOM_EFFECTS={
 server:'<i class="rack-led rack-led-a"></i><i class="rack-led rack-led-b"></i><i class="hologram-sweep"></i><i class="console-cursor"></i>',
 office:'<i class="terminal-light terminal-left"></i><i class="terminal-light terminal-right"></i><i class="window-dust dust-a"></i><i class="window-dust dust-b"></i><i class="window-dust dust-c"></i>',
 mango:'<i class="window-dust dust-a"></i><i class="window-dust dust-b"></i><i class="window-dust dust-c"></i><i class="mango-terminal"></i>'
};
function japaneseTableForeground(m){
 return `<svg class="room-japanese-table-foreground" viewBox="0 0 1536 1024" aria-hidden="true">
  <defs><clipPath id="mac03-table-clip"><path d="M904 605L915 552H1057L1055 541Q1051 524 1078 522Q1104 520 1105 541L1102 552H1219L1248 604V620H1238V675H1206V625H947V675H914V620H904Z"/></clipPath></defs>
  <image href="${roomArtwork(m)}" width="1536" height="1024" clip-path="url(#mac03-table-clip)"/>
 </svg>`;
}
const roomArtwork=m=>assetURL(`/assets/scenes/room-${m.room}-pixel-${m.id==='mac03'?'v4':'v1'}.png`);
function roomScene(m,animations){
 const leaderPose=animations.get('muv01');
 return `<div class="room-scene pixel-room room-${m.room} ${S.motion?'':'motion-paused'} ${S.showActors?'':'actors-hidden'}"><img class="room-art" src="${roomArtwork(m)}" alt="${escapeHTML(m.label)}: ${m.room==='server'?'blue circuit lighting, server racks and three consoles':m.room==='office'?'warm white office, three desks, cabinets and panoramic window':m.id==='mac03'?'tatami, a desk and stool, a low tea table and a garden view':'mango walls, wooden floor, five desks and plants'}" width="1536" height="1024">
 <div class="room-ambience" aria-hidden="true">${ROOM_EFFECTS[m.room]||''}</div>
 ${m.id==='mac01'&&animations.get('gibreal03')==='working'?`<svg class="room-neural-link" viewBox="0 0 1536 1024" aria-hidden="true">${gibreal03Connection()}</svg>`:''}
 ${agentsOf(m.id).map((a,i)=>{
  const pose=animations.get(a.id);
  if(!pose)return '';
  const st=agentStatus(a),slot=roomPlacement(m,a,i,pose),placed=slot.mode!=='fixed';
  const sprite=S.sprites?.[a.id]?.[pose],atlas=sprite?.atlas;
  const preset=slot.anchor&&atlas;
  const canvasWidth=slot.presetFactor ? atlas.canvasWidth*slot.presetFactor : pose==='communicating'?360:atlas?.canvasWidth;
  // The shared preset sets the upper limit; smaller rooms also constrain each sprite to its furniture.
  const roomWidth=slot.presetFactor?`max-width:${canvasWidth*.95/15.36}cqw;`:'';
  const sizing=preset?`${roomWidth}--preset-canvas-width:${canvasWidth}px;--sprite-anchor-x:${slot.anchor[0]/atlas.canvasWidth*100}%;--sprite-anchor-y:${slot.anchor[1]/atlas.canvasHeight*100}%;`:placed&&slot.width?`--actor-width:${slot.width}cqw;`:'';
  const caption=`<b>${escapeHTML(a.name)}</b><small>${STATUS_LABEL[st].toUpperCase()} · ${a.source==='live'?'LIVE':a.source==='stale'?'NO RECENT REPORT':'PREVIEW'}</small>`;return `<a href="#/agents/${a.id}" class="scene-agent scene-agent-${i+1} scene-${baseStatus(pose)} ${S.sprites?.[a.id]?.[pose]?'custom-agent':'prototype-agent'} ${placed?`placed-agent ${slot.mode}-agent`:''}${preset?' preset-avatar':''}" style="--agent-x:${slot.x}%;--agent-y:${slot.y}%;${sizing}" data-animation="${pose}" data-placement="${slot.area||'fixed'}" aria-label="Open ${escapeHTML(a.name)} dossier">${S.sprites?.[a.id]?.[pose]?'':`<div class="agent-signal">${symbols[st]}</div>`}${actorFigure(a,pose)}${placed?`<span class="agent-caption">${caption}</span>`:caption}</a>`;}).join('')}
 ${m.id==='mac03'&&(animations.get('gibreal06')==='resting'||animations.get('gibreal08')==='working')?japaneseTableForeground(m):''}
 ${leaderPose&&['working','resting2','ceased'].includes(leaderPose)?`<svg class="room-leader-foreground" viewBox="0 0 1536 1024" aria-hidden="true">${muv01DeskForeground('room')}</svg>`:''}
 <div class="scene-overlay">F${String(m.floor).padStart(2,'0')} / ${escapeHTML(m.name.toUpperCase())}<span>${agentsOf(m.id).length} AGENTS</span></div></div>`;
}
function roomPreviewButtons(a){
 const states=PREVIEW_STATES.flatMap(st=>animationVariants(a,st));
 const active=previewPose(a)||agentStatus(a);
 const disabled=!canPreview(a)?'disabled title="Status controlled by collector"':'';
 return states.map(st=>{
  const label=baseStatus(st)===st?st:animationLabel(a,st).toLowerCase();
  return `<button data-preview-id="${a.id}" data-preview-status="${st}" ${disabled} aria-pressed="${active===st}" class="${active===st?'selected':''}">${label}</button>`;
 }).join('');
}
function roomPage(m,animations){
 const a=agentsOf(m.id);
 return `<div class="page room-page"><div class="page-eyebrow">02 / FLOOR ${String(m.floor).padStart(2,'0')} / ${escapeHTML(m.name.toUpperCase())}</div><div class="page-title-row"><div><h1>${escapeHTML(m.name)} <span>· ${escapeHTML(m.label)}</span></h1><p>A pixel-art workspace for ${a.length} agents. Select an agent to open their dossier.</p></div><span class="pill-outline">${m.connection==='online'?'● NODE CONNECTED':m.connection==='offline'?'◌ NO RECENT REPORT':'◇ PREVIEW ENVIRONMENT'}</span></div>
 <div class="room-grid"><div class="room-main"><div class="panel-title"><span>◈ ${escapeHTML(m.name.toUpperCase())} / PIXEL ROOM</span><div class="scene-tools"><button class="motion-toggle" id="actors-toggle" aria-pressed="${S.showActors}" aria-label="Character avatars">${S.showActors?'Hide avatars':'Show avatars'}</button><button class="motion-toggle" id="motion-toggle" aria-pressed="${S.motion}" aria-label="Ambient animation">${S.motion?'Ⅱ Pause motion':'▷ Play motion'}</button></div></div>${roomScene(m,animations)}<div class="room-caption">Original room art · Ambient effects are decorative · Agent avatars use custom sprites and portraits.</div></div>
 <div class="machine-side"><div class="panel-title"><span>▣ MACHINE STATUS</span><span class="conn ${m.connection}">${m.connection.toUpperCase()}</span></div><div class="machine-details">${machineFacts(m)}${storageRows(m.telemetry||{})}<div class="machine-metrics"><div><span>HOST</span><b>${fmt(m.telemetry.hostname)}</b></div><div><span>RAM LOAD</span><b>${m.telemetry.memoryUsedPercent===undefined?'—':`${fmt(m.telemetry.memoryUsedPercent)}%`}</b></div><div><span>LAST CONTACT</span><b>${m.lastSeen?new Date(m.lastSeen).toLocaleTimeString('en-GB',{timeZone:'Asia/Tokyo'})+' JST':'NEVER'}</b></div></div></div></div></div>
 <div class="section-heading"><div><h2>Room personnel</h2><p>Choose a status to preview its animations.</p></div></div>
 <div class="personnel-grid">${a.map(x=>`<div class="personnel-card"><div class="personnel-heading"><a href="#/agents/${x.id}">${avatar(x,'p-avatar')}<span><b>${escapeHTML(x.name)}</b><small>${escapeHTML(x.position)}</small></span></a>${statusTag(x)}</div><p>${escapeHTML(agentStatus(x)==='unknown'?'Current activity is unknown.':ACTION[x.id]?.[animations.get(x.id)]||'No scene mapping')}</p>${S.sprites?.[x.id]?.icon?`<a class="sprite-studio-link" href="#/characters/${x.id}">View animation study ↗</a>`:''}<div class="state-controls" role="group" aria-label="Preview ${escapeHTML(x.name)} state">${roomPreviewButtons(x)}</div></div>`).join('')}</div></div>`;
}
const chips=v=>Array.isArray(v)?v.length?v.map(t=>`<span class="square-chip">${fmt(typeof t==='object'?JSON.stringify(t):t)}</span>`).join(''):'<span class="placeholder">None reported</span>':`<span class="placeholder">Awaiting collector data</span>`;
function missionItems(value,kind){
 if(value===undefined||value===null)return '<p class="mission-empty">No feed connected.</p>';
 const items=Array.isArray(value)?value:[value];
 if(!items.length)return '<p class="mission-empty">None reported.</p>';
 return `<ol class="mission-list">${items.map((item,index)=>{
  const object=item&&typeof item==='object'&&!Array.isArray(item);
  const raw=object?'':String(item??'').trim();
  const title=object?item.name||item.title||item.mission||item.label||`${kind} ${index+1}`:raw.split(/\r?\n/,1)[0]||`${kind} ${index+1}`;
  const details=object?Object.entries(item).filter(([key])=>!['name','title','mission','label'].includes(key)).map(([key,val])=>`<div><dt>${escapeHTML(key)}</dt><dd>${fmt(val)}</dd></div>`).join(''):raw!==title?`<p class="mission-text">${escapeHTML(raw.slice(title.length).trim())}</p>`:'';
  return `<li class="mission-item"><span class="mission-number">${String(index+1).padStart(2,'0')}</span><div class="mission-content"><strong>${escapeHTML(title)}</strong>${object?`<dl class="mission-fields">${details}</dl>`:details}</div></li>`;
 }).join('')}</ol>`;
}
const panel=(title,icon,contents,extra='')=>`<section class="detail-panel"><div class="detail-panel-heading"><span>${icon} ${escapeHTML(title)}</span>${extra}</div><div class="detail-panel-body">${contents}</div></section>`;
function fieldRows(rows){return `<div class="detail-rows">${rows.map(([l,v])=>`<div><span>${escapeHTML(l)}</span><strong>${fmt(v)}</strong></div>`).join('')}</div>`;}
function agentPage(a){
 const m=machine(a.machine),st=agentStatus(a); const sessions=Array.isArray(a.sessions)?a.sessions:[];
 return `<div class="page agent-page"><div class="page-eyebrow">03 / INDIVIDUAL AGENT RECORD</div><div class="agent-hero"><div><span class="minor-serial">ANTSU / ${escapeHTML(m.name.toUpperCase())} / F${m.floor}</span><h1>${escapeHTML(a.name)}</h1><p>${escapeHTML(a.duty||'Duty not configured')}</p><div class="hero-tags">${statusTag(a)}<span class="square-chip">${escapeHTML(m.name)}</span>${a.isMain?'<span class="square-chip highlight">MAIN AGENT</span>':''}${S.sprites?.[a.id]?.icon?`<a class="square-chip" href="#/characters/${a.id}">ANIMATION STUDIO ↗</a>`:''}</div></div>${st==='unknown'?'':`<div class="hero-avatar ${localAsset(S.sprites?.[a.id]?.icon)?'portrait-hero':''}"><span>${S.sprites?.[a.id]?.icon?'AGENT PORTRAIT':'AGENT FIGURE'}</span>${localAsset(S.sprites?.[a.id]?.icon)?avatar(a,'hero-portrait'):actorFigure(a,st)}<small>${S.sprites?.[a.id]?.icon?'PIXEL ART / STUDY 01':'PROTOTYPE / REPLACEABLE'}</small></div>`}</div>
 <div class="agent-section-title"><h2>Current sessions</h2><span class="muted">${sessions.length} REPORTED</span></div><div class="sessions-row">${sessions.length?sessions.slice(0,16).map((s,i)=>`<div class="session-tile"><span>SESSION ${String(i+1).padStart(2,'0')}</span><b>${fmt(s.label||s.id||s)}</b><small>${fmt(s.status,'Active / unknown')}</small></div>`).join(''):'<div class="session-tile empty-session"><span>NO LIVE SESSION FEED</span><b>◇</b><small>Ready for event adapter</small></div>'}</div>
 <div class="detail-grid">
 ${panel('Current job / responsibility','◈',fieldRows([['Current job',a.currentJob],['Duty',a.duty],['Role',a.position],['Activity',st],['Status detail',a.statusDetail]]))}
 ${panel('Sandbox settings','▧',fieldRows([['Folder access',a.sandbox?.folders],['Mode',a.sandbox?.mode],['Workspace',a.sandbox?.workspace]]))}
 ${panel('Authorities','◇',chips(a.authorities))}
 ${panel('Skills & skill packages','⬡',`<h4>SKILLS</h4><div class="chip-wrap">${chips(a.skills)}</div><h4>PACKAGES</h4><div class="chip-wrap">${chips(a.skillPackages)}</div>`)}
 ${panel('Plugins & capabilities','▣',`<h4>PLUGINS</h4><div class="chip-wrap">${chips(a.plugins)}</div><h4>CAPABILITIES</h4><div class="chip-wrap">${chips(a.capabilities)}</div>`)}
 ${panel('Available LLM models','◉',`<div class="chip-wrap">${chips(a.models)}</div>`)}
 <div class="missions-wide">${panel('Schedules & heartbeat reports','◷',`<div class="mission-layout"><section class="mission-group"><div class="mission-group-head"><h4>SCHEDULED MISSIONS</h4><span>${Array.isArray(a.cron)?a.cron.length:0} REPORTED</span></div><p>Cron tasks reported by this agent.</p>${missionItems(a.cron,'Mission')}</section><section class="mission-group"><div class="mission-group-head"><h4>HEARTBEAT REPORT</h4><span>${Array.isArray(a.heartbeats)?a.heartbeats.length:0} ITEMS</span></div><p>Heartbeat text can include work notes. Mission names need structured data from the Mac collector.</p>${missionItems(a.heartbeats,'Heartbeat item')}</section></div>`)}</div>
 ${panel('Channels','◈',`<div class="chip-wrap">${chips(a.channels)}</div>`)}
 ${panel('Memory & characteristics','✧',`<p class="detail-note">Read-only SOUL.md, AGENTS.md, MEMORY.md, USER.md, and optional MemOS.</p><a class="action-link" href="#/profiles/${a.id}">OPEN PROFILE & MEMORY <span>↗</span></a>`,'<span class="muted">PAGE 5</span>')}
 </div></div>`;
}
function profilePage(a){
 const tabs=['SOUL.md','AGENTS.md','MEMORY.md','USER.md','MemOS'];const tab=S.tab[a.id]||tabs[0];
 const cloud=typeof loadProfile==='function',profile=S.profileData[a.id],entry=tab==='MemOS'?profile?.memOS:profile?.documents?.[tab];
 const archivePrompt=cloud&&viewerKey?'Enter the six-digit profile PIN to load this archive.':'Open Private view to access this archive.';
 const hasDoc=entry?.state==='available'||(!cloud&&(tab==='MemOS'?a.memOS!=null:typeof a.docs?.[tab]==='string'));
 const content=cloud?(entry?.state==='available'?entry.text:entry?.state==='oversize'?'Source exceeds the configured upload limit.':entry?.state==='missing'?'Source file not found.':entry?.state==='unavailable'?'Source is not connected or cannot be read.':profile?.error||archivePrompt):(tab==='MemOS'?(a.memOS==null?'MemOS adapter not connected.':typeof a.memOS==='string'?a.memOS:JSON.stringify(a.memOS,null,2)):(a.docs?.[tab]??'Document not available in this local preview.'));
 return `<div class="page memory-page"><div class="page-eyebrow">05 / CHARACTERISTICS & MEMORY</div><div class="page-title-row"><div><h1>${escapeHTML(a.name)} <span>· Memory & characteristics</span></h1><p>Read-only source documents. Nothing on this page edits the agent.</p></div><a class="pill-outline" href="#/agents/${a.id}">← RETURN TO DOSSIER</a></div>
 <div class="memory-panel"><div class="memory-meta"><span>ARCHIVE / ${escapeHTML(a.id.toUpperCase())}</span><span class="conn ${hasDoc?'online':'demo'}">${hasDoc?'● DOCUMENT LOADED':'◇ NOT CONNECTED'}</span></div>${cloud&&viewerKey&&!profile?.documents?`<form id="profile-key-form" data-agent-id="${a.id}"><label>6-DIGIT PROFILE PIN <input type="password" name="profileKey" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required></label><button type="submit">LOAD ARCHIVE</button></form>`:''}<div class="memory-tabs">${tabs.map(t=>`<button class="${tab===t?'active':''}" data-memory-tab="${escapeHTML(t)}" data-agent-id="${a.id}">${escapeHTML(t)}</button>`).join('')}</div><pre class="memory-content" id="memory-content">${escapeHTML(content)}</pre></div>
 <div class="info-box memory-warning"><strong>DATA ACCESS POLICY</strong><p>Only explicitly configured agent files are synchronized. The profile requires ${cloud?'the viewer key':'dashboard login'} and a six-digit PIN; MemOS remains unavailable until its read-only adapter is connected. Do not place credentials in profile source files.</p></div></div>`;
}
function characterStage(a,st){
 if(S.sprites[a.id].design==='chibi02-v01'){
  const sprite=S.sprites[a.id][st],canvasWidth=sprite.studioWidth||sprite.atlas.canvasWidth;
  return `<div class="animation-stage preset-avatar" style="--preset-canvas-width:${canvasWidth}px">${actorFigure(a,st)}</div>`;
 }
 if(a.id==='bbmango02'){
  const slot=roomPlacement(machine(a.machine),a,1,st),at=S.sprites[a.id][st].atlas;
  const scale=1536*slot.width/100/at.canvasWidth,x=slot.x*15.36-at.canvasWidth*scale/2,y=slot.y*10.24-at.canvasHeight*scale*.97;
  const view=st==='working'?'565 140 430 420':st==='resting'?'730 135 470 420':st==='ceased'?'590 550 600 470':'540 160 470 420';
  return `<div class="animation-stage seat-preview"><svg class="seat-preview-scene" viewBox="${view}" role="img" aria-label="BBMango02 ${st} in the Mango office"><image href="${assetURL('/assets/scenes/room-mango-pixel-v1.png')}" width="1536" height="1024"/><g transform="translate(${x} ${y}) scale(${scale})">${actorFigure(a,st)}</g></svg></div>`;
 }
 const mangoWork=a.id==='bbmango01'&&st==='working';
 const view=mangoWork?'160 140 410 420':a.id==='bbmango03'&&st!=='working'?'980 140 410 420':null;
 if(!view)return `<div class="animation-stage">${actorFigure(a,st)}</div>`;
 const m=machine(a.machine),slot=roomPlacement(m,a,m.agents.indexOf(a.id),st),at=S.sprites[a.id][st].atlas;
 const width=1536*slot.width/100,scale=width/at.canvasWidth;
 const x=1536*slot.x/100-width/2,y=1024*slot.y/100-at.canvasHeight*scale*.97;
 return `<div class="animation-stage seat-preview"><svg class="seat-preview-scene" viewBox="${view}" role="img" aria-label="${escapeHTML(a.name)} ${animationLabel(a,st)} in ${escapeHTML(m.name)}"><image href="${assetURL(`/assets/scenes/room-${m.room}-pixel-v1.png`)}" width="1536" height="1024"/><g transform="translate(${x} ${y}) scale(${scale})">${actorFigure(a,st)}</g></svg></div>`;
}
function characterPage(a){
 const states=ANIMATION_STATES.flatMap(st=>animationVariants(a,st));
 const design=S.sprites[a.id].design;
 return `<div class="page character-page${design==='chibi02-v01'?' preset-character':''}"><div class="page-eyebrow">CHARACTER ART / STUDY 01</div><div class="page-title-row"><div><h1>${escapeHTML(a.name)} <span>· Animation studio</span></h1><p>${design?escapeHTML(design)+' · ':''}Animation preview</p></div><a class="pill-outline" href="#/machines/${a.machine}">← BACK TO ROOM</a></div>
 <div class="character-toolbar"><div><strong>${escapeHTML(S.sprites[a.id].label||a.name)}</strong><p>${escapeHTML(S.sprites[a.id].description||'Reference-based pixel character.')}</p></div><button class="motion-toggle" id="motion-toggle" aria-pressed="${S.motion}" aria-label="Ambient animation">${S.motion?'Ⅱ Pause animation':'▷ Play animation'}</button></div>
 <section class="icon-preview"><div><h2>UI portrait</h2><p>Sidebar · Floor directory · Personnel card · Agent dossier</p></div><div class="icon-sizes">${[24,32,64,96].map(size=>`<div>${avatar(a,'sample-icon icon-'+size,true)}<small>${size} PX</small></div>`).join('')}</div></section>
 <div class="animation-grid">${states.map(st=>{const sprite=S.sprites[a.id][st];return `<section class="animation-card"><div class="animation-card-title"><h2>${animationLabel(a,st)}</h2><span>${sprite.still||sprite.atlas?.frames.length===1?'STATIC':spriteDuration(sprite).toFixed(2)+' S LOOP'}</span></div>${characterStage(a,st)}<p>${escapeHTML(ACTION[a.id]?.[st]||'')}</p></section>`;}).join('')}</div>
 <p class="art-study-note">${states.length>ANIMATION_STATES.length?'The room cycles through alternate animations every three minutes while the status stays the same. ':''}Avatars are hidden while live activity is unknown.</p></div>`;
}
function notFound(){return `<div class="page"><h1>Lost in the tower.</h1><p>That floor isn't registered.</p><a class="action-link" href="#/building">BACK TO HEADQUARTERS ↗</a></div>`;}
function render(){
 if(!S.auth)return;
 if(!S.data)return;
 document.body.dataset.sky=S.theme;
 const r=route(); let content='';
 const animations=roomAnimations(r);
 if(r.kind==='building')content=buildingPage();
 else if(r.kind==='machines')content=machine(r.id)?roomPage(machine(r.id),animations):notFound();
 else if(r.kind==='agents')content=agent(r.id)?agentPage(agent(r.id)):notFound();
 else if(r.kind==='characters')content=agent(r.id)&&S.sprites?.[r.id]?.icon?characterPage(agent(r.id)):notFound();
 else if(r.kind==='profiles')content=agent(r.id)?profilePage(agent(r.id)):notFound();
 else content=notFound();
 const focused=document.activeElement;const focusKey=focused?.dataset;
 $('#app').innerHTML=`<a class="skip-link" href="#main-content">Skip to content</a><div class="app-shell">${sidebar()}<div class="main-shell">${header()}<main id="main-content"><div class="hosted-preview-banner" role="status">${S.data.demo?'PUBLIC VIEW · OPEN PRIVATE VIEW FOR LIVE STATUS':'CLOUD STATUS · THREE INDEPENDENT MACS'}</div>${S.refreshError?'<div class="connection-warning" role="status">Live status is unavailable. You can still browse the tower.</div>':''}${content}</main><footer>ANTSU CONTROL INTERFACE <span>${S.data.machines.length} MACHINES / ${S.data.agents.length} AGENTS / 1 WORLD</span><span>A/0</span></footer></div></div>`;
 watchNeuralWire();
 $('#menu-toggle')?.addEventListener('click',()=>{S.navOpen=!S.navOpen;render()});
 document.querySelectorAll('[data-theme]').forEach(el=>el.addEventListener('click',()=>themeStorage(el.dataset.theme)));
 document.querySelectorAll('[data-preview-id]').forEach(el=>el.addEventListener('click',()=>{S.preview[el.dataset.previewId]=el.dataset.previewStatus;render()}));
 document.querySelectorAll('[data-memory-tab]').forEach(el=>el.addEventListener('click',()=>{S.tab[el.dataset.agentId]=el.dataset.memoryTab;render()}));
 $('#profile-key-form')?.addEventListener('submit',e=>{e.preventDefault();if(typeof setProfileKey==='function')setProfileKey(String(new FormData(e.target).get('profileKey')||''),e.target.dataset.agentId)});
 $('#actors-toggle')?.addEventListener('click',()=>{S.showActors=!S.showActors;localStorage.setItem('antsu-actors',S.showActors?'shown':'hidden');render();$('#actors-toggle')?.focus()});
 $('#motion-toggle')?.addEventListener('click',toggleMotion);
 if(typeof openPrivateAccess==='function')$('#private-access-button')?.addEventListener('click',openPrivateAccess);
 $('#agent-search')?.addEventListener('input',e=>{const q=e.target.value.toLowerCase();document.querySelectorAll('.agent-nav a').forEach(a=>{a.hidden=!a.textContent.toLowerCase().includes(q)});});
 document.querySelectorAll('img.actor-sprite').forEach(img=>img.addEventListener('error',()=>{img.replaceWith(Object.assign(document.createElement('span'),{className:'sprite-missing',textContent:'SPRITE UNAVAILABLE'}));},{once:true}));
 document.querySelectorAll('.sidebar a').forEach(a=>a.addEventListener('click',()=>{S.navOpen=false;document.querySelector('.sidebar')?.classList.remove('opened')}));
 document.querySelector('.skip-link')?.addEventListener('click',e=>{e.preventDefault();const main=$('main');main.tabIndex=-1;main.focus()});
 if(focusKey?.previewId)document.querySelector(`[data-preview-id="${focusKey.previewId}"][data-preview-status="${focusKey.previewStatus}"]`)?.focus();
 if(focusKey?.memoryTab)document.querySelector(`[data-memory-tab="${focusKey.memoryTab}"]`)?.focus();
 tickClock();
 if(r.kind==='profiles'&&typeof loadProfile==='function'&&typeof profileViewerKey==='string'&&profileViewerKey&&!S.profileData[r.id])void loadProfile(r.id);
}
function tickClock(){const el=$('#clock');if(el)el.textContent=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date())+' JST';}
const API_ORIGIN="https://antsu-api.edgeone.dev";
// Included only in the GitHub Pages cloud build. API_ORIGIN contains no secret.
let viewerKey = '';
let profileViewerKey = '';
let publicState;
let privateAccessAttempt=0;
const profileLoading = new Map();

function showPublicView() {
 viewerKey='';profileViewerKey='';S.profileData={};profileLoading.clear();
 S.data=publicState;S.lastSnapshot='';S.refreshError=false;
 try{sessionStorage.removeItem('antsu-viewer-key');sessionStorage.removeItem('antsu-profile-key')}catch{}
 render();
}
function openPrivateAccess(){
 if(viewerKey){showPublicView();$('#private-access-button')?.focus();return;}
 privateAccessAttempt++;
 const form=$('#private-access-form');
 form.reset();$('#private-access-error').textContent='';
 $('#unlock-private').disabled=false;
 $('#private-access').showModal();
}
async function unlockPrivateView(event){
 event.preventDefault();
 const form=event.target,button=$('#unlock-private'),error=$('#private-access-error');
 if(button.disabled)return;
 const attempt=privateAccessAttempt;
 const key=String(new FormData(form).get('viewerKey')||'').trim();
 button.disabled=true;error.textContent='';
 try{
  const response=await requestState(key);
  if(attempt!==privateAccessAttempt||!$('#private-access').open)return;
  if(response.status===401){error.textContent='Viewer key not accepted.';return;}
  if(!response.ok)throw Error('Status service unavailable');
  const next=await response.json();
  if(attempt!==privateAccessAttempt||!$('#private-access').open)return;
  viewerKey=key;
  try{sessionStorage.setItem('antsu-viewer-key',key)}catch{}
  $('#private-access').close();form.reset();
  updateState(next);
  $('#private-access-button')?.focus();
 }catch{if(attempt===privateAccessAttempt)error.textContent='Cannot reach the status service.';}
 finally{if(attempt===privateAccessAttempt)button.disabled=false;}
}
function setProfileKey(key,id){
 if(!viewerKey)return;
 profileViewerKey=key.trim();S.profileData={};profileLoading.clear();
 try{sessionStorage.setItem('antsu-profile-key',profileViewerKey)}catch{}
 if(profileViewerKey)void loadProfile(id);
}
async function loadProfile(id){
 if(!viewerKey||!profileViewerKey||profileLoading.has(id)||S.profileData[id])return;
 const request=Symbol(),key=profileViewerKey;
 profileLoading.set(id,request);
 try{
  const response=await fetch(API_ORIGIN+'/api/profiles/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+viewerKey,'X-Profile-PIN':key},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(profileLoading.get(id)!==request)return;
  if(response.status===401){profileViewerKey='';try{sessionStorage.removeItem('antsu-profile-key')}catch{}S.profileData[id]={error:'Profile PIN not accepted.'};}
  else if(response.status===429)S.profileData[id]={error:'Too many attempts. Try again in a minute.'};
  else if(!response.ok)S.profileData[id]={error:'Profile service unavailable.'};
  else{
   const profile=await response.json();
   if(profileLoading.get(id)===request&&key===profileViewerKey)S.profileData[id]=profile;
  }
 }catch{if(profileLoading.get(id)===request)S.profileData[id]={error:'Could not load profile.'};}
 finally{
  if(profileLoading.get(id)===request){
   profileLoading.delete(id);
   if(route().kind==='profiles'&&route().id===id)render();
  }
 }
}
function requestState(key){
 return fetch(API_ORIGIN+'/api/state',{headers:{Authorization:'Bearer '+key},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
}
function updateState(next){
 const snapshot=JSON.stringify({...next,serverTime:undefined});
 const changed=snapshot!==S.lastSnapshot||S.refreshError;
 // An office can be browsable before a collector is registered with the status service.
 S.data={...next,
  machines:publicState.machines.map(m=>next.machines.find(live=>live.id===m.id)||m),
  agents:publicState.agents.map(a=>next.agents.find(live=>live.id===a.id)||a)
 };
 S.lastSnapshot=snapshot;S.refreshError=false;
 if(changed)render();
}
async function loadState(){
 if(S.busy||!viewerKey)return;
 S.busy=true;
 const key=viewerKey;
 try{
  const response=await requestState(key);
  if(key!==viewerKey)return;
  if(response.status===401){showPublicView();return;}
  if(!response.ok)throw Error('Status service unavailable');
  const next=await response.json();
  if(key!==viewerKey)return;
  updateState(next);
 }catch{
  if(key!==viewerKey||S.refreshError)return;
  S.refreshError=true;
  S.data={...S.data,liveMachines:0,
   machines:S.data.machines.map(m=>m.connection==='demo'?m:{...m,connection:'offline'}),
   agents:S.data.agents.map(a=>a.source==='demo'?a:{...a,status:'unknown',source:'stale'})
  };
  render();
 }finally{S.busy=false;}
}
async function init(){
 // The public roster is bundled with the UI so visitors can enter even if the API is unreachable.
 const responses=await Promise.all(['./demo-state.json?v=status-avatars-r8','./sprite-manifest.json?v=status-avatars-r8','./action-manifest.json?v=status-avatars-r8'].map(url=>fetch(url)));
 if(responses.some(r=>!r.ok))throw Error('UI assets could not be loaded.');
 const [roster,sprites,actions]=await Promise.all(responses.map(r=>r.json()));
 publicState=roster;
 S.data=publicState;S.sprites=sprites;Object.assign(ACTION,actions);S.auth=true;
 try{viewerKey=sessionStorage.getItem('antsu-viewer-key')||'';profileViewerKey=viewerKey?sessionStorage.getItem('antsu-profile-key')||'':''}catch{}
 $('#private-access-form').addEventListener('submit',unlockPrivateView);
 $('#cancel-private').addEventListener('click',()=>$('#private-access').close());
 const dialog=$('#private-access');
 dialog.addEventListener('close',()=>$('#private-access-form').reset());
 render();
 setInterval(()=>{if(!document.hidden)void loadState()},15000);setInterval(tickClock,1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void loadState()});
 await loadState();
}

window.addEventListener('hashchange',()=>{S.navOpen=false;render();window.scrollTo(0,0)});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.navOpen){S.navOpen=false;render();$('#menu-toggle')?.focus();}});
init().catch(e=>{$('#app').textContent='ANTSU initialization failed: '+e.message});
