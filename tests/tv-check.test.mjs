import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');

test('email report captures symptom, channel and the last eight events without sending',()=>{
 const elements=new Map();
 const element=key=>{
  if(!elements.has(key))elements.set(key,{setAttribute(){},add(){},showModal(){},querySelector:element});
  return elements.get(key);
 };
 const env={window:{},Option:class{},document:{createElement:element,getElementById:()=>null,body:{append(){}}}};
 vm.runInNewContext(source('cast-report.js'),env);
 for(let i=0;i<10;i++)env.window.veloraTVReport.note('step '+i);
 env.window.veloraTVReport.open('Route: AirPlay','TVJ & News','Played then stopped');
 const mail=new URL(element('a').href);
 assert.equal(mail.protocol,'mailto:');
 assert.equal(mail.pathname,'beginningconcepts.org@gmail.com');
 assert.match(mail.searchParams.get('body'),/TVJ & News/);
 assert.match(mail.searchParams.get('body'),/Played then stopped/);
 assert.doesNotMatch(mail.searchParams.get('body'),/step [01]\b/);
 assert.match(mail.searchParams.get('body'),/step 9/);
});

test('TV check sends the static MP4 as buffered media and ends only its own test',async()=>{
 const nodes={},ids=['testClip','testCast','result','report','returnLive'];
 ids.forEach(id=>nodes[id]={addEventListener(){},pause(){}});
 let request,ended=0;
 const session={loadMedia:async r=>request=r,getMediaSession:()=>({media:request.media})};
 const context={setOptions(){},getCurrentSession:()=>session,endCurrentSession(){ended++}};
 const env={document:{getElementById:id=>nodes[id]},veloraTVReport:{note(){}},cast:{framework:{CastContext:{getInstance:()=>context}}},
 chrome:{cast:{AutoJoinPolicy:{},media:{MediaInfo:class{constructor(url,mime){this.contentId=url;this.contentType=mime}},StreamType:{BUFFERED:'BUFFERED'},GenericMediaMetadata:class{},LoadRequest:class{constructor(media){this.media=media}}}}}};
 env.window=env;vm.runInNewContext(source('tv-check.js'),env);env.__onGCastApiAvailable(true);
 await nodes.testCast.onclick();assert.equal(request.media.contentType,'video/mp4');assert.equal(request.media.streamType,'BUFFERED');
 assert.equal(request.media.contentId,nodes.testClip.src);assert.equal(request.autoplay,true);
 nodes.returnLive.onclick();assert.equal(ended,1);
 request.media.contentId='another-channel';nodes.returnLive.onclick();assert.equal(ended,1);
});
