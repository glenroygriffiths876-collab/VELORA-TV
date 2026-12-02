if(new URLSearchParams(location.search).get("castMode")!=="legacy"){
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
  castActive=false;lastCastKey='';pendingChannel=null;remoteGeneration++;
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
let failedChannel=null;
const note=event=>window.veloraTVReport?.note(event);
function openReport(channel,symptom){
 window.veloraTVReport?.open(diagnostic(),channel?.name,symptom);
}
function switchStatus(channel,stage){
 const status=document.getElementById('nowProgram');
 if(!status)return;
 status.setAttribute('aria-live','polite');
 if(stage==='loading')status.textContent='Switching to '+channel.name+'…';
 else if(stage==='playing')status.textContent='Playing on TV · '+channel.name;
 else{
  status.textContent='TV playback failed. ';
  const retry=document.createElement('button');
  retry.textContent='Retry '+channel.name;
  retry.onclick=async()=>{
   try{
    if(!castContext?.getCurrentSession())await castContext.requestSession();
    if(!castContext?.getCurrentSession())return;
    castActive=true;
    await selectChannel(channel.id,true);
   }catch(err){recordError(err);help('Unable to reconnect to the TV.');}
  };
  const report=document.createElement('button');
  report.textContent='Report this problem';
  report.onclick=()=>openReport(channel,'Played then stopped');
  status.append(retry,report);
 }
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-tv-report]'))openReport(failedChannel||state.currentChannel);
});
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
  'Receiver idle reason: '+(media?.idleReason||'None reported'),'Phone media error code: '+(v?.error?.code||'None reported'),'Phone media paused: '+(v?.paused??'Unknown'),
  'Phone video: '+(v?.videoWidth&&v?.videoHeight?v.videoWidth+' × '+v.videoHeight:'Dimensions unavailable'),'Receiver audio/video output: requires viewer confirmation','Last load error: '+receiverError].join('\n');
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
 phoneChannelId=state.currentChannel?.id;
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
 if(state.currentChannel)switchStatus(state.currentChannel,'playing');
 note('Receiver reported playback');
 v.pause();
 var button=document.getElementById('veloraCast');if(button){button.setAttribute('aria-pressed','true');button.title='Casting to TV — press to disconnect';}

}
document.addEventListener('playing',function(e){
 var v=e.target;if(v.id!=='inlineLive'||!castActive)return;
 var ctx=window.cast?.framework?.CastContext.getInstance();
 if(!ctx?.getCurrentSession()){castActive=false;lastCastKey='';return;}
 // After a directory or CH selection the phone may still emit events for
 // the original stream. It cannot identify the receiver's new channel.
 if(pendingChannel||phoneChannelId!==state.currentChannel?.id){v.pause();return;}
 var url=castUrl(v), key=String(state.currentChannel?.id||'')+'|'+url;
 if(!url)return;
 if(key===lastCastKey){v.pause();return;}
 // Use the channel queue once. Nesting googleCast inside it could enqueue
 // a fallback behind the promise that was waiting for that same fallback.
 if(state.currentChannel)selectChannel(state.currentChannel.id,true,url).catch(recordError);
},true);
for(const event of ['waiting','stalled','error','playing']){
 document.addEventListener(event,e=>{
  if(e.target?.id!=='inlineLive'||(protocol==='None'&&!wirelessVideoActive(e.target)))return;
  note('Phone player · '+event);
  if(event==='playing'&&wirelessVideoActive(e.target)&&!castActive&&state.currentChannel){
   const status=document.getElementById('nowProgram');
   if(status)status.textContent='Wireless playback · '+state.currentChannel.name;
  }
 },true);
}
// Route explicit channel selections directly to the receiver, independent of local playing events.
const localSelect=selectChannel;
let remoteGeneration=0, pendingChannel=null, phoneChannelId=null;
window.veloraPendingCastChannel=()=>castActive&&castContext?.getCurrentSession()?pendingChannel:null;
selectChannel=async function(id,autoplay=true,preferredUrl=null,skipUrl=null){
 const session=window.cast?.framework?.CastContext.getInstance().getCurrentSession();
 if(!castActive||!session){
  const wireless=wirelessVideoActive(document.getElementById('inlineLive'));
  const selection=localSelect(id,autoplay);
  if(wireless&&state.currentChannel?.id===id){
   note('Wireless channel change requested');
   switchStatus(state.currentChannel,'loading');
  }
  return selection;
 }
 const channel=filteredChannels().find(c=>c.id===id);
 if(!channel)return;
 const generation=++remoteGeneration;
 pendingChannel=channel;
 const urls=[preferredUrl,...(window.veloraFastLiveUrls?.(channel)||[]),...v7LiveCandidates(channel)].map(receiverUrl).filter(Boolean);
 failedChannel=null;
 note('TV channel change requested');
 switchStatus(channel,'loading');
 castQueue=castQueue.catch(()=>{}).then(async()=>{
  if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
  const tried=new Set(skipUrl?[skipUrl]:[]);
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
    switchStatus(channel,'playing');
    note('Receiver reported channel playback');
    const b=document.getElementById('veloraCast');if(b){b.setAttribute('aria-pressed','true');b.title='Casting to TV — press to disconnect';}window.veloraInstantGuide?.refresh();toast('Casting '+channel.name);return true;
   }catch(e){recordError(e)}
  }
  return false;
  }
  if(await attempt([...new Set(urls)].slice(0,3)))return;
  if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
  const ac=new AbortController();const timer=setTimeout(()=>ac.abort(),8000);
  let resolved=[];try{resolved=await v7ResolveCandidates(channel,ac.signal)}catch(e){}finally{clearTimeout(timer)}
  if(await attempt([...new Set([...resolved.map(receiverUrl).filter(Boolean),...urls])].slice(0,12)))return;
  if(generation!==remoteGeneration||!castActive||castContext.getCurrentSession()!==session)return;
  failedChannel=channel;
  note('TV channel load failed');
  switchStatus(channel,'failed');
  toast('This channel could not be loaded on your TV.');
  if(!lastCastKey){castActive=false;window.cast?.framework?.CastContext.getInstance().endCurrentSession(true);document.getElementById('inlineLive')?.play().catch(()=>{});}

 }).finally(()=>{if(generation===remoteGeneration)pendingChannel=null;});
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
function wirelessVideoActive(video){
 return Boolean(video&&(video.webkitCurrentPlaybackTargetIsWireless||video.remote?.state==='connected'));
}
function retryTVPicture(){
 const channel=state.currentChannel;
 const video=document.getElementById('inlineLive');
 const session=castActive&&castContext?.getCurrentSession();
 const remoteUrl=session?.getMediaSession?.()?.media?.contentId;
 if(channel&&remoteUrl){
  selectChannel(channel.id,true,null,remoteUrl).catch(recordError);
  return;
 }
 if(channel&&wirelessVideoActive(video)){
  const current=castUrl(video);
  const alternatives=[...new Set(v7LiveCandidates(channel).map(receiverUrl))].filter(url=>url&&url!==current);
  if(alternatives.length){
   v7PlayLiveDirect(channel,alternatives,true,0,++V7_SELECTION_TOKEN);
   toast('Trying another source. If the TV disconnects, tap Cast again.');
   return;
  }
 }
 help('Check whether the channel shows a moving picture on your phone. If it does, select the television as the video destination. If the TV still plays only sound, open More → Casting report and share it with the TV or stick model.');
}
document.addEventListener('click',e=>{
 if(e.target.closest('#bcPictureRetry'))retryTVPicture();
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
  const session=castContext?.getCurrentSession();
  const currentUrl=session?.getMediaSession()?.media?.contentId;
  if(castActive&&currentUrl&&state.currentChannel){
   const retry=document.createElement('button');retry.textContent='Try another TV stream';
   retry.onclick=()=>{d.close();d.remove();selectChannel(state.currentChannel.id,true,null,currentUrl).catch(recordError);};
   d.appendChild(retry);
  }
 }
 const report=document.createElement('button');
 report.textContent='Report this problem';
 report.onclick=()=>{d.close();d.remove();openReport(failedChannel||state.currentChannel);};
 d.appendChild(report);
 const test=document.createElement('a');test.href='./tv-check.html';test.textContent='Test my TV';d.appendChild(test);
 var b=document.createElement('button');b.textContent='Close';b.onclick=()=>d.remove();d.appendChild(b);const hint=document.createElement('p');hint.textContent=/iPhone|iPad|iPod/i.test(navigator.userAgent)?'If AirPlay sends audio only, use Screen Mirroring from iPhone Control Centre with an AirPlay-compatible TV.':'For Samsung TVs without Chromecast, use Smart View from your phone Quick Settings if available.';d.appendChild(hint);document.body.appendChild(d);d.showModal();
}
document.addEventListener('click',function(e){
 if(!e.target.closest('#veloraCast'))return;
 note('Cast button pressed');
 const button=document.getElementById('veloraCast');
 if(button?.parentNode&&!document.getElementById('tvReportAtPlayer')){
  const report=document.createElement('button');
  report.id='tvReportAtPlayer';report.dataset.tvReport='';report.textContent='Report this problem';
  button.after(report);
 }
 var v=document.getElementById('inlineLive');
 if(castActive&&window.cast?.framework){castActive=false;remoteGeneration++;pendingChannel=null;lastCastKey='';cast.framework.CastContext.getInstance().endCurrentSession(true);var b=document.getElementById('veloraCast');if(b){b.setAttribute('aria-pressed','false');b.title='Cast to TV';}if(state.currentChannel)localSelect(state.currentChannel.id,true);return;}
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
