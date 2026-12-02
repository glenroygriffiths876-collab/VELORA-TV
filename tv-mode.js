(()=> {
  const params=new URLSearchParams(location.search);
  let tv=params.get('tv')==='1'||window.VELORA_TV_SHELL===true||window.__VELORA_TV__===true||
    /smart.?tv|hbbtv|tizen|webos|netcast|bravia|viera|roku|googletv|android[^)]*tv|aft[bstm]|jvc|television|tv.?browser/i.test(navigator.userAgent||'');
  if(tv){
    document.documentElement.classList.add('tvMode');
    document.body.classList.add('tvMode');
    window.__VELORA_TV__=true;
  }

  const selector=[
    'button:not([disabled])','a[href]','input:not([disabled])','select:not([disabled])',
    'textarea:not([disabled])','[tabindex="0"]','[data-view]','[data-detail]',
    '[data-live]','[data-channel]','[data-v6-movie]','[data-v6-playlist]',
    '[data-v8-open]','[data-v9-open]'
  ].join(',');

  const isVisible=el=>{
    if(!el||!document.documentElement.contains(el))return false;
    const s=getComputedStyle(el);
    if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0)return false;
    const r=el.getBoundingClientRect();
    // Buttons below the viewport must remain reachable by remote navigation.
    return r.width>2&&r.height>2;
  };

  const focusables=()=>[...new Set([...document.querySelectorAll(selector)])].filter(isVisible);
  const center=r=>({x:r.left+r.width/2,y:r.top+r.height/2});

  function markFocus(el){
    document.querySelectorAll('.tvFocus').forEach(x=>x.classList.remove('tvFocus'));
    if(el&&el.matches('.card,.v6MovieCard,.v6ChannelCard,[tabindex="0"]'))el.classList.add('tvFocus');
  }

  function focusElement(el){
    if(!el)return false;
    try{el.focus({preventScroll:true})}catch{el.focus()}
    markFocus(el);
    const list=el.closest('#channelList');
    if(list&&document.querySelector('#view-live.active')){const a=el.getBoundingClientRect(),b=list.getBoundingClientRect();if(a.bottom>b.bottom-8)list.scrollTop+=a.bottom-b.bottom+8;else if(a.top<b.top+8)list.scrollTop-=b.top-a.top+8;}
    else if(!document.querySelector('#view-live.active')||innerWidth<=700)try{el.scrollIntoView({block:'nearest',inline:'nearest'})}catch{}
    return true;
  }

  function focusFirst(){
    const current=document.activeElement;
    if(current&&current!==document.body&&isVisible(current))return;
    const preferred=document.querySelector('.mainnav button.active,[data-view="home"],.loginCard input,.loginCard button');
    if(preferred&&isVisible(preferred)){focusElement(preferred);return}
    focusElement(focusables()[0]);
  }

  function move(direction){
    const items=focusables();
    if(!items.length)return;
    let from=document.activeElement;
    if(!items.includes(from)){focusElement(items[0]);return}
    const a=center(from.getBoundingClientRect());
    let best=null,bestScore=Infinity;
    for(const el of items){
      if(el===from)continue;
      const b=center(el.getBoundingClientRect());
      const dx=b.x-a.x,dy=b.y-a.y;
      let primary,cross;
      if(direction==='left'){if(dx>=-4)continue;primary=-dx;cross=Math.abs(dy)}
      else if(direction==='right'){if(dx<=4)continue;primary=dx;cross=Math.abs(dy)}
      else if(direction==='up'){if(dy>=-4)continue;primary=-dy;cross=Math.abs(dx)}
      else {if(dy<=4)continue;primary=dy;cross=Math.abs(dx)}
      const anglePenalty=cross>primary*2.8?5000:0;
      const score=primary+(cross*1.8)+anglePenalty;
      if(score<bestScore){best=el;bestScore=score}
    }
    if(best)focusElement(best);
  }

  window.veloraTvBack=()=>{
    const v6=document.getElementById('v6PlayerShell');
    if(v6?.classList.contains('on')&&typeof window.v6ClosePlayer==='function'){window.v6ClosePlayer();return true}
    const player=document.getElementById('playerOverlay');
    if(player?.classList.contains('on')&&typeof window.closePlayer==='function'){window.closePlayer();return true}
    const details=document.getElementById('detailsModal');
    if(details?.classList.contains('on')&&typeof window.closeDetails==='function'){window.closeDetails();return true}
    const profile=document.getElementById('profileMenu');
    if(profile?.classList.contains('on')||profile?.classList.contains('open')){
      document.getElementById('profileBtn')?.click();return true
    }
    const activeView=document.querySelector('.view.active');
    if(activeView&&activeView.id!=='view-home'&&typeof window.showView==='function'){window.showView('home');setTimeout(focusFirst,80);return true}
    return false;
  };

  document.addEventListener('focusin',e=>{if(tv)markFocus(e.target)},true);
  document.addEventListener('pointerdown',e=>{if(!tv)return;const el=e.target.closest(selector);if(el)markFocus(el)},true);

  document.addEventListener('keydown',e=>{
    if(!tv)return;
    const k=e.key||({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',27:'Escape'}[e.keyCode]||'');
    const tag=(document.activeElement?.tagName||'').toLowerCase();
    const typing=tag==='input'||tag==='textarea'||tag==='select';

    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
      if(typing&&(k==='ArrowLeft'||k==='ArrowRight'))return;
      e.preventDefault();e.stopPropagation();
      move(k.replace('Arrow','').toLowerCase());
      return;
    }
    if(k==='Enter'){
      const el=document.activeElement;
      if(el&&isVisible(el)&&!['button','a','input','select','textarea'].includes((el.tagName||'').toLowerCase())){
        e.preventDefault();el.click();
      }
      return;
    }
    if(k==='Escape'||k==='GoBack'||k==='BrowserBack'){
      if(window.veloraTvBack()){e.preventDefault();e.stopPropagation()}
    }
  },true);

  const observer=new MutationObserver(()=>setTimeout(focusFirst,60));
  const observe=()=>observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','aria-hidden']});
  if(tv){observe();setTimeout(focusFirst,260)}
  document.addEventListener('velora-tv-activate',()=>{
    if(tv)return;
    tv=true;
    document.documentElement.classList.add('tvMode');
    document.body.classList.add('tvMode');
    observe();
    setTimeout(focusFirst,60);
  });
  addEventListener('load',()=>{if(tv)setTimeout(focusFirst,180)});
})();