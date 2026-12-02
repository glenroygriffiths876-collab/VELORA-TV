(() => {
  // Pages serves this small file directly to the receiver, including range requests.
  const url = 'https://glenroygriffiths876-collab.github.io/VELORA-TV/tv-check.mp4';
  const clip = document.getElementById('testClip');
  const start = document.getElementById('testCast');
  const result = document.getElementById('result');
  clip.src = url;
  let context, route = 'None', error = 'None', testSession;
  const note = window.veloraTVReport.note;
  window.__onGCastApiAvailable = available => {
    if (!available || !window.cast?.framework) return;
    context = cast.framework.CastContext.getInstance();
    context.setOptions({receiverApplicationId: chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
      autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED});
  };
  clip.addEventListener('webkitcurrentplaybacktargetiswirelesschanged',()=>{
    if(clip.webkitCurrentPlaybackTargetIsWireless)clip.play().catch(()=>{result.textContent='Press Play below the picture to start the count.';});
  });
  start.onclick = async () => {
    start.disabled = true;
    error = 'None';
    try {
      if (clip.webkitShowPlaybackTargetPicker && !context?.getCurrentSession()) {
        route = 'AirPlay';
        clip.currentTime = 0;
        clip.webkitShowPlaybackTargetPicker();
        result.textContent = 'Choose the TV, then press Play below the picture.';
      } else if (context) {
        route = 'Google Cast';
        if (!context.getCurrentSession()) await context.requestSession();
        const session = context.getCurrentSession();
        if (!session) throw Error('No receiver session');
        const media = new chrome.cast.media.MediaInfo(url, 'video/mp4');
        media.streamType = chrome.cast.media.StreamType.BUFFERED;
        media.metadata = new chrome.cast.media.GenericMediaMetadata();
        media.metadata.title = 'Velora picture and sound test';
        const request = new chrome.cast.media.LoadRequest(media);
        request.autoplay = true;
        await session.loadMedia(request);
        testSession = session;
        clip.pause();
        result.textContent = 'Test sent. Check the picture and sound on your TV.';
      } else if (clip.remote?.prompt) {
        route = 'Remote Playback';
        await clip.remote.prompt();
        clip.currentTime = 0;
        await clip.play();
        result.textContent = 'Check the moving dot and spoken count on your TV.';
      } else {
        result.textContent = 'This browser has no TV picker. Try Safari on iPhone or Chrome on Android.';
      }
      note('Test requested · ' + route);
    } catch (e) {
      error = typeof e?.code === 'string' ? e.code : e?.name || 'Playback error';
      result.textContent = 'The test did not start. Try again or report what happened.';
      note('Test did not start');
    } finally { start.disabled = false; }
  };
  ['playing','ended','waiting','error','webkitcurrentplaybacktargetiswirelesschanged'].forEach(event =>
    clip.addEventListener(event, () => note('Test player · ' + event)));
  document.getElementById('report').onclick = () => window.veloraTVReport.open([
    'Requested route: ' + route,'Cast SDK ready: ' + Boolean(context),'TV player state: ' + (testSession?.getMediaSession()?.playerState || 'Unknown'),
    'Wireless target active: ' + (clip.webkitCurrentPlaybackTargetIsWireless ?? 'Unknown'),
    'Remote connection: ' + (clip.remote?.state || 'Unknown'),'Clip type: H.264 / AAC MP4','Last error: ' + error
  ].join('\n'), 'Velora test clip');
  document.getElementById('returnLive').onclick = () => {
    if (testSession && context?.getCurrentSession() === testSession && testSession.getMediaSession()?.media?.contentId === url)
      context.endCurrentSession(true);
  };
})();
