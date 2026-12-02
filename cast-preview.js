if(new URLSearchParams(location.search).has("castPreview")){
(function(){
let castContext=null;
// The channel and relay endpoints can return HLS without a .m3u8 suffix.
// Native media loading preserves a receiver-readable URL for the AirPlay picker.
window.veloraNativeWirelessSource=function(video,raw){
 const href=receiverUrl(raw);
 if(!href||typeof video.webkitShowPlaybackTargetPicker!=='function'||!video.canPlayType('application/vnd.apple.mpegurl'))return false;
 const path=new URL(href).pathname;
 return path.startsWith('/api/public/channel/')||path==='/api/public/relay';
};
window.__onGCastApiAvailable=function(available){
 if(!available||!window.cast?.framework||!window.chrome?.cast)return;
 try{
 castContext=cast.framework.CastContext.getInstance();
 castContext.setOptions({receiverApplicationId:chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,autoJoinPolicy:chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED});
 castContext.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED,event=>{
  if(event.sessionState!==cast.framework.SessionState.SESSION_ENDED)return;
  const resume=castActive;
  castActive=false;lastCastKey='';remoteGeneration++;
  const b=document.getElementById('veloraCast');
  if(b){b.setAttribute('aria-pressed','false');b.title='Cast to TV';}
  if(resume&&state.currentChannel)localSelect(state.currentChannel.id,true);
 });
 castContext.addEventListener(cast.framework.CastContextEventType.CAST_STATE_CHANGED,()=>{const b=document.getElementById('veloraCast');if(b)b.title=castContext.getCastState()==='NO_DEVICES_AVAILABLE'?'Cast to TV':'Cast to TV';});
 }catch(e){console.warn('Velora Cast initialization failed',e);castContext=null;}
};
function receiverUrl(raw){
 if(typeof raw!=='string'||!raw.trim())return null;
 try{
  const u=new URL(raw,location.href);
  return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;
 }catch{return null}
}
function castUrl(v){
 return receiverUrl(v.currentSrc)||receiverUrl(state.hls?.url);
}
let castActive=false, lastCastKey='', castQueue=Promise.resolve();
let protocol='None', receiverError='None', castStarting=false;
function recordError(err){
 const code=err?.code||err?.name;
 receiverError=typeof code==='string'&&/^[A-Za-z_]{1,40}$/.test(code)?code:'Media load failed';
}
function diagnostic(){
 const v=document.getElementById('inlineLive');
 const session=castContext?.getCurrentSession();
 const media=session?.getMediaSession();
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const browser=/SamsungBrowser/.test(navigator.userAgent)?'Samsung Internet':/CriOS|Chrome/.test(navigator.userAgent)?'Chrome family':/Safari/.test(navigator.userAgent)?'Safari family':'Other';
 const url=v&&castUrl(v);
 return ['Velora casting report', 'Browser: '+browser,'Platform: '+(apple?'iOS/iPadOS':/Android/.test(navigator.userAgent)?'Android':'Other'),
  'Last requested route: '+protocol,'Cast SDK ready: '+Boolean(castContext),'AirPlay picker: '+Boolean(v?.webkitShowPlaybackTargetPicker),
  'Remote Playback API: '+Boolean(v?.remote?.prompt),'Cast session: '+Boolean(session),'Receiver player state: '+(media?.playerState||'Unknown'),
  'AirPlay wireless target active: '+(v?.webkitCurrentPlaybackTargetIsWireless??'Unknown'),'Remote connection: '+(v?.remote?.state||'Unknown'),
  'Media type: '+(media?.media?.contentType||(/\.m3u8(?:[?#]|$)/i.test(url)?'HLS':'Unknown')),
  'Receiver audio/video output: requires viewer confirmation','Last load error: '+receiverError].join('\n');
}
async function confirmTVPlayback(session,url,current=()=>true){
 const deadline=Date.now()+12000;
 while(Date.now()<deadline){
  if(!current()||castContext?.getCurrentSession()!==session)throw Error('Session changed');
  const m=session.getMediaSession();
  if(m?.media?.contentId===url){
   if(m.playerState==='PLAYING')return;
   if(m.playerState==='IDLE'&&m.idleReason==='ERROR')throw Error('Receiver rejected stream');
  }
  await new Promise(resolve=>setTimeout(resolve,350));
 }
 throw Error('TV playback did not start');
}
async function googleCast(v){
 var ctx=castContext;
 if(!ctx.getCurrentSession())await ctx.requestSession();
 var session=ctx.getCurrentSession();if(!session)throw Error('No session');
 var url=castUrl(v);if(!url){if(!state.currentChannel)throw Error('Select a channel first');castActive=true;await selectChannel(state.currentChannel.id,true);if(!lastCastKey)throw Error('No playable TV source');return;}
 var type=/\.mp4(?:[?#]|$)/i.test(url)?'video/mp4':'application/x-mpegURL';
 var media=new chrome.cast.media.MediaInfo(url,type);
 media.streamType=chrome.cast.media.StreamType.LIVE;
 media.metadata=new chrome.cast.media.GenericMediaMetadata();
 media.metadata.title=document.getElementById('nowChannel')?.textContent||'Velora Live TV';
 
 var key=String(state.currentChannel?.id||'')+'|'+url;
 try{
 const request=new chrome.cast.media.LoadRequest(media);request.autoplay=true;
 await session.loadMedia(request);
 await confirmTVPlayback(session,url);
 }catch(err){
 recordError(err);
 if(!state.currentChannel||ctx.getCurrentSession()!==session)throw err;
 castActive=true;
 try{await selectChannel(state.currentChannel.id,true);if(!lastCastKey)throw err;return;}
 catch(failure){castActive=false;lastCastKey='';ctx.endCurrentSession(true);v.play().catch(()=>{});throw failure;}
 }
 castActive=true;lastCastKey=key;
 v.pause();
 var button=document.getElementById('veloraCast');if(button){button.setAttribute('aria-pressed','true');button.title='Casting to TV — press to disconnect';}

}
document.addEventListener('playing',function(e){
 var v=e.target;if(v.id!=='inlineLive'||!castActive)return;
 var ctx=window.cast?.framework?.CastContext.getInstance();
 if(!ctx?.getCurrentSession()){castActive=false;lastCastKey='';return;}
 var url=castUrl(v), key=String(state.currentChannel?.id||'')+'|'+url;
 if(!url)return;
 if(key===lastCastKey){v.pause();return;}
 // Use the channel queue once. Nesting googleCast inside it could enqueue
 // a fallback behind the promise that was waiting for that same fallback.
 if(state.currentChannel)selectChannel(state.currentChannel.id,true,url).catch(recordError);
},true);
// Route explicit channel selections directly to the receiver, independent of local playing events.
const localSelect=selectChannel;
let remoteGeneration=0;
selectChannel=async function(id,autoplay=true,preferredUrl=null){
 const session=window.cast?.framework?.CastContext.getInstance().getCurrentSession();
 if(!castActive||!session)return localSelect(id,autoplay);
 const channel=filteredChannels().find(c=>c.id===id);
 if(!channel)return;
 const generation=++remoteGeneration;
 const urls=[preferredUrl,...v7LiveCandidates(channel)].map(receiverUrl).filter(Boolean);
 const status=document.getElementById('nowProgram');if(status)status.textContent='Finding TV stream for '+channel.name+'…';
 castQueue=castQueue.catch(()=>{}).then(async()=>{
  if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
  const tried=new Set();
  async function attempt(candidates){
  for(const href of candidates){
   if(tried.has(href))continue;tried.add(href);
   const u=new URL(href);
   if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
   try{
    const media=new chrome.cast.media.MediaInfo(u.href,/\.mp4(?:[?#]|$)/i.test(u.href)?'video/mp4':'application/x-mpegURL');
    media.streamType=chrome.cast.media.StreamType.LIVE;
    media.metadata=new chrome.cast.media.GenericMediaMetadata();media.metadata.title=channel.name;
    const request=new chrome.cast.media.LoadRequest(media);request.autoplay=true;
    await session.loadMedia(request);
    await confirmTVPlayback(session,u.href,()=>generation===remoteGeneration&&castActive);
    if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return false;
    const mediaSession=session.getMediaSession();
    if(mediaSession&&mediaSession.playerState==='IDLE'&&mediaSession.idleReason==='ERROR')continue;
    if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
    state.currentChannel=channel;lastCastKey=channel.id+'|'+u.href;
    const v=document.getElementById('inlineLive');if(v)v.pause();
    const t=document.getElementById('nowChannel');if(t)t.textContent=channel.name;
    const p=document.getElementById('nowProgram');if(p)p.textContent='Playing on your TV';
    const b=document.getElementById('veloraCast');if(b){b.setAttribute('aria-pressed','true');b.title='Casting to TV — press to disconnect';}window.veloraInstantGuide?.refresh();toast('Casting '+channel.name);return true;
   }catch(e){recordError(e)}
  }
  return false;
  }
  if(await attempt(urls.slice(0,3)))return;
  if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
  const ac=new AbortController();const timer=setTimeout(()=>ac.abort(),8000);
  let resolved=[];try{resolved=await v7ResolveCandidates(channel,ac.signal)}catch(e){}finally{clearTimeout(timer)}
  if(await attempt([...new Set([...resolved.map(receiverUrl).filter(Boolean),...urls])].slice(0,12)))return;
  if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
  if(status)status.textContent='Unable to cast '+channel.name+' — choose another channel or retry.';
  toast('This channel could not be loaded on your TV.');
  if(!lastCastKey){castActive=false;window.cast?.framework?.CastContext.getInstance().endCurrentSession(true);document.getElementById('inlineLive')?.play().catch(()=>{});}

 });
 return castQueue;
};
window.addEventListener('click',function(e){
 if(!castActive)return;
 const ctl=e.target.closest?.('[data-v15-control]');if(!ctl)return;
 const action=ctl.dataset.v15Control;
 if(!['play','mute','vol-up','vol-down'].includes(action))return;
 const session=window.cast?.framework?.CastContext.getInstance().getCurrentSession();if(!session)return;
 e.preventDefault();e.stopImmediatePropagation();
 const player=new cast.framework.RemotePlayer(),controller=new cast.framework.RemotePlayerController(player);
 try{
 if(action==='play'&&player.playerState==='PLAYING'&&player.canPause===false){toast('This live channel cannot be paused.');return;}
 if(action.startsWith('vol-')&&player.canControlVolume===false){toast('Use the TV remote to adjust volume.');return;}
 if(action==='play')controller.playOrPause();
 else if(action==='mute')controller.muteOrUnmute();
 else {player.volumeLevel=Math.max(0,Math.min(1,player.volumeLevel+(action==='vol-up'?.1:-.1)));controller.setVolumeLevel();}
 }catch(err){toast('TV control unavailable.');}
},true);
let pair=null, pairTimer=null;
async function pairRequest(action,data={}){
 const response=await fetch('/api/connect/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Connection failed');return result;
}
function pairDialog(tv){
 const d=document.createElement('dialog');d.style.cssText='width:min(90vw,420px);padding:24px;border-radius:16px;background:#141b29;color:white;border:1px solid #526079';
 const h=document.createElement('h2');h.textContent=tv?'Link your phone':'Link with TV code';d.appendChild(h);
 const status=document.createElement('p');d.appendChild(status);
 const close=document.createElement('button');close.textContent='Close';close.onclick=()=>d.remove();
 if(tv){
 status.textContent='Creating code…';
 pairRequest('create').then(result=>{
 pair={...result,tv:true,after:0};status.textContent='Enter this code on your phone: '+result.code;
 clearTimeout(pairTimer);
 async function poll(){
 if(!pair?.tv)return;
 try{const r=await pairRequest('poll',pair);if(r.paired)status.textContent='Phone connected. You can close this window.';
 for(const cmd of r.commands){pair.after=cmd.seq;if(cmd.action==='channel')localSelect(cmd.id,true);else document.querySelector('[data-v15-control="'+cmd.action+'"]')?.click();}
 pairTimer=setTimeout(poll,r.paired?1500:3000);
 }catch(e){status.textContent='Connection ended. Create a new code.';pair=null;}
 }poll();
 }).catch(e=>status.textContent=e.message);
 }else{
 const input=document.createElement('input');input.placeholder='6-digit TV code';input.inputMode='numeric';input.maxLength=6;d.appendChild(input);
 const join=document.createElement('button');join.textContent='Connect';join.onclick=async()=>{try{const code=input.value.trim();if(!/^\d{6}$/.test(code))throw Error('Enter six digits');const result=await pairRequest('join',{code});pair={code,token:result.token,tv:false};d.remove();toast('TV connected');if(state.currentChannel)await selectChannel(state.currentChannel.id,true);}catch(e){status.textContent=e.message}};d.appendChild(join);
 }
 d.appendChild(close);document.body.appendChild(d);d.showModal?d.showModal():d.setAttribute('open','');
}
const castSelect=selectChannel;
selectChannel=async function(id,autoplay=true,preferredUrl=null){
 if(pair&&!pair.tv){try{await pairRequest('command',{...pair,action:'channel',id});const c=filteredChannels().find(c=>c.id===id);if(c){state.currentChannel=c;const t=document.getElementById('nowChannel');if(t)t.textContent=c.name;window.veloraInstantGuide?.refresh();}document.getElementById('inlineLive')?.pause();}catch(e){toast(e.message)}return;}
 return castSelect(id,autoplay,preferredUrl);
};
window.addEventListener('click',function(e){
 if(!pair||pair.tv)return;
 const ctl=e.target.closest?.('[data-v15-control]');const action=ctl?.dataset.v15Control;
 if(!['play','mute','vol-up','vol-down'].includes(action))return;
 e.preventDefault();e.stopImmediatePropagation();pairRequest('command',{...pair,action}).catch(e=>toast(e.message));
},true);
document.addEventListener('click',function(e){
 if(e.target.closest('#veloraPair')){e.preventDefault();if(pair){const old=pair;pair=null;clearTimeout(pairTimer);pairRequest('close',old).catch(()=>{});toast('TV disconnected');}else pairDialog(new URLSearchParams(location.search).get('tv')==='1'||window.__VELORA_TV__===true);}
});
document.addEventListener('click',e=>{
 if(!e.target.closest('#bcCastReport'))return;
 help(diagnostic());
});
function help(message){
 var old=document.getElementById('veloraCastHelp');if(old)old.remove();
 var d=document.createElement('dialog');d.id='veloraCastHelp';d.style.cssText='width:min(90vw,380px);padding:24px;border:1px solid #526079;border-radius:16px;background:#141b29;color:white';
 var h=document.createElement('h2');h.textContent='Cast to TV';d.appendChild(h);
 var p=document.createElement('p');p.style.whiteSpace='pre-line';p.textContent=message||'No compatible TV connection available. Connect both devices to the same Wi-Fi and try again.';d.appendChild(p);
 if(message?.startsWith('Velora casting report')){
  const share=document.createElement('button');share.textContent=navigator.share?'Share report':'Copy report';
  share.onclick=async()=>{try{if(navigator.share)await navigator.share({text:message});else await navigator.clipboard.writeText(message)}catch(err){if(err.name!=='AbortError')share.textContent='Select the report text to copy it';}};
  d.appendChild(share);
 }
 var b=document.createElement('button');b.textContent='Close';b.onclick=()=>d.remove();d.appendChild(b);const hint=document.createElement('p');hint.textContent=/iPhone|iPad|iPod/i.test(navigator.userAgent)?'If AirPlay sends audio only, use Screen Mirroring from iPhone Control Centre with an AirPlay-compatible TV.':'For Samsung TVs without Chromecast, use Smart View from your phone Quick Settings if available.';d.appendChild(hint);document.body.appendChild(d);d.showModal();
}
document.addEventListener('click',function(e){
 if(!e.target.closest('#veloraCast'))return;
 var v=document.getElementById('inlineLive');
 if(pair&&!pair.tv){const old=pair;pair=null;pairRequest('close',old).catch(()=>{});toast('TV disconnected');if(state.currentChannel)localSelect(state.currentChannel.id,true);return;}
 if(castActive&&window.cast?.framework){castActive=false;remoteGeneration++;lastCastKey='';cast.framework.CastContext.getInstance().endCurrentSession(true);var b=document.getElementById('veloraCast');if(b){b.setAttribute('aria-pressed','false');b.title='Cast to TV';}if(state.currentChannel)localSelect(state.currentChannel.id,true);return;}
 const appleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(v&&appleMobile&&typeof v.webkitShowPlaybackTargetPicker==='function'&&!castContext?.getCurrentSession()){
  v.setAttribute('x-webkit-airplay','allow');
  try{protocol='AirPlay';v.webkitShowPlaybackTargetPicker();return}catch(e){}
 }
 if(v&&castContext){if(castStarting)return;castStarting=true;protocol='Google Cast';receiverError='None';googleCast(v).catch(function(err){const code=String(err?.code||err).toLowerCase();if(code.includes('cancel'))return;help('Google Cast could not connect or start playback. Check that your TV supports Chromecast and both devices are on the same Wi-Fi, then retry.');}).finally(()=>{castStarting=false});return;}

 if(v&&typeof v.webkitShowPlaybackTargetPicker==='function'){try{protocol='AirPlay';v.webkitShowPlaybackTargetPicker();return}catch(err){}}
 if(v&&v.remote&&typeof v.remote.prompt==='function'&&v.currentSrc&&!/^blob:/.test(v.currentSrc)){
 try{protocol='Remote Playback';v.remote.prompt().catch(function(err){if(err.name!=='NotAllowedError'&&err.name!=='AbortError')help('Direct casting is unavailable for this stream or browser. Use screen mirroring instead.');});return}catch(err){}
 }
 if(v&&/Android/i.test(navigator.userAgent)&&!window.chrome?.cast?.isAvailable){help('Google Cast is not ready in this browser. Open Velora in full Google Chrome (not an in-app browser), allow local network access if prompted, and retry.');return;}
 help('Use your device’s built-in casting or screen mirroring to watch the current channel on your TV.');
});
})();
}
