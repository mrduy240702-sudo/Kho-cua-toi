'use strict';
(() => {
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const syncViewerViewport=()=>{
    const viewport=window.visualViewport;
    const height=Math.max(1,Math.round(viewport?.height||window.innerHeight));
    const top=Math.max(0,Math.round(viewport?.offsetTop||0));
    document.documentElement.style.setProperty('--app-viewport-height',height+'px');
    document.documentElement.style.setProperty('--app-viewport-top',top+'px');
  };
  syncViewerViewport();
  window.addEventListener('resize',syncViewerViewport,{passive:true});
  window.addEventListener('orientationchange',()=>setTimeout(syncViewerViewport,80),{passive:true});
  window.visualViewport?.addEventListener('resize',syncViewerViewport,{passive:true});
  window.visualViewport?.addEventListener('scroll',syncViewerViewport,{passive:true});
  const main = $('#main-view'), modalRoot = $('#modal-root'), toastEl = $('#toast'), pageActions = $('#page-actions'), pageTools = $('#page-tools');
  const appShell = $('#app'), bootSplash = $('#app-boot-splash');
  const bootStartedAt = performance.now();
  let bootSplashDismissed = false;
  function runElementAnimation(element,keyframes,options){
    if(!element?.animate)return Promise.resolve();
    let animation;
    try{animation=element.animate(keyframes,options);}
    catch{return Promise.resolve();}
    return animation.finished.catch(()=>{}).finally(()=>{try{animation.cancel();}catch{}});
  }
  function animateAppReveal(){
    const reduced=prefersReducedMotion();
    const top=appShell?.querySelector('.topbar');
    const content=appShell?.querySelector('.main-view');
    const nav=appShell?.querySelector('.bottom-nav');
    // Fade only: these fixed elements use translateX(-50%) for centering.
    // iOS WebKit can soften fixed headers while their opacity is animated.
    // Keep the root header crisp on iPhone/iPad; retain the reveal for other platforms.
    if(!isIOSWebKit())void runElementAnimation(top,[{opacity:0},{opacity:1}],
      {duration:reduced?230:560,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
    void runElementAnimation(content,[{opacity:0},{opacity:1}],
      {duration:reduced?260:700,delay:reduced?0:75,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
    void runElementAnimation(nav,[{opacity:0},{opacity:1}],
      {duration:reduced?230:540,delay:reduced?0:160,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
  }
  let appServiceWorkerRegistration=null;
  let lastServiceWorkerCheckAt=0;
  async function checkForPwaUpdate(){
    const registration=appServiceWorkerRegistration;
    if(!registration||!navigator.onLine||document.hidden)return;
    const now=Date.now();
    if(now-lastServiceWorkerCheckAt<120000)return;
    lastServiceWorkerCheckAt=now;
    try{await registration.update();}
    catch(error){console.info('Chưa thể kiểm tra cập nhật PWA lúc này:',error);}
  }
  let reloadStarted=false;
  let pendingUpdateReload=false;
  function isSafeForUpdateReload(){
    if(document.hidden)return false;
    if(typeof hasBlockingOverlay==='function'&&hasBlockingOverlay())return false;
    const active=document.activeElement;
    if(active?.matches?.('input,textarea,select,[contenteditable="true"]'))return false;
    for(const media of document.querySelectorAll('audio,video')){
      if(!media.paused&&!media.ended)return false;
    }
    return true;
  }
  function applyPendingUpdateWhenSafe(){
    if(!pendingUpdateReload||reloadStarted||!isSafeForUpdateReload())return;
    pendingUpdateReload=false;
    void smoothReload();
  }
  async function smoothReload(){
    if(reloadStarted)return;
    reloadStarted=true;
    const veil=document.createElement('div');
    veil.className='reload-veil';
    veil.innerHTML='<span class="reload-spinner"></span>';
    document.body.append(veil);
    await runElementAnimation(veil,[{opacity:0},{opacity:1}],{duration:260,easing:'ease-out',fill:'forwards'});
    veil.style.opacity='1';
    location.reload();
  }
  async function dismissBootSplash(){
    if(bootSplashDismissed||!bootSplash)return;
    bootSplashDismissed=true;
    const remaining=650-(performance.now()-bootStartedAt);
    if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
    if(!bootSplash.isConnected)return;
    if(!bootSplash.animate){bootSplash.remove();return;}
    await runElementAnimation(bootSplash,[
      {opacity:1},
      {opacity:0}
    ],{duration:prefersReducedMotion()?220:420,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'});
    bootSplash.remove();
  }
  function animateLockEntrance(overlay,fadeOverlay=true){
    if(!overlay)return;
    const reduced=prefersReducedMotion();
    const card=$('.app-lock-card',overlay);
    if(fadeOverlay)void runElementAnimation(overlay,[{opacity:0},{opacity:1}],
      {duration:reduced?160:260,easing:'ease-out',fill:'both'});
    void runElementAnimation(card,reduced?[
      {opacity:0},{opacity:1}
    ]:[
      {opacity:0,transform:'translate3d(0,18px,0)'},
      {opacity:1,transform:'translate3d(0,0,0)'}
    ],{duration:reduced?260:420,delay:reduced?0:40,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
  }
  const DB_NAME = 'kho-moi-pwa-v1';
  const MEDIA_PREVIEW_VERSION = 4;
  const NOLOGO_API_BASE = 'https://nologo-downloader.onrender.com';
  const NOLOGO_VAULT_ID = 'nologo-vault';
  const NOLOGO_GROUPS = {
    images: {id:'nologo-images',name:'Ảnh',type:'image',icon:'▧'},
    videos: {id:'nologo-videos',name:'Video',type:'video',icon:'▷'},
    archives: {id:'nologo-archives',name:'Album ZIP',type:'other',icon:'▣'},
    other: {id:'nologo-other',name:'Tệp khác',type:'other',icon:'▱'}
  };
  // iOS WebKit can retain a stale audio-session category in standalone/PWA mode.
  // Establish media playback mode as early as possible, before creating media elements.
  function initializeIOSAudioSession(){
    if(!isIOSWebKit())return;
    try{
      const session=navigator.audioSession;
      if(session&&session.type!=='playback')session.type='playback';
    }catch(error){console.info('Không thể khởi tạo phiên âm thanh iOS:',error);}
  }
  initializeIOSAudioSession();
  const APP_VERSION = '1.0.15';
  const APP_RELEASE_DATE = '02/12/2026';
  const APP_PLATFORM = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true ? 'PWA' : 'Web';
  // Mỗi lần điều hướng nhận một "vé"; lần render cũ hoàn thành muộn sẽ bị bỏ qua.
  let navigationTicket=0;
  const beginNavigation=()=>++navigationTicket;
  const isStaleNavigation=ticket=>ticket!==navigationTicket;
  let db, route = {page:'home'}, currentVault = null, currentGroup = null;
  let vaultSorting=false, groupSortingVaultId=null;
  let mediaUrls = new Map(), thumbnailUrls = new Map(), viewerState = null, documentPreviewState = null, documentClosingPromise = null, toastTimer, currentDisplayItems = [], longPressTriggered = false, suppressMediaClick = false, mediaThumbnailQueue = Promise.resolve(), activeThumbnailVideo = null, activeThumbnailCancel = null, mediaThumbnailObserver = null, pendingMediaThumbnails = new Set(), activeImageThumbnailIds = new Set();
  let bulkSelection={scope:'',ids:new Set()};
  let currentSearchResults=[],currentSearchTerm='',currentTrashMedia=[];
  let currentMusicCollection=null,musicItemsInView=[],musicCollectionSorting=false,musicItemSorting=false;
  const musicArtworkUrls=new Map();
  const musicPlayer={current:null,collectionId:null,queue:[],index:-1,shuffle:false,repeat:'off',volume:1,audioUrl:'',restoreTime:null};
  let musicDockDismissed=false;
  let musicDockSessionEnabled=false;
  const musicAudio=document.createElement('audio');musicAudio.preload='metadata';musicAudio.setAttribute('playsinline','');musicAudio.setAttribute('aria-hidden','true');musicAudio.style.cssText='position:fixed;width:1px;height:1px;left:-10px;bottom:-10px;opacity:0;pointer-events:none;';document.body.append(musicAudio);
  let musicPersistTimer=null,musicLastPersistAt=0;
  function selectionActive(scope){return bulkSelection.scope===scope;}
  function setSelectionScope(scope){bulkSelection=bulkSelection.scope===scope?{scope:'',ids:new Set()}:{scope,ids:new Set()};}
  function toggleSelectedId(scope,id){
    if(bulkSelection.scope!==scope)bulkSelection={scope,ids:new Set()};
    if(bulkSelection.ids.has(id))bulkSelection.ids.delete(id);else bulkSelection.ids.add(id);
  }
  function clearSelection(){bulkSelection={scope:'',ids:new Set()};}
  function refreshSelectionVisuals(scope,changedNode=null){
    const ids=bulkSelection.scope===scope?bulkSelection.ids:new Set();
    let selector='',field='',noun='',action='';
    if(scope==='vaults'){selector='[data-select-vault]';field='selectVault';noun='kho';action='trash-selected-vaults';}
    else if(scope.startsWith('groups:')){selector='[data-select-group]';field='selectGroup';noun='nhóm';action='trash-selected-groups';}
    else if(scope.startsWith('media:')){selector='[data-select-media]';field='selectMedia';noun='mục';action='trash-selected-media';}
    else if(scope==='search'){selector='[data-select-search]';field='selectSearch';noun='mục';action='trash-selected-search';}
    else if(scope==='trash'){selector='[data-select-trash]';field='selectTrash';noun='mục';action='restore-selected-trash';}
    else return;
    const count=ids.size;
    const selectedMediaCount=scope==='trash'?[...ids].filter(key=>key.startsWith('m:')).length:count;
    let nodes;
    if(changedNode)nodes=[changedNode];
    else if(scope.startsWith('media:')&&ids.size===0){
      // Clearing selection only touches cards that were selected.
      nodes=main.querySelectorAll('#media-content .media-tile.is-selected,#media-content .media-row-main.is-selected');
    }else nodes=main.querySelectorAll(selector);
    nodes.forEach(node=>{
      const selected=ids.has(node.dataset[field]);
      node.classList.toggle('is-selected',selected);
      const tile=node.closest('.media-tile-wrap');
      if(tile)tile.classList.toggle('is-selected',selected);
      const row=node.closest('.media-row');
      if(row)row.classList.toggle('is-selected',selected);
      const check=node.querySelector('.selection-check');
      if(check)check.textContent=selected?'✓':'';
      if(field==='selectTrash')node.textContent=selected?'✓':'';
    });
    const toolbar=pageTools?.querySelector('.bulk-toolbar');
    if(toolbar){
      const label=toolbar.querySelector('span');
      if(label)label.textContent=count+' '+noun+' đã chọn';
      const actionButton=toolbar.querySelector('[data-action="'+action+'"]');
      if(actionButton)actionButton.disabled=count===0;
      if(scope==='trash'){
        const permanent=toolbar.querySelector('[data-action="permanent-selected-trash"]');
        if(permanent)permanent.disabled=count===0;
        const restore=toolbar.querySelector('[data-action="restore-selected-trash"]');
        if(restore)restore.disabled=count===0;
      }
      toolbar.querySelectorAll('[data-action="bulk-save-selected-media"],[data-action="bulk-share-selected-media"],[data-action="copy-selected-media"],[data-action="move-selected-media"]').forEach(button=>{
        button.disabled=selectedMediaCount===0;
      });
    }
  }
  function setScreenLayout(page){
    const root=['home','search','settings','nologo','music'].includes(page);
    document.body.classList.toggle('root-screen',root);
    document.body.classList.toggle('nested-screen',!root);
    if(page!=='group')document.body.classList.remove('media-selection-active');
  }
  let settings = {theme:'dark', wallpaper:'', homeHeroImage:'', accent:'#b8a6ff', fontFamily:'system', videoMuted:false, videoVolume:1};
  // ===== Hệ thống chuyển cảnh =====
  // iOS 18+ / Chrome: View Transitions (chạy trên ảnh chụp, mượt và có morph phần tử dùng chung).
  // Trình duyệt cũ hơn: hoạt ảnh WAAPI chỉ dùng transform + opacity.
  let lastRenderedScreenKey='home';
  let lastGroupLayoutKey='';
  let screenTransitionToken=0;
  let activeScreenTransition=null;
  let pendingScreenUpdate=Promise.resolve();
  const screenScrollMemory=new Map();
  const MOTION_EASE='cubic-bezier(.22,.8,.24,1)';

  function prefersReducedMotion(){
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }
  function screenPosition(key){
    if(key==='home')return {tab:0,depth:0};
    if(key.startsWith('vault:'))return {tab:0,depth:1};
    if(key.startsWith('group:'))return {tab:0,depth:2};
    if(key==='search')return {tab:1,depth:0};
    if(key==='nologo')return {tab:2,depth:0};
    if(key==='music')return {tab:3,depth:0};
    if(key.startsWith('music-collection:'))return {tab:3,depth:1};
    if(key==='music-player')return {tab:3,depth:2};
    if(key==='settings')return {tab:4,depth:0};
    if(key==='trash')return {tab:4,depth:1};
    return {tab:0,depth:0};
  }
  // push/pop: đi sâu hoặc quay lại trong cùng tab; tab-next/tab-prev: đổi tab.
  function screenMotionKind(fromKey,toKey){
    const from=screenPosition(fromKey),to=screenPosition(toKey);
    if(from.tab!==to.tab)return to.tab>from.tab?'tab-next':'tab-prev';
    return to.depth>=from.depth?'push':'pop';
  }
  const byData=(selector,key,value)=>$$(selector,main).find(node=>node.dataset[key]===value)||null;
  // Cặp phần tử "dùng chung" giữa hai trang: [tìm ở trang cũ, tìm ở trang mới].
  function sharedElementPair(fromKey,toKey){
    const idOf=key=>key.slice(key.indexOf(':')+1);
    const vaultCard=id=>()=>byData('#vault-grid .vault-card','id',id);
    const vaultHero=()=>$('.vault-hero',main);
    const groupIcon=id=>()=>byData('.group-card','sortId',id)?.querySelector('.group-icon')||null;
    const groupHeading=()=>$('.group-heading-icon',main);
    const musicCard=id=>()=>byData('.music-collection-card','sortId',id)?.querySelector('.card-icon')||null;
    const musicSummary=()=>$('.music-collection-summary>span',main);
    if(fromKey==='home'&&toKey.startsWith('vault:'))return [vaultCard(idOf(toKey)),vaultHero];
    if(toKey==='home'&&fromKey.startsWith('vault:'))return [vaultHero,vaultCard(idOf(fromKey))];
    if(fromKey.startsWith('vault:')&&toKey.startsWith('group:'))return [groupIcon(idOf(toKey)),groupHeading];
    if(fromKey.startsWith('group:')&&toKey.startsWith('vault:'))return [groupHeading,groupIcon(idOf(fromKey))];
    if(fromKey==='music'&&toKey.startsWith('music-collection:'))return [musicCard(idOf(toKey)),musicSummary];
    if(toKey==='music'&&fromKey.startsWith('music-collection:'))return [musicSummary,musicCard(idOf(fromKey))];
    return null;
  }
  function isInViewport(element){
    if(!element)return false;
    const rect=element.getBoundingClientRect();
    return rect.width>1&&rect.height>1&&rect.bottom>0&&rect.top<window.innerHeight&&rect.right>0&&rect.left<window.innerWidth;
  }

  // --- Làm mới tại chỗ (xóa, sắp xếp, đổi lưới/danh sách...): kỹ thuật FLIP ---
  const flipKey=node=>node.dataset.flip||node.dataset.sortId||node.dataset.searchId||'';
  const flipNodes=root=>root?[...root.querySelectorAll('[data-flip],[data-sort-id],[data-search-id]')]:[];
  function captureLayout(root){
    const rects=new Map(),limit=window.innerHeight*1.5;
    for(const node of flipNodes(root)){
      const rect=node.getBoundingClientRect();
      if(rect.bottom>-limit/3&&rect.top<limit)rects.set(flipKey(node),rect);
    }
    return rects;
  }
  function playLayout(root,before,{enter=true}={}){
    if(prefersReducedMotion()||isIOSWebKit()||!root)return;
    let entering=0,animated=0;
    for(const node of flipNodes(root)){
      if(!node.animate||animated>60)break;
      const rect=node.getBoundingClientRect();
      if(rect.bottom<0||rect.top>window.innerHeight)continue;
      const old=before.get(flipKey(node));
      if(old){
        const dx=old.left-rect.left,dy=old.top-rect.top;
        if(Math.abs(dx)<1&&Math.abs(dy)<1)continue;
        // Đổi lưới <-> danh sách: kích thước khác hẳn nên chỉ trượt + mờ dần, không kéo giãn.
        const reshaped=Math.abs(old.width-rect.width)>24;
        node.animate([{transform:'translate3d('+dx+'px,'+dy+'px,0)',opacity:reshaped?.35:1},{transform:'translate3d(0,0,0)',opacity:1}],
          {duration:320,easing:MOTION_EASE});
        animated++;
      }else if(enter){
        node.animate([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'scale(1)'}],
          {duration:260,delay:Math.min(entering*22,180),easing:MOTION_EASE,fill:'backwards'});
        entering++;animated++;
      }
    }
  }
  // Khi kéo-thả sắp xếp: các mục còn lại trượt nhường chỗ.
  function moveSortItem(container,dragged,reference){
    if(reference===dragged||reference===dragged.nextSibling)return;
    const before=captureLayout(container);
    container.insertBefore(dragged,reference);
    playLayout(container,before,{enter:false});
  }
  const isSliding=node=>!!node.getAnimations?.().some(animation=>animation.playState==='running');

  function releaseUnusedGridUrls(){
    const active=new Set([...main.querySelectorAll('img[src]')].map(image=>image.getAttribute('src')||image.src));
    for(const [id,url] of mediaUrls){if(!active.has(url)){URL.revokeObjectURL(url);mediaUrls.delete(id);}}
    for(const [id,url] of thumbnailUrls){if(!active.has(url)){URL.revokeObjectURL(url);thumbnailUrls.delete(id);}}
  }
  // Giải mã trước ảnh trong khung nhìn (tối đa 140ms) để trang mới không "nhấp nháy" ô trống.
  function settleVisibleImages(){
    const images=$$('img[src]',main).filter(isInViewport).slice(0,18);
    if(!images.length)return Promise.resolve();
    return Promise.race([
      Promise.all(images.map(image=>image.decode?.().catch(()=>{}))),
      new Promise(resolve=>setTimeout(resolve,140))
    ]);
  }
  const hasBlockingOverlay=()=>!!document.querySelector('.viewer,.document-viewer,.modal-backdrop:not(.is-closing),#app-lock-overlay,#app-boot-splash');

  function animateScreenFallback(kind){
    const reduced=prefersReducedMotion();
    if(isIOSWebKit()){
      if(reduced)return;
      for(const element of [...main.children])element.animate?.([{opacity:.97},{opacity:1}],{duration:130,easing:'ease-out'});
      if(pageActions?.classList.contains('has-actions'))pageActions.animate?.([{opacity:.97},{opacity:1}],{duration:130,easing:'ease-out'});
      return;
    }
    const offset={push:[28,0],pop:[-28,0],'tab-next':[14,0],'tab-prev':[-14,0]}[kind]||[0,10];
    // Tiêu đề và thanh công cụ là sticky: chỉ làm mờ dần, không dịch chuyển.
    for(const element of [...main.children]){
      const anchored=reduced||element.matches('.page-head,.page-tools');
      element.animate?.(anchored
        ?[{opacity:0},{opacity:1}]
        :[{opacity:0,transform:'translate3d('+offset[0]+'px,'+offset[1]+'px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],
        {duration:reduced?150:300,easing:MOTION_EASE,fill:'backwards'});
    }
    if(pageActions?.classList.contains('has-actions'))pageActions.animate?.([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out',fill:'backwards'});
  }

  async function renderMainContent(markup,screenKey,afterUpdate){
    const ticket=navigationTicket;
    await pendingScreenUpdate;
    if(isStaleNavigation(ticket))return {screenChanged:false};
    const fromScreen=lastRenderedScreenKey;
    const screenChanged=fromScreen!==screenKey;
    const update=()=>{
      main.innerHTML=markup;
      if(afterUpdate)afterUpdate();
      if(typeof renderMusicDock==='function')renderMusicDock();
    };
    if(!screenChanged){
      const before=isIOSWebKit()?null:captureLayout(main);
      update();
      releaseUnusedGridUrls();
      if(before?.size)playLayout(main,before);
      return {screenChanged:false};
    }

    const token=++screenTransitionToken;
    const kind=screenMotionKind(fromScreen,screenKey);
    const goingBack=kind==='pop'||kind==='tab-prev';
    screenScrollMemory.set(fromScreen,window.scrollY);
    const apply=()=>{
      update();
      window.scrollTo(0,goingBack?(screenScrollMemory.get(screenKey)||0):0);
      releaseUnusedGridUrls();
    };
    lastRenderedScreenKey=screenKey;

    if(isIOSWebKit()||typeof document.startViewTransition!=='function'||document.hidden||hasBlockingOverlay()){
      apply();
      animateScreenFallback(kind);
      return {screenChanged:true};
    }

    const root=document.documentElement;
    const pair=prefersReducedMotion()?null:sharedElementPair(fromScreen,screenKey);
    let source=pair?pair[0]():null;
    if(!isInViewport(source))source=null;
    activeScreenTransition?.skipTransition?.();
    $$('[data-vt-shared]').forEach(node=>{node.style.viewTransitionName='';delete node.dataset.vtShared;});
    const share=node=>{node.style.viewTransitionName='kct-shared';node.dataset.vtShared='';};
    if(source)share(source);
    root.dataset.nav=kind;
    root.classList.add('kct-vt');
    const oldTop=main.getBoundingClientRect().top;
    const transition=document.startViewTransition(async()=>{
      if(source){source.style.viewTransitionName='';delete source.dataset.vtShared;}
      apply();
      // Ảnh chụp trang cũ phải giữ đúng vị trí đang cuộn lúc rời trang.
      root.style.setProperty('--kct-old-y',(oldTop-main.getBoundingClientRect().top)+'px');
      if(source){
        const target=pair[1]();
        if(isInViewport(target))share(target);
      }
      await settleVisibleImages();
    });
    activeScreenTransition=transition;
    pendingScreenUpdate=transition.updateCallbackDone.catch(error=>console.error('Không thể cập nhật trang:',error));
    transition.ready.catch(()=>{});
    transition.finished.catch(()=>{}).finally(()=>{
      if(token!==screenTransitionToken)return;
      activeScreenTransition=null;
      root.classList.remove('kct-vt');
      delete root.dataset.nav;
      root.style.removeProperty('--kct-old-y');
      $$('[data-vt-shared]').forEach(node=>{node.style.viewTransitionName='';delete node.dataset.vtShared;});
    });
    await pendingScreenUpdate;
    return {screenChanged:true};
  }
  const defaultGroups = [
    {id:'photos',name:'Ảnh',type:'image',icon:'▧'},
    {id:'videos',name:'Video',type:'video',icon:'▷'},
    {id:'documents',name:'Tài liệu',type:'document',icon:'▤'},
    {id:'other',name:'Khác',type:'other',icon:'▱'}
  ];
  const demoVaults = [
    {id:'personal',name:'Cá nhân',icon:'✿',cover:'linear-gradient(145deg,#637487,#202d40)',description:'Ảnh và kỷ niệm cá nhân',demoCount:124},
    {id:'naraka',name:'Naraka',icon:'◈',cover:'linear-gradient(145deg,#6a4052,#201e32)',description:'Ảnh, video và tư liệu Naraka',demoCount:86},
    {id:'valorant',name:'Valorant',icon:'✦',cover:'linear-gradient(145deg,#6d4148,#1d2538)',description:'Kho hình ảnh Valorant',demoCount:52},
    {id:'wuwa',name:'Wuthering Waves',icon:'❖',cover:'linear-gradient(145deg,#405c75,#202b3e)',description:'Tư liệu Wuthering Waves',demoCount:210}
  ];
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => { if(!Number.isFinite(n)) return '0 B'; const u=['B','KB','MB','GB']; let i=0; while(n>=1024&&i<u.length-1){n/=1024;i++} return (i? n.toFixed(1):Math.round(n))+' '+u[i]; };
  const dateText = n => new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(n));
  function notify(msg){ toastEl.textContent=msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>toastEl.classList.remove('show'),2400); }
  async function requestStoragePersistence(){
    // Ask the browser to protect the origin's stored data from automatic eviction
    // when the platform supports persistent storage. This is best-effort only:
    // iOS Safari may not expose this API or may decline the request.
    try{
      const storage=navigator.storage;
      if(!storage||typeof storage.persist!=='function')return {supported:false,persisted:false};
      const persisted=await storage.persist();
      if(!persisted)console.info('Trình duyệt chưa cấp persistent storage; hãy duy trì bản sao lưu định kỳ.');
      return {supported:true,persisted:!!persisted};
    }catch(error){
      console.info('Không thể yêu cầu persistent storage:',error);
      return {supported:true,persisted:false};
    }
  }
  function openDB(){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB_NAME,4);
      request.onupgradeneeded=event=>{
        const database=request.result,tx=request.transaction;
        if(!database.objectStoreNames.contains('vaults'))database.createObjectStore('vaults',{keyPath:'id'});
        if(!database.objectStoreNames.contains('groups'))database.createObjectStore('groups',{keyPath:'id'});
        if(!database.objectStoreNames.contains('media'))database.createObjectStore('media',{keyPath:'id'});
        if(!database.objectStoreNames.contains('settings'))database.createObjectStore('settings',{keyPath:'key'});
        if(!database.objectStoreNames.contains('mediaBlobs'))database.createObjectStore('mediaBlobs',{keyPath:'id'});
        if(!database.objectStoreNames.contains('mediaThumbnails'))database.createObjectStore('mediaThumbnails',{keyPath:'id'});
        if(!database.objectStoreNames.contains('mediaOrder'))database.createObjectStore('mediaOrder',{keyPath:'id'});
        if(!database.objectStoreNames.contains('musicCollections'))database.createObjectStore('musicCollections',{keyPath:'id'});
        if(!database.objectStoreNames.contains('musicItems'))database.createObjectStore('musicItems',{keyPath:'id'});
        if(!database.objectStoreNames.contains('musicAudio'))database.createObjectStore('musicAudio',{keyPath:'id'});
        if(!database.objectStoreNames.contains('musicArtwork'))database.createObjectStore('musicArtwork',{keyPath:'id'});
        if(event.oldVersion<3){
          const mediaStore=tx.objectStore('media');
          const blobStore=tx.objectStore('mediaBlobs');
          const thumbStore=tx.objectStore('mediaThumbnails');
          const orderStore=tx.objectStore('mediaOrder');
          const cursorRequest=mediaStore.openCursor();
          cursorRequest.onsuccess=()=>{
            const cursor=cursorRequest.result;
            if(!cursor)return;
            const record=cursor.value;
            if(record.blob instanceof Blob)blobStore.put({id:record.id,blob:record.blob});
            if(record.thumbnailBlob instanceof Blob)thumbStore.put({id:record.id,blob:record.thumbnailBlob});
            if(record.manualOrder!==undefined||record.order!==undefined)orderStore.put({id:record.id,manualOrder:record.manualOrder??record.order});
            if(record.type==='video'&&!(record.thumbnailBlob instanceof Blob))delete record.thumbnailFailed;
            delete record.blob;
            delete record.thumbnailBlob;
            delete record.manualOrder;
            cursor.update(record);
            cursor.continue();
          };
        }
      };
      request.onsuccess=()=>{
        const database=request.result;
        database.onversionchange=()=>database.close();
        resolve(database);
      };
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error('Đang có tab cũ giữ cơ sở dữ liệu. Hãy đóng các tab Kho của tôi rồi mở lại.'));
    });
  }
  function reqPromise(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
  async function getAll(store){return reqPromise(db.transaction(store,'readonly').objectStore(store).getAll());}
  async function get(store,id){return reqPromise(db.transaction(store,'readonly').objectStore(store).get(id));}
  async function put(store,value){return reqPromise(db.transaction(store,'readwrite').objectStore(store).put(value));}
  async function del(store,id){return reqPromise(db.transaction(store,'readwrite').objectStore(store).delete(id));}
  async function hydrateMedia(record){
    const [file,thumb,order]=await Promise.all([
      get('mediaBlobs',record.id),get('mediaThumbnails',record.id),get('mediaOrder',record.id)
    ]);
    return {...record,blob:file?.blob||record.blob||null,thumbnailBlob:thumb?.blob||record.thumbnailBlob||null,manualOrder:order?.manualOrder??record.manualOrder??record.order??record.createdAt};
  }
  async function hydrateMediaList(records){
    if(!records.length)return [];
    // Queue all reads in one readonly transaction instead of opening three transactions
    // per file. This matters when a group contains many large original Blobs.
    const tx=db.transaction(['mediaBlobs','mediaThumbnails','mediaOrder'],'readonly');
    const blobStore=tx.objectStore('mediaBlobs');
    const thumbStore=tx.objectStore('mediaThumbnails');
    const orderStore=tx.objectStore('mediaOrder');
    const reads=records.map(record=>Promise.all([
      reqPromise(blobStore.get(record.id)),
      reqPromise(thumbStore.get(record.id)),
      reqPromise(orderStore.get(record.id))
    ]).then(([file,thumb,order])=>({
      ...record,
      blob:file?.blob||record.blob||null,
      thumbnailBlob:thumb?.blob||record.thumbnailBlob||null,
      manualOrder:order?.manualOrder??record.manualOrder??record.order??record.createdAt
    })));
    return Promise.all(reads);
  }
  async function saveMediaMetadata(item){
    const record={...item};
    delete record.blob;delete record.thumbnailBlob;delete record.manualOrder;
    return put('media',record);
  }
  // Chỉ cập nhật vài trường trên bản ghi MỚI NHẤT trong cùng một giao dịch.
  // Không tạo lại bản ghi đã bị xóa vĩnh viễn.
  function patchRecord(storeName,id,fields){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),request=store.get(id);
      let found=false;
      request.onsuccess=()=>{
        const record=request.result;
        if(!record)return;
        found=true;
        for(const [key,value] of Object.entries(fields)){if(value===undefined)delete record[key];else record[key]=value;}
        store.put(record);
      };
      tx.oncomplete=()=>resolve(found);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function saveThumbnailState(item){
    return patchRecord('media',item.id,{
      thumbnailAttemptVersion:item.thumbnailAttemptVersion,thumbnailVersion:item.thumbnailVersion,
      thumbnailFailed:item.thumbnailFailed,thumbnailFailedAt:item.thumbnailFailedAt,videoDuration:item.videoDuration
    });
  }
  async function saveMediaFile(id,blob){return put('mediaBlobs',{id,blob});}
  async function saveMediaThumbnail(id,blob){return put('mediaThumbnails',{id,blob});}
  async function saveMediaOrder(id,manualOrder){return put('mediaOrder',{id,manualOrder});}
  async function getMedia(id){const record=await get('media',id);return record?hydrateMedia(record):null;}
  async function getAllMedia(){return hydrateMediaList(await getAll('media'));}
  async function putMedia(item){
    const {blob,thumbnailBlob,manualOrder,order,...metadata}=item;
    await put('media',metadata);
    if(blob instanceof Blob)await saveMediaFile(item.id,blob);
    if(thumbnailBlob instanceof Blob)await saveMediaThumbnail(item.id,thumbnailBlob);
    if(manualOrder!==undefined||order!==undefined)await saveMediaOrder(item.id,manualOrder??order);
    return item;
  }
  async function putMediaBatch(items){
    if(!items.length)return;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['media','mediaBlobs','mediaOrder'],'readwrite');
      const metadataStore=tx.objectStore('media');
      const blobStore=tx.objectStore('mediaBlobs');
      const orderStore=tx.objectStore('mediaOrder');
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||new Error('Không thể lưu dữ liệu vào kho.'));
      tx.onabort=()=>reject(tx.error||new Error('Giao dịch lưu tệp đã bị hủy.'));
      for(const item of items){
        const {blob,thumbnailBlob,manualOrder,order,...metadata}=item;
        metadataStore.put(metadata);
        if(blob instanceof Blob)blobStore.put({id:item.id,blob});
        if(manualOrder!==undefined||order!==undefined)orderStore.put({id:item.id,manualOrder:manualOrder??order});
      }
    });
  }
  async function updateMediaMetadata(item){
    const {blob,thumbnailBlob,manualOrder,order,...metadata}=item;
    return put('media',metadata);
  }
  async function softDeleteMedia(item){
    const metadata={...item,deletedAt:Date.now()};
    delete metadata.blob;delete metadata.thumbnailBlob;delete metadata.manualOrder;
    await put('media',metadata);
  }
  async function permanentlyDeleteMedia(id){
    await Promise.all([del('media',id),del('mediaBlobs',id),del('mediaThumbnails',id),del('mediaOrder',id)]);
    releaseMediaUrls(id);
  }
  function isProtectedNoLogoGroup(group){
    return !!group&&group.vaultId===NOLOGO_VAULT_ID;
  }
  async function permanentlyDeleteGroup(id){
    const group=await get('groups',id);
    if(isProtectedNoLogoGroup(group))return false;
    const records=(await getAll('media')).filter(item=>item.groupId===id);
    for(const item of records)await permanentlyDeleteMedia(item.id);
    await del('groups',id);
    return true;
  }
  async function permanentlyDeleteVault(id){
    if(id===NOLOGO_VAULT_ID)return false;
    const [groups,records]=await Promise.all([getAll('groups'),getAll('media')]);
    const groupIds=new Set(groups.filter(group=>group.vaultId===id).map(group=>group.id));
    const mediaIds=records.filter(item=>item.vaultId===id||groupIds.has(item.groupId)).map(item=>item.id);
    for(const mediaId of mediaIds)await permanentlyDeleteMedia(mediaId);
    for(const groupId of groupIds)await del('groups',groupId);
    await del('vaults',id);
    return true;
  }
  async function init(){
    db=await openDB();
    void requestStoragePersistence();
    let vaults=await getAll('vaults');
    if(!vaults.length){for(const v of demoVaults) await put('vaults',{...v,createdAt:Date.now(),order:demoVaults.indexOf(v),demo:true});}
    const groups=await getAll('groups');
    if(!groups.length){for(const v of demoVaults) for(const g of defaultGroups) await put('groups',{...g,id:v.id+'-'+g.id,vaultId:v.id,order:defaultGroups.indexOf(g)});}
    await ensureNoLogoVault();
    const saved=await get('settings','main'); if(saved) settings={...settings,...saved.value};
    setupMusicMediaSession();
    try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}
    await restoreMusicPlaybackState();
    const savedSecurity=await get('settings','security');
    securityConfig=savedSecurity?.value||null;
    if(securityConfig?.biometric){
      // Retire the old app-managed WebAuthn credential. Face ID now uses the
      // native iOS Password AutoFill flow; the existing PIN hash remains intact.
      const nextSecurity={...securityConfig};delete nextSecurity.biometric;
      securityConfig=nextSecurity;await saveSecurityConfig(securityConfig);
    }
    const needsStartupUnlock=!!securityConfig?.pin?.hash;
    if(needsStartupUnlock){
      // Fresh initialization still requires PIN/Face ID immediately.
      await saveBackgroundedAt(0);
    }
    applySettings();
    await renderHome();
    // Dựng màn khóa khi splash còn che, để nội dung kho không lộ ra trước khi nhập PIN.
    if(needsStartupUnlock)lockApp('startup');
    await dismissBootSplash();
    if(!needsStartupUnlock)animateAppReveal();
    if('serviceWorker' in navigator && location.protocol.startsWith('http')){
      const hadController=!!navigator.serviceWorker.controller;
      if(hadController){
        navigator.serviceWorker.addEventListener('controllerchange',()=>{
          pendingUpdateReload=true;
          applyPendingUpdateWhenSafe();
        });
      }
      navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
        .then(reg=>{
          appServiceWorkerRegistration=reg;
          void checkForPwaUpdate();
        })
        .catch(err=>console.warn('Không thể kiểm tra cập nhật PWA:',err));
    }
  }
  function rgbToHsl(r,g,b){
    r/=255;g/=255;b/=255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
    let h=0,s=0,l=(max+min)/2;
    if(delta){
      s=delta/(1-Math.abs(2*l-1));
      if(max===r)h=60*(((g-b)/delta)%6);
      else if(max===g)h=60*((b-r)/delta+2);
      else h=60*((r-g)/delta+4);
    }
    return {h:(h+360)%360,s,l};
  }
  async function extractWallpaperPalette(dataUrl){
    const fallback={tone:'dark',accent:settings.accent||'#b8a6ff'};
    return new Promise(resolve=>{
      const image=new Image();
      image.onload=()=>{
        try{
          const canvas=document.createElement('canvas');
          canvas.width=32;canvas.height=32;
          const context=canvas.getContext('2d',{willReadFrequently:true});
          if(!context)throw new Error('Canvas unavailable');
          context.drawImage(image,0,0,32,32);
          const pixels=context.getImageData(0,0,32,32).data;
          let r=0,g=0,b=0,count=0;
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i+3]<100)continue;
            r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];count++;
          }
          if(!count)throw new Error('No visible pixels');
          r/=count;g/=count;b/=count;
          const luminance=(.2126*r+.7152*g+.0722*b)/255;
          const tone=luminance>=.52?'light':'dark';
          const hsl=rgbToHsl(r,g,b);
          const saturation=Math.max(.42,Math.min(.78,hsl.s||.5));
          const lightness=tone==='light'
            ?Math.max(.34,Math.min(.48,hsl.l*.72))
            :Math.max(.58,Math.min(.76,hsl.l*1.24));
          resolve({tone,accent:'hsl('+Math.round(hsl.h)+' '+Math.round(saturation*100)+'% '+Math.round(lightness*100)+'%)'});
        }catch(error){console.warn('Không đọc được màu hình nền:',error);resolve(fallback);}
      };
      image.onerror=()=>resolve(fallback);
      image.src=dataUrl;
    });
  }
  function themeLabel(theme=settings.theme){
    return ({dark:'Tối',light:'Sáng',glass:'Trong suốt',wallpaper:'Theo hình nền'})[theme]||'Tối';
  }
  const APP_FONTS={
    system:{label:'Mặc định',stack:'-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",sans-serif'},
    rounded:{label:'Bo tròn',stack:'ui-rounded,"Arial Rounded MT Bold","Trebuchet MS","Segoe UI",sans-serif'},
    modern:{label:'Hiện đại',stack:'Arial,"Helvetica Neue","Segoe UI",sans-serif'},
    serif:{label:'Thanh lịch',stack:'Georgia,"Times New Roman",serif'}
  };
  function fontLabel(){
    return APP_FONTS[settings.fontFamily]?.label||APP_FONTS.system.label;
  }
  function showFontSheet(){
    const choices=Object.entries(APP_FONTS).map(([id,font])=>
      '<button type="button" class="font-choice '+((settings.fontFamily||'system')===id?'selected':'')+'" data-font-choice="'+id+'">'
      +'<span class="font-choice-preview font-preview-'+id+'">Kho của tôi · Ảnh kỷ niệm</span>'
      +'<span class="font-choice-copy"><strong>'+font.label+'</strong><small>'+(
        id==='system'?'Phông mặc định của thiết bị':
        id==='rounded'?'Nét mềm, bo tròn':
        id==='modern'?'Nét gọn, hiện đại':'Có chân, phong cách thanh lịch'
      )+'</small></span>'
      +'<span class="font-choice-check">'+((settings.fontFamily||'system')===id?'✓':'')+'</span></button>'
    ).join('');
    showSheet('Kiểu chữ', '<div class="font-choice-list">'+choices+'</div><p class="theme-sheet-note">Phông chữ sử dụng font có sẵn trên thiết bị, không tải font từ Internet. Một số kiểu có thể hiển thị hơi khác giữa iPhone và Windows.</p>');
  }
  function applySettings(){
    const root=document.documentElement;
    const allowedThemes=['dark','light','glass','wallpaper'];
    const theme=allowedThemes.includes(settings.theme)?settings.theme:'dark';
    const tone=settings.wallpaperTone==='light'?'light':'dark';
    root.dataset.theme=theme;
    root.dataset.wallpaperTone=tone;
    const chosenFont=APP_FONTS[settings.fontFamily]||APP_FONTS.system;
    root.style.setProperty('--app-font',chosenFont.stack);
    root.style.setProperty('--accent',theme==='wallpaper'?(settings.wallpaperAccent||settings.accent||'#b8a6ff'):(settings.accent||'#b8a6ff'));
    const overlays={
      dark:'linear-gradient(rgba(13,13,22,.18),rgba(13,13,22,.46))',
      light:'linear-gradient(rgba(255,255,255,.18),rgba(245,246,250,.34))',
      glass:'linear-gradient(rgba(9,11,19,.24),rgba(9,11,19,.42))',
      wallpaper:tone==='light'
        ?'linear-gradient(rgba(255,255,255,.10),rgba(245,247,252,.24))'
        :'linear-gradient(rgba(9,10,18,.24),rgba(9,10,18,.48))'
    };
    document.body.style.setProperty('--wallpaper',settings.wallpaper?overlays[theme]+',url("'+settings.wallpaper+'")':'none');
  }
  async function saveSettings(){await put('settings',{key:'main',value:settings});applySettings();}
  async function selectTheme(theme){
    if(!['dark','light','glass','wallpaper'].includes(theme))return;
    if(theme==='wallpaper'&&!settings.wallpaper){
      notify('Bạn hãy chọn hình nền trước để dùng giao diện theo hình nền.');
      chooseWallpaper('wallpaper');
      return;
    }
    if(theme==='wallpaper'&&settings.wallpaper&&(!settings.wallpaperTone||!settings.wallpaperAccent)){
      const palette=await extractWallpaperPalette(settings.wallpaper);
      settings.wallpaperTone=palette.tone;
      settings.wallpaperAccent=palette.accent;
    }
    settings.theme=theme;
    await saveSettings();
    closeSheet();
    notify('Đã chuyển sang giao diện '+themeLabel(theme)+'.');
    if(route.page==='settings')await settingsPage();
  }
  function chooseWallpaper(themeAfter=null){
    closeSheet();
    const picker=$('#image-picker');
    picker.onchange=async event=>{
      const file=event.target.files?.[0];
      if(file){
        try{
          const dataUrl=await fileToDataURL(file);
          const palette=await extractWallpaperPalette(dataUrl);
          settings.wallpaper=dataUrl;
          settings.wallpaperTone=palette.tone;
          settings.wallpaperAccent=palette.accent;
          if(themeAfter)settings.theme=themeAfter;
          await saveSettings();
          notify(themeAfter?'Đã bật giao diện theo hình nền.':'Đã thay hình nền.');
          if(route.page==='settings')await settingsPage();
        }catch(error){
          console.error('Không thể áp dụng hình nền:',error);
          notify('Không thể đọc ảnh này. Bạn hãy thử một ảnh khác.');
        }
      }
      event.target.value='';
    };
    picker.value='';
    picker.click();
  }
  function showThemeSheet(){
    const choices=[
      {id:'dark',name:'Tối',desc:'Tông tối quen thuộc, dịu mắt',preview:'theme-preview-dark'},
      {id:'light',name:'Sáng',desc:'Nền sáng, chữ tối, rõ ràng',preview:'theme-preview-light'},
      {id:'glass',name:'Trong suốt',desc:'Các bảng mờ kính, nhìn thấy hình nền',preview:'theme-preview-glass'},
      {id:'wallpaper',name:'Theo hình nền',desc:'Tự chọn tông và màu nhấn từ ảnh nền',preview:'theme-preview-wallpaper'}
    ];
    const markup='<div class="theme-choice-grid">'+choices.map(choice=>
      '<button type="button" class="theme-choice '+(settings.theme===choice.id?'selected':'')+'" data-theme-choice="'+choice.id+'">'
      +'<span class="theme-preview '+choice.preview+'"><i></i><b></b><em></em></span>'
      +'<span class="theme-choice-copy"><strong>'+choice.name+'</strong><small>'+choice.desc+'</small></span>'
      +'<span class="theme-choice-check">'+(settings.theme===choice.id?'✓':'')+'</span></button>'
    ).join('')+'</div><p class="theme-sheet-note">“Theo hình nền” cần có ảnh nền ứng dụng. Ứng dụng chỉ đọc màu trung bình của ảnh để phối giao diện; ảnh gốc không bị chỉnh sửa.</p>';
    showSheet('Chọn giao diện',markup);
  }
  let securityConfig=null,appLockOverlay=null,failedPinAttempts=0,pinBlockedUntil=0;
  const PIN_HASH_ITERATIONS=310000;
  const AUTO_LOCK_AFTER_MS=5*60*1000;
  const PASSWORD_AUTOFILL_USERNAME='kho-cua-tui';
  let backgroundLockTimer=null,backgroundedAt=0;
  function clearBackgroundLockTimer(){
    if(backgroundLockTimer){clearTimeout(backgroundLockTimer);backgroundLockTimer=null;}
  }
  async function saveBackgroundedAt(value){
    backgroundedAt=value||0;
    if(!securityConfig?.pin?.hash)return;
    securityConfig={...securityConfig,backgroundedAt:backgroundedAt||null};
    try{await saveSecurityConfig(securityConfig);}
    catch(error){console.warn('Không lưu được thời điểm app ra nền:',error);}
  }
  function scheduleBackgroundLock(){
    if(!securityConfig?.pin?.hash||appLockOverlay)return;
    if(!backgroundedAt)void saveBackgroundedAt(Date.now());
    clearBackgroundLockTimer();
    const elapsed=Math.max(0,Date.now()-(backgroundedAt||Date.now()));
    backgroundLockTimer=setTimeout(()=>{
      if(document.hidden&&securityConfig?.pin?.hash)lockApp('background-timeout');
    },Math.max(0,AUTO_LOCK_AFTER_MS-elapsed));
  }
  async function checkBackgroundLockOnReturn(){
    clearBackgroundLockTimer();
    if(!securityConfig?.pin?.hash)return;
    const started=backgroundedAt||Number(securityConfig.backgroundedAt)||0;
    if(!started)return;
    const elapsed=Date.now()-started;
    backgroundedAt=0;
    if(elapsed>=AUTO_LOCK_AFTER_MS){
      lockApp('background-timeout');
      await saveBackgroundedAt(0);
    }else{
      await saveBackgroundedAt(0);
    }
  }
  const encoder=new TextEncoder();
  function randomBytes(length=32){const bytes=new Uint8Array(length);crypto.getRandomValues(bytes);return bytes;}
  function bytesToBase64Url(input){
    const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
    let binary='';for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
    return btoa(binary).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  }
  function base64UrlToBytes(value){
    const text=String(value||'').replace(/-/g,'+').replace(/_/g,'/');
    const padded=text+'='.repeat((4-text.length%4)%4);
    const binary=atob(padded),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return bytes;
  }
  function concatBytes(...parts){
    const arrays=parts.map(part=>part instanceof Uint8Array?part:new Uint8Array(part));
    const length=arrays.reduce((sum,part)=>sum+part.length,0),out=new Uint8Array(length);
    let offset=0;for(const part of arrays){out.set(part,offset);offset+=part.length;}
    return out;
  }
  function secureBytesEqual(a,b){
    if(!a||!b||a.length!==b.length)return false;
    let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
    return diff===0;
  }
  async function hashPin(pin,salt){
    if(!crypto?.subtle)throw new Error('Thiết bị hoặc trình duyệt chưa hỗ trợ mã hóa an toàn.');
    const material=await crypto.subtle.importKey('raw',encoder.encode(pin),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:PIN_HASH_ITERATIONS,hash:'SHA-256'},material,256);
    return new Uint8Array(bits);
  }
  async function makePinRecord(pin){
    const salt=randomBytes(16);
    const hash=await hashPin(pin,salt);
    return {salt:bytesToBase64Url(salt),hash:bytesToBase64Url(hash),iterations:PIN_HASH_ITERATIONS};
  }
  async function verifyPin(pin,config=securityConfig){
    if(!config?.pin?.salt||!config?.pin?.hash)return false;
    try{
      const hash=await hashPin(pin,base64UrlToBytes(config.pin.salt));
      return secureBytesEqual(hash,base64UrlToBytes(config.pin.hash));
    }catch(error){console.error('PIN verification error:',error);return false;}
  }
  async function saveSecurityConfig(config){
    securityConfig=config;
    if(config)await put('settings',{key:'security',value:config});
    else await del('settings','security');
  }
  function createPinForm(mode='setup'){
    const title=mode==='change'?'Đổi mã PIN':'Thiết lập mã PIN';
    const usernameField='<label class="form-label" for="security-password-username">Tài khoản trong Mật khẩu iPhone</label><input class="form-field" id="security-password-username" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" value="'+PASSWORD_AUTOFILL_USERNAME+'">';
    const oldPinField=mode==='change'
      ?'<label class="form-label" for="old-security-pin">Mã PIN hiện tại</label><input class="form-field" id="old-security-pin" name="current-password" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" placeholder="Nhập mã PIN hiện tại">'
      :'';
    showSheet(title,
      '<form id="security-pin-form" autocomplete="on">'+
      usernameField+
      oldPinField+
      '<label class="form-label" for="new-security-pin">Mã PIN mới (6–12 chữ số)</label><input class="form-field" id="new-security-pin" name="password" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12" placeholder="Nhập mã PIN mới">'+
      '<label class="form-label" for="confirm-security-pin">Nhập lại mã PIN</label><input class="form-field" id="confirm-security-pin" name="confirm-password" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12" placeholder="Nhập lại mã PIN">'+
      '<button class="primary-button" id="save-security-pin" type="submit" style="width:100%">Lưu mã PIN</button>'+
      '</form>'+
      '<p class="security-disclaimer">Trên iPhone, khi hệ thống hỏi lưu mật khẩu, hãy chọn Lưu. Sau đó Mật khẩu iPhone có thể dùng Face ID để tự điền PIN khi mở khóa.</p>');
    $('#security-pin-form').addEventListener('submit',async event=>{
      event.preventDefault();
      const oldPin=$('#old-security-pin')?.value||'';
      const pin=$('#new-security-pin')?.value||'',confirm=$('#confirm-security-pin')?.value||'';
      if(mode==='change'&&!await verifyPin(oldPin))return notify('Mã PIN hiện tại chưa đúng.');
      if(pin.length<6||pin.length>12||![...pin].every(char=>char>='0'&&char<='9'))return notify('Mã PIN phải có từ 6 đến 12 chữ số.');
      if(pin!==confirm)return notify('Hai lần nhập mã PIN không giống nhau.');
      try{
        const pinRecord=await makePinRecord(pin);
        const config={...(securityConfig||{}),pin:pinRecord,pinLength:pin.length,version:1};
        // Remove the old app-managed WebAuthn credential from active settings.
        // Face ID is now provided by the system Password AutoFill workflow.
        delete config.biometric;
        await saveSecurityConfig(config);
        closeSheet();
        notify('Đã lưu mã PIN. Hãy chọn Lưu trong lời nhắc Mật khẩu iPhone nếu xuất hiện.');
        await securitySettingsSheet();
      }catch(error){console.error(error);notify(error.message||'Không thể lưu mã PIN.');}
    });
  }
  function passwordAutoFillHelp(){
    showSheet('Dùng Face ID với Mật khẩu iPhone',
      '<ol class="security-help-list">'+
      '<li>Thiết lập hoặc đổi mã PIN trong Kho của tôi. Khi iPhone hỏi có lưu mật khẩu không, chọn <strong>Lưu</strong>.</li>'+
      '<li>Nếu không hiện lời nhắc, mở ứng dụng <strong>Mật khẩu</strong> trên iPhone và tạo mục mới cho website <strong>'+esc(location.hostname)+'</strong>.</li>'+
      '<li>Đặt tên tài khoản là <strong>'+PASSWORD_AUTOFILL_USERNAME+'</strong> và mật khẩu là mã PIN của Kho của tôi.</li>'+
      '<li>Trong Cài đặt iPhone, bật <strong>Tự động điền mật khẩu và mã khóa</strong>, đồng thời cho phép iCloud Keychain/Mật khẩu.</li>'+
      '<li>Khi mở Kho của tôi, chạm ô tài khoản hoặc PIN, chọn thông tin đã lưu trong thanh Mật khẩu. iPhone sẽ xác thực bằng Face ID rồi điền PIN.</li>'+
      '</ol>'+
      '<p class="security-disclaimer">Face ID được iOS xử lý. Kho của tôi không nhận hoặc lưu dữ liệu khuôn mặt. Nếu không có mục mật khẩu được lưu cho đúng tài khoản, iOS sẽ không hiện gợi ý AutoFill.</p>');
  }
  async function securitySettingsSheet(){
    const config=securityConfig;
    if(!config?.pin?.hash){
      showSheet('Khóa ứng dụng và Face ID',
        '<p>Thiết lập mã PIN. Sau đó lưu PIN vào Mật khẩu iPhone để dùng Face ID tự điền khi mở khóa.</p>'+
        '<p class="security-disclaimer">PIN chỉ khóa giao diện ứng dụng; dữ liệu IndexedDB chưa được mã hóa toàn bộ. Hãy ghi nhớ PIN vì hiện chưa có mã khôi phục.</p>'+
        '<button class="primary-button" id="setup-security-pin" style="width:100%">＋ Thiết lập mã PIN</button>'+
        '<button class="sheet-action" id="security-autofill-help">Hướng dẫn Face ID / Mật khẩu iPhone</button>');
      $('#setup-security-pin').onclick=()=>createPinForm('setup');
      $('#security-autofill-help').onclick=passwordAutoFillHelp;
      return;
    }
    showSheet('Khóa ứng dụng và Face ID',
      '<div class="security-status-row"><span>Mã PIN</span><strong>Đang bật</strong></div>'+
      '<div class="security-status-row"><span>Face ID trên iPhone</span><strong>Qua Mật khẩu AutoFill</strong></div>'+
      '<button class="sheet-action" id="security-autofill-help">◉　Thiết lập / kiểm tra Face ID</button>'+
      '<button class="sheet-action" id="change-security-pin">✎　Đổi mã PIN</button>'+
      '<button class="sheet-action danger" id="disable-security-pin">Tắt khóa ứng dụng</button>'+
      '<p class="security-disclaimer">Khi app vẫn chạy nền: chờ 5 phút mới khóa. Vuốt tắt hẳn rồi mở lại: khóa ngay. Face ID do iOS Password AutoFill xác thực; ứng dụng không đọc dữ liệu khuôn mặt. Dữ liệu IndexedDB chưa được mã hóa toàn bộ.</p>');
    $('#security-autofill-help').onclick=passwordAutoFillHelp;
    $('#change-security-pin').onclick=()=>createPinForm('change');
    $('#disable-security-pin').onclick=()=>{
      showSheet('Tắt khóa ứng dụng',
        '<label class="form-label">Nhập mã PIN để xác nhận</label>'+
        '<input class="form-field" id="disable-security-pin-value" name="current-password" type="password" autocomplete="current-password" inputmode="numeric" maxlength="12">'+
        '<button class="primary-button danger" id="confirm-disable-security" style="width:100%">Tắt khóa</button>');
      $('#confirm-disable-security').onclick=async()=>{
        if(!await verifyPin($('#disable-security-pin-value').value))return notify('Mã PIN chưa đúng.');
        await saveSecurityConfig(null);closeSheet();notify('Đã tắt khóa ứng dụng.');
      };
    };
  }
  function lockScreenMarkup(){
    return '<div class="app-lock-card"><div class="app-lock-icon">⌑</div><h1>Kho của tôi</h1><p>Nhập mã PIN hoặc tự điền bằng Face ID</p>'+
      '<form id="app-unlock-form" autocomplete="on">'+
      '<label class="app-lock-account-label" for="app-unlock-username">Tài khoản</label>'+
      '<input id="app-unlock-username" class="app-lock-username" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" value="'+PASSWORD_AUTOFILL_USERNAME+'">'+
      '<label class="app-lock-account-label" for="app-unlock-pin">Mã PIN</label>'+
      '<input id="app-unlock-pin" name="password" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" placeholder="Mã PIN" aria-label="Mã PIN">'+
      '<button class="primary-button" type="submit">Mở khóa</button></form>'+
      '<button class="soft-button app-lock-autofill" id="app-unlock-autofill" type="button">◉　Tự điền PIN bằng Face ID</button>'+
      '<p class="app-lock-autofill-hint">Chọn tài khoản đã lưu trong Mật khẩu iPhone. Sau khi Face ID điền PIN, app sẽ tự xác minh và mở khóa — không cần bấm Mở khóa.</p>'+
      '<p class="app-lock-error" id="app-lock-error" aria-live="polite"></p></div>';
  }
  function lockApp(reason='manual'){
    if(!securityConfig?.pin?.hash)return notify('Bạn cần thiết lập mã PIN trước.');
    if(appLockOverlay){$('#app-unlock-pin',appLockOverlay)?.focus();return;}
    appLockOverlay=document.createElement('div');
    appLockOverlay.id='app-lock-overlay';
    appLockOverlay.className='app-lock-overlay';
    appLockOverlay.innerHTML=lockScreenMarkup();
    document.body.append(appLockOverlay);
    document.body.classList.add('app-locked');
    animateLockEntrance(appLockOverlay,reason!=='background-timeout'&&reason!=='startup');
    const unlockInput=$('#app-unlock-pin',appLockOverlay);
    const unlockError=$('#app-lock-error',appLockOverlay);
    let unlockAttemptInFlight=false,autoFillTimer=null,lastAutoFillValue='';
    const isValidUnlockPin=value=>{
      const text=String(value||'');
      return text.length>=6&&text.length<=12&&[...text].every(char=>char>='0'&&char<='9');
    };
    const attemptUnlock=async source=>{
      if(unlockAttemptInFlight||!appLockOverlay)return;
      const pin=unlockInput.value;
      if(!isValidUnlockPin(pin)){unlockError.textContent='PIN phải gồm từ 6 đến 12 chữ số.';return;}
      if(Date.now()<pinBlockedUntil){
        unlockError.textContent='Thử lại sau '+Math.ceil((pinBlockedUntil-Date.now())/1000)+' giây.';
        return;
      }
      unlockAttemptInFlight=true;
      unlockInput.disabled=true;
      unlockError.textContent=source==='autofill'?'Đang xác minh PIN được điền từ Mật khẩu iPhone…':'Đang kiểm tra PIN…';
      unlockInput.value='';
      try{
        if(await verifyPin(pin)){
          failedPinAttempts=0;pinBlockedUntil=0;
          // Migrate older security records: store only the length, never the PIN.
          if(securityConfig&&securityConfig.pinLength!==pin.length){
            securityConfig={...securityConfig,pinLength:pin.length};
            await saveSecurityConfig(securityConfig);
          }
          await unlockApp();
          return;
        }
        failedPinAttempts++;
        if(failedPinAttempts>=5){
          pinBlockedUntil=Date.now()+30000;failedPinAttempts=0;
          unlockError.textContent='Nhập sai nhiều lần. Tạm khóa nhập PIN trong 30 giây.';
        }else{
          unlockError.textContent='PIN chưa đúng. Còn '+(5-failedPinAttempts)+' lần thử trước khi tạm khóa.';
        }
        unlockInput.disabled=false;
        unlockInput.focus();
      }catch(error){
        console.error('PIN unlock error:',error);
        unlockError.textContent='Không thể xác minh PIN lúc này. Hãy thử lại.';
        unlockInput.disabled=false;
      }finally{
        unlockAttemptInFlight=false;
      }
    };
    const scheduleAutoUnlock=source=>{
      clearTimeout(autoFillTimer);
      const value=unlockInput.value;
      if(!isValidUnlockPin(value))return;
      autoFillTimer=setTimeout(()=>{
        if(!appLockOverlay||unlockInput.value!==value)return;
        void attemptUnlock(source);
      },120);
    };
    $('#app-unlock-form',appLockOverlay).addEventListener('submit',event=>{
      event.preventDefault();
      void attemptUnlock('manual');
    });
    // iOS Password AutoFill commonly emits an input event with
    // insertReplacementText after Face ID approves the saved credential.
    unlockInput.addEventListener('input',event=>{
      const autoFillEvent=event.inputType==='insertReplacementText'||
        event.inputType==='insertFromAutoFill'||
        event.inputType==='insertFromPaste';
      const savedLength=Number(securityConfig?.pinLength)||0;
      if(autoFillEvent||(savedLength>=6&&savedLength<=12&&unlockInput.value.length===savedLength)){
        lastAutoFillValue=unlockInput.value;
        scheduleAutoUnlock('autofill');
      }
    });
    // Some Safari/iOS versions dispatch change rather than a useful inputType.
    // On blur/change, a complete PIN is verified automatically; manual users can
    // still use the explicit submit button without losing their entry.
    unlockInput.addEventListener('change',()=>scheduleAutoUnlock('autofill'));
    unlockInput.addEventListener('blur',()=>{
      if(unlockInput.value&&(
        unlockInput.value===lastAutoFillValue||
        (Number(securityConfig?.pinLength)>=6&&unlockInput.value.length===Number(securityConfig.pinLength))
      ))scheduleAutoUnlock('autofill');
    });
    $('#app-unlock-autofill',appLockOverlay)?.addEventListener('click',()=>{
      const input=$('#app-unlock-pin',appLockOverlay);
      input?.focus();
      $('#app-lock-error',appLockOverlay).textContent='Chọn mục đã lưu trong Mật khẩu iPhone. Sau Face ID, PIN sẽ được kiểm tra và app tự mở.';
    });
    requestAnimationFrame(()=>$('#app-unlock-pin',appLockOverlay)?.focus());
  }
  async function unlockApp(){
    const overlay=appLockOverlay;
    if(!overlay)return;
    const card=$('.app-lock-card',overlay);
    const reduced=prefersReducedMotion();
    await Promise.all([
      runElementAnimation(overlay,[{opacity:1},{opacity:0}],
        {duration:reduced?240:340,easing:'ease-in',fill:'forwards'}),
      runElementAnimation(card,reduced?[{opacity:1},{opacity:0}]:[
        {opacity:1,transform:'translate3d(0,0,0) scale(1)'},
        {opacity:0,transform:'translate3d(0,-16px,0) scale(.97)'}
      ],{duration:reduced?240:320,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'})
    ]);
    if(appLockOverlay===overlay){
      overlay.remove();
      appLockOverlay=null;
      document.body.classList.remove('app-locked');
    }
    failedPinAttempts=0;pinBlockedUntil=0;
    clearBackgroundLockTimer();
    if(backgroundedAt||securityConfig?.backgroundedAt)void saveBackgroundedAt(0);
    // The app behind this lock is already rendered and stable; closing the lock
    // overlay is enough. A second app-wide fade created a visible jump.
  }
  function releaseGridUrls(){for(const url of mediaUrls.values())URL.revokeObjectURL(url);mediaUrls.clear();for(const url of thumbnailUrls.values())URL.revokeObjectURL(url);thumbnailUrls.clear();}
  let sharedVideoAudioContext=null;
  // iOS: mặc định KHÔNG dùng Web Audio (giữ đường phát native, mượt nhất). Chỉ bật khi người dùng chỉnh âm lượng dưới 100%.
  let iosWebAudioEnabled=false;
  let nativeVideoVolumeSupported;
  const videoAudioGraphs=new WeakMap();
  function getVideoAudioContext(){
    if(isIOSWebKit()&&!iosWebAudioEnabled)return null;
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return null;
    if(sharedVideoAudioContext?.state==='closed')sharedVideoAudioContext=null;
    if(!sharedVideoAudioContext){
      try{sharedVideoAudioContext=new AudioContextClass();}
      catch(error){console.warn('Không thể tạo AudioContext cho âm lượng video:',error);return null;}
    }
    return sharedVideoAudioContext;
  }
  function resumeVideoAudioContext(){
    const context=getVideoAudioContext();
    if(context&&context.state!=='running'&&context.state!=='closed'){
      try{return context.resume().catch(error=>{console.warn('Không thể bật AudioContext:',error);return false;});}
      catch(error){console.warn('Không thể bật AudioContext:',error);return Promise.resolve(false);}
    }
    return Promise.resolve(!!context);
  }
  // iOS PWA: khai báo rõ đây là phiên phát media.
  // Không tạo AudioContext trên iOS để tránh làm thay đổi đường phát video native.
  let iosAudioSessionReady=false;
  function prepareIOSMediaAudioSession(){
    if(!isIOSWebKit()||iosAudioSessionReady)return;
    iosAudioSessionReady=true;
    try{
      const session=navigator.audioSession;
      if(!session)return;
      // Force WebKit to re-apply the category: merely assigning playback again
      // may be ignored if its cached category is stale after a media-process reset.
      session.type='playback';
    }catch(error){console.info('Không thể cấu hình phiên âm thanh iOS:',error);}
  }
  function isIOSWebKit(){
    const ua=navigator.userAgent||'';
    const classicIOS=/iPad|iPhone|iPod/.test(ua);
    const touchMac=/Macintosh/.test(ua)&&navigator.maxTouchPoints>1;
    return classicIOS||touchMac;
  }
  function supportsNativeVideoVolume(video){
    // iOS không hỗ trợ đặt HTMLMediaElement.volume bằng JavaScript.
    // Không đưa video iOS qua Web Audio; giữ nguyên đường phát native.
    if(isIOSWebKit())return false;
    if(nativeVideoVolumeSupported!==undefined)return nativeVideoVolumeSupported;
    const original=video.volume;
    try{
      video.volume=0.37;
      nativeVideoVolumeSupported=Math.abs(video.volume-0.37)<0.02;
      video.volume=original;
    }catch{nativeVideoVolumeSupported=false;}
    return nativeVideoVolumeSupported;
  }
  function getVideoAudioGraph(video){
    let graph=videoAudioGraphs.get(video);
    if(graph&&graph.context?.state!=='closed')return graph;
    if(graph){
      try{graph.source.disconnect();graph.gain.disconnect();}catch{}
      videoAudioGraphs.delete(video);
    }
    const context=getVideoAudioContext();
    if(!context)return null;
    // iOS: nối video vào AudioContext đang tạm dừng sẽ làm mất tiếng, nên chỉ nối khi context đang chạy.
    if(isIOSWebKit()&&context.state!=='running')return null;
    try{
      const source=context.createMediaElementSource(video);
      const gain=context.createGain();
      gain.gain.value=1;
      source.connect(gain);
      gain.connect(context.destination);
      graph={context,source,gain};
      videoAudioGraphs.set(video,graph);
      return graph;
    }catch(error){
      console.warn('Không thể tạo bộ điều chỉnh âm lượng video:',error);
      return null;
    }
  }
  function setVideoOutputVolume(video,value){
    if(!video)return false;
    const volume=Math.min(1,Math.max(0,Number(value)||0));
    // iPhone: không dùng Web Audio nữa (gây lệch/mất tiếng khi lặp và lan sang video khác). Thanh âm lượng bị ẩn trên iPhone.
    if(isIOSWebKit())return true;
    if(isIOSWebKit()){
      if(volume>=0.999&&!videoAudioGraphs.has(video))return true;
      if(volume<0.999)iosWebAudioEnabled=true;
    }
    if(supportsNativeVideoVolume(video)){
      try{video.volume=volume;return true;}catch{}
    }
    const graph=getVideoAudioGraph(video);
    if(!graph)return false;
    try{
      const now=graph.context.currentTime;
      graph.gain.gain.cancelScheduledValues(now);
      graph.gain.gain.setValueAtTime(volume,now);
      return true;
    }catch(error){console.warn('Không thể thay đổi âm lượng video:',error);return false;}
  }
  function disconnectVideoAudioGraph(video){
    const graph=videoAudioGraphs.get(video);
    if(!graph)return;
    try{graph.source.disconnect();graph.gain.disconnect();}catch{}
    videoAudioGraphs.delete(video);
  }
  function releaseMediaUrls(id){
    const mediaUrlValue=mediaUrls.get(id);
    if(mediaUrlValue){URL.revokeObjectURL(mediaUrlValue);mediaUrls.delete(id);}
    const thumbnailUrlValue=thumbnailUrls.get(id);
    if(thumbnailUrlValue){URL.revokeObjectURL(thumbnailUrlValue);thumbnailUrls.delete(id);}
  }
  function mediaUrl(item){if(!(item?.blob instanceof Blob))return '';if(!mediaUrls.has(item.id))mediaUrls.set(item.id,URL.createObjectURL(item.blob));return mediaUrls.get(item.id);}
  function thumbnailUrl(item){if(!(item?.thumbnailBlob instanceof Blob))return '';if(!thumbnailUrls.has(item.id))thumbnailUrls.set(item.id,URL.createObjectURL(item.thumbnailBlob));return thumbnailUrls.get(item.id);}
  function setMediaThumbnail(item,blob){
    const oldUrl=thumbnailUrls.get(item.id);
    if(oldUrl){URL.revokeObjectURL(oldUrl);thumbnailUrls.delete(item.id);}
    item.thumbnailBlob=blob;
  }
  function hasCurrentMediaThumbnail(item){
    return item?.thumbnailBlob instanceof Blob&&Number(item.thumbnailVersion||0)>=MEDIA_PREVIEW_VERSION;
  }
  function canRetryMediaThumbnail(item){
    if(!item?.thumbnailFailed)return true;
    const notAttemptedThisVersion=Number(item?.thumbnailAttemptVersion||0)<MEDIA_PREVIEW_VERSION;
    const oldPreview=Number(item?.thumbnailVersion||0)<MEDIA_PREVIEW_VERSION;
    if(notAttemptedThisVersion&&oldPreview)return true;
    if(!Number.isFinite(Number(item.thumbnailFailedAt)))return true;
    return Date.now()-Number(item.thumbnailFailedAt)>15*60*1000;
  }
  function shouldCreateImageThumbnail(item){
    if(item?.type!=='image'||!(item.blob instanceof Blob)||!canRetryMediaThumbnail(item))return false;
    if(hasCurrentMediaThumbnail(item))return false;
    const ext=(String(item.name||'').split('.').pop()||'').toLowerCase();
    const mime=String(item.mime||item.blob.type||'').toLowerCase();
    if(ext==='gif'||mime==='image/gif')return false;
    if(ext==='heic'||ext==='heif'||mime.includes('heic')||mime.includes('heif'))return true;
    return item.blob.size>=320*1024;
  }
  function needsVideoThumbnail(item){
    return item?.type==='video'&&item.blob instanceof Blob&&!hasCurrentMediaThumbnail(item)&&canRetryMediaThumbnail(item);
  }
  function needsMediaThumbnail(item){
    return item?.type==='video'?needsVideoThumbnail(item):shouldCreateImageThumbnail(item);
  }
  function showMediaPreview(item,url){
    if(!url)return;
    const video=item.type==='video';
    const posterSelector=video?'[data-video-poster="'+item.id+'"]':'[data-image-poster="'+item.id+'"]';
    const placeholderSelector=video?'[data-video-placeholder="'+item.id+'"]':'[data-image-placeholder="'+item.id+'"]';
    $$(posterSelector).forEach(image=>{
      image.onload=()=>{
        image.classList.remove('hidden');
        image.classList.add('media-preview-ready');
        $$(placeholderSelector).forEach(node=>node.classList.add('hidden'));
      };
      image.onerror=()=>{
        if(!video&&url!==mediaUrl(item))showMediaPreview(item,mediaUrl(item));
      };
      image.src=url;
      if(image.complete&&image.naturalWidth){
        image.classList.remove('hidden');
        image.classList.add('media-preview-ready');
        $$(placeholderSelector).forEach(node=>node.classList.add('hidden'));
      }
    });
  }
  async function ensureImageThumbnail(item){
    if(!shouldCreateImageThumbnail(item)||activeImageThumbnailIds.has(item.id))return;
    activeImageThumbnailIds.add(item.id);
    item.thumbnailAttemptVersion=MEDIA_PREVIEW_VERSION;
    let source=null,temporaryUrl='';
    try{
      await saveThumbnailState(item);
      if(typeof createImageBitmap==='function'){
        try{
          source=await createImageBitmap(item.blob,{resizeWidth:2048,resizeQuality:'high',imageOrientation:'from-image'});
        }catch{
          try{source=await createImageBitmap(item.blob,{imageOrientation:'from-image'});}
          catch{try{source=await createImageBitmap(item.blob);}catch{}}
        }
      }
      if(!source){
        temporaryUrl=URL.createObjectURL(item.blob);
        const original=new Image();
        original.decoding='async';
        original.src=temporaryUrl;
        if(typeof original.decode==='function')await original.decode();
        else await new Promise((resolve,reject)=>{original.onload=resolve;original.onerror=reject;});
        source=original;
      }
      const width=source.width||source.naturalWidth||0;
      const height=source.height||source.naturalHeight||0;
      if(!width||!height)throw new Error('Không đọc được kích thước ảnh.');
      const scale=Math.min(1,1800/Math.max(width,height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*scale));
      canvas.height=Math.max(1,Math.round(height*scale));
      const context=canvas.getContext('2d');
      if(!context)throw new Error('Không tạo được ảnh xem trước.');
      context.drawImage(source,0,0,canvas.width,canvas.height);
      let thumbnail=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.86));
      if(!thumbnail)thumbnail=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.86));
      if(!thumbnail)throw new Error('Không mã hóa được ảnh xem trước.');
      if(!await get('media',item.id))return;
      await saveMediaThumbnail(item.id,thumbnail);
      setMediaThumbnail(item,thumbnail);
      item.thumbnailVersion=MEDIA_PREVIEW_VERSION;
      item.thumbnailFailed=false;
      delete item.thumbnailFailedAt;
      await saveThumbnailState(item);
      const url=thumbnailUrl(item);
      showMediaPreview(item,url);
      const slide=viewerState?.slides?.get(item.id);
      if(slide&&!slide.dead&&slide.usesThumbnail&&slide.media?.tagName==='IMG')slide.media.src=url;
    }catch(error){
      item.thumbnailFailed=true;
      item.thumbnailFailedAt=Date.now();
      try{await saveThumbnailState(item);}catch{}
      showMediaPreview(item,mediaUrl(item));
      console.warn('Không tạo được ảnh xem trước:',error);
    }finally{
      try{source?.close?.();}catch{}
      if(temporaryUrl)URL.revokeObjectURL(temporaryUrl);
      activeImageThumbnailIds.delete(item.id);
    }
  }
  async function ensureVideoThumbnail(item){
    if(hasCurrentMediaThumbnail(item)||!canRetryMediaThumbnail(item)||!item.blob||item.type!=='video')return;
    item.thumbnailAttemptVersion=MEDIA_PREVIEW_VERSION;
    try{await saveThumbnailState(item);}catch{}
    const sourceUrl=URL.createObjectURL(item.blob);
    const video=document.createElement('video');
    video.className='offscreen';
    video.preload='auto';
    video.muted=video.defaultMuted=true;
    video.playsInline=true;
    video.autoplay=false;
    video.width=320;
    video.height=180;
    video.setAttribute('muted','');
    video.setAttribute('playsinline','');
    let cancelled=false,resolveCancel;
    const cancelledPromise=new Promise(resolve=>{resolveCancel=resolve;});
    activeThumbnailVideo=video;
    activeThumbnailCancel=()=>{
      if(cancelled)return;
      cancelled=true;
      resolveCancel();
      try{video.pause();video.removeAttribute('src');video.load();}catch{}
    };

    const waitForFrame=(timeoutMs=2400)=>new Promise(resolve=>{
      let finished=false;
      const timer=setTimeout(()=>finish(false),timeoutMs);
      const finish=value=>{
        if(finished)return;
        finished=true;
        clearTimeout(timer);
        resolve(value);
      };
      // Use both the browser's decoded-frame signal and a readyState fallback.
      // Do not return early: requestVideoFrameCallback may be throttled on hidden media.
      if(typeof video.requestVideoFrameCallback==='function'){
        try{video.requestVideoFrameCallback(()=>finish(true));}catch{}
      }
      const check=()=>{
        if(finished)return;
        if(cancelled)return finish(false);
        if(video.readyState>=2&&video.videoWidth>0&&!video.seeking){
          requestAnimationFrame(()=>requestAnimationFrame(()=>finish(true)));
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });

    const seekTo=time=>new Promise(resolve=>{
      let finished=false;
      const timer=setTimeout(()=>finish(false),4500);
      const finish=value=>{
        if(finished)return;
        finished=true;
        clearTimeout(timer);
        resolve(value);
      };
      video.addEventListener('seeked',()=>finish(true),{once:true});
      video.addEventListener('error',()=>finish(false),{once:true});
      try{
        video.currentTime=time;
        if(!video.seeking&&video.readyState>=2&&Math.abs(video.currentTime-time)<.02){
          requestAnimationFrame(()=>finish(true));
        }
      }catch{finish(false);}
    });

    let bestCanvas=null,bestScore=-1,duration=0;
    document.body.append(video);
    try{
      await Promise.race([new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('Hết thời gian đọc video.')),12000);
        const loaded=()=>{
          clearTimeout(timer);
          resolve();
        };
        const failed=()=>{
          clearTimeout(timer);
          const code=video.error?.code;
          reject(new Error('Trình duyệt không giải mã được video'+(code?' (mã lỗi '+code+')':'')+'.'));
        };
        if(video.readyState>=1){resolve();return;}
        video.addEventListener('loadedmetadata',loaded,{once:true});
        video.addEventListener('error',failed,{once:true});
        video.src=sourceUrl;
        video.load();
      }),cancelledPromise]);
      if(cancelled)return;

      duration=Number.isFinite(video.duration)?video.duration:0;
      const fractions=[.06,.16,.30,.48,.68];
      const candidates=[...new Set(fractions.map(fraction=>{
        if(duration>0)return Math.min(Math.max(.04,duration*fraction),Math.max(.02,duration-.025));
        return .12+fraction*.35;
      }))];

      // Sample several moments. Many clips start with a black frame or a short
      // fade-in; keeping only the first seek can create a permanently black poster.
      for(const target of candidates){
        if(cancelled)break;
        const seeked=await Promise.race([seekTo(target),cancelledPromise]);
        if(cancelled)break;
        if(!seeked)continue;
        const frameReady=await Promise.race([waitForFrame(),cancelledPromise]);
        if(cancelled)break;
        if(!frameReady||video.videoWidth<=0||video.videoHeight<=0||video.readyState<2)continue;

        try{
          const probe=document.createElement('canvas');
          probe.width=24;
          probe.height=24;
          const probeContext=probe.getContext('2d',{willReadFrequently:true});
          if(!probeContext)continue;
          probeContext.drawImage(video,0,0,probe.width,probe.height);
          const pixels=probeContext.getImageData(0,0,probe.width,probe.height).data;
          let luminance=0;
          for(let i=0;i<pixels.length;i+=4){
            luminance+=pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722;
          }
          const score=luminance/(probe.width*probe.height);

          const scale=Math.min(1,480/Math.max(video.videoWidth,video.videoHeight));
          const frame=document.createElement('canvas');
          frame.width=Math.max(1,Math.round(video.videoWidth*scale));
          frame.height=Math.max(1,Math.round(video.videoHeight*scale));
          const context=frame.getContext('2d');
          if(!context)continue;
          context.drawImage(video,0,0,frame.width,frame.height);
          if(score>bestScore){bestScore=score;bestCanvas=frame;}
          if(bestScore>=18)break;
        }catch(error){
          console.warn('Không đọc được khung hình video:',error);
        }
      }
      if(cancelled)return;
      if(!bestCanvas)throw new Error('Video đã mở nhưng trình duyệt không lấy được khung hình để tạo ảnh xem trước.');

      const thumb=await new Promise(resolve=>bestCanvas.toBlob(resolve,'image/jpeg',0.84));
      if(!thumb)throw new Error('Không mã hóa được ảnh xem trước video.');
      item.videoDuration=duration||null;
      if(!await get('media',item.id))return;
      await saveMediaThumbnail(item.id,thumb);
      setMediaThumbnail(item,thumb);
      item.thumbnailVersion=MEDIA_PREVIEW_VERSION;
      item.thumbnailFailed=false;
      delete item.thumbnailFailedAt;
      await saveThumbnailState(item);
    }catch(error){
      if(!cancelled){
        item.thumbnailFailed=true;
        item.thumbnailFailedAt=Date.now();
        try{await saveThumbnailState(item);}catch{}
        console.warn('Không tạo được thumbnail video:',error);
      }
    }finally{
      try{video.pause();video.removeAttribute('src');video.load();video.remove();}catch{}
      URL.revokeObjectURL(sourceUrl);
      if(activeThumbnailVideo===video){activeThumbnailVideo=null;activeThumbnailCancel=null;}
    }
    if(item.thumbnailBlob)showMediaPreview(item,thumbnailUrl(item));
  }
  function enqueueMediaThumbnail(item,context='group'){
    if(!item||!needsMediaThumbnail(item)||pendingMediaThumbnails.has(item.id))return;
    pendingMediaThumbnails.add(item.id);
    mediaThumbnailQueue=mediaThumbnailQueue.then(()=>{
      if(viewerState)return;
      if(context==='group'&&(route.page!=='group'||currentGroup?.id!==item.groupId))return;
      if(context==='trash'&&route.page!=='trash')return;
      return item.type==='video'?ensureVideoThumbnail(item):ensureImageThumbnail(item);
    }).catch(error=>console.warn('Không tạo được ảnh xem trước:',error)).finally(()=>{
      pendingMediaThumbnails.delete(item.id);
    });
  }
  function observeVisibleMediaThumbnails(host,items=currentDisplayItems,context='group'){
    mediaThumbnailObserver?.disconnect();
    mediaThumbnailObserver=null;
    if(!host)return;
    const targets=host.querySelectorAll('[data-media-thumbnail]');
    if(!targets.length)return;
    const byId=new Map(items.map(item=>[item.id,item]));
    if(typeof IntersectionObserver!=='function'){
      [...targets].slice(0,4).forEach(node=>{
        const item=byId.get(node.dataset.mediaThumbnail);
        if(item)enqueueMediaThumbnail(item,context);
      });
      return;
    }
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting||viewerState)continue;
        const node=entry.target;
        observer.unobserve(node);
        const item=byId.get(node.dataset.mediaThumbnail);
        if(item)enqueueMediaThumbnail(item,context);
      }
    },{root:null,rootMargin:'180px 0px'});
    mediaThumbnailObserver=observer;
    targets.forEach(node=>observer.observe(node));
  }
  async function saveCurrentGroup(){if(!currentGroup)return;const copy={...currentGroup};delete copy._displayItems;await put('groups',copy);}
  async function enableMediaSorting(host){
    const list=host.querySelector('.media-grid,.media-list');
    if(!list)return;
    host.classList.add('media-sorting');
    let holdTimer=null,dragged=null,pointerId=null,startX=0,startY=0;
    const cleanup=()=>{
      clearTimeout(holdTimer);
      document.removeEventListener('pointermove',onMove);
      document.removeEventListener('pointerup',onUp);
      document.removeEventListener('pointercancel',onUp);
      if(dragged)dragged.classList.remove('dragging');
      dragged=null;pointerId=null;
    };
    const onMove=event=>{
      if(event.pointerId!==pointerId)return;
      if(!dragged){
        if(Math.hypot(event.clientX-startX,event.clientY-startY)>10)clearTimeout(holdTimer);
        return;
      }
      event.preventDefault();
      const over=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-sort-id]');
      if(!over||over===dragged||over.parentElement!==list||isSliding(over))return;
      const rect=over.getBoundingClientRect();
      const isGrid=list.classList.contains('media-grid');
      const sameRow=event.clientY>=rect.top&&event.clientY<=rect.bottom;
      const before=isGrid&&sameRow?event.clientX<rect.left+rect.width/2:event.clientY<rect.top+rect.height/2;
      moveSortItem(list,dragged,before?over:over.nextSibling);
    };
    const onUp=async event=>{
      if(event.pointerId!==pointerId)return;
      clearTimeout(holdTimer);
      const didDrag=!!dragged;
      const ids=didDrag?[...list.children].map(child=>child.dataset.sortId).filter(Boolean):[];
      cleanup();
      if(!didDrag)return;
      suppressMediaClick=true;setTimeout(()=>{suppressMediaClick=false;},700);
      try{
        for(let index=0;index<ids.length;index++)await saveMediaOrder(ids[index],index);
        currentGroup.sortMode='manual';
        await saveCurrentGroup();
        notify('Đã lưu thứ tự mới.');
        await renderGroup();
      }catch(error){console.error(error);notify('Không lưu được thứ tự.');}
    };
    list.addEventListener('pointerdown',event=>{
      const tile=event.target.closest('[data-sort-id]');
      if(!tile||event.button>0||event.target.closest('[data-action="media-menu"]'))return;
      pointerId=event.pointerId;startX=event.clientX;startY=event.clientY;
      holdTimer=setTimeout(()=>{
        dragged=tile;dragged.classList.add('dragging');suppressMediaClick=true;
        if(navigator.vibrate)navigator.vibrate(18);
      },320);
      document.addEventListener('pointermove',onMove,{passive:false});
      document.addEventListener('pointerup',onUp);
      document.addEventListener('pointercancel',onUp);
    });
  }
  async function enableCardSorting(container,kind,ownerId){
    if(!container)return;
    container.classList.add('card-sorting');
    let holdTimer=null,dragged=null,pointerId=null,startX=0,startY=0;
    const cleanup=()=>{
      clearTimeout(holdTimer);
      document.removeEventListener('pointermove',onMove);
      document.removeEventListener('pointerup',onUp);
      document.removeEventListener('pointercancel',onUp);
      if(dragged)dragged.classList.remove('order-dragging');
      container.classList.remove('card-sorting');
      dragged=null;pointerId=null;
    };
    const onMove=event=>{
      if(event.pointerId!==pointerId)return;
      if(!dragged){
        if(Math.hypot(event.clientX-startX,event.clientY-startY)>10)clearTimeout(holdTimer);
        return;
      }
      event.preventDefault();
      const over=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-sort-id]');
      if(!over||over===dragged||over.parentElement!==container||isSliding(over))return;
      const rect=over.getBoundingClientRect();
      const isGrid=container.classList.contains('vault-grid')||container.classList.contains('group-grid');
      const sameRow=event.clientY>=rect.top&&event.clientY<=rect.bottom;
      const before=isGrid&&sameRow
        ?event.clientX<rect.left+rect.width/2
        :event.clientY<rect.top+rect.height/2;
      moveSortItem(container,dragged,before?over:over.nextSibling);
    };
    const onUp=async event=>{
      if(event.pointerId!==pointerId)return;
      clearTimeout(holdTimer);
      const didDrag=!!dragged;
      const ids=didDrag?[...container.children].map(child=>child.dataset.sortId).filter(Boolean):[];
      cleanup();
      if(!didDrag){container.classList.add('card-sorting');return;}
      suppressMediaClick=true;setTimeout(()=>{suppressMediaClick=false;},700);
      try{
        const store=kind==='vault'?'vaults':'groups';
        const all=await getAll(store);
        const lookup=new Map(all.map(item=>[item.id,item]));
        for(let index=0;index<ids.length;index++){
          const item=lookup.get(ids[index]);
          if(!item)continue;
          item.order=index;
          await put(store,item);
        }
        notify(kind==='vault'?'Đã lưu thứ tự các kho.':'Đã lưu thứ tự các nhóm.');
        if(kind==='vault'){
          vaultSorting=false;
          await renderHome();
        }else{
          groupSortingVaultId=null;
          await openVault(ownerId);
        }
      }catch(error){
        console.error('Không lưu được thứ tự:',error);
        notify('Không lưu được thứ tự. Hãy thử lại.');
        if(kind==='vault')await renderHome();else await openVault(ownerId);
      }
    };
    container.addEventListener('pointerdown',event=>{
      const card=event.target.closest('[data-sort-id]');
      if(!card||event.button>0)return;
      pointerId=event.pointerId;startX=event.clientX;startY=event.clientY;
      holdTimer=setTimeout(()=>{
        dragged=card;dragged.classList.add('order-dragging');
        suppressMediaClick=true;
        if(navigator.vibrate)navigator.vibrate(18);
      },330);
      document.addEventListener('pointermove',onMove,{passive:false});
      document.addEventListener('pointerup',onUp);
      document.addEventListener('pointercancel',onUp);
    });
  }
  function setNav(active){$$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.action===active));}
  function pageHead(title,back='home',right=''){return '<div class="page-head"><button class="back-button" data-action="back" data-back="'+back+'" aria-label="Quay lại">‹</button><h1>'+esc(title)+'</h1>'+right+'</div>';}
  function setPageActions(markup=''){
    if(!pageActions)return;
    pageActions.innerHTML=markup;
    pageActions.classList.toggle('has-actions',!!markup);
    document.body.classList.toggle('has-page-actions',!!markup);
  }
  function syncPageToolsSpace(){
    if(!pageTools?.classList.contains('has-tools'))return;
    const height=Math.ceil(pageTools.getBoundingClientRect().height);
    main.style.setProperty('--page-tools-space',(height+12)+'px');
  }
  function setPageTools(markup=''){
    if(!pageTools)return;
    pageTools.innerHTML=markup?'<div class="page-sticky-tools">'+markup+'</div>':'';
    pageTools.classList.toggle('has-tools',!!markup);
    main.classList.remove('has-page-tools');
    main.style.removeProperty('--page-tools-space');
    if(!markup)pageTools.remove();
  }
  function mountPageTools(){
    if(!pageTools?.classList.contains('has-tools'))return;
    const head=main.querySelector('.page-head');
    if(head)head.after(pageTools);
    else main.prepend(pageTools);
  }
  window.addEventListener('resize',syncPageToolsSpace,{passive:true});
  function openMediaPicker(){
    if(!currentGroup)return;
    const inp=$('#media-picker');
    inp.accept=currentGroup.type==='image'?'image/*,.heic,.heif':currentGroup.type==='video'?'video/*,.mp4,.mov,.m4v,.webm,.3gp':'*/*';
    inp.onchange=()=>{const files=[...inp.files];inp.value='';if(files.length)addMedia(files);};
    inp.click();
  }
  async function ensureNoLogoVault(){
    const vaults=await getAll('vaults');
    let vault=await get('vaults',NOLOGO_VAULT_ID);
    if(!vault){
      const order=Math.max(-1,...vaults.map(item=>Number(item.order)||0))+1;
      vault={id:NOLOGO_VAULT_ID,name:'Mục của NoLogo',icon:'N',cover:'linear-gradient(145deg,#6354a4,#24233c)',description:'Video và album tải từ TikTok · Douyin',createdAt:Date.now(),order,source:'nologo',protected:true};
      await put('vaults',vault);
    }else{
      let changed=false;
      if(vault.deletedAt){delete vault.deletedAt;changed=true;}
      if(vault.source!=='nologo'){vault.source='nologo';changed=true;}
      if(vault.protected!==true){vault.protected=true;changed=true;}
      if(changed)await put('vaults',vault);
    }
    const existing=await getAll('groups');
    for(const [index,definition] of Object.values(NOLOGO_GROUPS).entries()){
      const group=existing.find(item=>item.id===definition.id);
      if(!group){
        await put('groups',{...definition,vaultId:NOLOGO_VAULT_ID,order:index,createdAt:Date.now(),source:'nologo',protected:true});
      }else{
        let changed=false;
        if(group.deletedAt){delete group.deletedAt;changed=true;}
        if(group.vaultId!==NOLOGO_VAULT_ID){group.vaultId=NOLOGO_VAULT_ID;changed=true;}
        if(group.protected!==true){group.protected=true;changed=true;}
        if(group.order!==index){group.order=index;changed=true;}
        if(changed)await put('groups',group);
      }
    }
  }

  function noLogoGroupId(kind){
    if(kind==='image')return NOLOGO_GROUPS.images.id;
    if(kind==='video')return NOLOGO_GROUPS.videos.id;
    if(kind==='zip')return NOLOGO_GROUPS.archives.id;
    return NOLOGO_GROUPS.other.id;
  }
  function noLogoExtension(name){
    // File names inside ZIP archives may legitimately contain #hashtags.
    // Only strip a query suffix; never treat # in a local filename as a URL fragment.
    const clean=String(name||'').split('?',1)[0].replace(/\\/g,'/');
    const baseName=clean.slice(clean.lastIndexOf('/')+1);
    const index=baseName.lastIndexOf('.');
    return index>=0?baseName.slice(index+1).toLowerCase():'';
  }
  function noLogoKind(name,mime=''){
    const ext=noLogoExtension(name);
    if(mime.startsWith('image/')||['jpg','jpeg','png','gif','webp','heic','heif','avif','tif','tiff','bmp'].includes(ext))return 'image';
    if(mime.startsWith('video/')||['mp4','mov','m4v','webm','3gp','avi','mkv'].includes(ext))return 'video';
    return 'other';
  }
  function noLogoMime(name,fallback=''){
    if(fallback&&fallback!=='application/octet-stream')return fallback;
    const ext=noLogoExtension(name);
    const map={
      jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',
      heic:'image/heic',heif:'image/heif',avif:'image/avif',tif:'image/tiff',tiff:'image/tiff',bmp:'image/bmp',
      mp4:'video/mp4',mov:'video/quicktime',m4v:'video/x-m4v',webm:'video/webm','3gp':'video/3gpp',
      avi:'video/x-msvideo',mkv:'video/x-matroska',zip:'application/zip'
    };
    return map[ext]||fallback||'application/octet-stream';
  }
  async function persistNoLogoBlob(blob,name,kind,details={}){
    if(!(blob instanceof Blob)||!blob.size)throw new Error('Tệp tải về đang trống.');
    const groupId=noLogoGroupId(kind);
    const existing=(await getAll('media')).filter(item=>item.groupId===groupId);
    const id=uid(),mime=noLogoMime(name,blob.type);
    await putMedia({
      id,vaultId:NOLOGO_VAULT_ID,groupId,name:String(name||'nologo-download').slice(0,220),
      size:blob.size,mime,type:kind==='zip'?'other':kind,createdAt:Date.now(),
      order:existing.length,manualOrder:existing.length,blob,
      source:'NoLogo',platform:details.platform||'',sourceTitle:details.title||'',
      note:['NoLogo',details.platform||'',details.title||''].filter(Boolean).join(' · ')
    });
    return {id,name,kind,size:blob.size};
  }
  async function readZipArchiveEntries(blob,limits={}){
    if(!(blob instanceof Blob)||!blob.size)throw new Error('Tệp ZIP trống hoặc không hợp lệ.');
    if(blob.size>150*1024*1024)throw new Error('ZIP lớn hơn giới hạn xem trước 150 MB.');
    if(typeof DecompressionStream==='undefined')throw new Error('Trình duyệt chưa hỗ trợ giải nén ZIP trực tiếp.');
    const maxEntries=limits.maxEntries??250;
    const maxTotal=limits.maxTotal??250*1024*1024;
    const maxEntry=limits.maxEntry??100*1024*1024;
    const bytes=new Uint8Array(await blob.arrayBuffer());
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let eocd=-1;
    const min=Math.max(0,bytes.length-65557);
    for(let pos=bytes.length-22;pos>=min;pos--){
      if(view.getUint32(pos,true)===0x06054b50){eocd=pos;break;}
    }
    if(eocd<0)throw new Error('Không tìm thấy cấu trúc ZIP hợp lệ.');
    const disk=view.getUint16(eocd+4,true),centralDisk=view.getUint16(eocd+6,true);
    const diskCount=view.getUint16(eocd+8,true),total=view.getUint16(eocd+10,true);
    const centralSize=view.getUint32(eocd+12,true),centralOffset=view.getUint32(eocd+16,true);
    if(disk!==0||centralDisk!==0||diskCount!==total||total===0xffff||centralOffset===0xffffffff||centralSize===0xffffffff){
      throw new Error('ZIP nhiều phần hoặc ZIP64 chưa được hỗ trợ.');
    }
    if(total>maxEntries)throw new Error('ZIP có quá nhiều mục để mở an toàn trên thiết bị này.');
    if(centralOffset+centralSize>bytes.length)throw new Error('Danh sách nội dung ZIP bị thiếu dữ liệu.');
    let offset=centralOffset,totalUncompressed=0;
    const entries=[];
    const decoder=new TextDecoder('utf-8');
    for(let index=0;index<total;index++){
      if(offset+46>bytes.length||view.getUint32(offset,true)!==0x02014b50)throw new Error('Danh sách file ZIP không hợp lệ.');
      const flags=view.getUint16(offset+8,true),method=view.getUint16(offset+10,true);
      const compressedSize=view.getUint32(offset+20,true),uncompressedSize=view.getUint32(offset+24,true);
      const nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true);
      const localOffset=view.getUint32(offset+42,true);
      const rawName=bytes.slice(offset+46,offset+46+nameLength);
      const name=decoder.decode(rawName);
      offset+=46+nameLength+extraLength+commentLength;
      const normalized=name.replace(/\\/g,'/');
      const parts=normalized.split('/');
      if(!normalized||normalized.startsWith('/')||parts.includes('..')||/^[a-zA-Z]:/.test(normalized)){
        throw new Error('ZIP chứa đường dẫn không an toàn.');
      }
      if(normalized.endsWith('/')||normalized.startsWith('__MACOSX/')||parts.some(part=>part.startsWith('._'))||parts.some(part=>!part||part==='.' ))continue;
      if(flags&1)throw new Error('ZIP chứa mục được mã hóa bằng mật khẩu.');
      if(method!==0&&method!==8)throw new Error('ZIP dùng kiểu nén không được hỗ trợ.');
      if(uncompressedSize>maxEntry)throw new Error('Một tệp trong ZIP quá lớn để giải nén an toàn.');
      totalUncompressed+=uncompressedSize;
      if(totalUncompressed>maxTotal)throw new Error('Tổng dung lượng sau giải nén vượt giới hạn an toàn.');
      if(compressedSize===0&&uncompressedSize>0)throw new Error('ZIP có mục nén không hợp lệ.');
      if(localOffset+30>bytes.length||view.getUint32(localOffset,true)!==0x04034b50)throw new Error('Không đọc được dữ liệu của một mục trong ZIP.');
      const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true);
      const dataStart=localOffset+30+localNameLength+localExtraLength,dataEnd=dataStart+compressedSize;
      if(dataEnd>bytes.length)throw new Error('Một mục trong ZIP bị thiếu dữ liệu.');
      const compressed=blob.slice(dataStart,dataEnd);
      let content;
      if(method===0)content=compressed;
      else{
        try{
          const stream=compressed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
          content=await new Response(stream).blob();
        }catch(error){throw new Error('Không thể giải nén mục "'+parts[parts.length-1]+'": '+(error.message||'kiểu nén không được hỗ trợ.'));}
      }
      if(content.size!==uncompressedSize)throw new Error('Một mục trong ZIP không giải nén đủ dung lượng.');
      entries.push({name:normalized,blob:content,size:content.size});
    }
    return entries;
  }
  async function unzipNoLogo(blob){
    if(typeof DecompressionStream==='undefined')throw new Error('Trình duyệt chưa hỗ trợ giải nén ZIP trực tiếp.');
    const bytes=new Uint8Array(await blob.arrayBuffer());
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let eocd=-1;
    const min=Math.max(0,bytes.length-65557);
    for(let pos=bytes.length-22;pos>=min;pos--){
      if(view.getUint32(pos,true)===0x06054b50){eocd=pos;break;}
    }
    if(eocd<0)throw new Error('Không tìm thấy cấu trúc ZIP hợp lệ.');
    const disk=view.getUint16(eocd+4,true),centralDisk=view.getUint16(eocd+6,true);
    const total=view.getUint16(eocd+10,true),centralOffset=view.getUint32(eocd+16,true);
    if(disk!==0||centralDisk!==0||total===0xffff||centralOffset===0xffffffff)throw new Error('ZIP nhiều phần hoặc ZIP64 chưa được hỗ trợ.');
    if(total>150)throw new Error('Album có quá nhiều mục để giải nén an toàn trong trình duyệt.');
    let offset=centralOffset,totalUncompressed=0;
    const extracted=[];
    const decoder=new TextDecoder('utf-8');
    for(let index=0;index<total;index++){
      if(offset+46>bytes.length||view.getUint32(offset,true)!==0x02014b50)throw new Error('Danh sách file ZIP không hợp lệ.');
      const flags=view.getUint16(offset+8,true),method=view.getUint16(offset+10,true);
      const compressedSize=view.getUint32(offset+20,true),uncompressedSize=view.getUint32(offset+24,true);
      const nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true);
      const localOffset=view.getUint32(offset+42,true);
      const name=decoder.decode(bytes.slice(offset+46,offset+46+nameLength));
      offset+=46+nameLength+extraLength+commentLength;
      const safeName=name.replace(/\\/g,'/').split('/').pop();
      if(!safeName||name.endsWith('/')||name.startsWith('__MACOSX/')||safeName.startsWith('._'))continue;
      const kind=noLogoKind(safeName);
      if(kind==='other')continue;
      if(flags&1)throw new Error('ZIP chứa mục được mã hóa bằng mật khẩu.');
      if(method!==0&&method!==8)throw new Error('ZIP dùng kiểu nén không được hỗ trợ.');
      totalUncompressed+=uncompressedSize;
      if(uncompressedSize>180*1024*1024||totalUncompressed>450*1024*1024)throw new Error('Album quá lớn để giải nén an toàn trên thiết bị này.');
      if(localOffset+30>bytes.length||view.getUint32(localOffset,true)!==0x04034b50)throw new Error('Không đọc được dữ liệu của một mục trong ZIP.');
      const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true);
      const dataStart=localOffset+30+localNameLength+localExtraLength,dataEnd=dataStart+compressedSize;
      if(dataEnd>bytes.length)throw new Error('Một mục trong ZIP bị thiếu dữ liệu.');
      const compressed=blob.slice(dataStart,dataEnd);
      let content;
      if(method===0)content=compressed;
      else{
        const stream=compressed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
        content=await new Response(stream).blob();
      }
      if(content.size!==uncompressedSize)throw new Error('Một mục trong ZIP không giải nén đủ dung lượng.');
      extracted.push({name:safeName,kind,blob:content});
    }
    return extracted;
  }
  function noLogoFilename(response,defaultName){
    const header=response.headers.get('Content-Disposition')||'';
    const utf8=header.match(/filename\*=UTF-8''([^;]+)/i);
    if(utf8){try{return decodeURIComponent(utf8[1].replace(/^["']|["']$/g,''));}catch{}}
    const basic=header.match(/filename="?([^";]+)"?/i);
    return basic?basic[1]:defaultName;
  }
  async function noLogoPost(path,payload){
    let response;
    try{
      response=await fetch(NOLOGO_API_BASE+path,{
        method:'POST',mode:'cors',credentials:'omit',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
      });
    }catch(error){
      throw new Error('Không kết nối được máy chủ NoLogo. Hãy thử lại sau ít phút hoặc kiểm tra kết nối mạng.');
    }
    if(!response.ok){
      let detail='';
      try{const data=await response.json();detail=data.detail||'';}catch{}
      throw new Error(detail||('NoLogo trả về lỗi HTTP '+response.status+'.'));
    }
    return response;
  }
  async function downloadNoLogoMedia(info,url,quality,album=false){
    const response=await noLogoPost('/api/download',{url,quality});
    const blob=await response.blob();
    if(!blob.size)throw new Error('Máy chủ trả về tệp rỗng.');
    const filename=noLogoFilename(response,album?'nologo-album.zip':(info?.platform||'nologo')+'-video.mp4');
    const contentType=(response.headers.get('Content-Type')||blob.type||'').toLowerCase();
    const isZip=contentType.includes('zip')||noLogoExtension(filename)==='zip'||info?.media_type==='photos'||info?.media_type==='slides';
    if(isZip){
      const partial=Number(response.headers.get('X-NoLogo-Partial-Download')||0);
      let items=[];
      try{items=await unzipNoLogo(blob);}catch(error){
        await persistNoLogoBlob(blob,filename,'zip',{platform:info?.platform,title:info?.title});
        return {count:1,message:'Chưa giải nén được album ('+error.message+'). Đã giữ nguyên ZIP trong nhóm Album ZIP để không mất dữ liệu.'};
      }
      if(!items.length){
        await persistNoLogoBlob(blob,filename,'zip',{platform:info?.platform,title:info?.title});
        return {count:1,message:'Album chưa có ảnh/video tương thích để giải nén. Đã giữ nguyên ZIP trong nhóm Album ZIP.'};
      }
      for(const item of items){
        await persistNoLogoBlob(item.blob,item.name,item.kind,{platform:info?.platform,title:info?.title});
      }
      if(partial>0)return {count:items.length,message:'Đã lưu '+items.length+' tệp. Nguồn bỏ qua '+partial+' mục không tải được.'};
      return {count:items.length,message:'Đã giải nén và lưu '+items.length+' tệp vào Mục của NoLogo.'};
    }
    const kind=noLogoKind(filename,contentType);
    if(kind!=='video'&&kind!=='image')throw new Error('Tệp tải về không phải video/ảnh được hỗ trợ.');
    await persistNoLogoBlob(blob,filename,kind,{platform:info?.platform,title:info?.title});
    return {count:1,message:'Đã lưu '+(kind==='video'?'video':'ảnh')+' vào Mục của NoLogo.'};
  }
  async function renderNoLogo(){
    beginNavigation();
    route={page:'nologo'};
    clearSelection();
    await renderMainContent(
      '<section class="nologo-page">'
      +'<div class="nologo-brand"><span class="nologo-logo">N</span><div><h1>NoLogo</h1><p>TikTok · Douyin Downloader</p></div></div>'
      +'<p class="nologo-intro">Dán liên kết hoặc nội dung chia sẻ để phân tích video, ảnh và album. Tệp tải về sẽ được lưu thẳng vào kho riêng trên thiết bị này.</p>'
      +'<div class="nologo-panel"><label for="nologo-url">Liên kết hoặc nội dung chia sẻ</label>'
      +'<textarea id="nologo-url" rows="3" placeholder="Dán link TikTok hoặc Douyin tại đây…"></textarea>'
      +'<div class="nologo-quick"><button type="button" class="soft-button" id="nologo-paste">Dán nhanh</button><button type="button" class="soft-button" id="nologo-clear">Xóa nhanh</button></div>'
      +'<button type="button" class="primary-button nologo-analyze" id="nologo-analyze">Phân tích liên kết</button>'
      +'<p class="nologo-status" id="nologo-status" role="status" aria-live="polite">Hỗ trợ video TikTok, TikTok Photo Mode và nội dung công khai từ Douyin.</p>'
      +'<div class="nologo-result" id="nologo-result" hidden><div class="nologo-preview"><img id="nologo-thumb" alt="Ảnh xem trước"><div class="nologo-meta"><strong id="nologo-title"></strong><span id="nologo-platform"></span><small id="nologo-quality-note"></small></div></div>'
      +'<div class="nologo-quality" id="nologo-quality-wrap"><label for="nologo-quality">Chất lượng video</label><select id="nologo-quality"><option value="best">Cao nhất (nguồn cung cấp)</option><option value="2160">Tối đa 4K (2160p)</option><option value="1440">Tối đa 2K (1440p)</option><option value="1080">Tối đa 1080p</option><option value="720">Tối đa 720p</option><option value="480">Tối đa 480p</option></select></div>'
      +'<button type="button" class="primary-button nologo-download" id="nologo-download-video" hidden>Tải video và lưu vào kho</button>'
      +'<button type="button" class="primary-button nologo-download" id="nologo-download-album" hidden>Tải album và lưu vào kho</button>'
      +'<button type="button" class="soft-button nologo-open-vault" id="nologo-open-vault" hidden>Mở kho Mục của NoLogo</button></div></div>'
      +'<div class="nologo-notice"><strong>Lưu trữ riêng tư trên thiết bị</strong><p>Video và ảnh được lưu nguyên dữ liệu tải về trong IndexedDB của Kho của tôi, không qua máy chủ lưu trữ của ứng dụng. Với album ZIP, Kho sẽ giải nén các ảnh/video có thể đọc; nếu không giải nén được, ZIP gốc sẽ được giữ trong nhóm Album ZIP.</p><p>Chất lượng thực tế phụ thuộc nguồn công khai TikTok/Douyin. NoLogo không tự xóa watermark.</p></div>'
      +'</section>',
      'nologo',
      ()=>{
        setNav('nologo');setScreenLayout('nologo');setPageActions('');setPageTools('');
        const urlInput=$('#nologo-url'),status=$('#nologo-status'),result=$('#nologo-result');
        let info=null;
        const setStatus=message=>{status.textContent=message;};
        $('#nologo-paste').addEventListener('click',async()=>{
          try{
            const text=await navigator.clipboard.readText();
            if(!text.trim())return setStatus('Clipboard đang trống. Hãy sao chép link rồi thử lại.');
            urlInput.value=text.trim();urlInput.focus();setStatus('Đã dán nội dung. Nhấn Phân tích liên kết để tiếp tục.');
          }catch{urlInput.focus();setStatus('Không đọc được clipboard. Hãy chạm vào ô nhập và chọn Dán.');}
        });
        $('#nologo-clear').addEventListener('click',()=>{
          urlInput.value='';info=null;result.hidden=true;$('#nologo-open-vault').hidden=true;$('#nologo-thumb').removeAttribute('src');setStatus('Đã xóa liên kết. Bạn có thể dán link mới.');
        });
        $('#nologo-analyze').addEventListener('click',async()=>{
          const url=urlInput.value.trim();
          if(!url)return setStatus('Bạn hãy dán liên kết trước nhé.');
          const button=$('#nologo-analyze');button.disabled=true;info=null;result.hidden=true;setStatus('Đang kết nối NoLogo và phân tích liên kết…');
          try{
            const response=await noLogoPost('/api/info',{url,quality:'best'});
            info=await response.json();
            $('#nologo-title').textContent=info.title||'Nội dung đã nhận diện';
            $('#nologo-platform').textContent='Nguồn: '+(info.platform||'TikTok / Douyin');
            $('#nologo-quality-note').textContent=info.note||(
              info.media_type==='photos'?'Đã tìm thấy '+(info.image_count||0)+' ảnh':
              info.media_type==='slides'?(info.slide_count||0)+' mục · '+(info.image_count||0)+' ảnh · '+(info.video_count||0)+' video':
              'Video sẵn sàng tải'
            );
            const thumb=$('#nologo-thumb');
            if(info.thumbnail&&/^https:\/\//i.test(info.thumbnail)){thumb.src=info.thumbnail;thumb.hidden=false;}else{thumb.removeAttribute('src');thumb.hidden=true;}
            const album=info.media_type==='photos'||info.media_type==='slides';
            $('#nologo-quality-wrap').hidden=album;
            $('#nologo-download-video').hidden=album;
            $('#nologo-download-album').hidden=!album;
            result.hidden=false;setStatus('Đã phân tích xong. Bạn có thể tải và lưu trực tiếp vào kho.');
          }catch(error){setStatus(error.message||'Không phân tích được liên kết.');}
          finally{button.disabled=false;}
        });
        const runDownload=async album=>{
          if(!info)return;
          const url=urlInput.value.trim();if(!url)return setStatus('Liên kết đã bị xóa. Hãy phân tích lại.');
          const button=$('#nologo-download-'+(album?'album':'video'));
          button.disabled=true;setStatus(album?'Đang tải album, giải nén và lưu vào kho…':'Đang tải video và lưu vào kho…');
          try{
            const outcome=await downloadNoLogoMedia(info,url,$('#nologo-quality').value,album);
            $('#nologo-open-vault').hidden=false;
            setStatus(outcome.message+' Bạn có thể mở kho riêng để xem tệp vừa lưu.');
            notify('NoLogo: đã xử lý xong '+outcome.count+' tệp.');
          }catch(error){setStatus(error.message||'Tải xuống thất bại.');}
          finally{button.disabled=false;}
        };
        $('#nologo-download-video').addEventListener('click',()=>runDownload(false));
        $('#nologo-download-album').addEventListener('click',()=>runDownload(true));
        $('#nologo-open-vault').addEventListener('click',()=>openVault(NOLOGO_VAULT_ID));
      }
    );
  }

  function coverCss(value,fallback){return value&&value.startsWith('data:')?'url("'+value+'")':value||fallback;}

  function musicClock(value){return clock(Number(value)||0);}
  async function getMusicItems(collectionId){
    const records=(await getAll('musicItems')).filter(item=>item.collectionId===collectionId);
    if(!records.length)return [];
    const tx=db.transaction(['musicAudio','musicArtwork'],'readonly');
    const audioStore=tx.objectStore('musicAudio'),artStore=tx.objectStore('musicArtwork');
    return Promise.all(records.map(item=>Promise.all([reqPromise(audioStore.get(item.id)),reqPromise(artStore.get(item.id))]).then(([audio,art])=>({...item,audioBlob:audio?.blob||null,artworkBlob:art?.blob||null}))));
  }
  async function putMusicItem(item,audioBlob=null,artworkBlob=null){
    const {audioBlob:discardAudio,artworkBlob:discardArt,...metadata}=item;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['musicItems','musicAudio','musicArtwork'],'readwrite');
      tx.objectStore('musicItems').put(metadata);
      if(audioBlob instanceof Blob)tx.objectStore('musicAudio').put({id:item.id,blob:audioBlob});
      if(artworkBlob instanceof Blob)tx.objectStore('musicArtwork').put({id:item.id,blob:artworkBlob});
      tx.oncomplete=()=>resolve(metadata);tx.onerror=()=>reject(tx.error||new Error('Không thể lưu dữ liệu Music.'));tx.onabort=()=>reject(tx.error||new Error('Giao dịch Music đã bị hủy.'));
    });
  }
  async function updateMusicItem(item){const {audioBlob,artworkBlob,...metadata}=item;return put('musicItems',metadata);}
  function musicArtworkUrl(item){if(!(item?.artworkBlob instanceof Blob))return '';if(!musicArtworkUrls.has(item.id))musicArtworkUrls.set(item.id,URL.createObjectURL(item.artworkBlob));return musicArtworkUrls.get(item.id);}
  function revokeMusicArtwork(id){const url=musicArtworkUrls.get(id);if(url){URL.revokeObjectURL(url);musicArtworkUrls.delete(id);}}
  function saveMusicPlaybackState(){
    if(!db||!musicPlayer.current)return;
    const value={collectionId:musicPlayer.collectionId,itemId:musicPlayer.current.id,currentTime:Number(musicAudio.currentTime)||0,shuffle:musicPlayer.shuffle,repeat:musicPlayer.repeat,volume:musicPlayer.volume,queueIds:musicPlayer.queue.map(item=>item.id)};
    void put('settings',{key:'music-player',value});
  }
  function persistMusicPlayback(force=false){
    if(!musicPlayer.current)return;
    if(!force&&Date.now()-musicLastPersistAt<12000)return;
    musicLastPersistAt=Date.now();clearTimeout(musicPersistTimer);
    if(force){saveMusicPlaybackState();return;}
    musicPersistTimer=setTimeout(saveMusicPlaybackState,500);
  }
  function updateMusicPositionState(){try{if(navigator.mediaSession?.setPositionState&&Number.isFinite(musicAudio.duration)&&musicAudio.duration>0)navigator.mediaSession.setPositionState({duration:musicAudio.duration,playbackRate:musicAudio.playbackRate,position:Math.min(musicAudio.currentTime,musicAudio.duration)});}catch{}}
  function updateMusicMediaSession(){
    const item=musicPlayer.current;if(!item||!navigator.mediaSession)return;
    try{
      if(typeof MediaMetadata==='function'){const art=item.artworkBlob?[{src:musicArtworkUrl(item),sizes:'512x512',type:item.artworkBlob.type||'image/jpeg'}]:[];navigator.mediaSession.metadata=new MediaMetadata({title:item.name||'Không rõ tên bài hát',artist:item.artist||'Nghệ sĩ chưa rõ',album:item.album||'Kho của tôi',artwork:art});}
      navigator.mediaSession.playbackState=musicAudio.paused?'paused':'playing';
    }catch(error){console.warn('Không cập nhật được màn hình khóa:',error);}
    updateMusicPositionState();
  }
  function setupMusicMediaSession(){
    if(!navigator.mediaSession?.setActionHandler)return;
    const handlers={play:()=>musicAudio.play().catch(()=>{}),pause:()=>musicAudio.pause(),previoustrack:()=>playNextMusic(-1),nexttrack:()=>playNextMusic(1),seekbackward:d=>{musicAudio.currentTime=Math.max(0,musicAudio.currentTime-(d.seekOffset||10));},seekforward:d=>{musicAudio.currentTime=Math.min(musicAudio.duration||Infinity,musicAudio.currentTime+(d.seekOffset||10));},seekto:d=>{if(Number.isFinite(d.seekTime))musicAudio.currentTime=Math.max(0,Math.min(musicAudio.duration||d.seekTime,d.seekTime));}};
    for(const [name,handler] of Object.entries(handlers)){try{navigator.mediaSession.setActionHandler(name,handler);}catch{}}
  }
  function updateMusicPlaybackUI(){
    const item=musicPlayer.current,dock=$('#music-player-dock');
    if(!item){if(dock)dock.hidden=true;document.body.classList.remove('music-dock-visible');return;}
    if(dock){
      const play=$('[data-music-dock-action="toggle"]',dock);if(play)play.textContent=musicAudio.paused?'▶':'Ⅱ';
      const bar=$('.music-mini-progress-fill',dock);if(bar)bar.style.width=(musicAudio.duration?Math.min(100,musicAudio.currentTime/musicAudio.duration*100):0)+'%';
      const time=$('[data-music-mini-time]',dock);if(time)time.textContent=musicClock(musicAudio.currentTime)+' / '+musicClock(musicAudio.duration||item.duration||0);
    }
    const progress=$('#music-full-progress');if(progress&&musicAudio.duration)progress.value=String(Math.round(musicAudio.currentTime/musicAudio.duration*1000));
    const elapsed=$('#music-full-elapsed');if(elapsed)elapsed.textContent=musicClock(musicAudio.currentTime);
    const duration=$('#music-full-duration');if(duration)duration.textContent=musicClock(musicAudio.duration||item.duration||0);
    const volume=$('#music-full-volume');if(volume)volume.value=String(Math.round(musicPlayer.volume*100));
    const play=$('[data-action="music-toggle-play"]');if(play)play.textContent=musicAudio.paused?'▶':'Ⅱ';
    const shuffle=$('[data-action="music-toggle-shuffle"]');if(shuffle)shuffle.classList.toggle('is-active',musicPlayer.shuffle);
    const repeat=$('[data-action="music-toggle-repeat"]');if(repeat){repeat.classList.toggle('is-active',musicPlayer.repeat!=='off');repeat.textContent=musicPlayer.repeat==='one'?'↻¹':'↻';}
  }
  function renderMusicDock(){
    const dock=$('#music-player-dock');if(!dock)return;const item=musicPlayer.current;
    if(!item||route.page==='music-player'||musicDockDismissed||!musicDockSessionEnabled){dock.hidden=true;document.body.classList.remove('music-dock-visible');return;}
    const art=musicArtworkUrl(item),picture=art?'<img src="'+esc(art)+'" alt="">':'<span class="music-art-fallback">♫</span>';
    dock.innerHTML='<button class="music-mini-main" type="button" data-action="music-open-player"><span class="music-mini-art">'+picture+'</span><span class="music-mini-copy"><strong>'+esc(item.name)+'</strong><small>'+esc(item.artist||'Nghệ sĩ chưa rõ')+'</small><span class="music-mini-time" data-music-mini-time>0:00 / '+musicClock(item.duration||0)+'</span></span></button><button class="music-mini-control" type="button" data-music-dock-action="toggle" aria-label="Phát hoặc tạm dừng">'+(musicAudio.paused?'▶':'Ⅱ')+'</button><button class="music-mini-control" type="button" data-music-dock-action="previous" aria-label="Bài trước" title="Bài trước">|«</button><button class="music-mini-control" type="button" data-music-dock-action="next" aria-label="Bài tiếp theo" title="Bài tiếp theo">»|</button><button class="music-mini-hide" type="button" data-music-dock-action="hide" aria-label="Ẩn thanh phát nhạc" title="Ẩn thanh phát nhạc">×</button><div class="music-mini-progress"><span class="music-mini-progress-fill"></span></div>';
    dock.hidden=false;document.body.classList.add('music-dock-visible');updateMusicPlaybackUI();
  }
  async function stopMusicAndCloseDock(){
    // Stop first, synchronously in the X button's tap handler.
    musicDockDismissed=true;
    musicAudio.pause();
    try{musicAudio.currentTime=0;}catch{}
    musicAudio.removeAttribute('src');
    musicAudio.load();
    if(musicPlayer.audioUrl)URL.revokeObjectURL(musicPlayer.audioUrl);
    musicPlayer.audioUrl='';
    musicPlayer.current=null;
    musicPlayer.collectionId=null;
    musicPlayer.queue=[];
    musicPlayer.index=-1;
    musicPlayer.restoreTime=null;
    musicPlayer.shuffle=false;
    musicPlayer.repeat='off';
    if(navigator.mediaSession){
      try{navigator.mediaSession.metadata=null;}catch{}
      try{navigator.mediaSession.playbackState='none';}catch{}
    }
    updateMusicPlaybackUI();
    renderMusicDock();
    try{
      await del('settings','music-player');
      notify('Đã dừng nhạc và đóng thanh phát.');
    }catch(error){
      console.error('Không xóa được trạng thái Music đã lưu:',error);
      notify('Đã dừng nhạc. Không xóa được trạng thái phát đã lưu.');
    }
  }
  function playMusicTrack(item,queue,index){
    if(!item)return;if(!(item.audioBlob instanceof Blob)){notify('Không tìm thấy file nhạc gốc.');return;}
    musicDockSessionEnabled=true;
    musicDockDismissed=false;
    if(musicPlayer.current?.id===item.id&&musicPlayer.audioUrl){musicAudio.play().catch(()=>notify('Hãy chạm lại nút phát để tiếp tục.'));return;}
    musicAudio.pause();if(musicPlayer.audioUrl)URL.revokeObjectURL(musicPlayer.audioUrl);
    musicPlayer.current=item;musicPlayer.collectionId=item.collectionId;musicPlayer.queue=queue?.length?queue:[item];musicPlayer.index=Math.max(0,index??musicPlayer.queue.findIndex(entry=>entry.id===item.id));musicPlayer.restoreTime=null;
    musicPlayer.audioUrl=URL.createObjectURL(item.audioBlob);musicAudio.volume=musicPlayer.volume;musicAudio.src=musicPlayer.audioUrl;musicAudio.load();
    if(route.page==='music-player')void renderMusicPlayerPage();else renderMusicDock();
    updateMusicMediaSession();
    musicAudio.play().then(()=>{updateMusicPlaybackUI();updateMusicMediaSession();persistMusicPlayback(true);}).catch(error=>{console.warn('Music playback failed:',error);notify('Trình duyệt không phát được định dạng này. File gốc vẫn được giữ nguyên.');updateMusicPlaybackUI();});
  }
  function playNextMusic(direction=1){
    const queue=musicPlayer.queue;if(!queue.length||!musicPlayer.current)return;
    if(direction<0){if(musicAudio.currentTime>3){musicAudio.currentTime=0;return;}const previous=Math.max(0,musicPlayer.index-1);playMusicTrack(queue[previous],queue,previous);return;}
    let next=musicPlayer.index+1;
    if(musicPlayer.shuffle&&queue.length>1){const candidates=queue.map((item,index)=>index).filter(index=>index!==musicPlayer.index);next=candidates[Math.floor(Math.random()*candidates.length)];}
    else if(next>=queue.length){if(musicPlayer.repeat==='all')next=0;else{musicAudio.pause();musicAudio.currentTime=0;return;}}
    if(next>=0&&next<queue.length)playMusicTrack(queue[next],queue,next);
  }
  async function renderMusicPlayerPage(){
    const item=musicPlayer.current;if(!item){notify('Chưa có bài nhạc đang phát.');return renderMusicHome();}
    const art=musicArtworkUrl(item),image=art?'<img src="'+esc(art)+'" alt="">':'<div class="music-art-large-fallback">♫</div>';
    const queue=musicPlayer.queue.map((entry,index)=>'<button class="music-queue-row '+(entry.id===item.id?'is-current':'')+'" data-action="music-play-queue-item" data-index="'+index+'"><span class="music-queue-index">'+(entry.id===item.id?'♫':index+1)+'</span><span class="music-queue-copy"><strong>'+esc(entry.name)+'</strong><small>'+esc(entry.artist||'Nghệ sĩ chưa rõ')+'</small></span><small>'+musicClock(entry.duration||0)+'</small></button>').join('');
    beginNavigation();
    route={page:'music-player'};
    await renderMainContent(pageHead('Đang phát','music-collection')+'<section class="music-now-playing"><div class="music-art-large">'+image+'</div><div class="music-now-meta"><div><h2>'+esc(item.name)+'</h2><p>'+esc(item.artist||'Nghệ sĩ chưa rõ')+(item.album?' · '+esc(item.album):'')+'</p></div><button class="music-item-menu-button" data-action="music-item-menu" data-id="'+esc(item.id)+'">⋯</button></div><input id="music-full-progress" class="music-progress-range" type="range" min="0" max="1000" value="0"><div class="music-progress-labels"><small id="music-full-elapsed">0:00</small><small id="music-full-duration">'+musicClock(item.duration||0)+'</small></div><div class="music-player-controls"><button class="music-mode-button '+(musicPlayer.shuffle?'is-active':'')+'" data-action="music-toggle-shuffle">⤨</button><button class="music-skip-button" data-action="music-previous">|◀</button><button class="music-play-button" data-action="music-toggle-play">'+(musicAudio.paused?'▶':'Ⅱ')+'</button><button class="music-skip-button" data-action="music-next">▶|</button><button class="music-mode-button '+(musicPlayer.repeat!=='off'?'is-active':'')+'" data-action="music-toggle-repeat">'+(musicPlayer.repeat==='one'?'↻¹':'↻')+'</button></div><label class="music-volume-row"><span>Âm lượng</span><input id="music-full-volume" type="range" min="0" max="100" value="'+Math.round(musicPlayer.volume*100)+'" aria-label="Âm lượng nhạc"></label></section><section class="music-queue-section"><div class="section-heading"><h2>Danh sách phát</h2><span class="count">'+musicPlayer.queue.length+' bài</span></div><div class="music-queue-list">'+queue+'</div></section>','music-player',()=>{setNav('music');setScreenLayout('music-player');setPageTools('');setPageActions('');updateMusicPlaybackUI();});
  }
  function createMusicCollection(type){
    const links=type==='links';showSheet(links?'Tạo mục Link nhạc':'Tạo mục Trình phát nhạc','<label class="form-label">Tên mục</label><input class="form-field" id="new-music-name" maxlength="48" placeholder="'+(links?'Ví dụ: Nhạc YouTube':'Ví dụ: Nhạc yêu thích')+'"><label class="form-label">Biểu tượng</label><input class="form-field" id="new-music-icon" maxlength="4" value="'+(links?'🔗':'♫')+'"><button class="primary-button" id="confirm-new-music" style="width:100%">Tạo mục</button>');
    guardClick($('#confirm-new-music'),async()=>{const name=$('#new-music-name').value.trim();if(!name)return notify('Hãy nhập tên mục.');const all=await getAll('musicCollections');await put('musicCollections',{id:uid(),name,type,icon:$('#new-music-icon').value.trim()||(links?'🔗':'♫'),createdAt:Date.now(),order:all.length,sortMode:'newest'});closeSheet();await renderMusicHome();});
  }
  async function deleteMusicItem(item){
    if(musicPlayer.current?.id===item.id){musicAudio.pause();musicAudio.removeAttribute('src');musicAudio.load();if(musicPlayer.audioUrl)URL.revokeObjectURL(musicPlayer.audioUrl);musicPlayer.audioUrl='';musicPlayer.current=null;musicPlayer.queue=[];musicPlayer.index=-1;musicPlayer.collectionId=null;await del('settings','music-player');renderMusicDock();}
    else musicPlayer.queue=musicPlayer.queue.filter(entry=>entry.id!==item.id);
    await Promise.all([del('musicItems',item.id),del('musicAudio',item.id),del('musicArtwork',item.id)]);revokeMusicArtwork(item.id);persistMusicPlayback(true);
  }
  async function deleteMusicCollection(collection){
    const items=await getMusicItems(collection.id);
    if(musicPlayer.collectionId===collection.id){musicAudio.pause();musicAudio.removeAttribute('src');musicAudio.load();if(musicPlayer.audioUrl)URL.revokeObjectURL(musicPlayer.audioUrl);musicPlayer.audioUrl='';musicPlayer.current=null;musicPlayer.queue=[];musicPlayer.index=-1;musicPlayer.collectionId=null;await del('settings','music-player');renderMusicDock();}
    for(const item of items){await Promise.all([del('musicItems',item.id),del('musicAudio',item.id),del('musicArtwork',item.id)]);revokeMusicArtwork(item.id);}await del('musicCollections',collection.id);
  }
  async function getMusicHomeAppearance(){
    const saved=await get('settings','music-home');
    return saved?.value&&typeof saved.value==='object'?saved.value:{};
  }
  async function saveMusicHomeAppearance(patch){
    const current=await getMusicHomeAppearance();
    const value={...current,...patch};
    await put('settings',{key:'music-home',value});
    return value;
  }
  function openMusicImagePicker(onImageSaved,successMessage){
    const picker=$('#image-picker');
    if(!picker)return notify('Không tìm thấy bộ chọn ảnh.');
    closeSheet();
    picker.onchange=async()=>{
      const file=picker.files?.[0];picker.value='';
      if(!file)return;
      if(!file.type.startsWith('image/'))return notify('Vui lòng chọn một tệp hình ảnh.');
      try{const data=await fileToDataURL(file);await onImageSaved(data);await renderMusicHome();notify(successMessage);}
      catch(error){console.error('Music image update failed:',error);notify('Không thể cập nhật hình ảnh. Hãy thử ảnh khác.');}
    };
    picker.value='';
    picker.click();
  }
  function showMusicHomeMenu(){
    showSheet('Tùy chỉnh thẻ Music',
      '<button class="sheet-action" data-music-home-action="details">✎　Sửa mô tả</button>'+
      '<button class="sheet-action" data-music-home-action="icon">♫　Thay icon</button>'+
      '<button class="sheet-action" data-music-home-action="icon-image">▣　Chọn ảnh làm icon</button>'+
      '<button class="sheet-action" data-music-home-action="cover">▧　Thay ảnh nền</button>'+
      '<button class="sheet-action" data-music-home-action="clear-icon-image">⌫　Bỏ ảnh icon</button>'+
      '<button class="sheet-action" data-music-home-action="clear-cover">⌫　Bỏ ảnh nền</button>');
  }
  async function editMusicHomeAppearance(action){
    if(action==='cover')return openMusicImagePicker(data=>saveMusicHomeAppearance({cover:data}),'Đã thay ảnh nền thẻ Music.');
    if(action==='icon-image')return openMusicImagePicker(data=>saveMusicHomeAppearance({iconImage:data}),'Đã thay ảnh icon Music.');
    const appearance=await getMusicHomeAppearance();
    if(action==='details'){
      showSheet('Sửa mô tả Music','<label class="form-label">Mô tả hiển thị</label><textarea class="form-field" id="music-home-description" maxlength="180" rows="3" placeholder="Viết một dòng giới thiệu cho khu vực Music...">'+esc(appearance.description??'Không gian âm nhạc riêng của bạn')+'</textarea><button class="primary-button" id="save-music-home-description" style="width:100%">Lưu mô tả</button>');
      $('#save-music-home-description').onclick=async()=>{await saveMusicHomeAppearance({description:$('#music-home-description').value.trim()});closeSheet();await renderMusicHome();notify('Đã cập nhật mô tả Music.');};
      return;
    }
    if(action==='icon'){
      showSheet('Thay icon Music','<label class="form-label">Biểu tượng (emoji hoặc ký tự)</label><input class="form-field" id="music-home-icon" maxlength="8" value="'+esc(appearance.icon||'♫')+'"><button class="primary-button" id="save-music-home-icon" style="width:100%">Lưu icon</button>');
      $('#save-music-home-icon').onclick=async()=>{await saveMusicHomeAppearance({icon:$('#music-home-icon').value.trim()||'♫',iconImage:''});closeSheet();await renderMusicHome();notify('Đã cập nhật icon Music.');};
      return;
    }
    if(action==='clear-cover'||action==='clear-icon-image'){
      await saveMusicHomeAppearance(action==='clear-cover'?{cover:''}:{iconImage:''});closeSheet();await renderMusicHome();
      notify(action==='clear-cover'?'Đã bỏ ảnh nền Music.':'Đã bỏ ảnh icon Music.');
    }
  }
  async function editMusicCollectionAppearance(id,action){
    if(action==='cover'||action==='icon-image'){
      return openMusicImagePicker(async data=>{
        const collection=await get('musicCollections',id);if(!collection)return;
        if(action==='cover')collection.cover=data;else collection.iconImage=data;
        await put('musicCollections',collection);
      },action==='cover'?'Đã thay ảnh nền mục.':'Đã cập nhật icon mục.');
    }
    const collection=await get('musicCollections',id);if(!collection)return;
    if(action==='details'){
      showSheet('Sửa mục Music','<label class="form-label">Tên mục</label><input class="form-field" id="edit-music-name" maxlength="48" value="'+esc(collection.name)+'"><label class="form-label">Mô tả ngắn</label><textarea class="form-field" id="edit-music-description" maxlength="120" rows="2" placeholder="Mô tả mục này...">'+esc(collection.description||'')+'</textarea><button class="primary-button" id="save-music-collection" style="width:100%">Lưu thay đổi</button>');
      $('#save-music-collection').onclick=async()=>{collection.name=$('#edit-music-name').value.trim()||collection.name;collection.description=$('#edit-music-description').value.trim();await put('musicCollections',collection);closeSheet();await renderMusicHome();notify('Đã cập nhật mục Music.');};
      return;
    }
    if(action==='icon'){
      showSheet('Thay icon mục','<label class="form-label">Biểu tượng (emoji hoặc ký tự)</label><input class="form-field" id="edit-music-icon" maxlength="8" value="'+esc(collection.icon||'♫')+'"><button class="primary-button" id="save-music-icon" style="width:100%">Lưu icon</button>');
      $('#save-music-icon').onclick=async()=>{collection.icon=$('#edit-music-icon').value.trim()||'♫';collection.iconImage='';await put('musicCollections',collection);closeSheet();await renderMusicHome();notify('Đã cập nhật icon mục.');};
      return;
    }
    if(action==='clear-cover'||action==='clear-icon-image'){
      if(action==='clear-cover')collection.cover='';else collection.iconImage='';
      await put('musicCollections',collection);closeSheet();await renderMusicHome();
      notify(action==='clear-cover'?'Đã bỏ ảnh nền mục.':'Đã bỏ ảnh icon mục.');
    }
  }
  async function showMusicCollectionMenu(id){
    const collection=await get('musicCollections',id);if(!collection)return;
    const target=' data-music-collection-id="'+esc(id)+'"';
    showSheet(collection.name,
      '<button class="sheet-action" data-music-collection-action="details"'+target+'>✎　Sửa tên và mô tả</button>'+
      '<button class="sheet-action" data-music-collection-action="icon"'+target+'>♫　Thay icon</button>'+
      '<button class="sheet-action" data-music-collection-action="icon-image"'+target+'>▣　Chọn ảnh làm icon</button>'+
      '<button class="sheet-action" data-music-collection-action="cover"'+target+'>▧　Thay ảnh nền</button>'+
      '<button class="sheet-action" data-music-collection-action="clear-icon-image"'+target+'>⌫　Bỏ ảnh icon</button>'+
      '<button class="sheet-action" data-music-collection-action="clear-cover"'+target+'>⌫　Bỏ ảnh nền</button>'+
      '<button class="sheet-action danger" data-music-collection-action="delete"'+target+'>⌫　Xóa mục và nội dung</button>');
  }
  function musicPlatform(url){try{const host=new URL(url).hostname.toLowerCase();if(host.includes('youtube')||host==='youtu.be')return 'YouTube';if(host.includes('spotify'))return 'Spotify';if(host.includes('soundcloud'))return 'SoundCloud';if(host.includes('music.apple'))return 'Apple Music';return host.replace(/^www[.]/,'');}catch{return 'Khác';}}
  function copyMusicLink(url){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url).then(()=>notify('Đã sao chép link.'),()=>notify('Không sao chép được link.'));else notify('Trình duyệt không hỗ trợ sao chép link tự động.');}
  function editMusicLink(collectionId,item=null){
    const editing=!!item;showSheet(editing?'Sửa link nhạc':'Lưu link nhạc','<label class="form-label">Tên hiển thị</label><input class="form-field" id="music-link-name" maxlength="140" value="'+esc(item?.name||'')+'"><label class="form-label">Đường link</label><input class="form-field" id="music-link-url" inputmode="url" placeholder="https://..." value="'+esc(item?.url||'')+'"><label class="form-label">Ghi chú</label><input class="form-field" id="music-link-note" maxlength="180" value="'+esc(item?.note||'')+'"><button class="primary-button" id="save-music-link" style="width:100%">Lưu link</button>');
    guardClick($('#save-music-link'),async()=>{const url=$('#music-link-url').value.trim();let parsed;try{parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error();}catch{return notify('Link phải bắt đầu bằng http:// hoặc https://.');}const record=item||{id:uid(),collectionId,kind:'link',createdAt:Date.now(),order:(await getMusicItems(collectionId)).length};record.name=$('#music-link-name').value.trim()||parsed.hostname;record.url=url;record.note=$('#music-link-note').value.trim();record.platform=musicPlatform(url);await updateMusicItem(record);closeSheet();await renderMusicCollection(collectionId);notify(editing?'Đã cập nhật link.':'Đã lưu link.');});
  }
  function editMusicAudio(item){
    showSheet('Thông tin bài hát','<label class="form-label">Tên bài hát</label><input class="form-field" id="music-track-name" maxlength="160" value="'+esc(item.name)+'"><label class="form-label">Nghệ sĩ</label><input class="form-field" id="music-track-artist" maxlength="120" value="'+esc(item.artist||'')+'"><label class="form-label">Album</label><input class="form-field" id="music-track-album" maxlength="120" value="'+esc(item.album||'')+'"><label class="form-label">Ghi chú</label><input class="form-field" id="music-track-note" maxlength="180" value="'+esc(item.note||'')+'"><button class="primary-button" id="save-music-track" style="width:100%">Lưu thông tin</button><button class="sheet-action" id="change-music-artwork">▧　Thay ảnh bìa</button><button class="sheet-action danger" id="delete-music-track">⌫　Xóa bài nhạc vĩnh viễn</button>');
    $('#save-music-track').onclick=async()=>{item.name=$('#music-track-name').value.trim()||item.name;item.artist=$('#music-track-artist').value.trim();item.album=$('#music-track-album').value.trim();item.note=$('#music-track-note').value.trim();await updateMusicItem(item);if(musicPlayer.current?.id===item.id){musicPlayer.current={...musicPlayer.current,...item};updateMusicMediaSession();renderMusicDock();}closeSheet();await renderMusicCollection(item.collectionId);};
    $('#change-music-artwork').onclick=()=>{const picker=$('#music-artwork-picker');picker.onchange=async()=>{const file=picker.files?.[0];picker.value='';if(!file)return;if(!file.type.startsWith('image/'))return notify('Ảnh bìa phải là hình ảnh.');await put('musicArtwork',{id:item.id,blob:file});item.artworkBlob=file;revokeMusicArtwork(item.id);if(musicPlayer.current?.id===item.id){musicPlayer.current.artworkBlob=file;updateMusicMediaSession();renderMusicDock();}closeSheet();await renderMusicCollection(item.collectionId);};picker.click();};
    $('#delete-music-track').onclick=()=>{showSheet('Xóa bài nhạc vĩnh viễn?','<p>'+esc(item.name)+'</p><p>File gốc và ảnh bìa sẽ bị xóa khỏi thiết bị, không thể khôi phục.</p><button class="primary-button danger" id="confirm-delete-music-track" style="width:100%">Xóa vĩnh viễn</button>');$('#confirm-delete-music-track').onclick=async()=>{await deleteMusicItem(item);closeSheet();await renderMusicCollection(item.collectionId);notify('Đã xóa bài nhạc.');};};
  }
  async function showMusicItemMenu(id){
    const metadata=await get('musicItems',id);if(!metadata)return;
    let item=metadata;
    if(metadata.kind==='audio'){
      const [audio,art]=await Promise.all([get('musicAudio',id),get('musicArtwork',id)]);
      item={...metadata,audioBlob:audio?.blob||null,artworkBlob:art?.blob||null};
      return editMusicAudio(item);
    }
    showSheet(item.name,'<p>'+esc(item.platform||'Link nhạc')+'</p><button class="sheet-action" id="copy-music-link">▢　Sao chép link</button><button class="sheet-action" id="edit-music-link">✎　Sửa thông tin</button><button class="sheet-action danger" id="delete-music-link">⌫　Xóa link vĩnh viễn</button>');
    $('#copy-music-link').onclick=()=>copyMusicLink(item.url);$('#edit-music-link').onclick=()=>editMusicLink(item.collectionId,item);
    $('#delete-music-link').onclick=()=>{showSheet('Xóa link nhạc vĩnh viễn?','<p>'+esc(item.name)+'</p><button class="primary-button danger" id="confirm-delete-music-link" style="width:100%">Xóa vĩnh viễn</button>');$('#confirm-delete-music-link').onclick=async()=>{await del('musicItems',item.id);closeSheet();await renderMusicCollection(item.collectionId);};};
  }
  function addMusicFiles(files){
    if(!currentMusicCollection||currentMusicCollection.type!=='player'||!files?.length)return;
    const collectionId=currentMusicCollection.id;
    (async()=>{
      let count=0,order=(await getMusicItems(collectionId)).length;
      for(const file of files){
        if(!file.size)continue;
        const ext=(file.name.split('.').pop()||'').toLowerCase();
        const fallbackMime=({mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',flac:'audio/flac',ogg:'audio/ogg',opus:'audio/opus',aiff:'audio/aiff',aif:'audio/aiff',alac:'audio/mp4',wma:'audio/x-ms-wma'})[ext];
        const supported=(file.type||'').startsWith('audio/')||!!fallbackMime;
        if(!supported)continue;
        const mime=(!file.type||file.type==='application/octet-stream')?(fallbackMime||file.type||'application/octet-stream'):file.type;
        const id=uid();
        await putMusicItem({
          id,collectionId,kind:'audio',name:file.name.replace(/\.[^.]+$/,''),filename:file.name,
          artist:'',album:'',mime,size:file.size,createdAt:Date.now(),order:order++,duration:null,note:''
        },file.slice(0,file.size,mime));
        count++;
      }
      const stillThere=()=>route.page==='music-collection'&&currentMusicCollection?.id===collectionId;
      if(stillThere())await renderMusicCollection(collectionId);
      notify(count?'Đã thêm '+count+' bài nhạc.':'Không có file âm thanh phù hợp.');
    })().catch(async error=>{
      console.error('Music import failed:',error);
      try{if(route.page==='music-collection'&&currentMusicCollection?.id===collectionId)await renderMusicCollection(collectionId);}catch{}
      notify(error?.name==='QuotaExceededError'
        ?'Thiết bị đã hết dung lượng lưu trữ dành cho ứng dụng. Một số bài có thể đã được thêm; hãy kiểm tra danh sách.'
        :error.message||'Không thể thêm nhạc. Hãy kiểm tra dung lượng thiết bị.');
    });
  }
  async function enableMusicCollectionSorting(container){
    if(!container)return;
    let timer=null,dragged=null,pointerId=null,startX=0,startY=0;
    const cleanup=()=>{
      clearTimeout(timer);
      document.removeEventListener('pointermove',move);
      document.removeEventListener('pointerup',up);
      document.removeEventListener('pointercancel',up);
      dragged?.classList.remove('order-dragging');
      dragged=null;pointerId=null;
    };
    const move=event=>{
      if(event.pointerId!==pointerId)return;
      if(!dragged){
        if(Math.hypot(event.clientX-startX,event.clientY-startY)>10)clearTimeout(timer);
        return;
      }
      event.preventDefault();
      const over=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-sort-id]');
      if(!over||over===dragged||over.parentElement!==container||isSliding(over))return;
      const rect=over.getBoundingClientRect();
      const sameRow=event.clientY>=rect.top&&event.clientY<=rect.bottom;
      const before=sameRow?event.clientX<rect.left+rect.width/2:event.clientY<rect.top+rect.height/2;
      moveSortItem(container,dragged,before?over:over.nextSibling);
    };
    const up=async event=>{
      if(event.pointerId!==pointerId)return;
      const ids=dragged?[...container.children].map(node=>node.dataset.sortId).filter(Boolean):[];
      const changed=!!dragged;cleanup();if(!changed)return;
      suppressMediaClick=true;setTimeout(()=>{suppressMediaClick=false;},500);
      try{
        const all=await getAll('musicCollections'),map=new Map(all.map(item=>[item.id,item]));
        for(let i=0;i<ids.length;i++){const item=map.get(ids[i]);if(item){item.order=i;await put('musicCollections',item);}}
        musicCollectionSorting=false;await renderMusicHome();notify('Đã lưu thứ tự các mục Music.');
      }catch(error){console.error(error);notify('Không lưu được thứ tự Music.');await renderMusicHome();}
    };
    container.addEventListener('pointerdown',event=>{
      const card=event.target.closest('[data-sort-id]');
      if(!card||event.button>0||event.target.closest('[data-action="music-collection-menu"]'))return;
      pointerId=event.pointerId;startX=event.clientX;startY=event.clientY;
      timer=setTimeout(()=>{dragged=card;dragged.classList.add('order-dragging');suppressMediaClick=true;if(navigator.vibrate)navigator.vibrate(18);},330);
      document.addEventListener('pointermove',move,{passive:false});
      document.addEventListener('pointerup',up);
      document.addEventListener('pointercancel',up);
    });
  }
  async function enableMusicItemSorting(container){
    if(!container)return;let timer=null,dragged=null,pointerId=null,startY=0;
    const cleanup=()=>{clearTimeout(timer);document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);dragged?.classList.remove('order-dragging');dragged=null;pointerId=null;};
    const move=event=>{if(event.pointerId!==pointerId)return;if(!dragged){if(Math.abs(event.clientY-startY)>10)clearTimeout(timer);return;}event.preventDefault();const over=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-sort-id]');if(!over||over===dragged||over.parentElement!==container||isSliding(over))return;const rect=over.getBoundingClientRect();moveSortItem(container,dragged,event.clientY<rect.top+rect.height/2?over:over.nextSibling);};
    const up=async event=>{if(event.pointerId!==pointerId)return;const ids=dragged?[...container.children].map(node=>node.dataset.sortId).filter(Boolean):[],changed=!!dragged;cleanup();if(!changed)return;suppressMediaClick=true;setTimeout(()=>{suppressMediaClick=false;},500);const all=await getAll('musicItems'),map=new Map(all.map(item=>[item.id,item]));for(let i=0;i<ids.length;i++){const item=map.get(ids[i]);if(item){item.order=i;await put('musicItems',item);}}currentMusicCollection.sortMode='manual';await put('musicCollections',currentMusicCollection);musicItemSorting=false;await renderMusicCollection(currentMusicCollection.id);};
    container.addEventListener('pointerdown',event=>{const row=event.target.closest('[data-sort-id]');if(!row||event.button>0||event.target.closest('.music-item-menu-button'))return;pointerId=event.pointerId;startY=event.clientY;timer=setTimeout(()=>{dragged=row;dragged.classList.add('order-dragging');suppressMediaClick=true;if(navigator.vibrate)navigator.vibrate(18);},320);document.addEventListener('pointermove',move,{passive:false});document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);});
  }
  async function renderMusicHome(){
    const ticket=beginNavigation();
    route={page:'music'};musicDockSessionEnabled=true;musicDockDismissed=false;currentMusicCollection=null;musicItemsInView=[];musicItemSorting=false;
    const collections=(await getAll('musicCollections')).sort((a,b)=>(a.order??0)-(b.order??0)),items=await getAll('musicItems');
    if(isStaleNavigation(ticket))return;
    const appearance=await getMusicHomeAppearance();
    if(isStaleNavigation(ticket))return;
    const cards=collections.map(collection=>{
      const count=items.filter(item=>item.collectionId===collection.id).length,links=collection.type==='links';
      const cover=esc(coverCss(collection.cover,'linear-gradient(145deg,#292b3c,#171722)'));
      const icon=collection.iconImage?'<img src="'+esc(collection.iconImage)+'" alt="">':esc(collection.icon||(links?'🔗':'♫'));
      const description=collection.description?'<small class="music-collection-desc">'+esc(collection.description)+'</small>':'';
      return '<div class="vault-card music-collection-card" data-sort-id="'+esc(collection.id)+'" style="--cover:'+cover+'">'+
        '<button class="vault-card-open" data-action="open-music-collection" data-id="'+esc(collection.id)+'">'+
        '<span class="card-icon">'+icon+'</span>'+
        '<span class="vault-info"><span class="vault-name">'+esc(collection.name)+'</span>'+
        '<span class="vault-meta">'+count+(links?' liên kết':' bài hát')+'</span>'+description+'</span></button>'+
        '<button class="music-collection-menu" data-action="music-collection-menu" data-id="'+esc(collection.id)+'" aria-label="Tùy chỉnh '+esc(collection.name)+'">⋯</button></div>';
    }).join('')||'<div class="empty-state"><div class="empty-icon">♫</div><strong>Music đang trống</strong><p>Tạo mục Trình phát nhạc để nghe nhạc hoặc Link nhạc để lưu đường dẫn yêu thích.</p></div>';
    const heroCover=esc(coverCss(appearance.cover,'linear-gradient(135deg,rgba(87,68,122,.95),rgba(33,35,57,.98))'));
    const heroIcon=appearance.iconImage?'<img src="'+esc(appearance.iconImage)+'" alt="">':esc(appearance.icon||'♫');
    const heroDescription=esc(appearance.description??'Không gian âm nhạc riêng của bạn');
    await renderMainContent('<section class="music-hero" style="--music-hero-cover:'+heroCover+'"><button class="music-hero-menu" data-action="music-home-menu" aria-label="Tùy chỉnh thẻ Music">⋯</button><div class="music-hero-icon">'+heroIcon+'</div><h1>Music</h1><p>'+heroDescription+'</p></section><div class="section-heading"><h2>Các mục của bạn</h2><div class="heading-actions"><span class="count">'+collections.length+' mục</span><button class="soft-button card-sort-toggle" data-action="toggle-music-collection-sorting">'+(musicCollectionSorting?'✓ Xong':'⇅ Sắp xếp')+'</button></div></div>'+(musicCollectionSorting?'<p class="card-sort-hint">Giữ một mục rồi kéo đến vị trí bạn muốn</p>':'')+'<div class="vault-grid" id="music-collection-grid">'+cards+'</div>','music',()=>{setNav('music');setScreenLayout('music');setPageTools('');setPageActions('<div class="music-home-actions"><button class="primary-button page-action-button" data-action="create-music-player">＋ Trình phát nhạc</button><button class="soft-button page-action-button" data-action="create-music-links">＋ Link nhạc</button></div>');if(musicCollectionSorting)enableMusicCollectionSorting($('#music-collection-grid'));});
  }
  async function renderMusicCollection(id){
    const ticket=beginNavigation();
    const collection=await get('musicCollections',id);if(isStaleNavigation(ticket))return;if(!collection)return renderMusicHome();currentMusicCollection=collection;route={page:'music-collection'};musicCollectionSorting=false;
    const records=await getMusicItems(id);if(isStaleNavigation(ticket))return;
    const sort=musicItemSorting?'manual':(collection.sortMode||'newest');
    const items=[...records].sort((a,b)=>sort==='oldest'?a.createdAt-b.createdAt:sort==='name-az'?a.name.localeCompare(b.name,'vi'):sort==='name-za'?b.name.localeCompare(a.name,'vi'):sort==='manual'?(a.order??0)-(b.order??0):b.createdAt-a.createdAt);
    musicItemsInView=items;const links=collection.type==='links';
    const rows=items.map((item,index)=>{
      if(links)return '<div class="music-item-row" data-sort-id="'+esc(item.id)+'"><button class="music-row-main" data-action="music-edit-link" data-id="'+esc(item.id)+'"><span class="music-link-icon">↗</span><span class="music-row-copy"><strong>'+esc(item.name)+'</strong><small>'+esc(item.platform||'Link')+' · '+esc(item.url)+'</small>'+(item.note?'<small>'+esc(item.note)+'</small>':'')+'</span></button><button class="music-item-menu-button" data-action="music-item-menu" data-id="'+esc(item.id)+'">⋯</button></div>';
      const art=musicArtworkUrl(item),picture=art?'<img src="'+esc(art)+'" alt="">':'<span>♫</span>';
      return '<div class="music-item-row" data-sort-id="'+esc(item.id)+'"><button class="music-row-main" data-action="music-play-item" data-index="'+index+'"><span class="music-track-art">'+picture+'</span><span class="music-row-copy"><strong>'+esc(item.name)+'</strong><small>'+esc(item.artist||'Nghệ sĩ chưa rõ')+(item.album?' · '+esc(item.album):'')+'</small></span><small class="music-row-duration">'+musicClock(item.duration||0)+'</small></button><button class="music-item-menu-button" data-action="music-item-menu" data-id="'+esc(item.id)+'">⋯</button></div>';
    }).join('')||'<div class="empty-state"><div class="empty-icon">'+(links?'🔗':'♫')+'</div><strong>Chưa có '+(links?'đường link':'bài nhạc')+'</strong><p>'+(links?'Lưu đường dẫn bạn muốn tìm lại sau.':'Thêm file âm thanh để bắt đầu nghe nhạc.')+'</p></div>';
    await renderMainContent(pageHead(collection.name,'music','<button class="icon-button" data-action="music-collection-menu" data-id="'+esc(id)+'">⋯</button>')+'<div class="music-collection-summary"><span>'+esc(collection.icon||(links?'🔗':'♫'))+'</span><div><strong>'+esc(collection.name)+'</strong><small>'+items.length+(links?' liên kết':' bài hát')+'</small></div></div><div class="music-list-toolbar"><select class="select-control" id="music-item-sort"><option value="newest" '+(sort==='newest'?'selected':'')+'>Mới nhất</option><option value="oldest" '+(sort==='oldest'?'selected':'')+'>Cũ nhất</option><option value="name-az" '+(sort==='name-az'?'selected':'')+'>Tên A–Z</option><option value="name-za" '+(sort==='name-za'?'selected':'')+'>Tên Z–A</option><option value="manual" '+(sort==='manual'?'selected':'')+'>Thủ công</option></select>'+(links?'':'<button class="soft-button" data-action="music-play-all">▶ Phát tất cả</button>')+'<button class="soft-button" data-action="music-toggle-item-sorting">'+(musicItemSorting?'✓ Xong':'⇅ Sắp xếp')+'</button></div><div class="music-list" id="music-item-list">'+rows+'</div>','music-collection:'+id,()=>{setNav('music');setScreenLayout('music-collection');setPageTools('');setPageActions(links?'<button class="primary-button page-action-button" data-action="add-music-link">＋ Lưu link nhạc</button>':'<button class="primary-button page-action-button" data-action="add-music-audio">＋ Thêm nhạc</button>');if(musicItemSorting)enableMusicItemSorting($('#music-item-list'));});
  }
  musicAudio.addEventListener('loadedmetadata',()=>{if(!musicPlayer.current)return;if(musicPlayer.restoreTime!==null){try{musicAudio.currentTime=Math.min(musicPlayer.restoreTime,musicAudio.duration||musicPlayer.restoreTime);}catch{}musicPlayer.restoreTime=null;}if(Number.isFinite(musicAudio.duration)&&musicAudio.duration>0&&musicPlayer.current.duration!==musicAudio.duration){musicPlayer.current.duration=musicAudio.duration;void patchRecord('musicItems',musicPlayer.current.id,{duration:musicAudio.duration}).catch(()=>{});}updateMusicPlaybackUI();updateMusicMediaSession();});
  musicAudio.addEventListener('play',()=>{updateMusicPlaybackUI();updateMusicMediaSession();persistMusicPlayback(true);});
  musicAudio.addEventListener('pause',()=>{updateMusicPlaybackUI();updateMusicMediaSession();persistMusicPlayback(true);});
  musicAudio.addEventListener('timeupdate',()=>{updateMusicPlaybackUI();updateMusicPositionState();persistMusicPlayback(false);});
  musicAudio.addEventListener('ended',()=>{if(musicPlayer.repeat==='one'){musicAudio.currentTime=0;musicAudio.play().catch(()=>{});}else playNextMusic(1);});
  musicAudio.addEventListener('error',()=>{if(musicPlayer.current)notify('Trình duyệt không phát được định dạng nhạc này. File gốc vẫn được lưu.');});
  async function restoreMusicPlaybackState(){
    const saved=await get('settings','music-player');if(!saved?.value?.itemId)return;const state=saved.value,collection=await get('musicCollections',state.collectionId);if(!collection)return;
    const items=await getMusicItems(collection.id),queue=Array.isArray(state.queueIds)?state.queueIds.map(id=>items.find(item=>item.id===id)).filter(Boolean):items,current=items.find(item=>item.id===state.itemId);
    if(!current?.audioBlob)return;musicPlayer.current=current;musicPlayer.collectionId=collection.id;musicPlayer.queue=queue.length?queue:items;musicPlayer.index=Math.max(0,musicPlayer.queue.findIndex(item=>item.id===current.id));musicPlayer.shuffle=!!state.shuffle;musicPlayer.repeat=['off','all','one'].includes(state.repeat)?state.repeat:'off';musicPlayer.volume=Number.isFinite(Number(state.volume))?Math.max(0,Math.min(1,Number(state.volume))):1;musicPlayer.restoreTime=Number(state.currentTime)||0;musicPlayer.audioUrl=URL.createObjectURL(current.audioBlob);musicAudio.volume=musicPlayer.volume;musicAudio.src=musicPlayer.audioUrl;musicAudio.load();
  }

  async function renderHome(){
    const ticket=beginNavigation();
    route={page:'home'};
    groupSortingVaultId=null;
    if(bulkSelection.scope==='vaults'||bulkSelection.scope.startsWith('groups:'))clearSelection();
    const list=(await getAll('vaults')).filter(v=>!v.deletedAt).sort((a,b)=>(a.order??0)-(b.order??0));
    const files=await getLiveMedia();
    if(isStaleNavigation(ticket))return;
    const cards=list.map(v=>{
      const cover=esc(coverCss(v.cover,'linear-gradient(145deg,#4c5264,#20202c)'));
      const icon=v.iconImage?'<img src="'+esc(v.iconImage)+'" alt="">':esc(v.icon||'▧');
      const count=files.filter(m=>m.vaultId===v.id).length;
      const protectedTag=v.id===NOLOGO_VAULT_ID?'<span class="vault-protected-tag">Cố định</span>':'';
      return '<div class="vault-card" data-id="'+esc(v.id)+'" data-sort-id="'+esc(v.id)+'" style="--cover:'+cover+'"><button class="vault-card-open" type="button" data-action="open-vault" data-id="'+esc(v.id)+'"><span class="card-icon">'+icon+'</span>'+protectedTag+'<span class="vault-info"><span class="vault-name">'+esc(v.name)+'</span><span class="vault-meta">'+count+' mục</span></span></button></div>';
    }).join('')||'<div class="empty-state">Chưa có kho nào.</div>';
    const sortButton='<button class="soft-button card-sort-toggle" data-action="toggle-vault-sorting">'+(vaultSorting?'✓ Xong':'⇅ Sắp xếp')+'</button>';
    await renderMainContent('<section class="hero" id="home-hero"><button class="hero-edit" type="button" data-action="home-wallpaper" aria-label="Thay ảnh nền trang chủ">▧</button><h1>Kho của tôi</h1><p>Không gian lưu trữ riêng của bạn</p></section><label class="searchbox"><span>⌕</span><input id="home-search" placeholder="Tìm ảnh, video, tài liệu..." aria-label="Tìm kiếm"></label><div class="section-heading"><h2>Các kho của bạn</h2><div class="heading-actions"><span class="count" id="vault-count">'+list.length+' kho</span>'+sortButton+'</div></div>'+(vaultSorting?'<p class="card-sort-hint">Giữ một kho rồi kéo đến vị trí bạn muốn</p>':'')+'<div class="vault-grid" id="vault-grid">'+cards+'</div>','home',()=>{
      setNav('home');
      setScreenLayout('home');
      setPageActions('<button class="primary-button page-action-button" data-action="create-vault">＋ Tạo kho mới</button>');
      setPageTools('');
      const hero=$('#home-hero');
      hero.style.backgroundImage=settings.homeHeroImage
        ? 'linear-gradient(0deg,rgba(8,8,15,.88),rgba(8,8,15,.05)),url("'+settings.homeHeroImage+'")'
        : 'linear-gradient(0deg,rgba(8,8,15,.88),rgba(8,8,15,.05)),linear-gradient(135deg,#34344b,#171722)';
      if(vaultSorting)enableCardSorting($('#vault-grid'),'vault');
    });
  }
  async function openVault(id){
    const ticket=beginNavigation();
    const v=await get('vaults',id);
    if(isStaleNavigation(ticket)||!v||v.deletedAt)return;
    if(bulkSelection.scope==='vaults'||bulkSelection.scope.startsWith('groups:'))clearSelection();
    if(groupSortingVaultId!==id)groupSortingVaultId=null;
    vaultSorting=false;
    currentVault=v;
    currentGroup=null;
    route={page:'vault'};
    const groups=(await getAll('groups')).filter(g=>g.vaultId===id&&!g.deletedAt).sort((a,b)=>(a.order??0)-(b.order??0));
    const groupCards=await Promise.all(groups.map(async g=>{
      const icon=g.iconImage?'<img src="'+esc(g.iconImage)+'" alt="">':esc(g.icon||'▧');
      const count=await groupCount(g);
      const protectedTag=isProtectedNoLogoGroup(g)?'<small class="group-protected-tag">Nhóm hệ thống</small>':'';
      const groupCover=esc(coverCss(g.cover,'linear-gradient(145deg,#30303e,#20202c)'));
      return '<div class="group-card" data-sort-id="'+esc(g.id)+'" style="--group-cover:'+groupCover+'"><button class="group-card-open" type="button" data-action="open-group" data-id="'+esc(g.id)+'"><span class="group-icon">'+icon+'</span><span class="group-card-copy"><strong>'+esc(g.name)+'</strong><small>'+count+' mục</small>'+protectedTag+'</span></button></div>';
    }));
    if(isStaleNavigation(ticket))return;
    const right='<button class="icon-button" data-action="vault-menu" aria-label="Tùy chọn kho">⋯</button>';
    const cover=esc(coverCss(v.cover,'linear-gradient(145deg,#49536b,#20202d)'));
    const description=v.description?esc(v.description):'Không gian lưu trữ riêng';
    const vaultIconMarkup=v.iconImage?'<img src="'+esc(v.iconImage)+'" alt="">':esc(v.icon||'▧');
    const protectedVault=id===NOLOGO_VAULT_ID;
    const detailsEdit=protectedVault?'':'<button class="vault-description-edit" type="button" data-action="edit-vault-details" aria-label="Sửa tên và ghi chú kho">✎</button>';
    const sortButton=protectedVault?'':'<button class="soft-button card-sort-toggle" data-action="toggle-group-sorting">'+(groupSortingVaultId===id?'✓ Xong':'⇅ Sắp xếp')+'</button>';
    await renderMainContent(pageHead(v.name,'home',right)+'<section class="vault-hero" style="--cover:'+cover+'"><span class="big-emoji">'+vaultIconMarkup+'</span><h1>'+esc(v.name)+'</h1><div class="vault-description-line"><p>'+description+'</p>'+detailsEdit+'</div></section><div class="section-heading"><h2>Các nhóm nội dung</h2><div class="heading-actions"><span class="count">'+groups.length+' nhóm</span>'+sortButton+'</div></div>'+(groupSortingVaultId===id&&!protectedVault?'<p class="card-sort-hint">Giữ một nhóm rồi kéo đến vị trí bạn muốn</p>':'')+'<div class="group-grid" id="group-grid">'+groupCards.join('')+'</div>','vault:'+id,()=>{
      setNav(id===NOLOGO_VAULT_ID?'nologo':'home');
      setScreenLayout('vault');
      setPageActions(protectedVault?'':'<button class="primary-button page-action-button" data-action="create-group">＋ Tạo nhóm mới</button>');
      setPageTools('');
      if(groupSortingVaultId===id&&!protectedVault)enableCardSorting($('#group-grid'),'group',id);
    });
  }
  // Tệp còn "sống": bản thân tệp, nhóm chứa nó và kho chứa nó đều chưa bị xóa.
  async function getLiveMedia(){
    const [records,groups,vaults]=await Promise.all([getAll('media'),getAll('groups'),getAll('vaults')]);
    const deadGroups=new Set(groups.filter(g=>g.deletedAt).map(g=>g.id));
    const deadVaults=new Set(vaults.filter(v=>v.deletedAt).map(v=>v.id));
    return records.filter(m=>!m.deletedAt&&!deadGroups.has(m.groupId)&&!deadVaults.has(m.vaultId));
  }
  async function groupCount(g){return (await getAll('media')).filter(m=>m.groupId===g.id&&!m.deletedAt).length;}
  async function openGroup(id){
    const ticket=beginNavigation();
    const g=await get('groups',id);if(isStaleNavigation(ticket)||!g||g.deletedAt)return;
    currentGroup=g;if(!currentGroup.sortMode)currentGroup.sortMode='newest';if(!currentGroup.viewMode)currentGroup.viewMode=(g.type==='image'||g.type==='video')?'grid':'list';route={page:'group'};await renderGroup();
  }
  function groupToolsMarkup(itemCount){
    const selecting=selectionActive('media:'+currentGroup.id)&&!currentGroup.sorting;
    const sort=currentGroup.sorting?'manual':(currentGroup.sortMode||'newest');
    const view=currentGroup.viewMode||((currentGroup.type==='image'||currentGroup.type==='video')?'grid':'list');
    return '<div class="group-page-tools '+(selecting?'selection-mode':'')+'"><div class="toolbar"><select class="select-control" id="sort-select" aria-label="Sắp xếp" '+(currentGroup.sorting||selecting?'disabled':'')+'><option value="newest" '+(sort==='newest'?'selected':'')+'>Sắp xếp: Mới nhất</option><option value="oldest" '+(sort==='oldest'?'selected':'')+'>Cũ nhất</option><option value="name-az" '+(sort==='name-az'?'selected':'')+'>Tên A–Z</option><option value="name-za" '+(sort==='name-za'?'selected':'')+'>Tên Z–A</option><option value="manual" '+(sort==='manual'?'selected':'')+'>Thủ công</option></select><div class="view-toggle"><button data-view="grid" class="'+(view==='grid'?'active':'')+'">▦</button><button data-view="list" class="'+(view==='list'?'active':'')+'">☷</button></div><button class="soft-button sort-toggle" data-action="toggle-sorting" '+(itemCount>1&&!selecting?'':'hidden')+'>'+(currentGroup.sorting?'✓ Xong':'⇅ Sắp xếp')+'</button></div>'
      +'<div id="media-selection-toolbar"><div class="selection-entry" '+(selecting?'hidden':'')+'><button class="bulk-text-button" data-action="toggle-media-selection" '+(currentGroup.sorting?'disabled':'')+'>Chọn nhiều</button></div>'
      +'<div class="bulk-toolbar" '+(selecting?'':'hidden')+'><span>'+bulkSelection.ids.size+' mục đã chọn</span><button class="bulk-text-button" data-action="select-all-media">Chọn tất cả</button><button class="bulk-text-button" data-action="clear-media-selection">Bỏ chọn</button><button class="bulk-text-button" data-action="copy-selected-media" '+(!bulkSelection.ids.size?'disabled':'')+'>▢ Sao chép sang nhóm</button><button class="bulk-text-button" data-action="move-selected-media" '+(!bulkSelection.ids.size?'disabled':'')+'>↗ Di chuyển sang nhóm</button><button class="bulk-text-button" data-action="bulk-save-selected-media" '+(!bulkSelection.ids.size?'disabled':'')+'>↓ Lưu</button><button class="bulk-text-button" data-action="bulk-share-selected-media" '+(!bulkSelection.ids.size?'disabled':'')+'>↗ Chia sẻ</button><button class="bulk-danger-button" data-action="trash-selected-media" '+(!bulkSelection.ids.size?'disabled':'')+'>⌫ Xóa</button></div></div></div>';
  }
  function syncGroupSelectionMode(){
    if(!currentGroup)return;
    const scope='media:'+currentGroup.id;
    const selecting=selectionActive(scope)&&!currentGroup.sorting;
    $('#media-content')?.classList.toggle('selection-mode',selecting);
    pageTools?.querySelector('.group-page-tools')?.classList.toggle('selection-mode',selecting);
    document.body.classList.toggle('media-selection-active',selecting);
    const sortSelect=$('#sort-select',pageTools||document);
    if(sortSelect)sortSelect.disabled=!!currentGroup.sorting||selecting;
    const sortButton=$('.sort-toggle',pageTools||document);
    if(sortButton){
      sortButton.hidden=currentDisplayItems.length<=1||selecting;
      sortButton.textContent=currentGroup.sorting?'✓ Xong':'⇅ Sắp xếp';
    }
    const entry=$('.selection-entry',pageTools||document);
    const bulk=$('.group-page-tools .bulk-toolbar',pageTools||document);
    if(entry)entry.hidden=selecting;
    if(bulk){
      bulk.hidden=!selecting;
      const count=bulkSelection.ids.size;
      const label=bulk.querySelector('span');
      if(label)label.textContent=count+' mục đã chọn';
      bulk.querySelectorAll('[data-action="bulk-save-selected-media"],[data-action="bulk-share-selected-media"],[data-action="trash-selected-media"],[data-action="copy-selected-media"],[data-action="move-selected-media"]').forEach(button=>button.disabled=count===0);
    }
    if(!selecting){
      const stale=main.querySelectorAll('#media-content .media-tile.is-selected,#media-content .media-row-main.is-selected');
      stale.forEach(node=>{
        node.classList.remove('is-selected');
        node.closest('.media-tile-wrap')?.classList.remove('is-selected');
        node.closest('.media-row')?.classList.remove('is-selected');
        const check=node.querySelector('.selection-check');
        if(check)check.textContent='';
      });
    }
  }
  function groupMediaItemMarkup(m,i,view,selecting){
    const isVideo=m.type==='video',isImage=m.type==='image';
    const needsThumbnail=needsMediaThumbnail(m);
    const thumbnailMarker=needsThumbnail?' data-media-thumbnail="'+esc(m.id)+'"':'';
    if(view==='grid'&&(currentGroup.type==='image'||currentGroup.type==='video')){
      let preview='';
      if(isVideo){
        const hasThumb=m.thumbnailBlob instanceof Blob;
        preview='<img class="video-poster '+(hasThumb?'media-preview-ready':'hidden')+'" data-video-poster="'+esc(m.id)+'" '+(hasThumb?'src="'+esc(thumbnailUrl(m))+'"':'')+' alt=""><div class="video-placeholder '+(hasThumb?'hidden':'')+'" data-video-placeholder="'+esc(m.id)+'">▷</div>';
      }else if(m.thumbnailBlob instanceof Blob){
        preview='<img class="image-poster media-preview-ready" data-image-poster="'+esc(m.id)+'" src="'+esc(thumbnailUrl(m))+'" alt="">';
      }else if(shouldCreateImageThumbnail(m)){
        preview='<img class="image-poster hidden" data-image-poster="'+esc(m.id)+'" alt=""><div class="media-preview-placeholder" data-image-placeholder="'+esc(m.id)+'">▧</div>';
      }else{
        preview=mediaUrl(m)?'<img loading="lazy" decoding="async" src="'+esc(mediaUrl(m))+'" alt="'+esc(m.name)+'">':'<div class="media-preview-placeholder">⚠</div>';
      }
      const chosen=selecting&&bulkSelection.ids.has(m.id);
      return '<div class="media-tile-wrap '+(chosen?'is-selected':'')+'" data-sort-id="'+esc(m.id)+'"'+thumbnailMarker+'><button type="button" class="media-tile '+(chosen?'is-selected':'')+'" data-action="view-media" data-select-media="'+esc(m.id)+'" data-index="'+i+'">'+preview+(isVideo?'<span class="video-play-mark">▶</span>':'')+'<span class="selection-check">'+(chosen?'✓':'')+'</span></button><button type="button" class="media-tile-menu" data-action="media-menu" data-id="'+esc(m.id)+'" aria-label="Tùy chọn '+esc(m.name)+'">⋯</button></div>';
    }
    let preview='';
    if(isVideo){
      const hasThumb=m.thumbnailBlob instanceof Blob;
      preview='<img class="media-thumb video-poster '+(hasThumb?'media-preview-ready':'hidden')+'" data-video-poster="'+esc(m.id)+'" '+(hasThumb?'src="'+esc(thumbnailUrl(m))+'"':'')+' alt=""><span class="media-thumb video-placeholder '+(hasThumb?'hidden':'')+'" data-video-placeholder="'+esc(m.id)+'">▶</span>';
    }else if(isImage&&m.thumbnailBlob instanceof Blob){
      preview='<img class="media-thumb image-poster media-preview-ready" data-image-poster="'+esc(m.id)+'" src="'+esc(thumbnailUrl(m))+'" alt="">';
    }else if(isImage&&shouldCreateImageThumbnail(m)){
      preview='<img class="media-thumb image-poster hidden" data-image-poster="'+esc(m.id)+'" alt=""><span class="media-thumb video-placeholder media-preview-placeholder" data-image-placeholder="'+esc(m.id)+'">▧</span>';
    }else if(isImage){
      preview=mediaUrl(m)?'<img class="media-thumb" loading="lazy" decoding="async" src="'+esc(mediaUrl(m))+'" alt="">':'<span class="media-thumb video-placeholder">⚠</span>';
    }else preview='<span class="file-badge">'+(m.type==='document'?'▤':'▱')+'</span>';
    const action=(m.type==='document'||m.type==='other')?'open-file':'view-media';
    const chosen=selecting&&bulkSelection.ids.has(m.id);
    return '<div class="media-row '+(chosen?'is-selected':'')+'" data-sort-id="'+esc(m.id)+'"'+thumbnailMarker+'><button type="button" class="media-row-main '+(chosen?'is-selected':'')+'" data-action="'+action+'" data-select-media="'+esc(m.id)+'" data-index="'+i+'">'+preview+'<span class="media-row-copy"><strong>'+esc(m.name)+'</strong><small>'+(m.note?esc(m.note):fmt(m.size)+' · '+dateText(m.createdAt))+'</small></span><span class="selection-check">'+(chosen?'✓':'')+'</span></button><button type="button" class="row-more-button" data-action="media-menu" data-id="'+esc(m.id)+'" aria-label="Tùy chọn '+esc(m.name)+'">⋯</button></div>';
  }
  function sortGroupMedia(items){
    const sort=currentGroup.sorting?'manual':(currentGroup.sortMode||'newest');
    return [...items].sort((a,b)=>sort==='oldest'?a.createdAt-b.createdAt:sort==='name-az'?a.name.localeCompare(b.name,'vi'):sort==='name-za'?b.name.localeCompare(a.name,'vi'):sort==='manual'?((a.manualOrder??a.order??a.createdAt)-(b.manualOrder??b.order??b.createdAt)):b.createdAt-a.createdAt);
  }
  async function updateGroupAfterImport(group,imported){
    if(route.page!=='group'||currentGroup?.id!==group.id||!imported.length)return;
    const combined=currentDisplayItems.filter(item=>item.groupId===group.id&&!item.deletedAt);
    const seen=new Set(combined.map(item=>item.id));
    for(const item of imported)if(!seen.has(item.id)){combined.push(item);seen.add(item.id);}
    const sorted=sortGroupMedia(combined);
    const view=currentGroup.viewMode||((currentGroup.type==='image'||currentGroup.type==='video')?'grid':'list');
    const grid=view==='grid'&&(currentGroup.type==='image'||currentGroup.type==='video');
    const content=$('#media-content');
    const container=content?.querySelector(grid?'.media-grid':'.media-list');
    if(!container){
      currentDisplayItems=sorted;
      await renderGroup();
      return;
    }
    currentDisplayItems=sorted;
    const layoutBefore=captureLayout(container);
    const nodes=new Map([...container.children].map(node=>[node.dataset.sortId,node]));
    const template=document.createElement('template');
    for(let index=0;index<sorted.length;index++){
      const item=sorted[index];
      let node=nodes.get(item.id);
      if(!node){
        template.innerHTML=groupMediaItemMarkup(item,index,view,false).trim();
        node=template.content.firstElementChild;
        if(!node)continue;
        nodes.set(item.id,node);
      }
      const reference=container.children[index]||null;
      if(reference!==node)container.insertBefore(node,reference);
      const trigger=node.querySelector('[data-action="view-media"],[data-action="open-file"]');
      if(trigger)trigger.dataset.index=String(index);
      nodes.delete(item.id);
    }
    for(const stale of nodes.values())stale.remove();
    playLayout(container,layoutBefore);
    syncGroupSelectionMode();
    observeVisibleMediaThumbnails(content,sorted,'group');
  }
  async function renderGroup(){
    if(!currentGroup||!currentVault)return;
    const ticket=beginNavigation();
    const groupId=currentGroup.id;
    const groupRecords=(await getAll('media')).filter(m=>m.groupId===groupId&&!m.deletedAt);
    const items=await hydrateMediaList(groupRecords);
    if(isStaleNavigation(ticket)||currentGroup?.id!==groupId)return;
    const sort=currentGroup.sorting?'manual':(currentGroup.sortMode||'newest');
    const view=currentGroup.viewMode||((currentGroup.type==='image'||currentGroup.type==='video')?'grid':'list');
    const sorted=[...items].sort((a,b)=>sort==='oldest'?a.createdAt-b.createdAt:sort==='name-az'?a.name.localeCompare(b.name,'vi'):sort==='name-za'?b.name.localeCompare(a.name,'vi'):sort==='manual'?((a.manualOrder??a.order??a.createdAt)-(b.manualOrder??b.order??b.createdAt)):b.createdAt-a.createdAt);
    currentDisplayItems=sorted;
    const scope='media:'+groupId;
    const selecting=selectionActive(scope)&&!currentGroup.sorting;
    const right='<button class="icon-button" data-action="group-menu" aria-label="Tùy chọn">⋯</button>';
    const actionMarkup=currentGroup.sorting||selecting?'':'<button class="primary-button page-action-button" data-action="add-media">＋ Thêm '+(currentGroup.type==='image'?'ảnh':currentGroup.type==='video'?'video':'tệp')+'</button>';
    const tools=groupToolsMarkup(sorted.length);
    let mediaMarkup='';
    if(!sorted.length){
      mediaMarkup='<div class="empty-state"><div class="empty-icon">'+esc(currentGroup.icon||'▧')+'</div><strong>Chưa có nội dung</strong><p>Thêm '+(currentGroup.type==='image'?'ảnh':currentGroup.type==='video'?'video':'tệp')+' đầu tiên vào nhóm này.</p></div>';
    }else{
      const grid=view==='grid'&&(currentGroup.type==='image'||currentGroup.type==='video');
      mediaMarkup='<div class="'+(grid?'media-grid':'media-list')+'">'+sorted.map((item,index)=>groupMediaItemMarkup(item,index,view,selecting)).join('')+'</div>';
    }
    const groupLayoutKey=groupId+'|'+view+'|'+sort+'|'+Boolean(currentGroup.sorting);
    const layoutChanged=lastGroupLayoutKey.startsWith(groupId+'|')&&lastGroupLayoutKey!==groupLayoutKey;
    lastGroupLayoutKey=groupLayoutKey;
    const groupHeadingIcon=currentGroup.iconImage
      ?'<img src="'+esc(currentGroup.iconImage)+'" alt="">'
      :esc(currentGroup.icon||'▧');
    const groupHeading=pageHead(currentVault.name+' / '+currentGroup.name,'vault',right)
      .replace('<h1>','<span class="group-heading-icon" data-shared-group-icon="'+esc(groupId)+'">'+groupHeadingIcon+'</span><h1>');
    await renderMainContent(groupHeading
      +(currentGroup.description?'<p class="group-note">'+esc(currentGroup.description)+'</p>':'')
      +'<div id="media-content" class="'+(selecting?'selection-mode':'')+'">'+mediaMarkup+'</div>'
      +(currentGroup.sorting?'<p class="sort-hint">Giữ một ảnh hoặc video rồi kéo đến vị trí mới</p>':''),'group:'+groupId,()=>{
        setNav('home');
        setScreenLayout('group');
        setPageTools(tools);
        setPageActions(actionMarkup);
        mountPageTools();
        document.body.classList.toggle('media-selection-active',selecting);
        // Đổi lưới/danh sách hoặc cách sắp xếp trong cùng nhóm: làm dịu bằng cross-fade.
        if(layoutChanged)$('#media-content')?.animate?.([{opacity:.4},{opacity:1}],{duration:240,easing:'ease-out'});
      });
    const host=$('#media-content');
    if(currentGroup.sorting)await enableMediaSorting(host);
    observeVisibleMediaThumbnails(host,sorted,'group');
    if(currentVault?.id===NOLOGO_VAULT_ID){
      // Retry missing previews when opening NoLogo. A previous attempt may have
      // failed while the old route renderer was interrupted by its JS exception.
      sorted.filter(item=>item.type==='video'||item.type==='image').slice(0,12).forEach(item=>{
        if(!(item.blob instanceof Blob)||hasCurrentMediaThumbnail(item))return;
        delete item.thumbnailFailed;
        delete item.thumbnailFailedAt;
        item.thumbnailAttemptVersion=0;
        if(needsMediaThumbnail(item))enqueueMediaThumbnail(item,'group');
      });
    }
  }
  function createVault(){
    showSheet('Tạo kho mới','<label class="form-label">Tên kho</label><input class="form-field" id="new-vault-name" maxlength="40" placeholder="Ví dụ: Ảnh cá nhân"><label class="form-label">Biểu tượng</label><input class="form-field" id="new-vault-icon" maxlength="4" value="✿"><button class="primary-button" id="confirm-create-vault" style="width:100%">Tạo kho</button>');
    guardClick($('#confirm-create-vault'),async()=>{const name=$('#new-vault-name').value.trim();if(!name)return notify('Bạn hãy nhập tên kho.');const list=await getAll('vaults');const id=uid();await put('vaults',{id,name,icon:$('#new-vault-icon').value||'▧',cover:'linear-gradient(145deg,#4b526b,#242331)',createdAt:Date.now(),order:list.length});for(const g of defaultGroups)await put('groups',{...g,id:id+'-'+g.id,vaultId:id,order:defaultGroups.indexOf(g)});closeSheet();renderHome();notify('Đã tạo kho mới.');});
  }
  function createGroup(){
    showSheet('Tạo nhóm mới','<label class="form-label">Tên nhóm</label><input class="form-field" id="new-group-name" maxlength="40" placeholder="Ví dụ: Ảnh kỷ niệm"><label class="form-label">Loại nội dung</label><select class="form-field" id="new-group-type"><option value="image">Ảnh</option><option value="video">Video</option><option value="document">Tài liệu</option><option value="other">Khác</option></select><label class="form-label">Biểu tượng</label><input class="form-field" id="new-group-icon" maxlength="4" value="▧"><button class="primary-button" id="confirm-create-group" style="width:100%">Tạo nhóm</button>');
    guardClick($('#confirm-create-group'),async()=>{const name=$('#new-group-name').value.trim();if(!name)return notify('Bạn hãy nhập tên nhóm.');const list=(await getAll('groups')).filter(g=>g.vaultId===currentVault.id);const id=uid();const type=$('#new-group-type').value;await put('groups',{id,vaultId:currentVault.id,name,type,icon:$('#new-group-icon').value||'▧',order:list.length});closeSheet();openVault(currentVault.id);notify('Đã tạo nhóm mới.');});
  }
  function guardClick(button,handler){
    let busy=false;
    button.onclick=async event=>{
      if(busy)return;
      busy=true;
      try{await handler(event);}
      catch(error){console.error(error);notify(error?.message||'Không thực hiện được. Hãy thử lại.');}
      finally{busy=false;}
    };
  }
  function showSheet(title,content){
    const inner='<h2>'+esc(title)+'</h2>'+content+'<button type="button" class="sheet-action" data-action="close-modal" style="text-align:center">Đóng</button>';
    const openSheet=$('.modal-backdrop:not(.is-closing) .sheet',modalRoot);
    if(openSheet){
      const oldHeight=openSheet.getBoundingClientRect().height;
      openSheet.innerHTML=inner;
      openSheet.setAttribute('aria-label',title);
      openSheet.scrollTop=0;
      if(!prefersReducedMotion()){
        const shift=openSheet.getBoundingClientRect().height-oldHeight;
        // Mép trên của bảng trượt tới chiều cao mới, nội dung mới hiện dần.
        openSheet.animate?.([{translate:'0 '+Math.max(-80,Math.min(80,shift))+'px'},{translate:'0 0'}],{duration:280,easing:MOTION_EASE});
        for(const child of openSheet.children)child.animate?.([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'});
      }
      return;
    }
    modalRoot.innerHTML='<div class="modal-backdrop"><section class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'">'+inner+'</section></div>';
  }
  function mediaCanEnterGroup(items,group){
    if(!items.length||!group)return false;
    if(group.type==='other')return true;
    return items.every(item=>(item.type||'other')===group.type);
  }
  async function transferMediaToGroup(items,destinationId,mode){
    const ids=[...new Set(items.map(item=>item?.id).filter(Boolean))];
    if(!ids.length)throw new Error('Chưa có tệp nào được chọn.');
    const [destination,vaults,allRecords]=await Promise.all([get('groups',destinationId),getAll('vaults'),getAll('media')]);
    const vaultMap=new Map(vaults.map(v=>[v.id,v]));
    const destinationVault=vaultMap.get(destination?.vaultId);
    if(!destination||destination.deletedAt||!destinationVault||destinationVault.deletedAt)throw new Error('Nhóm đích không còn khả dụng.');
    const liveItems=[];
    for(const id of ids){
      const item=await getMedia(id);
      if(item&&!item.deletedAt&&item.blob instanceof Blob)liveItems.push(item);
    }
    if(!liveItems.length)throw new Error('Không tìm thấy dữ liệu gốc của các tệp đã chọn.');
    if(!mediaCanEnterGroup(liveItems,destination))throw new Error('Nhóm đích không phù hợp với loại tệp đã chọn.');
    if(mode==='move'&&liveItems.every(item=>item.groupId===destination.id))throw new Error('Các tệp này đã nằm trong nhóm đích.');
    let nextOrder=allRecords.filter(item=>item.groupId===destination.id&&!item.deletedAt).length;
    const now=Date.now();
    for(let index=0;index<liveItems.length;index++){
      const item=liveItems[index],order=nextOrder++;
      if(mode==='copy'){
        // Reuse the original Blob and thumbnail Blob; no re-encoding or compression.
        const duplicate={...item,id:uid(),vaultId:destinationVault.id,groupId:destination.id,createdAt:now+index,order,manualOrder:order};
        delete duplicate.deletedAt;
        await putMedia(duplicate);
      }else{
        // Change metadata only; original mediaBlobs/mediaThumbnails remain untouched.
        item.vaultId=destinationVault.id;item.groupId=destination.id;item.order=order;item.manualOrder=order;
        await updateMediaMetadata(item);
        await saveMediaOrder(item.id,order);
      }
    }
    return {count:liveItems.length,destination:destination.name,vault:destinationVault.name};
  }
  async function showMediaTransferSheet(items,preferredMode='move'){
    const valid=[...new Map(items.filter(item=>item?.id).map(item=>[item.id,item])).values()];
    if(!valid.length)return notify('Chưa có tệp nào được chọn.');
    const [groups,vaults]=await Promise.all([getAll('groups'),getAll('vaults')]);
    const vaultMap=new Map(vaults.filter(v=>!v.deletedAt).map(v=>[v.id,v]));
    const compatible=groups.filter(group=>!group.deletedAt&&vaultMap.has(group.vaultId)&&mediaCanEnterGroup(valid,group))
      .filter(group=>!valid.every(item=>item.groupId===group.id))
      .sort((a,b)=>{
        const av=vaultMap.get(a.vaultId)?.name||'',bv=vaultMap.get(b.vaultId)?.name||'';
        return av.localeCompare(bv,'vi')||Number(a.order||0)-Number(b.order||0)||a.name.localeCompare(b.name,'vi');
      });
    if(!compatible.length){
      showSheet('Chưa có nhóm đích phù hợp','<p>Hiện chưa có nhóm nào khác phù hợp với loại tệp đã chọn. Hãy tạo một nhóm phù hợp trước rồi thử lại.</p>');
      return;
    }
    const preferred=compatible.find(group=>group.vaultId===currentVault?.id)||compatible[0];
    const options=compatible.map(group=>'<option value="'+esc(group.id)+'" '+(group.id===preferred.id?'selected':'')+'>'+esc(vaultMap.get(group.vaultId).name)+' / '+esc(group.name)+'</option>').join('');
    const names=valid.slice(0,3).map(item=>esc(item.name)).join(', ')+(valid.length>3?' và '+(valid.length-3)+' tệp khác':'');
    showSheet((preferredMode==='copy'?'Sao chép':'Di chuyển')+' sang nhóm khác',
      '<p>'+valid.length+' tệp được chọn: '+names+'</p><label class="form-label" for="media-transfer-destination">Nhóm đích</label><select class="form-field" id="media-transfer-destination">'+options+'</select><p class="transfer-quality-note">Ảnh/video gốc được giữ nguyên chất lượng: không nén lại, không đổi độ phân giải và không chuyển đổi định dạng.</p><button class="primary-button" id="confirm-media-copy" style="width:100%">Sao chép và giữ bản gốc</button><button class="soft-button" id="confirm-media-move" style="width:100%">Di chuyển khỏi nhóm hiện tại</button>');
    const run=async mode=>{
      const destinationId=$('#media-transfer-destination')?.value;
      if(!destinationId)return notify('Hãy chọn nhóm đích.');
      const copyButton=$('#confirm-media-copy'),moveButton=$('#confirm-media-move');
      if(copyButton)copyButton.disabled=true;if(moveButton)moveButton.disabled=true;
      try{
        const result=await transferMediaToGroup(valid,destinationId,mode);
        closeSheet();clearSelection();
        if(route.page==='group'&&currentGroup)await renderGroup();
        else if(route.page==='search')await renderSearch(currentSearchTerm);
        else if(currentVault)await openVault(currentVault.id);
        notify((mode==='copy'?'Đã sao chép ':'Đã di chuyển ')+result.count+' tệp đến '+result.vault+' / '+result.destination+'.');
      }catch(error){
        console.error('Media transfer failed:',error);
        notify(error.message||'Không thể sao chép hoặc di chuyển tệp.');
        if(copyButton)copyButton.disabled=false;if(moveButton)moveButton.disabled=false;
      }
    };
    $('#confirm-media-copy').onclick=()=>run('copy');
    $('#confirm-media-move').onclick=()=>run('move');
  }
  function closeSheet(){
    const backdrop=$('.modal-backdrop:not(.is-closing)',modalRoot);
    if(!backdrop)return;
    backdrop.classList.add('is-closing');
    // Bỏ id để các lệnh tìm phần tử sau đó không trúng bảng đang đóng.
    $$('[id]',backdrop).forEach(node=>node.removeAttribute('id'));
    const remove=()=>{if(backdrop.parentElement===modalRoot)backdrop.remove();};
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)remove();
    else window.setTimeout(remove,260);
  }
  async function vaultMenu(id){
    const v=await get('vaults',id);if(!v)return;currentVault=v;
    const protectedVault=id===NOLOGO_VAULT_ID;
    const identityActions=protectedVault?'':'<button class="sheet-action" data-vault-action="details">✎　Sửa tên và ghi chú</button><button class="sheet-action" data-vault-action="rename">✎　Đổi tên</button>';
    const deleteAction=protectedVault
      ?'<p class="protected-note">Kho hệ thống — được bảo vệ và không thể xóa.</p>'
      :'<button class="sheet-action danger" data-vault-action="delete">⌫　Chuyển vào thùng rác</button>';
    showSheet(v.name,identityActions+'<button class="sheet-action" data-vault-action="cover">▧　Thay ảnh bìa</button><button class="sheet-action" data-vault-action="icon">✿　Thay icon</button><button class="sheet-action" data-vault-action="icon-image">▣　Chọn ảnh làm icon</button>'+deleteAction);
  }
  async function editVault(action){
    const v=currentVault;if(!v)return;
    if(v.id===NOLOGO_VAULT_ID&&(action==='details'||action==='rename'))return notify('Tên và ghi chú của kho NoLogo được cố định.');
    if(action==='details'){
      showSheet('Sửa tên và ghi chú kho','<label class="form-label">Tên kho</label><input class="form-field" id="vault-details-name" maxlength="40" value="'+esc(v.name)+'"><label class="form-label">Ghi chú hiển thị dưới tên</label><input class="form-field" id="vault-details-note" maxlength="120" placeholder="Viết một dòng mô tả ngắn..." value="'+esc(v.description||'')+'"><button class="primary-button" id="save-vault-details" style="width:100%">Lưu thay đổi</button>');
      $('#save-vault-details').onclick=async()=>{v.name=$('#vault-details-name').value.trim()||v.name;v.description=$('#vault-details-note').value.trim();await put('vaults',v);closeSheet();if(route.page==='home')renderHome();else await openVault(v.id);notify('Đã cập nhật tên và ghi chú kho.');};
      return;
    }
    if(action==='rename'){showSheet('Đổi tên kho','<input class="form-field" id="rename-value" maxlength="40" value="'+esc(v.name)+'"><button class="primary-button" id="save-rename" style="width:100%">Lưu</button>');$('#save-rename').onclick=async()=>{v.name=$('#rename-value').value.trim()||v.name;await put('vaults',v);closeSheet();if(route.page==='home')await renderHome();else await openVault(v.id);notify('Đã đổi tên.');};}
    if(action==='icon'){showSheet('Thay biểu tượng','<input class="form-field" id="icon-value" maxlength="4" value="'+esc(v.icon||'▧')+'"><button class="primary-button" id="save-icon" style="width:100%">Lưu biểu tượng</button>');$('#save-icon').onclick=async()=>{v.icon=$('#icon-value').value||'▧';await put('vaults',v);closeSheet();if(route.page==='home')await renderHome();else await openVault(v.id);};}
    if(action==='icon-image'||action==='cover'){
      closeSheet();const picker=$('#image-picker');picker.onchange=async e=>{const file=e.target.files?.[0];picker.value='';if(!file)return;if(!file.type.startsWith('image/'))return notify('Vui lòng chọn ảnh.');try{const data=await fileToDataURL(file);if(action==='icon-image')v.iconImage=data;else v.cover=data;await put('vaults',v);if(route.page==='home')await renderHome();else await openVault(v.id);notify(action==='icon-image'?'Đã cập nhật icon bằng ảnh.':'Đã thay ảnh nền kho.');}catch(error){console.error('Vault image update failed:',error);notify('Không thể cập nhật ảnh. Hãy thử ảnh khác.');}};picker.value='';picker.click();
    }
    if(action==='delete'){
      if(v.id===NOLOGO_VAULT_ID)return notify('Mục của NoLogo là kho hệ thống và không thể xóa.');
      showSheet('Chuyển kho vào thùng rác?','<p>Kho "'+esc(v.name)+'" và các nội dung bên trong sẽ được đánh dấu để xóa. Bạn có thể khôi phục trong Thùng rác.</p><button class="primary-button" id="confirm-delete" style="width:100%">Chuyển vào thùng rác</button>');
      $('#confirm-delete').onclick=async()=>{v.deletedAt=Date.now();await put('vaults',v);closeSheet();currentVault=null;renderHome();notify('Đã chuyển kho vào thùng rác.');};
    }
  }
  function fileToDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(file);});}
  async function addMedia(files){
    if(!currentGroup||!files?.length)return;
    const targetGroup={...currentGroup},targetVaultId=currentVault?.id;
    const isTargetVisible=()=>route.page==='group'&&currentGroup?.id===targetGroup.id;
    const addLabel=targetGroup.type==='image'?'ảnh':targetGroup.type==='video'?'video':'tệp';
    const showProgress=(message,percent=0)=>{
      if(!isTargetVisible()||!pageActions)return;
      const value=Math.max(0,Math.min(100,Math.round(percent)));
      pageActions.innerHTML='<div class="upload-progress" data-upload-progress role="status" aria-live="polite"><div class="upload-progress-head"><span>'+esc(message)+'</span><strong>'+value+'%</strong></div><div class="upload-progress-track"><span style="width:'+value+'%"></span></div></div>';
      pageActions.classList.add('has-actions');
    };
    let saved=0,refreshNeeded=false;
    try{
      showProgress('Đang chuẩn bị tệp...');
      const existing=(await getAll('media')).filter(item=>item.groupId===targetGroup.id);
      let nextOrder=existing.length;
      const pending=[];
      for(const file of files){
        const mime=file.type||'';
        const ext=(file.name.split('.').pop()||'').toLowerCase();
        const isImage=mime.startsWith('image/')||['jpg','jpeg','png','gif','webp','heic','heif','avif','tif','tiff'].includes(ext);
        const isVideo=mime.startsWith('video/')||['mp4','mov','m4v','webm','3gp','avi','mkv'].includes(ext);
        if(targetGroup.type==='image'&&!isImage)continue;
        if(targetGroup.type==='video'&&!isVideo)continue;
        const fallbackMime=({
          jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',
          heic:'image/heic',heif:'image/heif',avif:'image/avif',tif:'image/tiff',tiff:'image/tiff',
          mp4:'video/mp4',mov:'video/quicktime',m4v:'video/x-m4v',webm:'video/webm','3gp':'video/3gpp',avi:'video/x-msvideo',mkv:'video/x-matroska'
        })[ext]||'application/octet-stream';
        const finalMime=mime||fallbackMime;
        const type=isImage?'image':isVideo?'video':targetGroup.type==='document'?'document':'other';
        const order=nextOrder++;
        pending.push({
          id:uid(),vaultId:targetVaultId,groupId:targetGroup.id,name:file.name,
          size:file.size,mime:finalMime,type,createdAt:Date.now(),
          order,manualOrder:order,blob:file.slice(0,file.size,finalMime)
        });
      }
      if(!pending.length){
        notify('Không có tệp phù hợp để thêm.');
        return;
      }
      const batchSize=2;
      showProgress('Đang lưu 0/'+pending.length+' '+addLabel+'...',0);
      for(let offset=0;offset<pending.length;offset+=batchSize){
        const batch=pending.slice(offset,offset+batchSize);
        await putMediaBatch(batch);
        saved+=batch.length;
        refreshNeeded=true;
        showProgress('Đang lưu '+saved+'/'+pending.length+' '+addLabel+'...',saved/pending.length*100);
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
      }
      if(isTargetVisible()){
        showProgress('Đã lưu đủ '+saved+'/'+pending.length+' '+addLabel,saved/pending.length*100);
        await updateGroupAfterImport(targetGroup,pending.slice(0,saved));
        await new Promise(resolve=>setTimeout(resolve,350));
      }
      notify('Đã thêm '+saved+' '+addLabel+'.');
    }catch(error){
      console.error('Không thể nhập tệp:',error);
      if(isTargetVisible()&&refreshNeeded){
        try{await updateGroupAfterImport(targetGroup,pending.slice(0,saved));}catch(renderError){console.warn('Không thể cập nhật nhóm sau khi nhập tệp:',renderError);}
      }
      const reason=error?.name==='QuotaExceededError'
        ?'Bộ nhớ lưu trữ của trình duyệt không đủ để lưu thêm tệp.'
        :'Có lỗi khi lưu tệp. Hãy kiểm tra dung lượng trống rồi thử lại.';
      notify(saved?('Đã lưu '+saved+' tệp trước khi gặp lỗi. '+reason):reason);
    }finally{
      const input=$('#media-picker');
      if(input)input.value='';
      if(isTargetVisible()&&pageActions?.querySelector('[data-upload-progress]')){
        setPageActions('<button class="primary-button page-action-button" data-action="add-media">＋ Thêm '+addLabel+'</button>');
      }
    }
  }
  // --- Shared element cho trình xem: ảnh nhỏ <-> toàn màn hình ---
  function mediaContentRect(slide){
    if(!slide?.layer)return null;
    const candidates=[...slide.layer.querySelectorAll('.viewer-media,.viewer-poster,.viewer-exit-frame')];
    // Ưu tiên lớp trên cùng đã có kích thước thật.
    for(const element of candidates.reverse()){
      const width=element.naturalWidth||element.videoWidth||(element.tagName==='CANVAS'?element.width:0);
      const height=element.naturalHeight||element.videoHeight||(element.tagName==='CANVAS'?element.height:0);
      const box=element.getBoundingClientRect();
      if(!width||!height||box.width<2||box.height<2)continue;
      const scale=Math.min(box.width/width,box.height/height);
      return {left:box.left+(box.width-width*scale)/2,top:box.top+(box.height-height*scale)/2,width:width*scale,height:height*scale,element};
    }
    return null;
  }
  function libraryThumbnail(itemId){
    const holder=$$('[data-sort-id],[data-search-id]',main).find(node=>(node.dataset.sortId||node.dataset.searchId)===itemId);
    const image=holder&&$$('img',holder).find(node=>node.naturalWidth&&!node.classList.contains('hidden'));
    if(!image||!isInViewport(image))return null;
    return {image,holder,rect:image.getBoundingClientRect(),radius:getComputedStyle(image.closest('.media-tile')||image).borderRadius};
  }
  async function flyImage(src,from,to,{fromRadius='0px',toRadius='0px',duration=340}={}){
    const flight=document.createElement('div');
    flight.className='viewer-flight';
    const image=new Image();
    image.alt='';image.src=src;
    flight.append(image);
    const frame=(rect,radius)=>({left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',borderRadius:radius});
    Object.assign(flight.style,frame(from,fromRadius));
    try{await image.decode?.();}catch{}
    document.body.append(flight);
    const run=async()=>{
      if(!flight.animate){Object.assign(flight.style,frame(to,toRadius));return;}
      let animation;
      try{
        animation=flight.animate([frame(from,fromRadius),frame(to,toRadius)],
          {duration,easing:'cubic-bezier(.32,.72,0,1)',fill:'forwards'});
        await animation.finished.catch(()=>{});
      }catch(error){console.warn('Không thể chạy hiệu ứng bay của ảnh:',error);}
      Object.assign(flight.style,frame(to,toRadius));
      try{animation?.cancel();}catch{}
    };
    return {element:flight,run};
  }
  // Giữ luồng âm thanh iOS luôn mở khi xem video: đo trên iPhone cho thấy thời gian bắt đầu phát
  // video có tiếng giảm gần một nửa. Âm thanh im lặng, chỉ chạy trong lúc trình xem đang mở.
  let viewerKeepAlive=null;
  function silentWavUrl(){
    const rate=8000,n=rate,buf=new ArrayBuffer(44+n*2),dv=new DataView(buf);
    const w=(o,t)=>{for(let i=0;i<t.length;i++)dv.setUint8(o+i,t.charCodeAt(i));};
    w(0,'RIFF');dv.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);
    dv.setUint16(22,1,true);dv.setUint32(24,rate,true);dv.setUint32(28,rate*2,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);
    w(36,'data');dv.setUint32(40,n*2,true);
    return URL.createObjectURL(new Blob([buf],{type:'audio/wav'}));
  }
  function startViewerKeepAlive(){
    if(!isIOSWebKit())return;
    try{
      if(!viewerKeepAlive){viewerKeepAlive=new Audio(silentWavUrl());viewerKeepAlive.loop=true;viewerKeepAlive.volume=0.01;viewerKeepAlive.setAttribute('playsinline','');}
      const p=viewerKeepAlive.play();if(p&&p.catch)p.catch(()=>{});
    }catch(error){console.info('Không bật được luồng âm thanh giữ nhịp:',error);}
  }
  function stopViewerKeepAlive(){
    try{if(viewerKeepAlive)viewerKeepAlive.pause();}catch{}
  }
  async function openViewer(items,index,previewElement=null){
    // Chạm liên tiếp hai lần không được mở chồng hai trình xem.
    if(viewerState)return;
    activeThumbnailCancel?.();
    const valid=items.filter(item=>item.blob instanceof Blob);
    if(!valid.length){notify('Không tìm thấy dữ liệu gốc để mở.');return;}
    const selected=items[index];
    const start=selected?Math.max(0,valid.findIndex(item=>item.id===selected.id)):0;
    mediaThumbnailObserver?.disconnect();
    mediaThumbnailObserver=null;
    resumeVideoAudioContext();
    const initialItem=valid[start];
    const previewImage=previewElement?.tagName==='IMG'?previewElement:previewElement?.querySelector?.('img');
    const returnElement=previewElement?.closest?.('.media-tile-wrap,.media-row')||previewElement;
    // Đo ô nguồn trước khi khóa cuộn trang.
    const originRect=previewImage?.naturalWidth&&isInViewport(previewImage)?previewImage.getBoundingClientRect():null;
    const originSrc=originRect?(previewImage.currentSrc||previewImage.src):'';
    const originRadius=originRect?getComputedStyle(previewImage.closest('.media-tile')||previewImage).borderRadius:'0px';
    const state={items:valid,index:start,slides:new Map(),closed:false,hasRemoved:false,returnPage:route.page,returnElement,returnScrollX:window.scrollX||0,returnScrollY:window.scrollY||0,returnSearchTerm:$('#search-input')?.value||'',groupId:currentGroup?.id,initialPreview:previewImage&&(previewImage.getAttribute('src')||previewImage.currentSrc)?previewImage.cloneNode(true):null,scale:1,panX:0,panY:0,lastTap:0,tapTimer:null,settleTimer:null,step:null,close:null,labels:null,clean:false,soundOff:false,volumeUnsupportedNotice:false,volumeItemId:initialItem?.id,videoVolume:Math.min(1,Math.max(0,Number(initialItem?.playbackVolume??1)))};
    viewerState=state;

    syncViewerViewport();
    const root=document.createElement('div');
    root.className='viewer';
    root.id='active-viewer';
    root.style.opacity='0';
    root.style.backgroundColor='#050508';
    root.innerHTML='<div class="viewer-ui viewer-top"><button class="viewer-control" data-viewer="close">×</button><span class="viewer-title" id="viewer-count"></span><button class="viewer-control" data-viewer="menu">⋯</button></div><div class="viewer-stage" id="viewer-stage"></div><div class="viewer-ui viewer-bottom"><div class="viewer-file-title" id="viewer-file-title"></div><div class="viewer-video-controls" id="viewer-video-controls"><div class="viewer-playback-row"><button class="viewer-control" data-viewer="play">Ⅱ</button><button class="viewer-control" data-viewer="mute">🔊</button><span id="viewer-clock">0:00</span><input class="viewer-progress" id="video-progress" type="range" min="0" max="1000" value="0" aria-label="Tiến trình video"></div><div class="viewer-volume-row"><span class="viewer-volume-icon">🔉</span><input class="viewer-volume" id="video-volume" type="range" min="0" max="100" step="1" value="100" aria-label="Âm lượng video"><span class="viewer-volume-value" id="viewer-volume-value">100%</span></div></div><div class="viewer-actions"><button type="button" data-viewer="favorite" aria-label="Yêu thích" title="Yêu thích"><svg class="viewer-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button><button type="button" data-viewer="share" aria-label="Chia sẻ" title="Chia sẻ"><svg class="viewer-action-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="6" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m8.7 10.7 6.6-4.2M8.7 13.3l6.6 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><button type="button" data-viewer="download" aria-label="Lưu xuống" title="Lưu xuống"><svg class="viewer-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M4 17v3h16v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" data-viewer="delete" aria-label="Chuyển vào thùng rác" title="Chuyển vào thùng rác"><svg class="viewer-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 3h4M8 7l.8 13h6.4L16 7M10 10v7M14 10v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>';
    document.documentElement.classList.add('viewer-open');
    document.body.classList.add('viewer-open');
    document.body.append(root);
    startViewerKeepAlive();
    const stage=$('#viewer-stage',root);
    const count=$('#viewer-count',root),title=$('#viewer-file-title',root);
    const videoControls=$('#viewer-video-controls',root);
    const progress=$('#video-progress',root),clockLabel=$('#viewer-clock',root);
    const playButton=$('[data-viewer="play"]',root),soundButton=$('[data-viewer="mute"]',root);
    const volumeInput=$('#video-volume',root),volumeValue=$('#viewer-volume-value',root);
    if(isIOSWebKit()){const row=volumeInput.closest('.viewer-volume-row');if(row)row.style.display='none';state.videoVolume=1;}
    const current=()=>state.items[state.index];
    const isVideo=item=>item?.type==='video';
    const active=()=>state.slides.get(current()?.id);
    const activeVideo=()=>{const media=active()?.media;return media?.tagName==='VIDEO'?media:null;};
    const span=()=>isVideo(current())?stage.clientHeight:stage.clientWidth;
    const labels=()=>{
      const item=current(),video=isVideo(item),media=activeVideo();
      if(state.volumeItemId!==item?.id){
        state.volumeItemId=item?.id;
        state.videoVolume=Math.min(1,Math.max(0,Number(item?.playbackVolume??1)));
      }
      if(video&&media)setVideoOutputVolume(media,state.videoVolume);
      count.textContent=(state.index+1)+' / '+state.items.length;
      title.textContent=item?.name||'';
      videoControls.hidden=!video;
      root.classList.toggle('is-video',video);
      playButton.textContent=media&&!media.paused?'Ⅱ':'▶';
      soundButton.textContent=media?.muted?'🔇':'🔊';
      primeFileKinds([current()]);
      volumeInput.value=String(Math.round(state.videoVolume*100));
      volumeValue.textContent=Math.round(state.videoVolume*100)+'%';
      const fav=$('[data-viewer="favorite"]',root);
      if(fav){
        fav.classList.toggle('is-active',!!item?.favorite);
        fav.innerHTML=item?.favorite
          ?'<svg class="viewer-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
          :'<svg class="viewer-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      }
      if(media&&media.duration)progress.value=media.currentTime/media.duration*1000;
    };
    const setClean=value=>{
      state.clean=value;
      root.classList.toggle('clean',value);
    };
    const release=slide=>{
      if(!slide||slide.dead)return;
      slide.dead=true;
      if(slide.media?.tagName==='VIDEO'){
        slide.media.pause();
        disconnectVideoAudioGraph(slide.media);
        slide.media.removeAttribute('src');slide.media.load();
      }
      if(slide.url)URL.revokeObjectURL(slide.url);
      slide.el.remove();
    };
    const releaseInactiveVideo=slide=>{
      const video=slide?.media;
      if(!video||video.tagName!=='VIDEO'||slide.dead)return;
      // Keep the last decoded frame as a visual bridge while Safari recreates
      // the video decoder when this slide becomes active again.
      if(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0){
        try{
          const canvas=document.createElement('canvas');
          const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
          canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
          canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
          const context=canvas.getContext('2d');
          if(context){
            context.drawImage(video,0,0,canvas.width,canvas.height);
            const poster=slide.layer.querySelector('.viewer-poster')||document.createElement('img');
            poster.className='viewer-poster';
            poster.alt='';
            poster.src=canvas.toDataURL('image/jpeg',0.86);
            if(!poster.isConnected)slide.layer.append(poster);
            slide.el.classList.remove('ready');
          }
        }catch(error){console.warn('Không thể giữ khung hình video:',error);}
      }
      try{video.pause();video.removeAttribute('src');video.load();}catch{}
      disconnectVideoAudioGraph(video);
      video.remove();
      slide.media=null;
      slide.loading=null;
      slide.readyPromise=null;
      slide.metadataOnly=false;
      slide.playInFlight=false;
      slide.userPaused=false;
      slide.restartOnActivate=false;
      if(slide.url){URL.revokeObjectURL(slide.url);slide.url=null;}
    };
    const drop=id=>{
      const slide=state.slides.get(id);if(!slide)return;
      state.slides.delete(id);
      slide.el.style.visibility='hidden';
      if(slide.media?.tagName==='VIDEO')slide.media.pause();
      release(slide);
    };
    const create=item=>{
      const el=document.createElement('div');el.className='viewer-slide'+(isVideo(item)?' is-video':'');
      const layer=document.createElement('div');layer.className='viewer-layer';
      const note=document.createElement('div');note.className='viewer-note';
      if(isVideo(item)&&item.thumbnailBlob instanceof Blob){
        const poster=document.createElement('img');poster.className='viewer-poster';poster.alt='';
        poster.src=thumbnailUrl(item);layer.append(poster);
      }else if(item.id===initialItem?.id&&state.initialPreview){
        const poster=state.initialPreview.cloneNode(true);
        poster.className='viewer-poster';
        poster.alt='';
        poster.removeAttribute('loading');
        layer.append(poster);
      }else if(item.type==='image'&&item.thumbnailBlob instanceof Blob){
        const poster=document.createElement('img');poster.className='viewer-poster';poster.alt='';
        poster.src=thumbnailUrl(item);layer.append(poster);
      }else if(item.type==='image'){
        note.textContent='Đang mở ảnh…';
      }else if(isVideo(item)){
        note.textContent='Đang mở video…';
      }
      const slide={item,el,layer,note,media:null,url:null,loading:null,readyPromise:null,dead:false,playInFlight:false,userPaused:false,audioBlocked:false,audioFallback:false,metadataOnly:false};
      el.append(layer,note);stage.append(el);state.slides.set(item.id,slide);return slide;
    };
    const ready=slide=>{
      if(slide.dead)return;
      if(!slide.audioFallback)slide.note.textContent='';
      slide.el.classList.add('ready');
    };
    const startVideo=slide=>{
      const video=slide?.media;
      if(!video||video.tagName!=='VIDEO'||slide.dead||video.ended||slide.userPaused||slide.audioBlocked)return;
      if(!video.paused||slide.playInFlight)return;
      // Avoid starting on the first decoded frame while the decoder still stalls to buffer.
      if(video.readyState<3){
        if(!slide.waitingForCanPlay){
          slide.waitingForCanPlay=true;
          video.addEventListener('canplay',()=>{
            slide.waitingForCanPlay=false;
            if(active()===slide&&!slide.userPaused&&!slide.audioBlocked)startVideo(slide);
          },{once:true});
        }
        return;
      }
      prepareIOSMediaAudioSession();
      resumeVideoAudioContext();
      setVideoOutputVolume(video,state.videoVolume);
      video.muted=!!state.soundOff||!!slide.audioFallback;
      soundButton.textContent=video.muted?'🔇':'🔊';
      slide.playInFlight=true;
      let attempt;
      try{attempt=video.play();}catch(error){slide.playInFlight=false;console.warn('Video play error:',error);return;}
      Promise.resolve(attempt).then(()=>{
        slide.playInFlight=false;
        if(active()===slide)soundButton.textContent=video.muted?'🔇':'🔊';
      }).catch(error=>{
        slide.playInFlight=false;
        if(slide.dead||active()!==slide)return;
        if(error?.name==='NotAllowedError'&&!video.muted&&!state.soundOff){
          slide.audioFallback=true;
          slide.audioBlocked=false;
          video.muted=true;
          slide.note.textContent='Chạm vào video để bật tiếng';
          slide.note.classList.add('audio-hint');
          soundButton.textContent='🔇';
          slide.playInFlight=true;
          Promise.resolve(video.play()).then(()=>{
            slide.playInFlight=false;
            if(active()===slide)labels();
          }).catch(fallbackError=>{
            slide.playInFlight=false;console.warn('Muted autoplay failed:',fallbackError);
          });
        }else if(error?.name==='NotAllowedError'){
          notify('Chạm nút phát để bắt đầu video.');
        }else console.warn('Video play error:',error);
        labels();
      });
    };
    const playFromGesture=slide=>{
      const video=slide?.media;
      if(!video||video.tagName!=='VIDEO'||slide.dead)return;
      slide.userPaused=false;
      slide.audioBlocked=false;
      slide.audioFallback=false;
      slide.note.textContent='';
      slide.note.classList.remove('audio-hint');
      prepareIOSMediaAudioSession();
      resumeVideoAudioContext();
      setVideoOutputVolume(video,state.videoVolume);
      video.muted=!!state.soundOff;
      if(video.ended){try{video.currentTime=0;}catch{}}
      slide.playInFlight=true;
      let attempt;
      try{attempt=video.play();}catch(error){
        slide.playInFlight=false;
        slide.audioBlocked=error?.name==='NotAllowedError';
        notify(slide.audioBlocked?'Safari đang chặn phát có tiếng. Hãy thử chạm lại nút phát.':'Không thể phát video lúc này.');
        labels();return;
      }
      Promise.resolve(attempt).then(()=>{
        slide.playInFlight=false;
        if(active()===slide)labels();
      }).catch(error=>{
        slide.playInFlight=false;
        if(slide.dead||active()!==slide)return;
        if(error?.name==='NotAllowedError'&&!video.muted&&!state.soundOff){
          slide.audioBlocked=true;
          notify('Safari vẫn đang chặn phát có tiếng. Chạm lại nút loa hoặc phát để thử lại.');
        }else notify('Video chưa phát được. Hãy chạm nút phát thêm lần nữa.');
        labels();
      });
    };
    const upgradeViewerImageToOriginal=slide=>{
      if(!slide||slide.dead||slide.item.type!=='image'||!slide.usesThumbnail||slide.originalLoading)return;
      slide.originalLoading=(async()=>{
        const original=new Image();
        original.className='viewer-media viewer-media-original';
        original.decoding='async';
        original.alt=slide.item.name||'';
        original.draggable=false;
        original.src=slide.url;
        try{
          if(typeof original.decode==='function')await original.decode();
          else if(!original.complete)await new Promise((resolve,reject)=>{original.onload=resolve;original.onerror=reject;});
        }catch(error){
          console.warn('Không thể giải mã ảnh gốc khi phóng to:',error);
          return;
        }
        if(slide.dead||viewerState?.slides?.get(slide.item.id)!==slide)return;
        slide.layer.append(original);
        requestAnimationFrame(()=>{
          if(slide.dead)return;
          original.classList.add('is-visible');
          const previous=slide.media;
          slide.media=original;
          slide.usesThumbnail=false;
          if(previous&&previous!==original)previous.remove();
        });
      })().finally(()=>{slide.originalLoading=null;});
      return slide.originalLoading;
    };
    const load=(slide,metadataOnly=false)=>{
      if(slide.media?.tagName==='VIDEO'&&!metadataOnly&&slide.metadataOnly){
        slide.metadataOnly=false;
        // Updating preload avoids resetting readyState; play() will request media data as needed.
        slide.media.preload='auto';
      }
      if(slide.loading)return slide.loading;
      if(slide.media)return slide.readyPromise||Promise.resolve(slide);
      slide.loading=(async()=>{
        const item=slide.item;
        if(!(item.blob instanceof Blob)){slide.note.textContent='Không tìm thấy tệp gốc.';return slide;}
        slide.url=URL.createObjectURL(item.blob);
        if(isVideo(item)){
          const video=document.createElement('video');
          video.className='viewer-media';
          video.preload=metadataOnly?'metadata':'auto';
          slide.metadataOnly=metadataOnly;
          video.playsInline=true;
          video.defaultMuted=false;
          video.loop=true;
          video.setAttribute('loop','');
          video.setAttribute('playsinline','');
          video.setAttribute('webkit-playsinline','');
          let resolveReady;
          slide.readyPromise=new Promise(resolve=>{resolveReady=resolve;});
          let readyOnce=false;
          const finishReady=()=>{
            if(readyOnce)return;
            readyOnce=true;
            ready(slide);
            resolveReady(slide);
          };
          const markFramePainted=()=>{
            if(readyOnce)return;
            if(typeof video.requestVideoFrameCallback==='function'){
              try{video.requestVideoFrameCallback(()=>finishReady());}catch{setTimeout(finishReady,120);}
              setTimeout(finishReady,500);
            }else setTimeout(finishReady,100);
          };
          video.onloadeddata=()=>{
            markFramePainted();
          };
          video.oncanplay=()=>{
            if(active()===slide&&video.paused&&!slide.playInFlight&&!slide.userPaused&&!slide.audioBlocked)startVideo(slide);
          };
          video.onplaying=()=>{
            markFramePainted();
            if(active()===slide)setTimeout(()=>{if(!state.closed&&active()===slide)preloadAdjacent();},400);
            // Lặp video mượt hơn: tua về đầu ngay trước khi hết (đo trên iPhone: ngắt TB 30ms so với 56ms của lặp mặc định).
            // Vẫn giữ loop=true làm lưới an toàn nếu bước này không kịp chạy.
            if(!video._loopWatch&&typeof video.requestVideoFrameCallback==='function'){
              video._loopWatch=true;
              const watchLoop=(now,meta)=>{
                if(state.closed||slide.dead)return;
                const duration=video.duration;
                if(active()===slide&&!video.paused&&Number.isFinite(duration)&&duration>1&&duration-meta.mediaTime<0.12&&!video._loopJumped&&!(isIOSWebKit()&&videoAudioGraphs.has(video))){
                  // Khi video đi qua Web Audio (đã kéo âm lượng <100%), tua sớm làm âm thanh lệch/mất tiếng; để lặp mặc định lo.
                  video._loopJumped=true;
                  try{video.currentTime=0;}catch{}
                  setTimeout(()=>{video._loopJumped=false;},600);
                }
                video.requestVideoFrameCallback(watchLoop);
              };
              video.requestVideoFrameCallback(watchLoop);
            }
            if(active()===slide){playButton.textContent='Ⅱ';soundButton.textContent=video.muted?'🔇':'🔊';}
          };
          video.onplay=()=>{if(active()===slide)playButton.textContent='Ⅱ';};
          video.onpause=()=>{if(active()===slide&&!video.ended)playButton.textContent='▶';};
          video.onvolumechange=()=>{if(active()===slide)soundButton.textContent=video.muted?'🔇':'🔊';};
          video.onerror=()=>{
            if(!slide.dead)slide.note.textContent='Video này không phát được trên thiết bị. Hãy thử MP4 (H.264/AAC).';
            if(!readyOnce){readyOnce=true;resolveReady(slide);}
          };
          video.ontimeupdate=()=>{
            if(active()===slide&&video.duration){
              progress.value=video.currentTime/video.duration*1000;
              clockLabel.textContent=clock(video.currentTime)+' / '+clock(video.duration);
            }
          };
          slide.media=video;
          slide.layer.append(video);
          video.src=slide.url;
          setVideoOutputVolume(video,state.videoVolume);
          video.load();
          // Yêu cầu phát ngay trong cùng lượt chạm/vuốt; không đợi tải xong khung hình.
          if(active()===slide)startVideo(slide);
          if(!metadataOnly)setTimeout(finishReady,9000);
          await slide.readyPromise;
        }else{
          const image=new Image();
          image.className='viewer-media viewer-media-preview';
          image.decoding='async';
          image.alt=item.name;
          image.draggable=false;
          slide.media=image;
          slide.usesThumbnail=false;
          slide.layer.append(image);
          slide.readyPromise=(async()=>{
            let displayUrl='';
            if(item.thumbnailBlob instanceof Blob){
              displayUrl=thumbnailUrl(item);
              slide.usesThumbnail=true;
              if(shouldCreateImageThumbnail(item)){
                void ensureImageThumbnail(item).catch(error=>console.warn('Không thể nâng cấp ảnh xem trước:',error));
              }
            }else if(shouldCreateImageThumbnail(item)){
              slide.note.textContent='Đang chuẩn bị ảnh xem nhanh…';
              await ensureImageThumbnail(item);
              if(slide.dead)return slide;
              if(item.thumbnailBlob instanceof Blob){
                displayUrl=thumbnailUrl(item);
                slide.usesThumbnail=true;
              }
            }
            if(!displayUrl)displayUrl=slide.url;
            image.src=displayUrl;
            try{
              if(typeof image.decode==='function')await image.decode();
              else if(!image.complete)await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
              if(slide.dead)return slide;
              ready(slide);
            }catch(error){
              if(displayUrl!==slide.url&&!slide.dead){
                slide.usesThumbnail=false;
                image.src=slide.url;
                try{if(typeof image.decode==='function')await image.decode();}catch{}
                if(!slide.dead)ready(slide);
              }else if(!slide.dead){
                slide.note.textContent='Không đọc được ảnh gốc.';
              }
            }
            return slide;
          })();
          await slide.readyPromise;
        }
        return slide;
      })().catch(error=>{
        slide.loading=null;
        if(!slide.dead)slide.note.textContent='Không thể mở tệp: '+error.message;
        return slide;
      });
      return slide.loading;
    };
    const place=offset=>{
      const size=span()+12;
      for(const slide of state.slides.values()){
        const distance=state.items.indexOf(slide.item)-state.index;
        const p=distance*size+(offset||0);
        slide.el.style.transform=isVideo(current())?'translate3d(0,'+p+'px,0)':'translate3d('+p+'px,0,0)';
      }
    };
    const refresh=(originIndex=state.index)=>{
      const needed=[state.items[state.index-1],current(),state.items[state.index+1]].filter(Boolean);
      // Dọn slide xa sau khi chuyển cảnh xong, không làm việc nặng đúng lúc thả tay.
      if([...state.slides.keys()].some(id=>!needed.some(item=>item.id===id))){
        clearTimeout(state.dropTimer);
        state.dropTimer=setTimeout(()=>{
          if(state.closed)return;
          const keep=[state.items[state.index-1],current(),state.items[state.index+1]].filter(Boolean);
          for(const id of [...state.slides.keys()])if(!keep.some(item=>item.id===id))drop(id);
        },700);
      }
      const made=needed.filter(item=>!state.slides.has(item.id)).map(create);
      for(const slide of made){
        const position=(state.items.indexOf(slide.item)-originIndex)*(span()+12);
        slide.el.style.transform=isVideo(current())?'translate3d(0,'+position+'px,0)':'translate3d('+position+'px,0,0)';
      }
    };
    const preloadAdjacent=()=>{
      // Bắt đầu giải mã hai ảnh kề ngay khi viewer chuyển mục, không chờ ảnh hiện tại tải xong.
      // Nhờ vậy cú vuốt nhanh không đưa một slide chưa có khung hình vào màn hình.
      for(const neighbor of [state.items[state.index-1],state.items[state.index+1]]){
        if(!neighbor||!(neighbor.blob instanceof Blob))continue;
        const neighborSlide=state.slides.get(neighbor.id);
        if(!neighborSlide||neighborSlide.media||neighborSlide.loading)continue;
        if(neighbor.type==='image'){
          load(neighborSlide).catch(error=>console.warn('Không preload được ảnh xem nhanh kế tiếp:',error));
        }else if(neighbor.type==='video'){
          // Chỉ nạp video kề (không phát) khi mục hiện tại là ảnh hoặc video hiện tại đã phát ổn định,
          // để không tranh bộ giải mã với clip đang xem. Nhờ vậy lúc lướt tới, video đã có sẵn khung hình.
          const currentVideo=activeVideo();
          if(currentVideo&&(currentVideo.paused||currentVideo.readyState<3))continue;
          load(neighborSlide).catch(error=>console.warn('Không preload được video kế tiếp:',error));
        }
      }
    };
    const activate=()=>{
      labels();
      place(0);
      const slide=active();
      const alreadyLoaded=!!slide?.media;
      const restartVideo=alreadyLoaded&&slide?.media?.tagName==='VIDEO'&&slide.restartOnActivate;
      const loading=load(slide);
      if(restartVideo){
        slide.restartOnActivate=false;
        slide.userPaused=false;
        slide.playInFlight=false;
        const video=slide.media;
        const onRestartSeeked=()=>{if(active()===slide&&!state.closed)startVideo(slide);};
        video.addEventListener('seeked',onRestartSeeked,{once:true});
        try{
          if(video.currentTime<0.05){video.removeEventListener('seeked',onRestartSeeked);startVideo(slide);}
          else{video.currentTime=0;if(Math.abs(video.currentTime)<0.05){video.removeEventListener('seeked',onRestartSeeked);startVideo(slide);}}
        }catch{video.removeEventListener('seeked',onRestartSeeked);startVideo(slide);}
      }else if(alreadyLoaded&&slide?.media?.tagName==='VIDEO')startVideo(slide);
      clearTimeout(state.preloadTimer);
      if(alreadyLoaded)preloadAdjacent();
      return Promise.resolve(loading).then(()=>{
        if(state.closed||active()!==slide)return slide;
        preloadAdjacent();
        return slide;
      });
    };
    const warmNeighbor=direction=>{
      const neighbor=state.items[state.index+direction];
      if(!neighbor||!(neighbor.blob instanceof Blob))return;
      const slide=state.slides.get(neighbor.id);
      if(!slide||slide.media||slide.loading)return;
      if(neighbor.type==='image'){
        load(slide).catch(error=>console.warn('Không thể chuẩn bị ảnh xem nhanh kế tiếp:',error));
      }
    };
    const animate=(duration=420)=>{
      root.style.setProperty('--viewer-slide-duration',duration+'ms');
      root.classList.add('sliding');
      // Force Safari to commit the transition-enabled style while slides are
      // still at the finger-dragged position, before place(0) changes transforms.
      for(const slide of state.slides.values())void slide.el.getBoundingClientRect();
      clearTimeout(state.slideTimer);
      state.slideTimer=setTimeout(()=>{
        root.classList.remove('sliding');
        root.style.removeProperty('--viewer-slide-duration');
      },duration+60);
    };
    const applyZoom=()=>{
      const slide=active();if(!slide)return;
      slide.layer.style.transform=state.scale<=1.001&&!state.panX&&!state.panY?'':'translate('+state.panX+'px,'+state.panY+'px) scale('+state.scale+')';
    };
    const applyDismiss=(dx,dy)=>{
      const progressValue=Math.min(1,Math.max(0,dy)/(stage.clientHeight*.6||1));
      stage.style.transition='none';
      stage.style.transform='translate3d('+dx*.6+'px,'+Math.max(0,dy)+'px,0) scale('+(1-progressValue*.28)+')';
      root.style.backgroundColor='rgba(5,5,8,'+(1-progressValue*.85)+')';
      root.classList.add('dismissing');
    };
    const resetDismiss=()=>{
      stage.style.transition='transform .32s cubic-bezier(.32,.72,0,1)';
      stage.style.transform='';
      root.style.backgroundColor='';
      root.classList.remove('dismissing');
    };
    const resetZoom=()=>{
      const slide=active();state.scale=1;state.panX=state.panY=0;
      if(slide){slide.layer.classList.add('smooth');slide.layer.style.transform='';}
    };
    state.labels=labels;
    state.step=(direction,duration=420)=>{
      if(state.closed)return;
      const next=state.index+direction;
      if(next<0||next>=state.items.length){animate(duration);place(0);return;}
      resetZoom();
      const originIndex=state.index;
      const previousSlide=active();
      const previousVideo=activeVideo();
      if(previousVideo){previousVideo.pause();if(previousSlide){previousSlide.restartOnActivate=true;previousSlide.userPaused=false;previousSlide.playInFlight=false;}}
      root.classList.remove('sliding');
      // Không đưa slide về tâm cũ trước khi chuyển index: giữ nguyên offset cuối
      // mà ngón tay đã kéo, để transition tiếp tục từ đúng vị trí đang nhìn thấy.
      state.index=next;
      refresh(originIndex);
      root.offsetWidth;
      animate(duration);
      place(0);
      if(previousSlide?.item?.type==='video'){
        setTimeout(()=>{
          if(!state.closed&&active()!==previousSlide)releaseInactiveVideo(previousSlide);
        },duration+80);
      }
      // Bắt đầu phát video sau vài khung hình để chuyển cảnh không bị chặn bởi việc khởi động bộ giải mã.
      const target=next;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(state.closed||state.index!==target)return;
        activate();
      }));
    };
    state.close=()=>{
      if(state.closed)return;
      state.closed=true;
      stopViewerKeepAlive();
      clearTimeout(state.settleTimer);clearTimeout(state.slideTimer);clearTimeout(state.tapTimer);clearTimeout(state.preloadTimer);clearTimeout(state.dropTimer);
      if(dragRenderFrame){cancelAnimationFrame(dragRenderFrame);dragRenderFrame=0;}
      // Pause audio immediately, but keep the visible media elements and their
      // source URLs alive until the exit animation has fully completed.
      const closingSlides=[...state.slides.values()];
      const activeClosingSlide=state.slides.get(state.items[state.index]?.id);
      const freezeVideoFrame=slide=>{
        const video=slide?.media;
        if(!video||video.tagName!=='VIDEO')return;
        const layer=slide.layer;
        // Keep a stored poster below the live-frame snapshot as a reliable fallback.
        if(slide.item.thumbnailBlob instanceof Blob){
          const poster=document.createElement('img');
          poster.className='viewer-exit-frame viewer-exit-poster';
          poster.alt='';
          poster.src=thumbnailUrl(slide.item);
          layer.append(poster);
        }
        if(video.readyState<2||!video.videoWidth||!video.videoHeight)return;
        try{
          const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
          const canvas=document.createElement('canvas');
          canvas.className='viewer-exit-frame viewer-exit-canvas';
          canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
          canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
          const context=canvas.getContext('2d',{alpha:false});
          if(!context)return;
          context.drawImage(video,0,0,canvas.width,canvas.height);
          // On some WebKit builds drawImage can return an all-black frame while
          // the media element is transitioning. Prefer the stored poster then.
          try{
            const points=[
              [canvas.width*.5,canvas.height*.5],
              [canvas.width*.25,canvas.height*.25],
              [canvas.width*.75,canvas.height*.25],
              [canvas.width*.25,canvas.height*.75],
              [canvas.width*.75,canvas.height*.75]
            ];
            const pixels=points.map(([x,y])=>context.getImageData(Math.floor(x),Math.floor(y),1,1).data);
            if(pixels.every(pixel=>pixel[0]<5&&pixel[1]<5&&pixel[2]<5)){
              canvas.remove();
              return;
            }
          }catch{}
          layer.append(canvas);
        }catch(error){
          console.warn('Không thể giữ khung hình cuối video:',error);
        }
      };
      if(activeClosingSlide?.media?.tagName==='VIDEO')freezeVideoFrame(activeClosingSlide);
      for(const slide of closingSlides){
        slide.dead=true;
        if(slide.media?.tagName==='VIDEO'){
          slide.media.pause();
          disconnectVideoAudioGraph(slide.media);
        }
      }

      const refreshCoveredPage=async()=>{
        if(!state.hasRemoved)return;
        if(state.returnPage==='group'&&route.page==='group'&&currentGroup?.id===state.groupId){
          await renderGroup();
        }else if(state.returnPage==='search'&&route.page==='search'){
          await renderSearch(state.returnSearchTerm);
        }
      };
      const unlockPage=()=>{
        // A second viewer may have been opened during the exit; do not unlock
        // the page while another fullscreen layer is still mounted.
        if([...document.querySelectorAll('.viewer')].some(node=>node!==root))return;
        document.documentElement.classList.remove('viewer-open');
        document.body.classList.remove('viewer-open');
        window.scrollTo(state.returnScrollX,state.returnScrollY);
      };
      const removeViewer=()=>{
        root.remove();
        // Dispose media only after the overlay is gone, so the last decoded
        // frame remains visible throughout the exit rather than flashing black.
        for(const slide of closingSlides){
          if(slide.media?.tagName==='VIDEO'){
            try{slide.media.pause();slide.media.removeAttribute('src');slide.media.load();}catch{}
          }
          if(slide.url)URL.revokeObjectURL(slide.url);
          slide.el.remove();
        }
        state.slides.clear();

        if(!state.hasRemoved&&state.returnPage==='group'&&route.page==='group'&&currentGroup?.id===state.groupId){
          observeVisibleMediaThumbnails($('#media-content'),currentDisplayItems,'group');
        }
      };

      const flightSource=(slide,content)=>{
        if(!content)return '';
        if(content.element.tagName==='IMG')return content.element.currentSrc||content.element.src;
        if(content.element.tagName==='CANVAS'){try{return content.element.toDataURL('image/jpeg',.86);}catch{}}
        return slide.item.thumbnailBlob instanceof Blob?thumbnailUrl(slide.item):'';
      };
      const finishExit=async()=>{
        root.classList.add('viewer-exiting');
        root.removeAttribute('id');
        // Mở lại trang bên dưới (trình xem vẫn đang che) rồi mới đo vị trí ô đích.
        unlockPage();
        const reduced=prefersReducedMotion();
        const item=activeClosingSlide?.item;
        const content=activeClosingSlide?.el.isConnected?mediaContentRect(activeClosingSlide):null;
        const destination=item&&!reduced&&!isIOSWebKit()?libraryThumbnail(item.id):null;
        const source=destination&&content?flightSource(activeClosingSlide,content):'';
        if(source){
          const flight=await flyImage(source,content,destination.rect,{toRadius:destination.radius,duration:320});
          stage.style.visibility='hidden';
          destination.image.style.visibility='hidden';
          await Promise.all([
            flight.run(),
            runElementAnimation(root,[{opacity:1},{opacity:0}],{duration:260,easing:'ease-out',fill:'forwards'})
          ]);
          destination.image.style.visibility='';
          root.style.opacity='0';
          flight.element.remove();
        }else{
          await Promise.all([
            runElementAnimation(root,[{opacity:1},{opacity:0}],{duration:reduced?170:240,easing:'ease-out',fill:'forwards'}),
            (reduced||isIOSWebKit())?null:runElementAnimation(stage,[{scale:'1'},{scale:'.93'}],{duration:240,easing:'ease-out',fill:'forwards'})
          ]);
          root.style.opacity='0';
        }
        removeViewer();
      };
      // When an item was deleted, refresh the covered library first. Otherwise
      // the deleted tile would briefly reappear between the viewer and the grid.
      Promise.resolve(refreshCoveredPage()).catch(error=>{
        console.warn('Không thể làm mới thư viện trước khi đóng trình xem:',error);
      }).finally(finishExit);
      viewerState=null;
    };
    state.removeCurrent=async()=>{
      const removed=current();
      if(!removed)return;
      removed.deletedAt=Date.now();await updateMediaMetadata(removed);
      state.hasRemoved=true;
      const oldIndex=state.index;state.items.splice(oldIndex,1);
      if(!state.items.length){state.close();return;}
      state.index=Math.min(oldIndex,state.items.length-1);
      for(const id of [...state.slides.keys()]){
        const slide=state.slides.get(id);
        if(slide){slide.dead=true;if(slide.media?.tagName==='VIDEO'){slide.media.pause();disconnectVideoAudioGraph(slide.media);slide.media.removeAttribute('src');slide.media.load();}if(slide.url)URL.revokeObjectURL(slide.url);slide.el.remove();state.slides.delete(id);}
      }
      refresh();activate();
      if(!prefersReducedMotion())active()?.layer.animate?.([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'scale(1)'}],{duration:280,easing:MOTION_EASE});
      notify('Đã chuyển vào thùng rác.');
    };
    state.update=()=>{labels();};
    const points=new Map();let gesture=null,dragRenderFrame=0,pendingDragOffset=0;
    const schedulePlace=offset=>{
      pendingDragOffset=offset;
      if(dragRenderFrame)return;
      dragRenderFrame=requestAnimationFrame(()=>{
        dragRenderFrame=0;
        place(pendingDragOffset);
      });
    };
    const pair=()=>{const [p1,p2]=[...points.values()];return {distance:Math.hypot(p1.x-p2.x,p1.y-p2.y),x:(p1.x+p2.x)/2,y:(p1.y+p2.y)/2};};
    stage.addEventListener('pointerdown',event=>{
      if(isVideo(current())&&!isIOSWebKit()){
        const video=activeVideo();
        if(video){
          const graph=getVideoAudioGraph(video);
          if(graph){
            const now=graph.context.currentTime;
            try{
              graph.gain.gain.cancelScheduledValues(now);
              graph.gain.gain.setValueAtTime(state.videoVolume,now);
            }catch{}
            if(graph.context.state!=='running'&&graph.context.state!=='closed')resumeVideoAudioContext();
          }
        }
      }
      stage.setPointerCapture(event.pointerId);
      points.set(event.pointerId,{x:event.clientX,y:event.clientY});
      active()?.layer.classList.remove('smooth');
      if(points.size===1){
        // Chạm giữa lúc đang trượt: tiếp tục từ đúng vị trí đang thấy, không nhảy cóc.
        let base=0;
        const slide=active();
        if(slide&&root.classList.contains('sliding')){
          const transform=getComputedStyle(slide.el).transform;
          if(transform&&transform!=='none'){const matrix=new DOMMatrixReadOnly(transform);base=isVideo(current())?matrix.m42:matrix.m41;}
        }
        root.classList.remove('sliding');place(base);
        gesture={x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,dx:0,dy:0,base,axis:'',dismiss:false,moved:false,multi:false,velocity:0,time:event.timeStamp,videoPaused:false,wasPlaying:false};
      }else if(gesture){
        gesture.multi=true;gesture.pinch=pair();gesture.scale=state.scale;
        if(gesture.dismiss){gesture.dismiss=false;resetDismiss();}
        place(0);
      }
    });
    stage.addEventListener('pointermove',event=>{
      if(!points.has(event.pointerId)||!gesture)return;
      points.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(points.size>=2){
        if(!isVideo(current())&&gesture.pinch){
          const p=pair(),scale=Math.max(1,Math.min(8,gesture.scale*p.distance/gesture.pinch.distance));
          state.scale=scale;
          if(scale<=1.01)state.panX=state.panY=0;
          applyZoom();
          if(scale>1.15)upgradeViewerImageToOriginal(slide);
          event.preventDefault();
        }
        return;
      }
      const vertical=isVideo(current()),delta=vertical?event.clientY-gesture.lastY:event.clientX-gesture.lastX;
      const dt=Math.max(1,event.timeStamp-gesture.time);
      gesture.velocity=0.7*(delta/dt)+0.3*gesture.velocity;
      gesture.time=event.timeStamp;gesture.dx=event.clientX-gesture.x;gesture.dy=event.clientY-gesture.y;
      if(Math.hypot(gesture.dx,gesture.dy)>8)gesture.moved=true;
      if(gesture.moved&&!gesture.axis){
        gesture.axis=Math.abs(gesture.dx)>=Math.abs(gesture.dy)?'x':'y';
        // Ảnh không phóng to: kéo xuống để đóng.
        gesture.dismiss=!vertical&&!gesture.multi&&state.scale===1&&gesture.axis==='y'&&gesture.dy>0&&!gesture.base;
        if(gesture.dismiss)clearTimeout(state.tapTimer);
      }
      if(gesture.dismiss){
        applyDismiss(gesture.dx,gesture.dy);
        gesture.lastX=event.clientX;gesture.lastY=event.clientY;
        return;
      }
      if(gesture.moved){
        if(vertical&&!gesture.videoPaused){
          gesture.videoPaused=true;
          const movingVideo=activeVideo();
          if(movingVideo&&!movingVideo.paused){gesture.wasPlaying=true;movingVideo.pause();}
        }
        const primary=vertical?gesture.dy:gesture.dx;
        const cross=vertical?gesture.dx:gesture.dy;
        const direction=primary<0?1:-1;
        // Preload the target image/video as soon as the intended swipe axis is clear.
        if(Math.abs(primary)>=8&&Math.abs(primary)>Math.abs(cross)*0.8&&gesture.preloadDirection!==direction){
          gesture.preloadDirection=direction;
          warmNeighbor(direction);
        }
      }
      if(!vertical&&state.scale>1){
        state.panX+=event.clientX-gesture.lastX;state.panY+=event.clientY-gesture.lastY;
        applyZoom();
      }else if(gesture.moved&&!gesture.multi){
        let offset=gesture.base+(vertical?gesture.dy:gesture.dx);
        if((offset>0&&state.index===0)||(offset<0&&state.index===state.items.length-1))offset*=0.28;
        schedulePlace(offset);
      }
      gesture.lastX=event.clientX;gesture.lastY=event.clientY;
    },{passive:false});
    stage.addEventListener('pointerup',event=>{
      if(!points.delete(event.pointerId)||!gesture)return;
      if(points.size){
        // Nhấc một ngón sau khi chụm: tránh ảnh nhảy khi kéo tiếp bằng ngón còn lại.
        const rest=[...points.values()][0];gesture.lastX=rest.x;gesture.lastY=rest.y;
        return;
      }
      // Giữ yên rồi mới nhấc tay thì không tính là vuốt nhanh.
      if(event.timeStamp-gesture.time>100)gesture.velocity=0;
      if(gesture.dismiss){
        const distance=event.clientY-gesture.y;
        if(distance>110||(gesture.velocity>0.5&&distance>40))state.close();
        else resetDismiss();
        gesture=null;return;
      }
      const vertical=isVideo(current());
      // pointerup có thể mang tọa độ mới hơn pointermove cuối; luôn chốt đúng điểm nhấc tay.
      const finalDx=event.clientX-gesture.x;
      const finalDy=event.clientY-gesture.y;
      const finalStepDelta=vertical?finalDy:finalDx;
      const finalCrossDelta=vertical?finalDx:finalDy;
      if(!gesture.moved&&Math.hypot(finalDx,finalDy)>8)gesture.moved=true;
      const finalDt=Math.max(1,event.timeStamp-gesture.time);
      const finalSegment=vertical?event.clientY-gesture.lastY:event.clientX-gesture.lastX;
      if(Math.abs(finalSegment)>0)gesture.velocity=0.7*(finalSegment/finalDt)+0.3*gesture.velocity;
      gesture.dx=finalDx;
      gesture.dy=finalDy;
      if(dragRenderFrame){cancelAnimationFrame(dragRenderFrame);dragRenderFrame=0;}
      if(gesture.moved&&!gesture.multi&&(vertical||state.scale===1)){
        let finalOffset=gesture.base+finalStepDelta;
        if((finalOffset>0&&state.index===0)||(finalOffset<0&&state.index===state.items.length-1))finalOffset*=0.28;
        pendingDragOffset=finalOffset;
        place(finalOffset);
      }
      const delta=finalStepDelta,cross=finalCrossDelta;
      if(!gesture.moved&&!gesture.multi){
        if(gesture.base){animate(300);place(0);}
        const now=Date.now();
        if(!vertical&&now-state.lastTap<300){
          clearTimeout(state.tapTimer);state.lastTap=0;
          state.scale=state.scale>1?1:2.5;
          state.panX=state.panY=0;
          const slide=active();if(slide){slide.layer.classList.add('smooth');applyZoom();if(state.scale>1)upgradeViewerImageToOriginal(slide);}
        }else{
          if(vertical){
            const slide=active(),video=activeVideo();
            if(video){
              if(!isIOSWebKit())resumeVideoAudioContext();
              const graph=isIOSWebKit()?null:getVideoAudioGraph(video);
              if(graph){
                const now=graph.context.currentTime;
                try{
                  graph.gain.gain.cancelScheduledValues(now);
                  graph.gain.gain.setValueAtTime(state.videoVolume,now);
                }catch{}
              }
              if(video.muted&&!state.soundOff){
                slide.audioFallback=false;
                slide.audioBlocked=false;
                slide.playInFlight=false;
                slide.userPaused=false;
                video.muted=false;
                playFromGesture(slide);
              }else if(!state.soundOff){
                slide.audioBlocked=false;
                if(video.paused)playFromGesture(slide);
              }
              labels();
            }
            // A single tap on the video always toggles the viewer controls.
            // Audio recovery above remains independent from this visibility toggle.
            setClean(!state.clean);
          }else{
            state.lastTap=now;clearTimeout(state.tapTimer);
            state.tapTimer=setTimeout(()=>setClean(!state.clean),300);
          }
        }
      }else if(state.scale===1){
        // Dùng chung một công thức chuyển cảnh cho cả ảnh (trục ngang) và video (trục dọc).
        const length=vertical?stage.clientHeight:stage.clientWidth;
        const total=gesture.base+delta;
        const distance=Math.abs(total);
        const speed=Math.abs(gesture.velocity);
        const flick=speed>0.4&&Math.abs(delta)>24;
        const reversed=flick&&Math.sign(gesture.velocity)!==Math.sign(total);
        if(!gesture.multi&&!reversed&&Math.abs(delta)>Math.abs(cross)&&(flick||distance>length*0.22)){
          // Vuốt càng nhanh thì dừng càng gọn (260–420ms).
          const settleDuration=Math.round(Math.max(260,420-Math.min(1.6,speed)*100));
          state.step(total<0?1:-1,settleDuration);
        }else{
          animate(320);place(0);
          if(gesture.wasPlaying)startVideo(active());
        }
      }
      gesture=null;
    });
    stage.addEventListener('pointercancel',event=>{
      // iOS có thể hủy cử chỉ (thông báo, cử chỉ hệ thống): phải dọn để lần chạm sau không bị hiểu là hai ngón.
      if(!points.delete(event.pointerId)||!gesture||points.size)return;
      if(dragRenderFrame){cancelAnimationFrame(dragRenderFrame);dragRenderFrame=0;}
      if(gesture.dismiss)resetDismiss();
      if(state.scale<=1.01){animate(320);place(0);}
      if(gesture.wasPlaying)startVideo(active());
      gesture=null;
    });
    progress.addEventListener('input',()=>{const video=activeVideo();if(video?.duration)video.currentTime=progress.value/1000*video.duration;});
    // Thanh âm lượng. Trên iPhone, iOS không cho đặt âm lượng video trực tiếp nên dùng Web Audio,
    // nhưng chỉ khi người dùng kéo xuống dưới 100%; ở 100% video chạy đường native như cũ.
    const applyVolumeLabel=()=>{volumeValue.textContent=Math.round(state.videoVolume*100)+'%';};
    const unlockVolumeControl=()=>{
      if(isIOSWebKit()){iosWebAudioEnabled=true;}
      return resumeVideoAudioContext();
    };
    const applyVideoVolume=()=>{
      const video=activeVideo();
      if(video)setVideoOutputVolume(video,state.videoVolume);
    };
    volumeInput.addEventListener('pointerdown',()=>{if(isIOSWebKit()&&Number(volumeInput.value)<100)unlockVolumeControl();},{passive:true});
    volumeInput.addEventListener('input',()=>{
      state.videoVolume=Math.min(1,Math.max(0,Number(volumeInput.value)/100));
      const item=current();
      if(item?.type==='video')item.playbackVolume=state.videoVolume;
      applyVideoVolume();
      applyVolumeLabel();
    });
    volumeInput.addEventListener('change',async()=>{
      // Kết thúc chạm: lúc này iOS cho phép bật AudioContext, rồi áp dụng âm lượng.
      if(isIOSWebKit()&&state.videoVolume<0.999){
        iosWebAudioEnabled=true;
        try{await resumeVideoAudioContext();}catch{}
      }
      applyVideoVolume();
      applyVolumeLabel();
      const item=current();
      if(item?.type==='video'){
        try{await updateMediaMetadata(item);}
        catch(error){console.warn('Không lưu được âm lượng riêng của video:',error);}
      }
    });
    playButton.addEventListener('click',event=>{
      event.stopPropagation();
      const slide=active(),video=activeVideo();
      if(!slide||!video)return;
      if(video.paused)playFromGesture(slide);
      else{slide.userPaused=true;slide.playInFlight=false;video.pause();}
      labels();
    });
    root.addEventListener('click',event=>{
      const button=event.target.closest('[data-viewer]');
      if(button){viewerAction(button.dataset.viewer);return;}
    });
    refresh();
    // Gọi ngay trong lượt chạm để Safari cho phát video; không chờ tải xong mới hiện trình xem.
    void activate();
    const openingSlide=active();
    const openingPosters=openingSlide?$$('img',openingSlide.el).filter(image=>image.getAttribute('src')):[];
    await Promise.race([
      Promise.all(openingPosters.map(image=>image.decode?.().catch(()=>{}))),
      new Promise(resolve=>setTimeout(resolve,220))
    ]);
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(state.closed||!root.isConnected)return;
    const reduced=prefersReducedMotion();
    const targetRect=originRect&&!reduced&&!isIOSWebKit()?mediaContentRect(openingSlide):null;
    let flight=null;
    if(targetRect){
      flight=await flyImage(originSrc,originRect,targetRect,{fromRadius:originRadius,duration:360});
      if(state.closed||!root.isConnected){flight.element.remove();return;}
      stage.style.visibility='hidden';
    }
    if(isIOSWebKit()){
      // The previous root fade let the old grid remain visible behind the full-size
      // media for several frames. The double image looked like the photo moved.
      // Reveal the opaque viewer in one frame after its preview has decoded.
      root.style.opacity='1';
    }else{
      root.style.opacity='';
      if(!reduced){
        $('.viewer-top',root).animate?.([{translate:'0 -14px'},{translate:'0 0'}],{duration:320,easing:MOTION_EASE});
        $('.viewer-bottom',root).animate?.([{translate:'0 18px'},{translate:'0 0'}],{duration:340,easing:MOTION_EASE});
      }
    }
    const fade=isIOSWebKit()
      ?Promise.resolve()
      :runElementAnimation(root,[{opacity:0},{opacity:1}],{duration:reduced?160:flight?260:240,easing:'ease-out'});
    if(flight){
      await Promise.all([fade,flight.run()]);
      if(!state.closed)stage.style.visibility='';
      flight.element.remove();
    }else if(!reduced&&!isIOSWebKit()){
      await Promise.all([fade,runElementAnimation(stage,[{scale:'.94'},{scale:'1'}],{duration:300,easing:MOTION_EASE})]);
    }
  }
  function documentExtension(item){
    return (String(item?.name||'').split('.').pop()||'').toLowerCase();
  }
  function parseDelimitedPreview(source,delimiter){
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<source.length;i++){
      const ch=source[i];
      if(ch==='"'){
        if(quoted&&source[i+1]==='"'){cell+='"';i++;}
        else quoted=!quoted;
      }else if(ch===delimiter&&!quoted){
        row.push(cell);cell='';
      }else if((ch==='\n'||ch==='\r')&&!quoted){
        if(ch==='\r'&&source[i+1]==='\n')i++;
        row.push(cell);cell='';
        if(row.some(value=>value.length))rows.push(row);
        row=[];
        if(rows.length>=81)break;
      }else cell+=ch;
    }
    if(cell.length||row.length){row.push(cell);rows.push(row);}
    return rows.slice(0,81);
  }
  async function closeDocumentPreview(){
    if(documentClosingPromise){await documentClosingPromise;return;}
    const state=documentPreviewState;
    if(!state)return;
    documentPreviewState=null;
    const panel=$('.document-panel',state.el);
    const reduced=prefersReducedMotion();
    const closing=(async()=>{
      await Promise.all([
        runElementAnimation(state.el,[{opacity:1},{opacity:0}],
          {duration:reduced?170:230,easing:'ease-in',fill:'forwards'}),
        runElementAnimation(panel,reduced?[{opacity:1},{opacity:0}]:[{transform:'translate3d(0,0,0)'},{transform:'translate3d(0,48px,0)'}],
          {duration:reduced?170:230,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'})
      ]);
      state.el.remove();
      if(state.url)URL.revokeObjectURL(state.url);
      if(!document.querySelector('.document-viewer'))document.body.classList.remove('document-open');
    })();
    documentClosingPromise=closing;
    try{await closing;}finally{if(documentClosingPromise===closing)documentClosingPromise=null;}
  }
  function animateDocumentEntrance(overlay){
    if(!overlay)return;
    const reduced=prefersReducedMotion();
    const panel=$('.document-panel',overlay);
    void runElementAnimation(overlay,[{opacity:0},{opacity:1}],
      {duration:reduced?170:230,easing:'ease-out',fill:'both'});
    void runElementAnimation(panel,reduced?[{opacity:0},{opacity:1}]:[{transform:'translate3d(0,56px,0)'},{transform:'translate3d(0,0,0)'}],
      {duration:reduced?170:380,easing:'cubic-bezier(.32,.72,0,1)',fill:'both'});
  }
  function isIOSDevice(){
    const ua=navigator.userAgent||'';
    return /iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  }
  // ---- Tên tệp và loại tệp khi tải về / chia sẻ ----
  // iOS dựa vào đuôi tệp và loại MIME để biết tệp là ảnh, video hay "tệp chung". Tệp không có đuôi
  // (ví dụ "0001") sẽ không mở được và không hiện nút lưu vào Ảnh. Hàm dưới đây bổ sung đuôi/MIME đúng.
  const FILE_EXT_BY_MIME={'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp','image/heic':'heic','image/heif':'heif','video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','video/x-m4v':'m4v','video/3gpp':'3gp','audio/mpeg':'mp3','audio/mp4':'m4a','application/pdf':'pdf'};
  const MIME_BY_FILE_EXT={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',heic:'image/heic',heif:'image/heif',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',m4v:'video/x-m4v','3gp':'video/3gpp',mp3:'audio/mpeg',m4a:'audio/mp4',pdf:'application/pdf'};
  const fileKindCache=new WeakMap();
  function sniffFileKind(b){
    if(!b||b.length<4)return null;
    const ascii=(from,to)=>String.fromCharCode(...b.slice(from,to));
    if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF)return {mime:'image/jpeg',ext:'jpg'};
    if(b[0]===0x89&&ascii(1,4)==='PNG')return {mime:'image/png',ext:'png'};
    if(ascii(0,4)==='GIF8')return {mime:'image/gif',ext:'gif'};
    if(ascii(0,4)==='RIFF'&&b.length>=12&&ascii(8,12)==='WEBP')return {mime:'image/webp',ext:'webp'};
    if(ascii(0,4)==='%PDF')return {mime:'application/pdf',ext:'pdf'};
    if(b[0]===0x1A&&b[1]===0x45&&b[2]===0xDF&&b[3]===0xA3)return {mime:'video/webm',ext:'webm'};
    if(b.length>=12&&ascii(4,8)==='ftyp'){
      const brand=ascii(8,12);
      if(['heic','heix','hevc','hevx','heim','heis'].includes(brand))return {mime:'image/heic',ext:'heic'};
      if(['mif1','msf1'].includes(brand))return {mime:'image/heif',ext:'heif'};
      if(brand==='qt  ')return {mime:'video/quicktime',ext:'mov'};
      if(brand==='M4V '||brand==='M4VH')return {mime:'video/x-m4v',ext:'m4v'};
      if(brand==='M4A ')return {mime:'audio/mp4',ext:'m4a'};
      if(brand.startsWith('3gp'))return {mime:'video/3gpp',ext:'3gp'};
      return {mime:'video/mp4',ext:'mp4'};
    }
    if(ascii(0,3)==='ID3'||(b[0]===0xFF&&(b[1]&0xE0)===0xE0))return {mime:'audio/mpeg',ext:'mp3'};
    return null;
  }
  async function primeFileKind(item){
    const blob=item?.blob;
    if(!(blob instanceof Blob)||fileKindCache.has(blob))return;
    try{
      const bytes=new Uint8Array(await blob.slice(0,32).arrayBuffer());
      const kind=sniffFileKind(bytes);
      fileKindCache.set(blob,kind||{});
    }catch{}
  }
  // Đọc trước vài byte đầu của tệp (nhẹ) để lúc bấm Lưu/Chia sẻ không phải chờ; share() phải chạy ngay trong thao tác chạm.
  function primeFileKinds(items){
    const list=(items||[]).filter(item=>item?.blob instanceof Blob&&!fileKindCache.has(item.blob)).slice(0,20);
    if(!list.length)return;
    (async()=>{
      for(let i=0;i<list.length;i++){
        await primeFileKind(list[i]);
        if(i%10===9)await new Promise(resolve=>setTimeout(resolve,0));
      }
    })();
  }
  function resolveShareFileInfo(item){
    const blob=item.blob;
    const usable=value=>typeof value==='string'&&value&&value!=='application/octet-stream';
    const sniffed=fileKindCache.get(blob)||{};
    let name=String(item.name||'').trim().replace(/[\\/:*?"<>|]+/g,'_')||'kho-tep';
    const match=/\.([a-z0-9]{2,5})$/i.exec(name);
    const extFromName=match&&MIME_BY_FILE_EXT[match[1].toLowerCase()]?match[1].toLowerCase():'';
    let mime=sniffed.mime||(usable(item.mime)?item.mime:'')||(usable(blob.type)?blob.type:'')||(extFromName?MIME_BY_FILE_EXT[extFromName]:'');
    if(!mime)mime=item.type==='video'?'video/mp4':item.type==='image'?'image/jpeg':'application/octet-stream';
    if(!extFromName){
      const ext=sniffed.ext||FILE_EXT_BY_MIME[mime];
      if(ext)name=name.replace(/\.+$/,'')+'.'+ext;
    }
    return {name,mime};
  }
  function buildShareFile(item){
    const info=resolveShareFileInfo(item);
    return new File([item.blob],info.name,{type:info.mime});
  }
  function requestFileShare(items,purpose='share'){
    const valid=items.filter(item=>item?.blob instanceof Blob);
    if(!valid.length)return notify('Không tìm thấy dữ liệu tệp gốc.');
    if(!navigator.share||typeof File==='undefined'){
      return notify('Trình duyệt này chưa hỗ trợ bảng chia sẻ tệp. Hãy mở ứng dụng bằng Safari mới nhất.');
    }
    primeFileKinds(valid);
    const files=valid.map(buildShareFile);
    const title=files.length===1?files[0].name:(purpose==='save'?'Lưu '+files.length+' tệp':'Chia sẻ '+files.length+' tệp');
    try{
      // The canShare probe checks only the files field. Keep share() in this
      // same tap handler so iOS does not discard transient user activation.
      if(typeof navigator.canShare==='function'&&!navigator.canShare({files})){
        return notify(files.length>1
          ?'iPhone không nhận gói '+files.length+' tệp cùng lúc. Hãy chọn ít tệp hơn.'
          :'iPhone không hỗ trợ chia sẻ trực tiếp định dạng tệp này.');
      }
      const pending=navigator.share({files,title});
      Promise.resolve(pending).catch(error=>{
        if(error?.name!=='AbortError')notify('Không thể mở bảng chia sẻ. Hãy thử lại.');
      });
      return true;
    }catch(error){
      if(error?.name!=='AbortError')notify('Không thể mở bảng chia sẻ. Hãy thử lại.');
      return false;
    }
  }
  function downloadMediaItem(item){
    if(!(item?.blob instanceof Blob))return notify('Không tìm thấy dữ liệu tệp gốc.');
    // On iPhone/iPad PWAs, blob: anchors open Quick Look instead of downloading.
    // Use the native file share sheet so the user can choose Save Image / Save to Files.
    if(isIOSDevice())return requestFileShare([item],'save');
    const url=URL.createObjectURL(item.blob),anchor=document.createElement('a');
    anchor.href=url;anchor.download=resolveShareFileInfo(item).name;
    document.body.append(anchor);anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function getBulkSelectedMedia(){
    const ids=bulkSelection.ids;
    if(bulkSelection.scope==='search')return currentSearchResults.filter(item=>ids.has(item.id));
    if(currentGroup&&bulkSelection.scope==='media:'+currentGroup.id)return currentDisplayItems.filter(item=>ids.has(item.id));
    if(bulkSelection.scope==='trash'){
      const mediaIds=new Set([...ids].filter(key=>key.startsWith('m:')).map(key=>key.slice(2)));
      return currentTrashMedia.filter(item=>mediaIds.has(item.id));
    }
    return [];
  }
  function saveSelectedMedia(items){
    const valid=items.filter(item=>item?.blob instanceof Blob);
    if(!valid.length)return notify('Không có tệp gốc để lưu.');
    if(isIOSDevice())return requestFileShare(valid,'save');
    for(const item of valid)downloadMediaItem(item);
    notify('Đã gửi '+valid.length+' tệp đến mục Tải xuống.');
  }
  function shareSelectedMedia(items){
    const valid=items.filter(item=>item?.blob instanceof Blob);
    if(!valid.length)return notify('Không có tệp gốc để chia sẻ.');
    return requestFileShare(valid,'share');
  }
  async function extractZipIntoVault(entries,vaultId,archiveName){
    const mediaEntries=entries.filter(entry=>{
      const kind=noLogoKind(entry.name);
      return kind==='image'||kind==='video';
    });
    if(!mediaEntries.length)throw new Error('ZIP này không có ảnh hoặc video được hỗ trợ để lưu vào kho.');
    const vault=await get('vaults',vaultId);
    if(!vault||vault.deletedAt)throw new Error('Không tìm thấy kho đích.');
    let groups=(await getAll('groups')).filter(group=>group.vaultId===vaultId&&!group.deletedAt);
    const destinationFor=async kind=>{
      const type=kind==='image'?'image':'video';
      let target=groups.find(group=>group.type===type);
      if(!target)target=groups.find(group=>group.type==='other');
      if(!target){
        const id=uid();
        target={id,vaultId,name:kind==='image'?'Ảnh trích xuất từ ZIP':'Video trích xuất từ ZIP',type,icon:kind==='image'?'▧':'▷',order:groups.length,createdAt:Date.now()};
        await put('groups',target);groups.push(target);
      }
      return target;
    };
    const nextOrder=new Map();
    const allMedia=await getAll('media');
    groups.forEach(group=>nextOrder.set(group.id,allMedia.filter(item=>item.groupId===group.id).length));
    let added=0,imageCount=0,videoCount=0;
    for(const entry of mediaEntries){
      const kind=noLogoKind(entry.name);
      const target=await destinationFor(kind);
      const ext=noLogoExtension(entry.name);
      const mime=noLogoMime(entry.name,entry.blob.type);
      const order=nextOrder.get(target.id)||0;
      const fileName=entry.name.split('/').pop()||'nologo-file.'+ext;
      await putMedia({
        id:uid(),vaultId,groupId:target.id,name:fileName,size:entry.blob.size,mime,
        type:kind,createdAt:Date.now(),order,manualOrder:order,blob:entry.blob,
        source:'ZIP archive',sourceTitle:archiveName||'ZIP archive',
        note:'Được trích xuất từ '+(archiveName||'tệp ZIP')
      });
      nextOrder.set(target.id,order+1);
      added++;
      if(kind==='image')imageCount++;else videoCount++;
    }
    // Always show the destination vault overview after extraction so the user
    // can immediately see the updated image/video group counts, even when the
    // ZIP was opened from a different group in that same vault.
    await openVault(vaultId);
    return {added,imageCount,videoCount};
  }
  async function openZipArchive(item){
    if(!(item?.blob instanceof Blob))return notify('Không tìm thấy dữ liệu ZIP gốc.');
    await closeDocumentPreview();
    const overlay=document.createElement('div');
    overlay.className='document-viewer zip-viewer';
    document.body.classList.add('document-open');
    overlay.innerHTML='<section class="document-panel" role="dialog" aria-modal="true" aria-label="Mở tệp ZIP"><header class="document-toolbar"><button type="button" class="document-toolbar-button" data-zip-action="close" aria-label="Đóng">×</button><div class="document-heading"><strong>'+esc(item.name)+'</strong><small>'+fmt(item.size)+' · ZIP archive</small></div><button type="button" class="document-toolbar-button" data-zip-action="download" aria-label="Tải ZIP">⇩</button></header><div class="document-content"><div class="document-loading" id="zip-loading">Đang đọc danh sách tệp trong ZIP…</div><div class="zip-file-list" id="zip-file-list" hidden></div></div><footer class="document-actions zip-actions" id="zip-actions" hidden><label class="zip-destination-label" for="zip-destination-vault">Lưu ảnh/video vào kho</label><select class="form-field" id="zip-destination-vault"></select><button type="button" class="primary-button" id="zip-extract-button">Trích xuất và lưu vào kho</button></footer></section>';
    document.body.append(overlay);
    animateDocumentEntrance(overlay);
    const state={el:overlay,url:null,item};documentPreviewState=state;
    let entries=[];
    overlay.addEventListener('click',async event=>{
      if(event.target===overlay){closeDocumentPreview();return;}
      const button=event.target.closest('[data-zip-action]');
      if(button){
        if(button.dataset.zipAction==='close')return closeDocumentPreview();
        if(button.dataset.zipAction==='download')return downloadMediaItem(item);
      }
      if(event.target.closest('#zip-extract-button')){
        const extractButton=$('#zip-extract-button',overlay);
        const vaultId=$('#zip-destination-vault',overlay)?.value;
        if(!vaultId)return notify('Hãy chọn kho đích trước.');
        extractButton.disabled=true;extractButton.textContent='Đang trích xuất…';
        try{
          const outcome=await extractZipIntoVault(entries,vaultId,item.name);
          notify('Đã lưu '+outcome.added+' tệp: '+outcome.imageCount+' ảnh, '+outcome.videoCount+' video.');
          extractButton.textContent='Đã lưu thành công';
        }catch(error){
          console.error('ZIP extraction error:',error);
          notify(error.message||'Không thể trích xuất ZIP.');
          extractButton.disabled=false;extractButton.textContent='Thử trích xuất lại';
        }
      }
    });
    try{
      entries=await readZipArchiveEntries(item.blob,{maxEntries:180,maxTotal:450*1024*1024,maxEntry:180*1024*1024});
      const mediaEntries=entries.filter(entry=>['image','video'].includes(noLogoKind(entry.name)));
      const list=$('#zip-file-list',overlay);
      const display=entries.slice(0,180).map(entry=>{
        const kind=noLogoKind(entry.name);
        const label=kind==='image'?'Ảnh':kind==='video'?'Video':'Tệp';
        return '<div class="zip-file-row"><span class="zip-file-kind">'+(kind==='image'?'▧':kind==='video'?'▷':'▤')+'</span><span class="zip-file-copy"><strong>'+esc(entry.name.split('/').pop())+'</strong><small>'+label+' · '+fmt(entry.size)+'</small></span></div>';
      }).join('');
      list.innerHTML=display||'<div class="empty-state">ZIP không chứa tệp nào có thể hiển thị.</div>';
      list.hidden=false;
      $('#zip-loading',overlay).hidden=true;
      if(mediaEntries.length){
        const vaults=(await getAll('vaults')).filter(v=>!v.deletedAt);
        const select=$('#zip-destination-vault',overlay);
        select.innerHTML=vaults.map(v=>'<option value="'+esc(v.id)+'" '+(v.id===(item.vaultId||NOLOGO_VAULT_ID)?'selected':'')+'>'+esc(v.name)+'</option>').join('');
        $('#zip-actions',overlay).hidden=false;
        $('#zip-extract-button',overlay).textContent='Trích xuất '+mediaEntries.length+' ảnh/video và lưu vào kho';
      }else{
        $('#zip-loading',overlay).textContent='ZIP này không có ảnh/video phù hợp để trích xuất. Bạn vẫn có thể tải tệp ZIP gốc xuống.';
        $('#zip-loading',overlay).hidden=false;
      }
    }catch(error){
      $('#zip-loading',overlay).textContent=error.message||'Không thể đọc tệp ZIP.';
    }
  }
  function officeXmlParse(source){
    const xml=new DOMParser().parseFromString(source,'application/xml');
    if(xml.getElementsByTagName('parsererror').length)throw new Error('Tài liệu Office có cấu trúc XML không hợp lệ.');
    return xml;
  }
  function officeNodes(node,name){
    return Array.from(node.getElementsByTagName('*')).filter(child=>child.localName===name);
  }
  function officeText(node){
    let output='';
    const walk=current=>{
      if(current.nodeType===Node.TEXT_NODE)return;
      if(current.nodeType!==Node.ELEMENT_NODE)return;
      if(current.localName==='t'){output+=current.textContent||'';return;}
      if(current.localName==='tab'){output+='\t';return;}
      if(current.localName==='br'||current.localName==='cr'){output+='\n';return;}
      for(const child of current.childNodes)walk(child);
    };
    walk(node);
    return output;
  }
  function officeParagraphMarkup(node){
    const text=officeText(node);
    if(!text.trim())return '<p class="office-empty-line"> </p>';
    const paragraphProperties=officeNodes(node,'pPr')[0];
    const alignment=paragraphProperties?officeNodes(paragraphProperties,'jc')[0]?.getAttribute('val'):'';
    const allowed=['center','right','both','justify'];
    const style=allowed.includes(alignment)?' style="text-align:'+(alignment==='both'?'justify':alignment)+'"':'';
    return '<p'+style+'>'+esc(text).replace(/\n/g,'<br>').replace(/\t/g,'&emsp;')+'</p>';
  }
  function renderDocxXml(source){
    const xml=officeXmlParse(source);
    const body=officeNodes(xml,'body')[0];
    if(!body)throw new Error('Không tìm thấy nội dung văn bản trong DOCX.');
    const content=[];
    for(const child of Array.from(body.children)){
      if(child.localName==='p')content.push(officeParagraphMarkup(child));
      else if(child.localName==='tbl'){
        const rows=officeNodes(child,'tr').slice(0,200).map(row=>{
          const cells=Array.from(row.children).filter(cell=>cell.localName==='tc');
          return '<tr>'+cells.slice(0,16).map(cell=>{
            const text=officeNodes(cell,'p').map(p=>officeText(p)).join('\n');
            return '<td>'+esc(text).replace(/\n/g,'<br>')+'</td>';
          }).join('')+'</tr>';
        }).join('');
        content.push('<div class="office-table-scroll"><table class="office-table"><tbody>'+rows+'</tbody></table></div>');
      }
    }
    return content.join('')||'<p>Không tìm thấy nội dung văn bản.</p>';
  }
  async function renderXlsxXml(entries){
    const byName=new Map(entries.map(entry=>[entry.name,entry]));
    const sharedEntry=byName.get('xl/sharedStrings.xml');
    let shared=[];
    if(sharedEntry){
      const xml=officeXmlParse(await sharedEntry.blob.text());
      shared=officeNodes(xml,'si').map(si=>officeNodes(si,'t').map(t=>t.textContent||'').join(''));
    }
    const workbookEntry=byName.get('xl/workbook.xml');
    let sheetPath='xl/worksheets/sheet1.xml';
    if(workbookEntry){
      const workbook=officeXmlParse(await workbookEntry.blob.text());
      const firstSheet=officeNodes(workbook,'sheet')[0];
      const relationId=firstSheet?.getAttribute('r:id')||firstSheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
      const relations=byName.get('xl/_rels/workbook.xml.rels');
      if(relationId&&relations){
        const relXml=officeXmlParse(await relations.blob.text());
        const rel=officeNodes(relXml,'Relationship').find(item=>item.getAttribute('Id')===relationId);
        if(rel){
          const target=(rel.getAttribute('Target')||'').replace(/^\//,'');
          sheetPath=target.startsWith('xl/')?target:'xl/'+target.replace(/^\.\//,'');
        }
      }
    }
    const sheetEntry=byName.get(sheetPath)||entries.find(entry=>/^xl\/worksheets\/sheet\d+\.xml$/i.test(entry.name));
    if(!sheetEntry)throw new Error('Không tìm thấy trang tính trong XLSX.');
    const xml=officeXmlParse(await sheetEntry.blob.text());
    const rows=officeNodes(xml,'row').slice(0,200);
    const matrix=rows.map(row=>{
      const cells=Array.from(row.children).filter(cell=>cell.localName==='c').slice(0,24);
      const values=[];
      for(const cell of cells){
        const reference=cell.getAttribute('r')||'';
        const letters=(reference.match(/^[A-Z]+/i)||[''])[0].toUpperCase();
        let column=0;
        for(const char of letters)column=column*26+char.charCodeAt(0)-64;
        const valueNode=officeNodes(cell,'v')[0];
        const inlineNode=officeNodes(cell,'t')[0];
        let value=valueNode?.textContent||inlineNode?.textContent||'';
        if(cell.getAttribute('t')==='s'){
          const index=Number(value);
          value=Number.isInteger(index)?(shared[index]??value):value;
        }else if(cell.getAttribute('t')==='b')value=value==='1'?'TRUE':'FALSE';
        if(column>0&&column<=24)values[column-1]=value;
      }
      return values;
    });
    const maxColumns=Math.min(24,Math.max(1,...matrix.map(row=>row.length)));
    return '<div class="office-table-scroll"><table class="office-table office-sheet"><tbody>'+matrix.map((row,index)=>'<tr>'+Array.from({length:maxColumns},(_,column)=>'<td>'+esc(row[column]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p class="office-preview-note">Bản xem trước giới hạn ở 200 dòng và 24 cột đầu tiên của trang tính đầu tiên.</p>';
  }
  async function renderPptxXml(entries){
    const slides=entries.filter(entry=>/^ppt\/slides\/slide\d+\.xml$/i.test(entry.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    if(!slides.length)throw new Error('Không tìm thấy trang trình chiếu trong PPTX.');
    const parts=[];
    for(let index=0;index<Math.min(slides.length,40);index++){
      const xml=officeXmlParse(await slides[index].blob.text());
      const paragraphs=officeNodes(xml,'p').map(p=>officeText(p)).filter(text=>text.trim());
      parts.push('<section class="office-slide-preview"><h3>Trang '+(index+1)+'</h3>'+paragraphs.map(text=>'<p>'+esc(text)+'</p>').join('')+'</section>');
    }
    return parts.join('')+'<p class="office-preview-note">Đang hiển thị tối đa 40 trang trình chiếu.</p>';
  }
  async function officePreviewMarkup(item){
    const ext=documentExtension(item);
    const entries=await readZipArchiveEntries(item.blob,{maxEntries:800,maxTotal:80*1024*1024,maxEntry:25*1024*1024});
    if(ext==='docx'){
      const documentEntry=entries.find(entry=>entry.name==='word/document.xml');
      if(!documentEntry)throw new Error('Không tìm thấy nội dung trong DOCX.');
      return '<article class="office-docx-preview">'+renderDocxXml(await documentEntry.blob.text())+'</article>';
    }
    if(ext==='xlsx'){
      return await renderXlsxXml(entries);
    }
    if(ext==='pptx'){
      return await renderPptxXml(entries);
    }
    throw new Error('Định dạng Office này chưa được hỗ trợ xem trước. Hãy mở hoặc tải tệp gốc xuống.');
  }
  async function openDocument(item){
    if(!(item?.blob instanceof Blob))return notify('Không tìm thấy dữ liệu tệp gốc.');
    await closeDocumentPreview();
    const ext=documentExtension(item);
    if(ext==='zip'||item.mime==='application/zip')return openZipArchive(item);
    const isPdf=ext==='pdf'||item.mime==='application/pdf';
    const isExecutable=ext==='exe';
    const isWord=['doc','docx','rtf','odt'].includes(ext);
    const previewBlob=isPdf&&item.blob.type!=='application/pdf'
      ?item.blob.slice(0,item.blob.size,'application/pdf')
      :item.blob;
    const url=URL.createObjectURL(previewBlob);
    const overlay=document.createElement('div');
    overlay.className='document-viewer';
    document.body.classList.add('document-open');
    const textExtensions=new Set(['txt','md','csv','tsv','json','xml','html','htm','log','yaml','yml','ini','js','css','sql','srt','vtt']);
    const isText=textExtensions.has(ext)||String(item.mime||'').startsWith('text/');
    const isOffice=['doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp','rtf'].includes(ext);
    let preview='';
    if(isPdf){
      preview='<div class="document-pdf-wrap"><iframe class="document-pdf-frame" src="'+esc(url)+'#toolbar=1&navpanes=0&view=FitH" title="'+esc(item.name)+'"></iframe><p class="document-pdf-fallback">Nếu bản xem trước PDF không hiển thị trên trình duyệt này, hãy chọn “Mở riêng” hoặc “Tải xuống”.</p></div>';
    }else if(isText){
      preview='<div class="document-text-preview" id="document-text-preview"><div class="document-loading">Đang đọc tài liệu…</div></div>';
    }else if(isExecutable){
      preview='<div class="document-unsupported executable-notice"><div class="document-unsupported-icon">⚙</div><strong>Đây là tệp chương trình Windows (.EXE)</strong><p>Kho của tôi chạy trong trình duyệt nên không thể thực thi EXE bên trong ứng dụng. Tệp gốc vẫn được giữ nguyên. Tải xuống trên PC rồi mở bằng Windows Explorer khi bạn tin tưởng nguồn tệp.</p></div>';
    }else if(isWord){
      preview='<div class="document-unsupported office-open-notice"><div class="document-unsupported-icon">W</div><strong>Mở tài liệu Word đầy đủ</strong><p>Bản xem trước trong kho chỉ đọc nội dung cơ bản, không giữ toàn bộ định dạng, bố cục, phông chữ, hình ảnh và tính năng chỉnh sửa của Word. Hãy dùng “Mở bằng Word / ứng dụng khác” để chuyển tệp gốc sang ứng dụng phù hợp.</p><div class="document-text-preview office-document-preview" id="office-document-preview"><div class="document-loading">Đang đọc bản xem trước…</div></div></div>';
    }else if(isOffice){
      preview='<div class="document-text-preview office-document-preview" id="office-document-preview"><div class="document-loading">Đang đọc tài liệu Office…</div></div>';
    }else{
      preview='<div class="document-unsupported"><div class="document-unsupported-icon">▱</div><strong>Chưa hỗ trợ xem trước định dạng này</strong><p>Bạn vẫn có thể mở tệp bằng ứng dụng khác hoặc tải tệp gốc xuống.</p></div>';
    }
    const openLabel=isExecutable?'Tải EXE xuống PC':isWord?'Mở bằng Word / ứng dụng khác':'Mở riêng';
    const downloadLabel=isExecutable?'Tải EXE':'Tải tệp gốc';
    overlay.innerHTML='<section class="document-panel" role="dialog" aria-modal="true" aria-label="Xem tài liệu"><header class="document-toolbar"><button type="button" class="document-toolbar-button" data-doc-action="close" aria-label="Đóng">×</button><div class="document-heading"><strong>'+esc(item.name)+'</strong><small>'+fmt(item.size)+' · '+esc(ext.toUpperCase()||item.mime||'Tài liệu')+'</small></div><button type="button" class="document-toolbar-button" data-doc-action="more" aria-label="Tùy chọn">⋯</button></header><div class="document-content">'+preview+'</div><footer class="document-actions"><button type="button" class="soft-button" data-doc-action="open">'+openLabel+'</button><button type="button" class="primary-button" data-doc-action="download">'+downloadLabel+'</button></footer></section>';
    document.body.append(overlay);
    animateDocumentEntrance(overlay);
    const state={el:overlay,url,item};documentPreviewState=state;
    overlay.addEventListener('click',async event=>{
      if(event.target===overlay){closeDocumentPreview();return;}
      const button=event.target.closest('[data-doc-action]');
      if(!button)return;
      const action=button.dataset.docAction;
      if(action==='close')return closeDocumentPreview();
      if(action==='download')return downloadMediaItem(item);
      if(action==='open'){
        if(isExecutable){
          if(isIOSDevice())return notify('Tệp EXE chỉ chạy trên Windows. Hãy tải tệp xuống PC để mở bằng Windows.');
          downloadMediaItem(item);
          return notify('Đã tải EXE xuống. Hãy mở tệp từ thư mục Tải xuống của Windows.');
        }
        if(isWord||isOffice){
          if(isIOSDevice())return requestFileShare([item],'share');
          downloadMediaItem(item);
          return notify('Đã tải tài liệu gốc. Mở tệp bằng Microsoft Word hoặc ứng dụng tương thích trên thiết bị.');
        }
        const anchor=document.createElement('a');anchor.href=url;anchor.target='_blank';anchor.rel='noopener';anchor.click();return;
      }
      if(action==='more'){
        const openHelp=isExecutable?'<p>EXE chỉ chạy trên Windows sau khi tải xuống. Không chạy chương trình trực tiếp trong trình duyệt.</p>':isWord?'<p>Tài liệu Word đầy đủ cần được mở bằng Microsoft Word hoặc ứng dụng tương thích. Bản xem trước trong kho không phải trình soạn thảo.</p>':'';
        showSheet(item.name,'<p>'+fmt(item.size)+' · '+esc(item.mime||ext.toUpperCase())+'</p>'+openHelp+'<button class="sheet-action" id="document-share">↗　Chia sẻ / Mở bằng ứng dụng khác</button><button class="sheet-action" id="document-download">⇩　Tải xuống</button>');
        $('#document-download').onclick=()=>{closeSheet();downloadMediaItem(item);};
        $('#document-share').onclick=async()=>{
          closeSheet();
          if(!navigator.share)return notify('Trình duyệt không hỗ trợ chia sẻ trực tiếp. Hãy tải tệp xuống để mở bằng ứng dụng khác.');
          try{
            const file=new File([item.blob],item.name,{type:item.mime||'application/octet-stream'});
            if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:item.name});
            else notify('Thiết bị không hỗ trợ chia sẻ tệp này.');
          }catch(error){if(error?.name!=='AbortError')notify('Không thể chia sẻ tệp lúc này.');}
        };
      }
    });
    if(isText){
      const target=$('#document-text-preview',overlay);
      try{
        const maxBytes=2*1024*1024;
        const truncated=item.blob.size>maxBytes;
        let text=await item.blob.slice(0,maxBytes).text();
        if(ext==='json'){
          try{text=JSON.stringify(JSON.parse(text),null,2);}catch{}
        }
        if(ext==='csv'||ext==='tsv'){
          const rows=parseDelimitedPreview(text,ext==='tsv'?'\t':',');
          const columns=Math.min(12,Math.max(1,...rows.map(row=>row.length)));
          target.innerHTML='<div class="document-table-scroll"><table class="document-data-table"><tbody>'+rows.map((row,index)=>'<tr>'+Array.from({length:columns},(_,column)=>index===0?'<th>'+esc(row[column]||'')+'</th>':'<td>'+esc(row[column]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(truncated||rows.length>80?'<p class="document-truncated">Bản xem trước giới hạn ở 80 dòng và 12 cột đầu tiên.</p>':'');
        }else{
          target.innerHTML='<pre class="document-pre">'+esc(text)+'</pre>'+(truncated?'<p class="document-truncated">Đang hiển thị 2 MB đầu tiên. Tải xuống để xem toàn bộ tài liệu.</p>':'');
        }
      }catch(error){
        target.innerHTML='<div class="document-unsupported"><strong>Không đọc được nội dung tệp</strong><p>'+esc(error.message||'Lỗi đọc tệp')+'</p></div>';
      }
    }
    if(isOffice){
      const target=$('#office-document-preview',overlay);
      try{
        target.innerHTML=await officePreviewMarkup(item);
      }catch(error){
        target.innerHTML='<div class="document-unsupported"><strong>Chưa thể xem trước tài liệu này</strong><p>'+esc(error.message||'Lỗi đọc tệp Office')+'. Tệp gốc vẫn được giữ nguyên; bạn có thể chọn “Mở riêng” hoặc “Tải xuống”.</p></div>';
      }
    }
  }
  function clock(value){if(!Number.isFinite(value))return '0:00';return Math.floor(value/60)+':'+String(Math.floor(value%60)).padStart(2,'0');}
  function nextViewer(step){viewerState?.step?.(step);}
  function closeViewer(){viewerState?.close?.();}
  async function viewerAction(action){
    const state=viewerState;if(!state)return;
    const item=state.items[state.index];
    const slide=state.slides.get(item.id);
    const media=slide?.media;
    if(action==='close')return closeViewer();
    if(action==='prev')return nextViewer(-1);
    if(action==='next')return nextViewer(1);
    if(action==='play'&&media?.tagName==='VIDEO'){
      if(media.paused){playFromGesture(slide);}
      else{slide.userPaused=true;slide.playInFlight=false;media.pause();}
      state.labels();return;
    }
    if(action==='mute'&&media?.tagName==='VIDEO'){
      resumeVideoAudioContext();
      if(media.muted&&slide.audioFallback&&!state.soundOff){
        slide.audioFallback=false;
        media.muted=false;
        playFromGesture(slide);
        state.labels();return;
      }
      if(slide.audioBlocked&&!media.muted){
        state.soundOff=false;
        playFromGesture(slide);
        state.labels();return;
      }
      state.soundOff=!media.muted;
      media.muted=state.soundOff;
      if(!media.muted&&media.paused)playFromGesture(slide);
      state.labels();return;
    }
    if(action==='favorite'){
      item.favorite=!item.favorite;await updateMediaMetadata(item);state.labels();
      notify(item.favorite?'Đã thêm yêu thích':'Đã bỏ yêu thích');return;
    }
    if(action==='download')return downloadMediaItem(item);
    if(action==='share')return requestFileShare([item],'share');
    if(action==='delete'){
      showSheet('Chuyển tệp vào thùng rác?','<p>'+esc(item.name)+'</p><button class="primary-button" id="confirm-viewer-delete" style="width:100%">Chuyển vào thùng rác</button>');
      $('#confirm-viewer-delete').onclick=async()=>{closeSheet();await state.removeCurrent();};
      return;
    }
    if(action==='menu'){
      showSheet(item.name,'<p>'+fmt(item.size)+' · '+dateText(item.createdAt)+'</p><button class="sheet-action" id="rename-media">✎　Sửa tên và ghi chú</button><button class="sheet-action danger" id="delete-media">⌫　Chuyển vào thùng rác</button>');
      $('#rename-media').onclick=async()=>{
        showSheet('Sửa tên và ghi chú tệp','<label class="form-label">Tên tệp hiển thị</label><input class="form-field" id="media-new-name" maxlength="180" value="'+esc(item.name)+'"><label class="form-label">Ghi chú một dòng</label><input class="form-field" id="media-new-note" maxlength="120" placeholder="Thêm ghi chú ngắn..." value="'+esc(item.note||'')+'"><button id="save-media-name" class="primary-button" style="width:100%">Lưu thay đổi</button>');
        $('#save-media-name').onclick=async()=>{item.name=$('#media-new-name').value.trim()||item.name;item.note=$('#media-new-note').value.trim();await updateMediaMetadata(item);state.hasRemoved=true;closeSheet();state.labels();};
      };
      $('#delete-media').onclick=async()=>{closeSheet();await state.removeCurrent();};
    }
  }
  async function renderSearch(requestedTerm){
    const openedFromNav=requestedTerm===undefined;
    const term=openedFromNav?'':String(requestedTerm);
    const ticket=beginNavigation();
    route={page:'search'};
    currentSearchTerm=term;
    const all=await getLiveMedia();
    if(isStaleNavigation(ticket))return;
    const q=term.normalize('NFC').trim().toLocaleLowerCase('vi');
    const normalizeName=value=>String(value||'').normalize('NFC').trim().toLocaleLowerCase('vi');
    const searchRank=name=>{
      const full=normalizeName(name);
      const dot=full.lastIndexOf('.');
      const base=dot>0?full.slice(0,dot):full;
      if(full===q||base===q)return 0;
      if(full.startsWith(q)||base.startsWith(q))return 1;
      if(full.split(/[\s._#-]+/).some(word=>word.startsWith(q)))return 2;
      const at=full.indexOf(q);
      return at<0?99:10+at;
    };
    const found=q?all.filter(m=>normalizeName(m.name).includes(q)).sort((a,b)=>{
      const rank=searchRank(a.name)-searchRank(b.name);
      if(rank)return rank;
      const length=String(a.name||'').length-String(b.name||'').length;
      return length||Number(b.createdAt||0)-Number(a.createdAt||0);
    }):[];
    currentSearchResults=found;
    const selecting=selectionActive('search');
    const selectedCount=selecting?bulkSelection.ids.size:0;
    const toolbar=selecting
      ?'<div class="bulk-toolbar"><span>'+selectedCount+' mục đã chọn</span><button class="bulk-text-button" data-action="select-all-search">Chọn tất cả</button><button class="bulk-text-button" data-action="clear-search-selection">Bỏ chọn</button><button class="bulk-text-button" data-action="copy-selected-media" '+(!selectedCount?'disabled':'')+'>▢ Sao chép sang nhóm</button><button class="bulk-text-button" data-action="move-selected-media" '+(!selectedCount?'disabled':'')+'>↗ Di chuyển sang nhóm</button><button class="bulk-text-button" data-action="bulk-save-selected-media" '+(!selectedCount?'disabled':'')+'>↓ Lưu</button><button class="bulk-text-button" data-action="bulk-share-selected-media" '+(!selectedCount?'disabled':'')+'>↗ Chia sẻ</button><button class="bulk-danger-button" data-action="trash-selected-search" '+(!selectedCount?'disabled':'')+'>⌫ Xóa</button></div>'
      :'<div class="selection-entry"><button class="bulk-text-button" data-action="toggle-search-selection" '+(!found.length?'disabled':'')+'>Chọn nhiều</button></div>';
    const resultsMarkup=found.map(m=>{
      const selected=selecting&&bulkSelection.ids.has(m.id);
      return '<button class="search-result '+(selected?'is-selected':'')+'" data-search-id="'+esc(m.id)+'" data-select-search="'+esc(m.id)+'"><strong>'+esc(m.name)+'</strong><small>'+(m.note?esc(m.note):esc(m.type)+' · '+fmt(m.size)+' · '+dateText(m.createdAt))+'</small>'+(selecting?'<span class="selection-check">'+(selected?'✓':'')+'</span>':'')+'</button>';
    }).join('');
    const existingInput=$('#search-input');
    if(existingInput){
      if(openedFromNav)existingInput.value='';
      // Keep the live input node mounted while typing. Replacing it on every query
      // used to reset focus/caret and caused a visible one-frame flash.
      const results=$('.search-results',main);
      if(results){const before=captureLayout(results);results.innerHTML=resultsMarkup;playLayout(results,before);}
      const count=$('.search-count',main);
      if(count)count.textContent=found.length+' kết quả';
      setPageTools(toolbar);
      mountPageTools();
      return;
    }
    await renderMainContent(pageHead('Tìm kiếm')+'<label class="searchbox"><span>⌕</span><input id="search-input" placeholder="Tìm ảnh, video, tài liệu..." value="'+esc(term)+'"></label><div class="section-heading"><h2>'+(q?'Kết quả tìm kiếm':'Tìm trong tất cả kho')+'</h2><span class="count search-count">'+found.length+' kết quả</span></div><div class="search-results">'+resultsMarkup+'</div>','search',()=>{
      setNav('search');
      setScreenLayout('search');
      setPageTools(toolbar);
      setPageActions('');
      mountPageTools();
    });
    const input=$('#search-input');
    if(!input||route.page!=='search')return;
    input.focus();
    input.setSelectionRange(term.length,term.length);
    let timer;
    input.addEventListener('input',()=>{
      clearTimeout(timer);
      timer=setTimeout(()=>{
        clearSelection();
        renderSearch(input.value);
      },180);
    });
  }
  async function settingsPage(){
    beginNavigation();
    route={page:'settings'};
    await renderMainContent(pageHead('Cài đặt','home')+'<div class="setting-group"><h3>Cá nhân hóa</h3><button class="setting-row" data-setting="theme"><span class="setting-icon">◐</span><span class="setting-copy"><strong>Giao diện</strong><small>Đang dùng: '+themeLabel()+'</small></span><span class="chevron">›</span></button><button class="setting-row" data-setting="font"><span class="setting-icon">Aa</span><span class="setting-copy"><strong>Kiểu chữ</strong><small>Đang dùng: '+fontLabel()+'</small></span><span class="chevron">›</span></button><button class="setting-row" data-setting="wallpaper"><span class="setting-icon">▧</span><span class="setting-copy"><strong>Hình nền ứng dụng</strong><small>Thay ảnh nền chung</small></span><span class="chevron">›</span></button><button class="setting-row" data-setting="accent"><span class="setting-icon">◉</span><span class="setting-copy"><strong>Màu nhấn</strong><small>Chọn màu sắc giao diện</small></span><span class="chevron">›</span></button></div><div class="setting-group"><h3>Dữ liệu</h3><button class="setting-row" data-setting="storage"><span class="setting-icon">▤</span><span class="setting-copy"><strong>Dung lượng lưu trữ</strong><small>Xem dữ liệu đã lưu trên thiết bị</small></span><span class="chevron">›</span></button><button class="setting-row" data-setting="trash"><span class="setting-icon">⌫</span><span class="setting-copy"><strong>Thùng rác</strong><small>Khôi phục hoặc xóa vĩnh viễn</small></span><span class="chevron">›</span></button><button class="setting-row" data-setting="backup"><span class="setting-icon">☁</span><span class="setting-copy"><strong>Sao lưu và khôi phục</strong><small>Xuất hoặc nhập dữ liệu kho</small></span><span class="chevron">›</span></button></div><div class="setting-group"><h3>Bảo mật</h3><button class="setting-row" data-setting="security"><span class="setting-icon">♙</span><span class="setting-copy"><strong>Mật khẩu và Face ID</strong><small>Thiết lập bảo vệ kho</small></span><span class="chevron">›</span></button><button class="setting-row" data-setting="lock"><span class="setting-icon">🔒</span><span class="setting-copy"><strong>Khóa ứng dụng</strong><small>Khóa ngay màn hình hiện tại</small></span><span class="chevron">›</span></button></div><div class="setting-group"><h3>Ứng dụng</h3><button class="setting-row"><span class="setting-icon">ⓘ</span><span class="setting-copy"><strong>Thông tin ứng dụng</strong><small>Kho của tôi · Bản thử '+APP_VERSION+' · '+APP_PLATFORM+' · Cập nhật '+APP_RELEASE_DATE+'</small></span></button><button class="setting-row" data-setting="refresh"><span class="setting-icon">↻</span><span class="setting-copy"><strong>Kiểm tra bản cập nhật</strong><small>Kiểm tra phiên bản mới từ GitHub</small></span><span class="chevron">›</span></button></div>','settings',()=>{
      setNav('settings');
      setScreenLayout('settings');
      setPageTools('');
      setPageActions('');
    });
  }
  async function settingAction(a){
    if(a==='refresh'){
      notify('Đang kiểm tra phiên bản mới…');
      try{
        const reg=await navigator.serviceWorker?.getRegistration();
        if(reg)await reg.update();
        setTimeout(()=>void smoothReload(),500);
      }catch(err){console.warn(err);notify('Chưa kiểm tra được cập nhật. Hãy tải lại trang.');}
      return;
    }
    if(a==='theme')return showThemeSheet();
    if(a==='font')return showFontSheet();
    if(a==='wallpaper')return chooseWallpaper();
    if(a==='accent'){showSheet('Màu nhấn','<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:9px">'+['#b8a6ff','#70a7ff','#ff82ac','#78d7ba','#e5b56f','#a7b7c7','#dba6ff','#f08080'].map(c=>'<button data-color="'+c+'" style="height:45px;border-radius:13px;border:2px solid white;background:'+c+'"></button>').join('')+'</div>');}
    if(a==='storage'){const [all,musicItems]=await Promise.all([getAll('media'),getAll('musicItems')]);const mediaBytes=all.filter(m=>!m.deletedAt).reduce((n,m)=>n+(m.size||0),0),musicBytes=musicItems.filter(m=>m.kind==='audio').reduce((n,m)=>n+(m.size||0),0);showSheet('Dung lượng lưu trữ','<p>Ảnh/video/tệp: <strong>'+fmt(mediaBytes)+'</strong></p><p>Nhạc: <strong>'+fmt(musicBytes)+'</strong></p><p>Tổng nội dung đã nhập: <strong>'+fmt(mediaBytes+musicBytes)+'</strong></p><p>Link nhạc chỉ lưu URL.</p>');}
    if(a==='trash')renderTrash();
    if(a==='backup')showSheet('Sao lưu và khôi phục','<p>Chọn định dạng sao lưu phù hợp. ZIP giữ file gốc riêng, có kiểm tra SHA-256; JSON vẫn được giữ làm phương án tương thích.</p><button class="primary-button" id="export-backup-zip" style="width:100%">Xuất bản sao lưu ZIP</button><button class="sheet-action" id="import-backup-zip">Nhập bản sao lưu ZIP</button><div style="height:8px"></div><button class="sheet-action" id="export-backup">Xuất bản sao lưu JSON</button><button class="sheet-action" id="import-backup">Nhập bản sao lưu JSON</button><p class="muted" style="font-size:12px;margin-top:10px">Nhập ZIP sẽ gộp dữ liệu vào kho hiện tại; bản ghi trùng ID sẽ được cập nhật. Hãy giữ một bản sao lưu riêng trước khi nhập.</p>');
    if(a==='security')return securitySettingsSheet();
    if(a==='lock')return lockApp('manual');
  }
  async function renderTrash(){
    const ticket=beginNavigation();
    route={page:'trash'};
    const [vaults,groups,mediaRecords]=await Promise.all([getAll('vaults'),getAll('groups'),getAll('media')]);
    const deletedVaults=vaults.filter(v=>v.deletedAt&&v.id!==NOLOGO_VAULT_ID),deletedGroups=groups.filter(g=>g.deletedAt&&!isProtectedNoLogoGroup(g));
    const deletedMedia=await hydrateMediaList(mediaRecords.filter(m=>m.deletedAt));
    if(isStaleNavigation(ticket))return;
    currentTrashMedia=deletedMedia;
    let selecting=selectionActive('trash');
    const vaultRows=deletedVaults.map(v=>{
      const chosen=bulkSelection.ids.has('v:'+v.id);
      return '<div class="media-row trash-row" data-flip="v:'+esc(v.id)+'">'+(selecting?'<button class="trash-select '+(chosen?'selected':'')+'" data-select-trash="v:'+esc(v.id)+'">'+(chosen?'✓':'')+'</button>':'')+'<span class="file-badge">'+esc(v.icon||'▧')+'</span><span class="trash-row-copy"><strong>'+esc(v.name)+'</strong><small>Kho · '+dateText(v.deletedAt)+'</small></span><div class="trash-row-actions"><button class="trash-action" data-restore-vault="'+esc(v.id)+'">Khôi phục</button><button class="trash-action danger" data-permanent-vault="'+esc(v.id)+'" aria-label="Xóa vĩnh viễn '+esc(v.name)+'">Xóa</button></div></div>';
    }).join('');
    const groupRows=deletedGroups.map(g=>{
      const chosen=bulkSelection.ids.has('g:'+g.id);
      return '<div class="media-row trash-row" data-flip="g:'+esc(g.id)+'">'+(selecting?'<button class="trash-select '+(chosen?'selected':'')+'" data-select-trash="g:'+esc(g.id)+'">'+(chosen?'✓':'')+'</button>':'')+'<span class="file-badge">'+esc(g.icon||'▤')+'</span><span class="trash-row-copy"><strong>'+esc(g.name)+'</strong><small>Nhóm · '+dateText(g.deletedAt)+'</small></span><div class="trash-row-actions"><button class="trash-action" data-restore-group="'+esc(g.id)+'">Khôi phục</button><button class="trash-action danger" data-permanent-group="'+esc(g.id)+'">Xóa</button></div></div>';
    }).join('');
    const mediaRows=deletedMedia.map(m=>{
      let preview='';
      if(m.type==='image'&&m.blob instanceof Blob){
        preview='<img class="trash-thumb" loading="lazy" src="'+esc(mediaUrl(m))+'" alt="">';
      }else if(m.type==='video'){
        const hasThumb=m.thumbnailBlob instanceof Blob;
        preview='<div class="trash-preview-stack"><img class="trash-thumb video-poster '+(hasThumb?'media-preview-ready':'hidden')+'" data-video-poster="'+esc(m.id)+'" '+(hasThumb?'src="'+esc(thumbnailUrl(m))+'"':'')+' alt=""><div class="trash-thumb trash-placeholder '+(hasThumb?'hidden':'')+'" data-video-placeholder="'+esc(m.id)+'">▶</div></div>';
      }else preview='<span class="trash-thumb trash-placeholder">'+(m.type==='document'?'▤':'▱')+'</span>';
      const typeLabel=m.type==='image'?'Ảnh':m.type==='video'?'Video':m.type==='document'?'Tài liệu':'Tệp khác';
      const chosen=bulkSelection.ids.has('m:'+m.id);
      return '<div class="media-row trash-row" data-flip="m:'+esc(m.id)+'"'+(needsMediaThumbnail(m)?' data-media-thumbnail="'+esc(m.id)+'"':'')+'>'+(selecting?'<button class="trash-select '+(chosen?'selected':'')+'" data-select-trash="m:'+esc(m.id)+'">'+(chosen?'✓':'')+'</button>':'')+preview+'<span class="trash-row-copy"><strong>'+esc(m.name)+'</strong><small>'+typeLabel+' · '+fmt(m.size)+' · '+dateText(m.deletedAt)+'</small></span><div class="trash-row-actions"><button class="trash-action" data-restore-media="'+esc(m.id)+'">Khôi phục</button><button class="trash-action danger" data-permanent-media="'+esc(m.id)+'" aria-label="Xóa vĩnh viễn '+esc(m.name)+'">Xóa</button></div></div>';
    }).join('');
    const hasTrash=!!(deletedVaults.length||deletedGroups.length||deletedMedia.length);
    if(!hasTrash&&selectionActive('trash')){clearSelection();selecting=false;}
    const selectingTrash=hasTrash&&selecting;
    const selectedCount=bulkSelection.ids.size;
    const selectedTrashMediaCount=selecting?[...bulkSelection.ids].filter(key=>key.startsWith('m:')).length:0;
    const selectionBar=selecting
      ?'<div class="bulk-toolbar"><span>'+selectedCount+' mục đã chọn</span><button class="bulk-text-button" data-action="select-all-trash">Chọn tất cả</button><button class="bulk-text-button" data-action="clear-trash-selection">Bỏ chọn</button><button class="bulk-text-button" data-action="restore-selected-trash" '+(!selectedCount?'disabled':'')+'>↶ Khôi phục</button><button class="bulk-text-button" data-action="bulk-save-selected-media" '+(!selectedTrashMediaCount?'disabled':'')+'>↓ Lưu tệp</button><button class="bulk-text-button" data-action="bulk-share-selected-media" '+(!selectedTrashMediaCount?'disabled':'')+'>↗ Chia sẻ tệp</button><button class="bulk-danger-button" data-action="permanent-selected-trash" '+(!selectedCount?'disabled':'')+'>⌫ Xóa vĩnh viễn</button></div>'
      :'<div class="selection-entry"><button class="bulk-text-button" data-action="toggle-trash-selection">Chọn nhiều</button></div>';
    await renderMainContent(pageHead('Thùng rác','settings')
      +'<div class="section-heading"><h2>Kho đã xóa</h2><span class="count">'+deletedVaults.length+'</span></div>'+(vaultRows||'<div class="empty-state compact-empty">Không có kho đã xóa.</div>')
      +'<div class="section-heading"><h2>Nhóm đã xóa</h2><span class="count">'+deletedGroups.length+'</span></div>'+(groupRows||'<div class="empty-state compact-empty">Không có nhóm đã xóa.</div>')
      +'<div class="section-heading"><h2>Tệp đã xóa</h2><span class="count">'+deletedMedia.length+'</span></div>'+(mediaRows||'<div class="empty-state compact-empty">Không có tệp đã xóa.</div>')
      +(!hasTrash?'<div class="empty-state">Thùng rác đang trống.</div>':''),'trash',()=>{
        setNav('settings');
        setScreenLayout('trash');
        setPageTools(hasTrash?'<div class="trash-toolbar"><span>'+deletedVaults.length+' kho · '+deletedGroups.length+' nhóm · '+deletedMedia.length+' tệp</span><button class="soft-button danger" data-action="empty-trash">Dọn sạch thùng rác</button></div>'+selectionBar:'');
        mountPageTools();
        setPageActions('');
      });
    observeVisibleMediaThumbnails(main,deletedMedia,'trash');
  }
  async function exportBackup(){
    const [vaults,groups,media,musicCollections,musicItems]=await Promise.all([getAll('vaults'),getAll('groups'),getAllMedia(),getAll('musicCollections'),getAll('musicItems')]);
    const musicHomeRecord=await get('settings','music-home');
    const pack={format:'kho-cua-tui-backup',version:3,createdAt:Date.now(),vaults,groups,media:[],musicCollections,musicItems:[],musicHomeAppearance:musicHomeRecord?.value||null};
    let skipped=0;
    for(const item of media){if(!(item.blob instanceof Blob)){skipped++;continue;}const data=await fileToDataURL(item.blob);const {blob,thumbnailBlob,...metadata}=item;pack.media.push({...metadata,blobData:data,thumbnailData:thumbnailBlob?await fileToDataURL(thumbnailBlob):null});}
    for(const item of musicItems){const [audio,art]=await Promise.all([get('musicAudio',item.id),get('musicArtwork',item.id)]);pack.musicItems.push({...item,audioData:audio?.blob?await fileToDataURL(audio.blob):null,artworkData:art?.blob?await fileToDataURL(art.blob):null});}
    const blob=new Blob([JSON.stringify(pack)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kho-cua-tui-backup-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);notify(skipped?'Đã tạo bản sao lưu. Bỏ qua '+skipped+' tệp thiếu dữ liệu gốc.':'Đã tạo bản sao lưu gồm cả Music.');
  }
  function showBackupPartsOverlay(total,buildPart){
    const overlay=document.createElement('div');overlay.className='backup-ready-overlay';
    overlay.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.65);';
    const box=document.createElement('div');
    box.style.cssText='width:100%;max-width:380px;max-height:85vh;overflow:auto;background:#1c1c1e;color:#fff;border-radius:18px;padding:18px;font-family:inherit;';
    box.innerHTML='<div style="font-size:18px;font-weight:700;margin-bottom:6px;text-align:center">Sao lưu ZIP ('+total+' phần)</div><div style="opacity:.8;font-size:13px;margin-bottom:14px;text-align:center">Với mỗi phần: bấm <b>Tạo</b>, chờ xong rồi bấm <b>Lưu</b> và chọn <b>Lưu vào Tệp</b>. Làm lần lượt từng phần để iPhone không bị quá tải. Khi khôi phục, nhập từng file một.</div>';
    const rows=[];
    for(let i=0;i<total;i++){
      const btn=document.createElement('button');btn.type='button';
      btn.style.cssText='display:block;width:100%;padding:13px;border:0;border-radius:12px;background:#0a84ff;color:#fff;font-size:15px;font-weight:600;margin-bottom:8px;';
      btn.textContent='Tạo phần '+(i+1)+'/'+total;
      let file=null,busy=false;
      btn.onclick=()=>{
        if(file){
          // share() phải được gọi đồng bộ ngay trong lần chạm này.
          try{
            if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){
              navigator.share({files:[file],title:file.name}).then(()=>{btn.textContent='Đã lưu phần '+(i+1)+' ✓ (bấm để lưu lại)';btn.style.background='#30d158';}).catch(error=>{if(error?.name!=='AbortError')notify('Không mở được bảng chia sẻ: '+(error?.message||error));});
            }else notify('Thiết bị không hỗ trợ chia sẻ tệp ZIP.');
          }catch(error){notify('Không mở được bảng chia sẻ: '+(error?.message||error));}
          return;
        }
        if(busy)return;busy=true;
        rows.forEach(r=>{if(r.btn!==btn&&r.release)r.release();});
        btn.textContent='Đang tạo phần '+(i+1)+'…';btn.style.background='#636366';
        buildPart(i).then(result=>{
          file=new File([result.archive],result.filename,{type:'application/zip'});
          row.release=()=>{if(file&&!btn.textContent.includes('✓')){file=null;btn.textContent='Tạo lại phần '+(i+1)+'/'+total;btn.style.background='#0a84ff';}busy=false;};
          btn.textContent='Lưu phần '+(i+1)+'/'+total+' ('+(file.size/1048576).toFixed(1)+' MB)';btn.style.background='#ff9f0a';busy=false;
        }).catch(error=>{console.error(error);notify(error?.message||'Không tạo được phần '+(i+1));btn.textContent='Thử lại phần '+(i+1)+'/'+total;btn.style.background='#ff453a';busy=false;});
      };
      const row={btn};rows.push(row);box.append(btn);
    }
    const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.textContent='Đóng';
    closeBtn.style.cssText='display:block;width:100%;padding:12px;border:0;border-radius:12px;background:#3a3a3c;color:#fff;font-size:15px;margin-top:4px;';
    closeBtn.onclick=()=>overlay.remove();
    box.append(closeBtn);overlay.append(box);document.body.append(overlay);
  }
  async function exportBackupZipFromApp(){
    try{
      notify('Đang chuẩn bị bản sao lưu ZIP…');
      const mod=await import('./backup-zip.js?v=1.0.15');
      if(isIOSDevice()){
        const parts=await mod.planBackupParts(db,60*1024*1024);
        const stamp=new Date().toISOString().replace(/[:.]/g,'-');
        showBackupPartsOverlay(parts.length,async index=>{
          const filename='kho-cua-tui-backup-'+stamp+'-phan-'+(index+1)+'-tren-'+parts.length+'.zip';
          return mod.exportBackupZip(db,message=>console.info('[ZIP backup]',message),{deliver:'return',subset:parts[index],filename});
        });
        notify('Sao lưu chia '+parts.length+' phần. Làm lần lượt từng phần.');
        return;
      }
      const result=await mod.exportBackupZip(db,message=>console.info('[ZIP backup]',message));
      notify('Đã tạo ZIP: '+result.counts.media+' mục media, '+result.payloads+' payload.');
    }catch(error){
      console.error('ZIP backup export failed:',error);
      notify(error.message||'Không thể tạo bản sao lưu ZIP.');
    }
  }
  function importBackupZipIntoApp(){
    const input=document.createElement('input');input.type='file';input.accept='.zip,application/zip';
    input.onchange=async()=>{
      const file=input.files?.[0];if(!file)return;
      const confirmed=confirm('Nhập bản sao lưu ZIP vào Kho của tôi?\n\nDữ liệu sẽ được gộp vào kho hiện tại. Bản ghi có cùng ID sẽ được cập nhật. Nếu nhập thất bại, giao dịch sẽ bị hủy và dữ liệu hiện tại được giữ nguyên. Bạn nên giữ file ZIP gốc.');
      if(!confirmed)return;
      try{
        notify('Đang kiểm tra ZIP và SHA-256…');
        const {importBackupZip}=await import('./backup-zip.js?v=1.0.15');
        const result=await importBackupZip(db,file,message=>console.info('[ZIP restore]',message));
        notify('Đã nhập ZIP: '+result.counts.media+' mục media, '+result.payloads+' payload.');
        await settingsPage();
      }catch(error){
        console.error('ZIP backup import failed:',error);
        notify(error.message||'Không thể nhập bản sao lưu ZIP. Dữ liệu hiện tại được giữ nguyên.');
      }
    };
    input.click();
  }
  function importBackup(){
    const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{const file=input.files?.[0];if(!file)return;try{
      const pack=JSON.parse(await file.text());if(pack.format!=='kho-cua-tui-backup')throw new Error('Định dạng sao lưu không hợp lệ.');
      for(const vault of pack.vaults||[])await put('vaults',vault);for(const group of pack.groups||[])await put('groups',group);
      for(const record of pack.media||[]){const response=await fetch(record.blobData);record.blob=await response.blob();delete record.blobData;if(record.thumbnailData){const thumb=await fetch(record.thumbnailData);record.thumbnailBlob=await thumb.blob();delete record.thumbnailData;}await putMedia(record);}
      for(const collection of pack.musicCollections||[])await put('musicCollections',collection);
      if(pack.musicHomeAppearance&&typeof pack.musicHomeAppearance==='object')await put('settings',{key:'music-home',value:pack.musicHomeAppearance});
      for(const record of pack.musicItems||[]){const audioBlob=record.audioData?await (await fetch(record.audioData)).blob():null;const artBlob=record.artworkData?await (await fetch(record.artworkData)).blob():null;delete record.audioData;delete record.artworkData;await putMusicItem(record,audioBlob,artBlob);}
      notify('Đã khôi phục dữ liệu, bao gồm Music.');await settingsPage();
    }catch(error){console.error('Backup import failed:',error);notify(error.message||'Tệp sao lưu không hợp lệ.');}};input.click();
  }
  const handlePageClick=async e=>{
    const mediaMenu=e.target.closest('[data-action="media-menu"]');
    if(mediaMenu){
      e.preventDefault();
      const m=await getMedia(mediaMenu.dataset.id);
      if(!m)return;
      showSheet(m.name,'<p>'+fmt(m.size)+' · '+dateText(m.createdAt)+'</p><button class="sheet-action" id="transfer-row-media">▢　Sao chép / Di chuyển sang nhóm khác</button><button class="sheet-action" id="rename-row-media">✎　Sửa tên và ghi chú</button><button class="sheet-action" id="move-row-up">↑　Chuyển lên một vị trí</button><button class="sheet-action" id="move-row-down">↓　Chuyển xuống một vị trí</button><button class="sheet-action danger" id="trash-row-media">⌫　Chuyển vào thùng rác</button>');
      $('#transfer-row-media').onclick=()=>showMediaTransferSheet([m],'move');
      $('#trash-row-media').onclick=async()=>{m.deletedAt=Date.now();await updateMediaMetadata(m);closeSheet();await renderGroup();};
      $('#rename-row-media').onclick=()=>{showSheet('Sửa tên và ghi chú tệp','<label class="form-label">Tên tệp hiển thị</label><input class="form-field" id="row-name" maxlength="180" value="'+esc(m.name)+'"><label class="form-label">Ghi chú một dòng</label><input class="form-field" id="row-note" maxlength="120" placeholder="Thêm ghi chú ngắn cho ảnh/video/tệp..." value="'+esc(m.note||'')+'"><button class="primary-button" id="save-row-name" style="width:100%">Lưu thay đổi</button>');$('#save-row-name').onclick=async()=>{m.name=$('#row-name').value.trim()||m.name;m.note=$('#row-note').value.trim();await updateMediaMetadata(m);closeSheet();await renderGroup();};};
      const move=async step=>{const arr=[...currentDisplayItems];const i=arr.findIndex(x=>x.id===m.id),j=i+step;if(j<0||j>=arr.length)return notify('Tệp đang ở đầu/cuối danh sách.');[arr[i],arr[j]]=[arr[j],arr[i]];for(let k=0;k<arr.length;k++){await saveMediaOrder(arr[k].id,k);}currentGroup.sortMode='manual';await saveCurrentGroup();closeSheet();await renderGroup();notify('Đã cập nhật thứ tự.');};
      $('#move-row-up').onclick=()=>move(-1);
      $('#move-row-down').onclick=()=>move(1);
      return;
    }

    if(suppressMediaClick){suppressMediaClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
    const pressedCard=e.target.closest('.vault-card');
    if(pressedCard&&longPressTriggered){e.preventDefault();e.stopImmediatePropagation();longPressTriggered=false;return;}
    const b=e.target.closest('button,[data-search-id]');
    if(!b)return;
    if(b.dataset.selectMedia&&currentGroup&&selectionActive('media:'+currentGroup.id)){
      const scope='media:'+currentGroup.id;
      toggleSelectedId(scope,b.dataset.selectMedia);refreshSelectionVisuals(scope,b);return;
    }
    if(b.dataset.selectTrash&&selectionActive('trash')){
      toggleSelectedId('trash',b.dataset.selectTrash);refreshSelectionVisuals('trash');return;
    }
    if(b.dataset.selectSearch&&selectionActive('search')){
      toggleSelectedId('search',b.dataset.selectSearch);refreshSelectionVisuals('search');return;
    }
    if(b.dataset.action==='open-music-collection')return renderMusicCollection(b.dataset.id);
    if(b.dataset.action==='music-collection-menu')return showMusicCollectionMenu(b.dataset.id);
    if(b.dataset.action==='music-home-menu')return showMusicHomeMenu();
    if(b.dataset.action==='music-item-menu')return showMusicItemMenu(b.dataset.id);
    if(b.dataset.action==='music-edit-link'){const item=musicItemsInView.find(entry=>entry.id===b.dataset.id);if(item)return editMusicLink(item.collectionId,item);return;}
    if(b.dataset.action==='music-play-item'){const item=musicItemsInView[Number(b.dataset.index)],queue=musicItemsInView.filter(entry=>entry.kind==='audio');if(item)playMusicTrack(item,queue,queue.findIndex(entry=>entry.id===item.id));return;}
    if(b.dataset.action==='music-play-all'){const queue=musicItemsInView.filter(entry=>entry.kind==='audio');if(queue.length)playMusicTrack(queue[0],queue,0);else notify('Chưa có bài nhạc để phát.');return;}
    if(b.dataset.action==='music-play-queue-item'){const index=Number(b.dataset.index),item=musicPlayer.queue[index];if(item)playMusicTrack(item,musicPlayer.queue,index);return;}
    if(b.dataset.action==='toggle-music-collection-sorting'){musicCollectionSorting=!musicCollectionSorting;return renderMusicHome();}
    if(b.dataset.action==='music-toggle-item-sorting'){musicItemSorting=!musicItemSorting;return renderMusicCollection(currentMusicCollection.id);}
    if(b.dataset.action==='music-open-player')return renderMusicPlayerPage();
    if(b.dataset.action==='music-toggle-play'){if(musicAudio.paused)musicAudio.play().catch(()=>notify('Chạm lại để phát nhạc.'));else musicAudio.pause();return;}
    if(b.dataset.action==='music-next'){playNextMusic(1);return;}
    if(b.dataset.action==='music-previous'){playNextMusic(-1);return;}
    if(b.dataset.action==='music-toggle-shuffle'){musicPlayer.shuffle=!musicPlayer.shuffle;updateMusicPlaybackUI();persistMusicPlayback(true);return;}
    if(b.dataset.action==='music-toggle-repeat'){musicPlayer.repeat=musicPlayer.repeat==='off'?'all':musicPlayer.repeat==='all'?'one':'off';updateMusicPlaybackUI();persistMusicPlayback(true);return;}
    if(b.dataset.action==='open-vault')return openVault(b.dataset.id);
    if(b.dataset.action==='vault-menu'&&currentVault)return vaultMenu(currentVault.id);
    if(b.dataset.action==='edit-vault-details'&&currentVault)return editVault('details');
    if(b.dataset.action==='back'){
      if(b.dataset.back==='vault'&&currentVault)return openVault(currentVault.id);
      if(b.dataset.back==='settings')return settingsPage();
      if(b.dataset.back==='music')return renderMusicHome();
      if(b.dataset.back==='music-collection')return currentMusicCollection?renderMusicCollection(currentMusicCollection.id):renderMusicHome();
      return renderHome();
    }
    if(b.dataset.action==='create-vault')return createVault();
    if(b.dataset.action==='create-group')return createGroup();
    if(b.dataset.action==='open-group'){
      if(groupSortingVaultId===currentVault?.id)return;
      return openGroup(b.dataset.id);
    }
    if(b.dataset.action==='copy-selected-media')return showMediaTransferSheet(getBulkSelectedMedia(),'copy');
    if(b.dataset.action==='move-selected-media')return showMediaTransferSheet(getBulkSelectedMedia(),'move');
    if(b.dataset.action==='bulk-save-selected-media')return saveSelectedMedia(getBulkSelectedMedia());
    if(b.dataset.action==='bulk-share-selected-media')return shareSelectedMedia(getBulkSelectedMedia());
    if(b.dataset.action==='toggle-search-selection'){setSelectionScope('search');renderSearch(currentSearchTerm);return;}
    if(b.dataset.action==='select-all-search'){
      bulkSelection={scope:'search',ids:new Set(currentSearchResults.map(m=>m.id))};refreshSelectionVisuals('search');return;
    }
    if(b.dataset.action==='clear-search-selection'){clearSelection();renderSearch(currentSearchTerm);return;}
    if(b.dataset.action==='trash-selected-search'){
      const selected=currentSearchResults.filter(m=>bulkSelection.ids.has(m.id));if(!selected.length)return;
      const now=Date.now();for(const m of selected){m.deletedAt=now;await updateMediaMetadata(m);}
      clearSelection();await renderSearch(currentSearchTerm);notify('Đã chuyển '+selected.length+' mục vào thùng rác.');return;
    }
    if(b.dataset.action==='toggle-media-selection'){if(!currentGroup)return;setSelectionScope('media:'+currentGroup.id);syncGroupSelectionMode();return;}
    if(b.dataset.action==='select-all-media'){
      if(!currentGroup)return;
      const scope='media:'+currentGroup.id;bulkSelection={scope,ids:new Set(currentDisplayItems.map(m=>m.id))};refreshSelectionVisuals(scope);return;
    }
    if(b.dataset.action==='clear-media-selection'){clearSelection();syncGroupSelectionMode();return;}
    if(b.dataset.action==='trash-selected-media'){
      if(!currentGroup)return;
      const selected=currentDisplayItems.filter(m=>bulkSelection.ids.has(m.id));
      if(!selected.length)return;
      const now=Date.now();
      for(const item of selected){item.deletedAt=now;await updateMediaMetadata(item);}
      clearSelection();await renderGroup();notify('Đã chuyển '+selected.length+' mục vào thùng rác.');return;
    }
    if(b.dataset.action==='toggle-trash-selection'){setSelectionScope('trash');await renderTrash();return;}
    if(b.dataset.action==='select-all-trash'){
      const [vaults,groups,media]=await Promise.all([getAll('vaults'),getAll('groups'),getAll('media')]);
      bulkSelection={scope:'trash',ids:new Set([...vaults.filter(v=>v.deletedAt&&v.id!==NOLOGO_VAULT_ID).map(v=>'v:'+v.id),...groups.filter(g=>g.deletedAt&&!isProtectedNoLogoGroup(g)).map(g=>'g:'+g.id),...media.filter(m=>m.deletedAt).map(m=>'m:'+m.id)])};
      refreshSelectionVisuals('trash');return;
    }
    if(b.dataset.action==='clear-trash-selection'){clearSelection();await renderTrash();return;}
    if(b.dataset.action==='restore-selected-trash'){
      const selected=[...bulkSelection.ids];if(!selected.length)return;
      for(const key of selected){
        const [type,...rest]=key.split(':'),id=rest.join(':');
        if(type==='v'){const item=await get('vaults',id);if(item){delete item.deletedAt;await put('vaults',item);}}
        else if(type==='g'){const item=await get('groups',id);if(item){delete item.deletedAt;await put('groups',item);}}
        else if(type==='m'){const item=await getMedia(id);if(item){delete item.deletedAt;await updateMediaMetadata(item);}}
      }
      clearSelection();await renderTrash();notify('Đã khôi phục '+selected.length+' mục.');return;
    }
    if(b.dataset.action==='permanent-selected-trash'){
      const selected=[...bulkSelection.ids];if(!selected.length)return;
      showSheet('Xóa vĩnh viễn các mục đã chọn?','<p>'+selected.length+' mục sẽ bị xóa khỏi thiết bị và không thể khôi phục.</p><button class="primary-button danger" id="confirm-bulk-permanent-trash" style="width:100%">Xóa vĩnh viễn</button>');
      $('#confirm-bulk-permanent-trash').onclick=async()=>{
        closeSheet();
        for(const key of selected){
          const [type,...rest]=key.split(':'),id=rest.join(':');
          if(type==='v')await permanentlyDeleteVault(id);
          else if(type==='g')await permanentlyDeleteGroup(id);
          else if(type==='m')await permanentlyDeleteMedia(id);
        }
        clearSelection();await renderTrash();notify('Đã xóa vĩnh viễn '+selected.length+' mục.');
      };
      return;
    }
    if(b.dataset.action==='toggle-vault-sorting'){
      vaultSorting=!vaultSorting;
      await renderHome();
      return;
    }
    if(b.dataset.action==='toggle-group-sorting'){
      if(currentVault?.id===NOLOGO_VAULT_ID)return notify('Các nhóm của NoLogo được cố định, không thể đổi vị trí.');
      groupSortingVaultId=groupSortingVaultId===currentVault?.id?null:currentVault?.id;
      await openVault(currentVault.id);
      return;
    }
    if(b.dataset.action==='toggle-sorting'){
      currentGroup.sorting=!currentGroup.sorting;
      if(currentGroup.sorting)currentGroup.sortMode='manual';
      await saveCurrentGroup();await renderGroup();return;
    }
    if(currentGroup?.sorting&&(b.dataset.action==='view-media'||b.dataset.action==='open-file'))return;
    if(b.dataset.action==='group-menu'){
      if(isProtectedNoLogoGroup(currentGroup))return notify('Các nhóm hệ thống của NoLogo được cố định và không thể chỉnh sửa hoặc xóa.');
      showSheet(currentGroup.name,'<button class="sheet-action" data-group-action="details">✎　Sửa tên và ghi chú</button><button class="sheet-action" data-group-action="rename">✎　Đổi tên nhóm</button><button class="sheet-action" data-group-action="cover">▧　Thay ảnh bìa nhóm</button><button class="sheet-action" data-group-action="icon-image">▣　Chọn ảnh làm icon nhóm</button><button class="sheet-action danger" data-group-action="delete">⌫　Xóa nhóm</button>');
      return;
    }
    if(b.dataset.action==='home-wallpaper'){const picker=$('#image-picker');picker.onchange=async ev=>{const file=ev.target.files[0];if(!file)return;settings.homeHeroImage=await fileToDataURL(file);await saveSettings();ev.target.value='';renderHome();notify('Đã thay ảnh nền Trang chủ.');};picker.value='';picker.click();return;}
    if(b.dataset.action==='add-media')return openMediaPicker();
    if(b.dataset.action==='view-media'){
      const chosen=currentDisplayItems[Number(b.dataset.index)];
      if(!(chosen?.blob instanceof Blob))return notify('Không tìm thấy dữ liệu tệp gốc để mở.');
      return openViewer(currentDisplayItems,Number(b.dataset.index),b.closest('.media-tile-wrap,.media-row')||b);
    }
    if(b.dataset.action==='open-file'){
      const m=currentDisplayItems[Number(b.dataset.index)];
      if(m?.blob instanceof Blob)return openDocument(m);
      return notify('Không tìm thấy dữ liệu tệp gốc để mở.');
    }
    if(b.dataset.action==='nologo')return renderNoLogo();
    if(b.dataset.action==='search')return renderSearch();
    if(b.dataset.action==='home')return renderHome();
    if(b.dataset.action==='settings')return settingsPage();
    if(b.dataset.setting)return settingAction(b.dataset.setting);
    if(b.dataset.searchId){
      const m=await getMedia(b.dataset.searchId);
      if(m){
        if(m.type==='document'||m.type==='other')return openDocument(m);
        const group=await get('groups',m.groupId);const v=await get('vaults',m.vaultId);
        if(!group||!v)return notify('Nhóm chứa tệp này không còn tồn tại.');
        currentGroup=group;currentVault=v;
        const records=(await getAll('media')).filter(x=>x.groupId===group.id&&!x.deletedAt);
        const items=(await hydrateMediaList(records)).sort((a,b)=>b.createdAt-a.createdAt);
        openViewer(items,Math.max(0,items.findIndex(x=>x.id===m.id)),b.closest('.search-result')||b);
      }
      return;
    }
    if(b.dataset.permanentMedia){
      const item=await get('media',b.dataset.permanentMedia);
      if(!item)return;
      showSheet('Xóa tệp vĩnh viễn?','<p><strong>'+esc(item.name)+'</strong></p><p>Tệp gốc và dữ liệu xem trước sẽ bị xóa khỏi thiết bị. Bạn không thể khôi phục thao tác này.</p><button class="primary-button danger" id="confirm-permanent-media" style="width:100%">Xóa vĩnh viễn</button>');
      $('#confirm-permanent-media').onclick=async()=>{await permanentlyDeleteMedia(item.id);closeSheet();await renderTrash();notify('Đã xóa vĩnh viễn tệp.');};
      return;
    }
    if(b.dataset.permanentGroup){
      const group=await get('groups',b.dataset.permanentGroup);if(!group)return;
      showSheet('Xóa nhóm vĩnh viễn?','<p><strong>'+esc(group.name)+'</strong></p><p>Nhóm và toàn bộ '+(await groupCount(group))+' tệp bên trong sẽ bị xóa vĩnh viễn. Không thể khôi phục.</p><button class="primary-button danger" id="confirm-permanent-group" style="width:100%">Xóa nhóm và nội dung</button>');
      $('#confirm-permanent-group').onclick=async()=>{await permanentlyDeleteGroup(group.id);closeSheet();await renderTrash();notify('Đã xóa vĩnh viễn nhóm và nội dung.');};
      return;
    }
    if(b.dataset.permanentVault){
      const vault=await get('vaults',b.dataset.permanentVault);
      if(!vault)return;
      if(vault.id===NOLOGO_VAULT_ID)return notify('Mục của NoLogo được bảo vệ và không thể xóa.');
      showSheet('Xóa kho vĩnh viễn?','<p><strong>'+esc(vault.name)+'</strong></p><p>Toàn bộ nhóm và tệp bên trong kho, kể cả tệp đang còn trong kho, sẽ bị xóa vĩnh viễn. Không thể khôi phục.</p><button class="primary-button danger" id="confirm-permanent-vault" style="width:100%">Xóa kho và toàn bộ nội dung</button>');
      $('#confirm-permanent-vault').onclick=async()=>{await permanentlyDeleteVault(vault.id);closeSheet();await renderTrash();notify('Đã xóa vĩnh viễn kho và nội dung.');};
      return;
    }
    if(b.dataset.action==='empty-trash'){
      const [vaults,groups,media]=await Promise.all([getAll('vaults'),getAll('groups'),getAll('media')]);
      const deletedVaults=vaults.filter(v=>v.deletedAt&&v.id!==NOLOGO_VAULT_ID),deletedGroups=groups.filter(g=>g.deletedAt&&!isProtectedNoLogoGroup(g)),deletedMedia=media.filter(m=>m.deletedAt);
      if(!deletedVaults.length&&!deletedGroups.length&&!deletedMedia.length)return notify('Thùng rác đang trống.');
      showSheet('Dọn sạch thùng rác?','<p>Thao tác này sẽ xóa vĩnh viễn '+deletedVaults.length+' kho, '+deletedGroups.length+' nhóm và '+deletedMedia.length+' tệp đang hiển thị. Nội dung bên trong kho/nhóm đã xóa cũng sẽ bị xóa.</p><button class="primary-button danger" id="confirm-empty-trash" style="width:100%">Xóa vĩnh viễn tất cả</button>');
      $('#confirm-empty-trash').onclick=async()=>{
        closeSheet();
        for(const vault of deletedVaults)await permanentlyDeleteVault(vault.id);
        const remainingGroups=(await getAll('groups')).filter(group=>group.deletedAt);
        for(const group of remainingGroups)await permanentlyDeleteGroup(group.id);
        const remaining=(await getAll('media')).filter(item=>item.deletedAt);
        for(const item of remaining)await permanentlyDeleteMedia(item.id);
        const [leftVaults,leftGroups,leftMedia]=await Promise.all([getAll('vaults'),getAll('groups'),getAll('media')]);
        const stillThere=leftVaults.some(v=>v.deletedAt)||leftGroups.some(g=>g.deletedAt)||leftMedia.some(m=>m.deletedAt);
        clearSelection();await renderTrash();
        if(stillThere)notify('Một số mục chưa xóa được. Hãy thử lại hoặc xóa từng mục.');
        else notify('Đã dọn sạch thùng rác.');
      };
      return;
    }
    if(b.dataset.restoreGroup){const g=await get('groups',b.dataset.restoreGroup);if(g){delete g.deletedAt;await put('groups',g);await renderTrash();}return;}
    if(b.dataset.restoreVault){const v=await get('vaults',b.dataset.restoreVault);if(v){delete v.deletedAt;await put('vaults',v);renderTrash();}return;}
    if(b.dataset.restoreMedia){const m=await getMedia(b.dataset.restoreMedia);if(m){delete m.deletedAt;await updateMediaMetadata(m);renderTrash();}return;}
    if(b.dataset.view){currentGroup.viewMode=b.dataset.view;await saveCurrentGroup();await renderGroup();return;}
  };
  main.addEventListener('click',handlePageClick);

  modalRoot.addEventListener('click',async e=>{
    const backdrop=e.target.closest('.modal-backdrop');
    if(backdrop&&e.target===backdrop){closeSheet();return;}
    if(e.target.closest('.sheet [data-action="close-modal"]')){closeSheet();return;}

    const collectionAppearanceAction=e.target.closest('[data-music-collection-action]');
    if(collectionAppearanceAction){
      const id=collectionAppearanceAction.dataset.musicCollectionId,action=collectionAppearanceAction.dataset.musicCollectionAction;
      if(action==='delete'){
        const collection=await get('musicCollections',id);if(!collection)return;
        const items=await getMusicItems(id);
        showSheet('Xóa mục Music vĩnh viễn?','<p>'+items.length+' nội dung trong <strong>'+esc(collection.name)+'</strong> sẽ bị xóa khỏi thiết bị. Không thể khôi phục.</p><button class="primary-button danger" id="confirm-delete-music-collection" style="width:100%">Xóa vĩnh viễn</button>');
        $('#confirm-delete-music-collection').onclick=async()=>{await deleteMusicCollection(collection);closeSheet();await renderMusicHome();notify('Đã xóa mục Music.');};
        return;
      }
      await editMusicCollectionAppearance(id,action);return;
    }
    const musicHomeAppearanceAction=e.target.closest('[data-music-home-action]');
    if(musicHomeAppearanceAction){await editMusicHomeAppearance(musicHomeAppearanceAction.dataset.musicHomeAction);return;}
    const va=e.target.closest('[data-vault-action]');
    if(va){editVault(va.dataset.vaultAction);return;}
    const ga=e.target.closest('[data-group-action]');
    if(ga){
      if(isProtectedNoLogoGroup(currentGroup))return notify('Các nhóm hệ thống của NoLogo được cố định và không thể chỉnh sửa hoặc xóa.');
      if(ga.dataset.groupAction==='cover'){
        closeSheet();
        $('#image-picker').onchange=async ev=>{
          const file=ev.target.files[0];if(!file)return;
          currentGroup.cover=await fileToDataURL(file);
          await put('groups',currentGroup);
          ev.target.value='';
          await openVault(currentVault.id);
          notify('Đã cập nhật ảnh bìa nhóm.');
        };
        $('#image-picker').value='';
        $('#image-picker').click();
        return;
      }
      if(ga.dataset.groupAction==='icon-image'){
        closeSheet();
        $('#image-picker').onchange=async ev=>{const file=ev.target.files[0];if(!file)return;currentGroup.iconImage=await fileToDataURL(file);await put('groups',currentGroup);ev.target.value='';await openVault(currentVault.id);notify('Đã cập nhật icon nhóm.');};
        $('#image-picker').value='';
        $('#image-picker').click();
        return;
      }
      if(ga.dataset.groupAction==='details'){
        showSheet('Sửa tên và ghi chú nhóm','<label class="form-label">Tên nhóm</label><input class="form-field" id="group-details-name" maxlength="40" value="'+esc(currentGroup.name)+'"><label class="form-label">Ghi chú một dòng</label><input class="form-field" id="group-details-note" maxlength="120" placeholder="Viết mô tả ngắn..." value="'+esc(currentGroup.description||'')+'"><button class="primary-button" id="save-group-details" style="width:100%">Lưu thay đổi</button>');
        $('#save-group-details').onclick=async()=>{currentGroup.name=$('#group-details-name').value.trim()||currentGroup.name;currentGroup.description=$('#group-details-note').value.trim();await put('groups',currentGroup);closeSheet();await renderGroup();notify('Đã cập nhật tên và ghi chú nhóm.');};
        return;
      }
      if(ga.dataset.groupAction==='rename'){
        showSheet('Đổi tên nhóm','<input class="form-field" id="rename-group" value="'+esc(currentGroup.name)+'"><button class="primary-button" id="save-group-name" style="width:100%">Lưu</button>');
        $('#save-group-name').onclick=async()=>{currentGroup.name=$('#rename-group').value.trim()||currentGroup.name;await put('groups',currentGroup);closeSheet();await openVault(currentVault.id);};
        return;
      }
      if(ga.dataset.groupAction==='delete'){
        if(isProtectedNoLogoGroup(currentGroup))return notify('Nhóm hệ thống của NoLogo không thể xóa.');
        showSheet('Xóa nhóm?','<p>Nhóm sẽ được chuyển vào thùng rác. Tệp bên trong chưa bị xóa vĩnh viễn.</p><button class="primary-button" id="delete-group-confirm" style="width:100%">Chuyển vào thùng rác</button>');
        $('#delete-group-confirm').onclick=async()=>{currentGroup.deletedAt=Date.now();await put('groups',currentGroup);closeSheet();await openVault(currentVault.id);};
        return;
      }
    }
    const themeChoice=e.target.closest('[data-theme-choice]');
    if(themeChoice){return selectTheme(themeChoice.dataset.themeChoice);}
    const fontChoice=e.target.closest('[data-font-choice]');
    if(fontChoice){
      if(!APP_FONTS[fontChoice.dataset.fontChoice])return;
      settings.fontFamily=fontChoice.dataset.fontChoice;
      await saveSettings();
      closeSheet();
      notify('Đã đổi kiểu chữ sang '+fontLabel()+'.');
      if(route.page==='settings')await settingsPage();
      return;
    }
    const color=e.target.closest('[data-color]');
    if(color){settings.accent=color.dataset.color;await saveSettings();closeSheet();return;}
    if(e.target.closest('#export-backup'))return exportBackup().catch(error=>{console.error('Backup export failed:',error);notify('Không tạo được bản sao lưu JSON.');});
    if(e.target.closest('#import-backup'))return importBackup();
    if(e.target.closest('#export-backup-zip'))return exportBackupZipFromApp();
    if(e.target.closest('#import-backup-zip'))return importBackupZipIntoApp();
  });

  pageActions?.addEventListener('click',event=>{
    const button=event.target.closest('[data-action]');
    if(!button)return;
    if(button.dataset.action==='create-vault')return createVault();
    if(button.dataset.action==='create-group')return createGroup();
    if(button.dataset.action==='add-media')return openMediaPicker();
    if(button.dataset.action==='create-music-player')return createMusicCollection('player');
    if(button.dataset.action==='create-music-links')return createMusicCollection('links');
    if(button.dataset.action==='add-music-link'&&currentMusicCollection)return editMusicLink(currentMusicCollection.id);
    if(button.dataset.action==='add-music-audio'&&currentMusicCollection){const picker=$('#music-picker');picker.onchange=()=>{const files=[...picker.files];picker.value='';addMusicFiles(files);};picker.value='';picker.click();return;}
  });
  $('#music-player-dock')?.addEventListener('click',event=>{
    const action=event.target.closest('[data-music-dock-action]')?.dataset.musicDockAction;
    if(action==='hide'){void stopMusicAndCloseDock();return;}
    if(action==='toggle'){if(musicAudio.paused)musicAudio.play().catch(()=>notify('Chạm lại để phát nhạc.'));else musicAudio.pause();return;}
    if(action==='previous'){playNextMusic(-1);return;}
    if(action==='next'){playNextMusic(1);return;}
    if(event.target.closest('[data-action="music-open-player"]'))renderMusicPlayerPage();
  });
  $('.topbar')?.addEventListener('click',event=>{
    const button=event.target.closest('[data-action="search"],[data-action="settings"]');
    if(!button)return;
    event.preventDefault();
    if(button.dataset.action==='search')renderSearch();
    else settingsPage();
  });
  const handleSortChange=async e=>{if(e.target.id==='sort-select'&&currentGroup){currentGroup.sortMode=e.target.value;await saveCurrentGroup();await renderGroup();}else if(e.target.id==='music-item-sort'&&currentMusicCollection){currentMusicCollection.sortMode=e.target.value;musicItemSorting=e.target.value==='manual';await put('musicCollections',currentMusicCollection);await renderMusicCollection(currentMusicCollection.id);}};
  main.addEventListener('change',handleSortChange);
  main.addEventListener('input',e=>{if(e.target.id==='home-search'){const q=e.target.value.toLocaleLowerCase('vi');$('.vault-card').forEach(c=>c.hidden=!c.textContent.toLocaleLowerCase('vi').includes(q));}if(e.target.id==='music-full-progress'&&musicAudio.duration)musicAudio.currentTime=(Number(e.target.value)/1000)*musicAudio.duration;if(e.target.id==='music-full-volume'){musicPlayer.volume=Math.max(0,Math.min(1,Number(e.target.value)/100));try{musicAudio.volume=musicPlayer.volume;}catch{}persistMusicPlayback(true);}});

  let pressTimer;main.addEventListener('pointerdown',e=>{const card=e.target.closest('.vault-card');if(!card)return;longPressTriggered=false;if(card.classList.contains('music-collection-card'))return;if(selectionActive('vaults')||vaultSorting||groupSortingVaultId===currentVault?.id)return;pressTimer=setTimeout(()=>{longPressTriggered=true;vaultMenu(card.dataset.id);},520);});
  ['pointerup','pointercancel','pointerleave'].forEach(n=>main.addEventListener(n,()=>clearTimeout(pressTimer)));
  main.addEventListener('contextmenu',e=>{if(e.target.closest('.vault-card'))e.preventDefault();});
  document.querySelectorAll('.nav-item').forEach(button=>button.addEventListener('click',async()=>{
    const action=button.dataset.action;
    try{
      if(action==='home')await renderHome();
      else if(action==='search')await renderSearch();
      else if(action==='nologo')await renderNoLogo();
      else if(action==='music')await renderMusicHome();
      else if(action==='settings')await settingsPage();
    }catch(error){
      console.error('Không thể mở mục điều hướng:',error);
      notify(error?.message||'Không thể mở mục này. Hãy thử lại.');
    }
  }));
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){persistMusicPlayback(true);scheduleBackgroundLock();}
    else{
      void checkBackgroundLockOnReturn();
      void checkForPwaUpdate();
      applyPendingUpdateWhenSafe();
    }
  });
  window.addEventListener('online',()=>void checkForPwaUpdate());
  document.addEventListener('pointerup',applyPendingUpdateWhenSafe,true);
  document.addEventListener('focusout',()=>queueMicrotask(applyPendingUpdateWhenSafe),true);
  document.addEventListener('pause',applyPendingUpdateWhenSafe,true);
  document.addEventListener('ended',applyPendingUpdateWhenSafe,true);
  window.addEventListener('pageshow',event=>{
    if(event.persisted)void checkBackgroundLockOnReturn();
    void checkForPwaUpdate();
  });
  window.addEventListener('pagehide',event=>{
    persistMusicPlayback(true);
    if(securityConfig?.pin?.hash&&!backgroundedAt)void saveBackgroundedAt(Date.now());
    if(event.persisted)return;
    releaseGridUrls();
    if(documentPreviewState){URL.revokeObjectURL(documentPreviewState.url);documentPreviewState.el.remove();documentPreviewState=null;document.body.classList.remove('document-open');}
  });
  init().catch(err=>{
    console.error(err);
    main.innerHTML='<div class="empty-state"><strong>Không thể mở Kho của tôi</strong><p>'+esc(err.message)+'</p></div>';
    void dismissBootSplash();
  });
})();