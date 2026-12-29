/* VELORA Lite: ES5-only, standalone smart-TV browser fallback.
 * Shared accounts and authorized channel lineup; never promises video codec support.
 */
(function () {
  'use strict';
  var DEFAULT_BACKEND = 'https://velora-tv-api-production.up.railway.app';
  var channels = [];
  var filtered = [];
  var chosen = null;
  var sourceList = [];
  var sourceIndex = -1;
  var lastSource = '';
  var hasVideo = false;
  var expandOnPlayback = false;
  var needsGesture = false;
  var retryTimer = 0;
  var firstPosition = null;
  var hls = null;
  var attempt=0, recovered=false;
  var joinLivePending = false;
  var pageWasHidden = false;
  function joinLive() {
    if (!joinLivePending) return;
    var video = el('tvVideo');
    var ranges = video.seekable;
    if (!ranges || !ranges.length) return;
    var target;
    if (hls) {
      var level = hls.levels && hls.levels[hls.currentLevel];
      if (!level || !level.details || !level.details.live) return;
      target = hls.liveSyncPosition;
      if (typeof target !== 'number' || !isFinite(target)) return;
    } else {
      if (video.duration !== Infinity) return;
      target = ranges.end(ranges.length - 1) - 3;
    }
    var last = ranges.length - 1;
    target = Math.max(ranges.start(last),Math.min(target,ranges.end(last)));
    try {
      if (video.currentTime < target - 1) video.currentTime = target;
      joinLivePending = false;
    } catch (ignore) {}
  }
  function hidePage() { pageWasHidden = true; }
  function returnToLive() {
    if (!pageWasHidden || document.hidden || document.webkitHidden) return;
    pageWasHidden = false;
    if (!chosen || sourceIndex < 0 || sourceIndex >= sourceList.length) return;
    sourceIndex--;
    startNextSource();
  }
  function visibilityChanged() {
    if (document.hidden || document.webkitHidden) hidePage();
    else returnToLive();
  }
  function playVideo(video,token) {
    function promptForPlay() {
      if (token !== attempt) return;
      needsGesture = true;
      clearTimeout(retryTimer);
      clearTimeout(pendingTimer);
      msg('playStatus','Your TV requires one press. Press OK to play.',false);
      el('tvPlay').focus();
      text('guideReturn','Press OK to play');
    }
    try {
      var result = video.play();
      if (result && result['catch']) result['catch'](function (error) {
        if (token !== attempt || !error || error.name !== 'NotAllowedError') return;
        video.muted = true;
        text('guideReturn','Press OK for sound');
        try {
          var mutedResult = video.play();
          if (mutedResult && mutedResult['catch']) mutedResult['catch'](promptForPlay);
        } catch (ignore) { promptForPlay(); }
      });
    } catch (ignore) { promptForPlay(); }
  }
  function destroyHls(){ if(hls){var old=hls;hls=null;try{old.destroy();}catch(ignore){}} }
  var pendingTimer = 0;
  var showing = 60;
  var authBusy = false;
  function el(id) { return document.getElementById(id); }
  function storeGet(k) { try { return localStorage.getItem(k) || ''; } catch (ignore) { return ''; } }
  function storeSet(k,v) { try { localStorage.setItem(k,v); return true; } catch (ignore) { return false; } }
  function storeDelete(k) { try { localStorage.removeItem(k); } catch (ignore) {} }
  function base() { return (storeGet('velora_backend_base') || DEFAULT_BACKEND).replace(/\/$/, ''); }
  function apiPath(url) {
    if (!url) return '';
    if (url.charAt(0) === '/' && url.indexOf('/api/') === 0) return base() + url;
    return /^https?:\/\//i.test(url) ? url : '';
  }
  function text(id, value) { var node = el(id); if (node) node.textContent = value; }
  function display(id, yes) { var node = el(id); if (node) node.style.display = yes ? 'block' : 'none'; }
  function msg(id,value,error) {
    var node = el(id);
    if (!node) return;
    node.textContent = value;
    node.className = 'notice' + (error ? ' error' : '');
  }
  function request(method,path,body,bearer,done) {
    var xhr = new XMLHttpRequest(), finished = false;
    function finish(err,value) { if (finished) return; finished = true; done(err,value); }
    try {
      xhr.open(method,base() + path,true);
      xhr.timeout = 25000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var reply = {};
        try { reply = JSON.parse(xhr.responseText || '{}'); } catch (ignore) {}
        if (xhr.status < 200 || xhr.status >= 300)
          return finish(new Error(reply.error || (xhr.status ? 'Service error ' + xhr.status : 'Cannot connect to the VELORA backend.')));
        finish(null,reply);
      };
      xhr.onerror = function () { finish(new Error('The TV could not connect to VELORA.')); };
      xhr.ontimeout = function () { finish(new Error('The connection timed out. Please retry.')); };
      if (method !== 'GET') xhr.setRequestHeader('Content-Type','application/json');
      if (bearer) xhr.setRequestHeader('Authorization','Bearer ' + bearer);
      xhr.send(body ? JSON.stringify(body) : null);
    } catch (error) { finish(new Error('TV network request failed.')); }
  }
  function deviceId() {
    var old = storeGet('velora_client_device_id');
    if (old) return old;
    old = 'velora-lite-' + (new Date()).getTime() + '-' + Math.floor(Math.random() * 9999999);
    storeSet('velora_client_device_id',old);
    return old;
  }
  function enterPublic() {
    display('viewer',true);
    el('viewer').className='visible';
    text('viewerName','Viewer');
    msg('playStatus','Loading Live TV...',false);
    loadChannels();
  }
  function tvj(ch) {
    return ch.id === 'jm_tvj_direct' || /^tvj(?:\s+television)?$/i.test(ch.name||'');
  }
  function sortChannels(data) {
    var list = data.slice(0);
    list.sort(function (a,b) {
      var at = tvj(a)?0:1, bt = tvj(b)?0:1;
      return at === bt ? 0 : at-bt;
    });
    return list;
  }
  function loadChannels() {
    text('catalogueStatus','Loading live channels...');
    request('GET','/api/live/lineup',null,'',function (err,result) {
      if (err || !result.channels || !result.channels.length) {
        text('catalogueStatus',err ? err.message : 'No channels were returned. Try again later.');
        return;
      }
      channels = sortChannels(result.channels);
      showing = 60;
      text('catalogueStatus',channels.length + ' channels in the directory. Availability is confirmed by playback on this TV.');
      renderChannels();
      if (!chosen) {
        expandOnPlayback = true;
        selectChannel(channels[0],true);
      }
      else {
        for (var i=0;i<channels.length;i++) if (channels[i].id === chosen.id) {
          chosen = channels[i];
          break;
        }
      }
    });
  }
  function channelLabel(ch) { return String(ch.name || ch.title || 'Unnamed channel'); }
  function renderChannels() {
    var q = String(el('searchChannels').value || '').toLowerCase().replace(/^\s+|\s+$/g,'');
    filtered = [];
    for (var i=0;i<channels.length;i++) {
      var ch = channels[i];
      if (!q || (channelLabel(ch)+' '+String(ch.group||'')).toLowerCase().indexOf(q)>=0) filtered.push(ch);
    }
    text('channelCount',filtered.length+' matching channels');
    var list = el('channelList');
    while (list.firstChild) list.removeChild(list.firstChild);
    var count = Math.min(showing,filtered.length);
    for (var j=0;j<count;j++) {
      var channel = filtered[j];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'channel'+(chosen && channel.id === chosen.id?' selected':'');
      b.setAttribute('data-id',String(channel.id));
      b.appendChild(document.createTextNode(channelLabel(channel)));
      var small = document.createElement('small');
      small.appendChild(document.createTextNode(channel.group || 'Live TV'));
      b.appendChild(small);
      b.onclick = function () {
        var id = this.getAttribute('data-id');
        for (var a=0;a<channels.length;a++) if(String(channels[a].id)===id) {
          selectChannel(channels[a],true);
          break;
        }
      };
      list.appendChild(b);
    }
    display('showMore',filtered.length>count);
    text('showMore','Show more ('+count+' of '+filtered.length+')');
  }
  function playableCandidates(ch) {
    var all = [], unique = {};
    function add(url) {
      url = apiPath(String(url||''));
      if (!url || unique[url]) return;
      unique[url] = true; all.push(url);
    }
    // Prefer explicitly designated public direct sources before relay fallback.
    var direct = ch.clientUrls || [];
    for (var d=0;d<direct.length;d++) if(/^https:\/\//i.test(direct[d])) add(direct[d]);
    add(ch.url);
    var sources = ch.sources || [];
    for (var i=0;i<sources.length;i++) add(sources[i].url);
    add(ch.upstreamUrl);
    var extra = ch.clientUrls || [];
    for (var j=0;j<extra.length;j++) add(extra[j]);
    return all;
  }
  function selectChannel(ch,playNow) {
    if (!ch) return;
    if (chosen) expandOnPlayback = false;
    attempt++; recovered=false;
    chosen = ch;
    sourceList = playableCandidates(ch);
    sourceIndex = -1;
    hasVideo = false;
    clearTimeout(pendingTimer);
    destroyHls();
    try { el('tvVideo').pause(); el('tvVideo').removeAttribute('src'); el('tvVideo').load(); } catch (ignore) {}
    text('nowPlaying',channelLabel(ch));
    text('sourceInfo',sourceList.length + ' stream source(s). Select Play to test this TV\'s video decoder.');
    msg('playStatus',sourceList.length ? 'Select Play to watch ' + channelLabel(ch) + '.' : 'No direct stream is available for this channel.',!sourceList.length);
    var official = apiPath(ch.watchUrl);
    if (official) { el('officialLink').href = official; el('officialLink').className='btn secondary visible'; }
    else el('officialLink').className='btn secondary';
    el('playerArea').className = 'panel playerpanel visible';
    var list = el('channelList'), buttons = list.querySelectorAll('button');
    for (var i=0;i<buttons.length;i++) buttons[i].className='channel'+(buttons[i].getAttribute('data-id')===String(ch.id)?' selected':'');
    if (playNow) startNextSource();
  }
  function startNextSource() {
    if (!chosen) return;
    clearTimeout(pendingTimer);
    hasVideo = false;
    needsGesture = false;
    firstPosition = null;
    joinLivePending = true;
    clearTimeout(retryTimer);
    destroyHls();
    var token=++attempt;
    sourceIndex++;
    if (sourceIndex >= sourceList.length) {
      if(!recovered){recovered=true;request('GET','/api/channel/'+encodeURIComponent(chosen.id)+'/resolve',null,'',function(err,result){if(token!==attempt)return;var urls=(result&&result.urls)||[], added=0;for(var i=0;i<urls.length;i++){var u=apiPath(urls[i]);if(u&&sourceList.indexOf(u)<0){sourceList.push(u);added++;}}if(added)sourceIndex--;startNextSource();});return;}
      if (el('tvVideo').className === 'watching') showGuide();
      msg('playStatus','No source produced playable video. This TV browser may not support the channel format or source. Try another channel, or an Android TV streaming device.',true);
      text('sourceInfo','Selected channel: '+channelLabel(chosen)+'. No automatic channel switching.');
      return;
    }
    lastSource = sourceList[sourceIndex];
    var video = el('tvVideo');
    try { video.pause(); video.removeAttribute('src'); } catch (ignore) {}
    var useHls = /\.m3u8(?:[?#]|$)|\/api\/public\//i.test(lastSource) && window.Hls && window.Hls.isSupported();
    if(useHls){
      var instance = new window.Hls({enableWorker:true,lowLatencyMode:true,maxBufferLength:12,startLevel:0,manifestLoadingTimeOut:7000,levelLoadingTimeOut:7000,fragLoadingTimeOut:7000}); hls=instance;
      instance.on(window.Hls.Events.ERROR,function(event,data){if(hls===instance && data.fatal && token===attempt)setTimeout(function(){if(token===attempt)startNextSource();},100);});
      instance.on(window.Hls.Events.MANIFEST_PARSED,function(){if(hls===instance)playVideo(video,token);});
      instance.loadSource(lastSource);instance.attachMedia(video);
    }else try { video.src = lastSource; video.load(); } catch (ignore) {}
    text('sourceInfo','Testing source '+(sourceIndex+1)+' of '+sourceList.length);
    msg('playStatus','Connecting to '+channelLabel(chosen)+'... Press Play if your TV blocks autoplay.',false);
    armStartupTimer(token);
    retryTimer = setTimeout(function () {
      if (token !== attempt || hasVideo || needsGesture || !video.paused) return;
      video.muted = true;
      playVideo(video,token);
    },4500);
    if (!useHls) playVideo(video,token);
  }
  function armStartupTimer(token) {
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(function () {
      if (!hasVideo && !needsGesture && chosen && token === attempt) startNextSource();
    },18000);
  }
  function onVideoProgress() {
    joinLive();
    var video = el('tvVideo');
    if (hasVideo || sourceIndex < 0 || video.paused || video.readyState < 2 ||
        !video.videoWidth || !video.videoHeight) return;
    if (firstPosition === null || video.currentTime <= firstPosition) {
      firstPosition = video.currentTime;
      return;
    }
    hasVideo = true;
    clearTimeout(pendingTimer);
    clearTimeout(retryTimer);
    text('guideReturn',video.muted ? 'Press OK for sound' : 'Channel guide');
    msg('playStatus','Playing '+channelLabel(chosen)+' on this TV.',false);
    if (expandOnPlayback) {
      expandOnPlayback = false;
      fullscreen();
    }
  }
  function onVideoError() {
    if (!chosen || sourceIndex<0 || hls) return;
    clearTimeout(pendingTimer);
    startNextSource();
  }
  function fullscreen() {
    var v = el('tvVideo');
    v.className = 'watching';
    el('guideReturn').style.display = 'block';
    el('guideReturn').focus();
    var request = v.requestFullscreen || v.webkitRequestFullscreen || v.webkitEnterFullscreen || v.msRequestFullscreen;
    if (request) {
      try {
        var result = request.call(v);
        if (result && result['catch']) result['catch'](function () {});
      } catch (ignore) {}
    }
  }
  function showGuide() {
    el('tvVideo').className = '';
    el('guideReturn').style.display = 'none';
    el('searchChannels').focus();
  }
  function watchingAction() {
    var video = el('tvVideo');
    if (video.paused || video.muted) {
      video.muted = false;
      text('guideReturn','Channel guide');
      playVideo(video,attempt);
      fullscreen();
    } else showGuide();
  }
  function remoteKeys(e) {
    var key = e.key || '';
    var video = el('tvVideo');
    if (video.className === 'watching') {
      if (key === 'Escape' || key === 'Backspace' || e.keyCode === 461 || e.keyCode === 10009) {
        if (e.preventDefault) e.preventDefault();
        showGuide();
      } else if (key === 'Enter' || e.keyCode === 13) {
        if (e.preventDefault) e.preventDefault();
        watchingAction();
      }
      return;
    }
    if (e.keyCode === 40 || key === 'Down') key = 'ArrowDown';
    if (e.keyCode === 38 || key === 'Up') key = 'ArrowUp';
    if (e.keyCode === 13 && !key) key = 'Enter';
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
    if (document.activeElement && /^(input|textarea|select)$/i.test(document.activeElement.tagName)) return;
    var controls = document.querySelectorAll('input,button,a[href]');
    var items = [];
    for (var i=0;i<controls.length;i++) {
      var c = controls[i];
      var style = window.getComputedStyle ? getComputedStyle(c) : c.currentStyle;
      if (!c.disabled && (!style || style.display !== 'none') && c.offsetWidth !== 0 && c.offsetHeight !== 0) items.push(c);
    }
    var n = -1;
    for (var j=0;j<items.length;j++) if (items[j] === document.activeElement) { n=j;break; }
    var target = key==='ArrowDown' ? n+1 : n-1;
    if (n<0) target=0;
    if (target < 0 || target>=items.length) return;
    if (e.preventDefault) e.preventDefault();
    var next=items[target], list=el('channelList');
    try { next.focus({preventScroll:true}); } catch (ignore) { next.focus(); }
    if(list.contains(next)){
      var a=next.getBoundingClientRect(), b=list.getBoundingClientRect();
      if(a.bottom>b.bottom-8)list.scrollTop+=a.bottom-b.bottom+8;
      else if(a.top<b.top+8)list.scrollTop-=b.top-a.top+8;
    }
    if(window.innerWidth>700 && window.innerWidth/window.innerHeight>=4/3)window.scrollTo(0,0);
    else try { next.scrollIntoView(false); } catch (ignore2) {}
  }
  function init() {
    el('showMore').onclick=function(){showing+=60;renderChannels();};
    el('searchChannels').onkeyup=function(){showing=60;renderChannels();};
    el('tvPlay').onclick = function () {
      if (!chosen) return;
      if (sourceIndex<0 || sourceIndex>=sourceList.length) {sourceIndex=-1;recovered=false;startNextSource();}
      else {
        needsGesture = false;
        el('tvVideo').muted = false;
        armStartupTimer(attempt);
        playVideo(el('tvVideo'),attempt);
      }
    };
    el('trySource').onclick=startNextSource;
    el('tvFull').onclick=fullscreen;
    el('guideReturn').onclick=watchingAction;
    function nativeExit() {
      if (!document.fullscreenElement && !document.webkitFullscreenElement && !document.msFullscreenElement) showGuide();
    }
    document.addEventListener('fullscreenchange',nativeExit,false);
    document.addEventListener('webkitfullscreenchange',nativeExit,false);
    document.addEventListener('MSFullscreenChange',nativeExit,false);
    el('tvVideo').addEventListener('webkitendfullscreen',showGuide,false);
    el('tvVideo').addEventListener('playing',onVideoProgress,false);
    el('tvVideo').addEventListener('timeupdate',onVideoProgress,false);
    el('tvVideo').addEventListener('error',onVideoError,false);
    el('tvVideo').addEventListener('loadedmetadata',joinLive,false);
    el('tvVideo').addEventListener('canplay',joinLive,false);
    document.addEventListener('visibilitychange',visibilityChanged,false);
    document.addEventListener('webkitvisibilitychange',visibilityChanged,false);
    if (window.addEventListener) {
      window.addEventListener('pagehide',hidePage,false);
      window.addEventListener('pageshow',function (event) {
        if (event.persisted && !pageWasHidden) joinLivePending = true;
        returnToLive();
      },false);
    }
    document.addEventListener('keydown',remoteKeys,false);
    enterPublic();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,false);
  else init();
})();
