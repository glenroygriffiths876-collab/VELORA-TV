# Velora phone-to-TV casting

Open https://velora.beginningconcepts.org/?castPreview=1 on the phone. The normal homepage runs the established sender. The pilot uses the same channel catalogue and backend. The query switch lasts for that page visit. The viewer can return to the normal homepage immediately.

## Compatibility matrix

Each cell refers to the corresponding row in the operation table below. These are routes to try with the phone and TV on the same local network. No combination in this matrix was physically tested during development. Prior viewer reports include working Google Cast and iPhone audio-only playback, without enough model and stream details to certify a cell. iPad means Safari on iPadOS.

| TV or receiver | iPhone Safari | iPhone Chrome | iPad | Android Chrome | Samsung Internet |
|---|---|---|---|---|---|
| Chromecast without independent AirPlay | U | U | U | G | R? |
| Google TV with Google Cast | A if also equipped | A? if also equipped | A if also equipped | G | R? |
| Android TV with Google Cast | A if also equipped | A? if also equipped | A if also equipped | G | R? |
| Samsung Smart TV | A on compatible model | A? on compatible model | A on compatible model | G if equipped, else R? | R? |
| Fire TV television | A on compatible television | A? on compatible television | A on compatible television | U for Matter | U for Matter |
| Fire TV Stick alone | U | U | U | U for Matter | U for Matter |
| LG webOS TV | A on compatible model | A? on compatible model | A on compatible model | G if equipped, else R? | R? |
| Roku | A on compatible model | A? on compatible model | A on compatible model | U for Roku-native | U for Roku-native |
| Other AirPlay video TV | A | A? | A | G if TV also has Cast | R? |

An HDMI Chromecast or an AirPlay-capable television connected to a stick represents a different receiver. For example, an iPhone may connect to the television’s own AirPlay input while a Fire TV Stick is plugged in. A speaker appearing in an audio picker cannot display video.

| Route and evidence | Discovery and connection | Audio | Video | Channel change | Play/pause and volume | Disconnect and setup |
|---|---|---|---|---|---|---|
| G · Google Cast. Documented platform, implemented. Sender logic automatically tested. Hardware pending | Google picker lists reachable receivers and requests a session. Pilot checks media identity and PLAYING separately | Receiver must support rendition | Decoder and source dependent. PLAYING cannot confirm rendered pixels | Loads selected channel into same session, tries alternate candidates after errors. Viewer can request another stream from the report | Uses receiver controller. Live pause and volume depend on supported commands and TV | Tap Cast again. External session end resets sender. Enable built-in Cast or attach Chromecast |
| A · AirPlay video. Documented platform, implemented. Hardware pending | Native picker on media element. Select an AirPlay video destination | TV route, dependent on audio encoding | Requires receiver-readable stream, supported video and enabled TV video route | Uses video element. Whether route survives changing channels requires device test | Native media controls. Confirm effective volume on TV. Use TV remote if needed | Open native picker and select phone/tablet. Enable AirPlay on TV. First use may show an OS verification code |
| A? · Conditional Apple browser route | Same as A only when the browser exposes a functional picker | As A, pending | As A, pending | Pending | Pending | Native picker. Test Safari if absent |
| R? · Remote Playback or exposed Cast SDK. Conditional, implemented, hardware pending | Browser owns discovery. Requires a compatible device in its picker. An Android browser name does not establish support | Unknown until tested | Unknown until tested | Browser-dependent | Browser or television controls, unverified | Browser picker. If the browser actually provides the Google sender SDK, use G |
| U · Unsupported direct protocol for this site and endpoint | No implemented website discovery or connection for that protocol | Unavailable | Unavailable | Unavailable | Unavailable | Use a compatible receiver on HDMI, or OS-level mirroring when the phone and TV both offer it |

## What each platform permits

* Google supports the Web Sender SDK on Cast-capable Android and desktop browsers. Chrome on iOS does not provide this integration. Native iOS apps have a separate SDK. Velora uses Google's Default Media Receiver, which needs no Velora receiver installation or registration. A custom web receiver requires registration and an application ID. Android TV Cast Connect is a separate native receiver integration. [Web sender](https://developers.google.com/cast/docs/web_sender) · [Receiver registration](https://developers.google.com/cast/docs/registration) · [Cast Connect](https://developers.google.com/cast/docs/android_tv_receiver)
* Apple supports video AirPlay from iPhone or iPad to compatible TVs on the same Wi-Fi. AirPlay 2 support is model-specific and can also describe audio-only products. An MSE blob belongs to the phone. WebKit documents supplying a network HLS alternative. The pilot uses native media for known Velora relay paths on a player exposing the AirPlay picker and native HLS. It preserves existing native HLS preference for ordinary playlists. [Apple](https://support.apple.com/en-us/102661) · [WebKit](https://webkit.org/blog/15036/how-to-use-media-source-extensions-with-airplay/)
* Amazon ended Fling standard support on 5 March 2026. Its supported Matter Casting integration requires an Android or iOS client, a Fire TV content application and compatible hardware. A website alone cannot provide that integration. Amazon staff distinguish AirPlay-equipped televisions from Fire TV Stick HD. [Matter Casting](https://developer.amazon.com/docs/fire-tv/overview-of-matter-casting) · [Fling](https://developer.amazon.com/docs/fling/integrating-amazon-fling-into-your-fire-tv-app.html) · [Stick HD](https://www.amazonforum.com/s/question/0D56Q0000E5S7RfSQK/no-airplay-on-fire-tv-stick-hd)
* Samsung documents a Smart View JavaScript sender for selected browsers and a receiver publishing process requiring sender information. This is a possible separate product integration. Modern Tizen model coverage and availability for Velora require vendor and hardware validation. Samsung also documents AirPlay on compatible TVs. [Web sender](https://developer.samsung.com/smarttv/develop/extension-libraries/smart-view-sdk/sender-apps/javascript-sender-app.html) · [Receiver publishing](https://developer.samsung.com/smarttv/develop/extension-libraries/smart-view-sdk/receiver-apps/publish.html) · [TV settings](https://www.samsung.com/us/support/troubleshoot/TSG10000917/)
* LG documents AirPlay by model series and webOS version. A distributed Velora webOS app would need LG Seller Lounge review and its own sender integration. Roku supports AirPlay on listed models. Its External Control Protocol is subject to device settings and developer restrictions. No Velora Roku channel or ECP controller is included. [LG AirPlay](https://www.lg.com/us/support/help-library/how-to-use-airplay-what-lg-tvs-support-airplay-2--20151097893431) · [LG submission](https://webostv.developer.lge.com/contact) · [Roku AirPlay](https://support.roku.com/article/screen-mirror-your-apple-device-with-airplay) · [Roku ECP](https://developer.roku.com/dev/docs/external-control-api)
* DLNA/UPnP AV uses a control point and renderer. DIAL uses discovery and launch with registered application names and a matching TV app. Ordinary web JavaScript has no general SSDP multicast socket. A native app or local bridge could implement discovery, subject to network permissions and compatible receivers. DIAL alone supplies neither a video decoder nor a media-control session. Remote Playback delegates discovery to the browser and its picker. [UPnP renderer](https://openconnectivity.org/wp-content/uploads/2015/11/UPnP-av-MediaRenderer-Device.pdf) · [DIAL](https://www.dial-multiscreen.org/dial/faq) · [W3C Remote Playback](https://www.w3.org/TR/remote-playback/)
* YouTube documents its TV app, Cast and signed-in phone companion experience. Those app relationships are specific to YouTube. Velora can adopt its single phone action, receiver-side streaming, and continuing sender controls. The same TV appearing in YouTube does not establish an available Velora receiver. [YouTube Help](https://support.google.com/youtube/answer/7640706)

## Media and failure analysis

On 1 December 2026 in Jamaica time, external probes from the test environment returned HTTP 400 for the configured TVJ Akamai URL and 503 for the MoveOnJoy URL. The Univtec master returned HTTP 200, HLS MIME and wildcard CORS without a redirect. One fetched segment contained 640×360 H.264 High level 3.0 video and AAC-LC audio according to ffprobe. The server labelled that segment application/octet-stream and did not return an allow-origin header on that request. Receiver-origin behaviour, other variants, geography and live availability can differ. The 360p playlist advertised AVC Main while the sample probed as High. That discrepancy warrants receiver testing. No affected viewer supplied a receiver log or rendition identifier.

For diagnosis, compare the same channel and TV with a second channel, then the same channel on a known-working receiver. Inspect master and child playlists, selected audio groups, variant resolution, frame rate, declared CODECS, actual profile/level, segment container (TS or fMP4 with init segment), and video decoder support. A phone playing HEVC, AC-3 or a high-resolution H.264 profile does not prove support on an older receiver. For Cast, verify CORS on playlists, keys, redirects, init and media segments. Confirm HTTPS throughout, MIME, expiry and whether origin cookies/headers are required. A receiver makes its own requests. Velora does not send browser cookies or indiscriminately transcode streams. Receiver playback state alone does not prove a picture. [Cast supported media](https://developers.google.com/cast/docs/media)

Confirmed sender defects include an empty URL resolving to the homepage, the prior channel's PLAYING state satisfying a new load, a failed load queuing a retry behind itself, and Android browser guidance pre-empting an available Remote Playback picker. These findings explain possible failure paths. Attribution of an individual audio-only report still requires that viewer's hardware and stream.

## Physical test to share

1. Connect phone and TV to the same Wi-Fi. Open the regular Velora link on the phone. On iPhone, start in Safari.
2. Play TVJ. Confirm moving video and sound on the phone. Tap Cast and choose the television. Record whether the TV appeared, connected, played sound and showed moving video.
3. Select another channel from the list. Try pause, volume, disconnect and return to phone playback. Record which actions worked. Repeat on one phone and TV where casting already works.
4. If there is sound without picture, compare a second channel. In More → Casting report, copy or share the report. On Google Cast, Try another TV stream skips the current URL. Include the channel, TV model, phone/browser and whether a stick or the television itself was selected. Omit network names and device identifiers.

The report stays on the device until the viewer chooses to share. It includes coarse browser/platform, API availability, requested route, receiver connection/media state and available error code. It excludes stream URLs, tokens, IP addresses, receiver names and network identifiers.

## Operations and rollback

Baseline main 5e4c54b. Live HTML matched ad7b55a byte for byte. Railway deployment f5861e2a-cfe6-4d12-aa96-df4fc285cf17 was SUCCESS and rollback-eligible. Prior gh-pages tip 86d7ff8 differed from the custom-domain HTML. Check the served asset or HTML hash independently after each release.

Baseline tests were 61 passing and nine failing. Repairs update mock DOM/browser capabilities, compare current shell revisions and preserve access to setup and lightweight viewing under TV mode. The Pages publish gate remains mandatory. Verify pilot routing, standard routing and channel fallback before release.

For immediate viewer rollback, open https://velora.beginningconcepts.org/?castMode=legacy on the phone. For release rollback, revert the default-sender merge on main and run npm run check and npm test. The preceding Railway deployment was e01cd076-9ce4-4696-9a32-d3fa815044c4 at commit 36ee35b. Verify the custom domain and Pages separately after rollback.


Incremental infrastructure estimate is $0 per month in fixed services. The pilot adds static JavaScript, local state checks and optional user-triggered source retries. No additional encoder, service, subscription or viewer heartbeat is provisioned. Existing relays and the existing shared A&E compatibility encoder can still consume Railway compute and bandwidth. For scale, a relayed 2 Mbit/s stream transfers about 0.9 GB per viewer-hour before overhead. A direct source transfers its media bytes from the provider instead. Actual variable charges depend on the selected route and measured usage.
