import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const enhanced=readFileSync(new URL('../cast-preview.js',import.meta.url),'utf8');
const script=enhanced.match(/(\(function\(\)\{\s*let castContext[\s\S]*?\}\)\(\);)\s*\}\s*$/)[1];
function harness(){
 const events={}, listeners={}, docs={}, timers=[];
 const media={url:'',state:'BUFFERING'};
 const session={getMediaSession:()=>({media:{contentId:media.url},playerState:media.state}),loadMedia:async req=>{media.url=req.media.contentId;}};
 const ctx={setOptions(){},addEventListener:(name,fn)=>events[name]=fn,getCurrentSession:()=>session};
 const video={id:'inlineLive',currentSrc:'https://provider.test/a.m3u8',pause(){this.paused=true;},play:async()=>{}};
 const button={setAttribute(){},title:''};
 const channel={id:'a',name:'A'};
 const env={location:new URL('https://velora.test/'),navigator:{userAgent:'Chrome Android'},URL,AbortController,
  selectChannel(){},filteredChannels:()=>[channel],state:{currentChannel:channel},v7LiveCandidates:()=>[video.currentSrc],v7ResolveCandidates:async()=>[],toast(){},
  cast:{framework:{CastContext:{getInstance:()=>ctx},CastContextEventType:{CAST_STATE_CHANGED:'cast',SESSION_STATE_CHANGED:'session'},SessionState:{SESSION_ENDED:'end'}}},
  chrome:{cast:{media:{MediaInfo:class{constructor(url){this.contentId=url}},LoadRequest:class{constructor(m){this.media=m}},GenericMediaMetadata:class{},StreamType:{LIVE:'LIVE'}},AutoJoinPolicy:{}}},
  document:{addEventListener:(name,fn)=>(docs[name]??=[]).push(fn),getElementById:id=>({inlineLive:video,veloraCast:button})[id]},
  setTimeout:fn=>{timers.push(fn)},clearTimeout(){},addEventListener:(key,fn)=>listeners[key]=fn};
 env.window=env;
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/, 'Object.assign(window,{castUrl,confirmTVPlayback,googleCast,diagnostic,retryTVPicture});})();'),env);
 env.__onGCastApiAvailable(true);
 return {env,video,media,session,events,docs,timers,ctx};
}
test('empty and blob sources cannot become the Velora homepage, HTTPS fallback survives',()=>{
 const {env,video}=harness();
 for(const url of ['', 'blob:https://velora.test/a','http://example.test/a','https://user:pass@example.test/a']){
  video.currentSrc=url;assert.equal(env.castUrl(video),null);
 }
 env.state.hls={url:'https://provider.test/a.m3u8'};assert.equal(env.castUrl(video),env.state.hls.url);
});
test('old playing media cannot confirm a new request; delayed matching receiver state can',async()=>{
 const {env,media,session,timers}=harness();
 media.state='PLAYING';media.url='old';
 const confirm=env.confirmTVPlayback(session,'new');
 assert.equal(timers.length,1);
 media.url='new';timers.shift()();await confirm;
});
test('ending a session during buffering cancels confirmation',async()=>{
 const {env,session,timers,ctx}=harness();
 const confirm=env.confirmTVPlayback(session,'new');
 ctx.getCurrentSession=()=>null;timers.shift()();
 await assert.rejects(confirm,/Session changed/);
});
test('playing-event retry recovers from a failed candidate on the existing Cast session',async()=>{
 const {env,video,media,session,docs}=harness();
 media.state='PLAYING';await env.googleCast(video);assert.equal(video.paused,true);
 video.currentSrc='https://provider.test/broken.m3u8';
 const fallback='https://provider.test/alternative.m3u8';
 env.v7LiveCandidates=()=>[fallback];
 session.loadMedia=async r=>{if(r.media.contentId===video.currentSrc)throw Error('Unavailable');media.url=r.media.contentId;};
 docs.playing[0]({target:video});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(media.url,fallback);
 assert.doesNotMatch(env.diagnostic(),/https?:|provider\.test/);
});

test('ordinary visits and existing pilot links initialise the improved sender, with explicit legacy rollback',()=>{
 const baseline=html.match(/<script>\s*(\/\/ Existing sender[\s\S]*?)<\/script>/)[1];
 assert.match(html,/<script src="cast-preview\.js\?v=3"><\/script>\s*<script async src="https:\/\/www\.gstatic/);
 for(const search of ["","?castPreview=1","?tv=1","?castMode=legacy"]){
  const env={URLSearchParams,location:{search},window:{addEventListener(){}},selectChannel(){},document:{addEventListener(){}}};
  vm.runInNewContext(baseline,env);const old=env.window.__onGCastApiAvailable;
  vm.runInNewContext(enhanced,env);
  assert.equal(typeof env.window.__onGCastApiAvailable,'function');
  if(search!=="?castMode=legacy")assert.equal(old,undefined);else assert.equal(old,env.window.__onGCastApiAvailable);
 }
});
test('extensionless Velora streams can use native media on AirPlay-capable players',()=>{
 const {env}=harness();
 const v={webkitShowPlaybackTargetPicker(){},canPlayType:()=> 'probably'};
 assert.equal(env.veloraNativeWirelessSource(v,'/api/public/channel/tvj'),true);
 assert.equal(env.veloraNativeWirelessSource(v,'/api/public/relay?token=fake'),true);
 assert.equal(env.veloraNativeWirelessSource(v,'https://example.test/watch'),false);
 assert.equal(env.veloraNativeWirelessSource({},'/api/public/channel/tvj'),false);
});
test('viewer-requested wireless retry skips current source and gives the same channel a new attempt',()=>{
 const {env,video}=harness();
 video.webkitCurrentPlaybackTargetIsWireless=true;
 env.V7_SELECTION_TOKEN=12;
 env.v7LiveCandidates=()=>[video.currentSrc,'http://insecure.test/','https://alternative.test/live.m3u8'];
 let call;
 env.v7PlayLiveDirect=(...args)=>{call=args};
 env.retryTVPicture();
 assert.equal(call[0],env.state.currentChannel);
 assert.deepEqual(Array.from(call[1]),['https://alternative.test/live.m3u8']);
 assert.equal(call[4],13);
});
