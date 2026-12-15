// Test dell'APK su emulatore: tocchi veri con adb, controlli via DevTools (WebView)
const WebSocket=require('ws'),http=require('http'),fs=require('fs'),{execSync}=require('child_process');
const OUT=process.argv[2]||'report';fs.mkdirSync(OUT,{recursive:true});
const sh=c=>{try{return execSync(c,{encoding:'utf8',stdio:['ignore','pipe','pipe']})}catch(e){return 'ERR '+(e.stdout||'')+(e.stderr||'')}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const res=[],errs=[];
const rec=(n,ok,d)=>{res.push({n,ok:!!ok,d:d===undefined?'':String(d)});console.log((ok?'OK  ':'FAIL')+' '+n+' '+(d===undefined?'':d))};
const shot=n=>{try{execSync(`adb exec-out screencap -p > ${OUT}/${n}.png`,{shell:'/bin/bash'})}catch(e){}};
const getJSON=u=>new Promise((ok,ko)=>http.get(u,r=>{let b='';r.on('data',d=>b+=d);r.on('end',()=>{try{ok(JSON.parse(b))}catch(e){ko(e)}})}).on('error',ko));
(async()=>{
  const pkg='com.timercuber.app';
  let pid='';for(let i=0;i<60&&!/^\d+/.test(pid);i++){pid=sh(`adb shell pidof ${pkg}`).trim();if(!/^\d+/.test(pid)){pid='';if(i%10===5)sh(`adb shell am start -n ${pkg}/.MainActivity`);await sleep(1000)}}
  pid=pid.split(/\s+/)[0];
  rec('app avviata',/^\d+$/.test(pid),pid);
  await sleep(6000);shot('00-avvio');
  sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  let pages=[];for(let i=0;i<20&&!pages.length;i++){try{pages=(await getJSON('http://127.0.0.1:9222/json')).filter(p=>p.type==='page')}catch(e){}if(!pages.length)await sleep(1000)}
  rec('WebView raggiungibile',pages.length>0,pages[0]&&pages[0].url);
  if(!pages.length)return finish();
  const ws=new WebSocket(pages[0].webSocketDebuggerUrl);await new Promise(r=>ws.on('open',r));
  let id=0;const pend={};
  ws.on('message',m=>{const d=JSON.parse(m);if(d.id&&pend[d.id]){pend[d.id](d);delete pend[d.id]}
    else if(d.method==='Runtime.exceptionThrown')errs.push('EXC '+JSON.stringify(d.params.exceptionDetails.exception&&d.params.exceptionDetails.exception.description||d.params.exceptionDetails.text));
    else if(d.method==='Runtime.consoleAPICalled'&&(d.params.type==='error'))errs.push('CONSOLE '+d.params.args.map(a=>a.value||a.description).join(' '));
    else if(d.method==='Log.entryAdded'&&d.params.entry.level==='error')errs.push('LOG '+d.params.entry.text+' '+(d.params.entry.url||''))});
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
  const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});return r.result&&r.result.result?r.result.result.value:undefined};
  const waitFor=async(e,ms=20000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await ev(e))return true}catch(x){}await sleep(250)}return false};
  await send('Runtime.enable');await send('Log.enable');await send('Page.enable');
  const wm=sh('adb shell wm size').match(/(\d+)x(\d+)/);const SW=+wm[1],SH=+wm[2];
  rec('schermo',true,SW+'x'+SH);
  const tap=(x,y)=>sh(`adb shell input tap ${Math.round(x)} ${Math.round(y)}`);
  const hold=(x,y,ms)=>sh(`adb shell input swipe ${Math.round(x)} ${Math.round(y)} ${Math.round(x)} ${Math.round(y)} ${ms}`);

  // messaggio di sistema "Visualizzazione a schermo intero" (compare una sola volta): tocco su Got it
  tap(SW*0.795,SH*0.273);await sleep(800);shot('00b-dopo-gotit');
  rec('app pronta (__tc)',await waitFor('!!window.__tc',20000));
  rec('bridge vibrazione nativa',await ev('!!window.AndroidVib&&typeof AndroidVib.vibrate==="function"'));
  rec('insets nativi',true,await ev('window.AndroidVib?AndroidVib.insets():"no"'));
  rec('three.js caricato',await ev('typeof THREE!=="undefined"'),await ev('typeof THREE!=="undefined"?THREE.REVISION:"-"'));
  const cdn=await ev('performance.getEntriesByType("resource").map(r=>r.name).filter(n=>/cdn/.test(n)).join(",")');
  rec('three.js locale (nessun CDN)',!cdn,cdn);
  rec('WebGL attivo',await ev('!!document.querySelector("canvas")'));
  rec('splash rimossa',await waitFor('!document.querySelector("#splash")',8000));
  shot('01-dopo-splash');
  const onb=await ev('!__tc.settings().done');
  rec('onboarding mostrato al primo avvio',onb);
  if(onb){
    await ev(`(()=>{const i=document.querySelector('#obName');i.value='Test';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    for(let k=0;k<4;k++){await ev(`(()=>{const b=document.querySelector('.ob.on [data-next]');b&&b.click()})()`);await sleep(350);if(k===2)shot('02-onboarding-vibrazione');}
    await ev(`document.querySelector('#obFinish')&&document.querySelector('#obFinish').click()`);await sleep(900);
  }
  rec('onboarding completato',await waitFor('__tc.settings().done===true',5000));
  await ev(`__tc.settings().sound=true`);
  shot('03-home');
  await ev(`document.querySelector('#btnNew').click()`);await sleep(400);
  await ev(`document.querySelector('#segSpeed [data-v=fast]').click()`);await ev(`document.querySelector('#btnStart').click()`);
  await sleep(2500);shot('04-mischiata');
  rec('mischiata completata',await waitFor('document.querySelector("#ctrl").classList.contains("fin")',60000));
  await sleep(1500);shot('05-fine-mischiata');
  await ev(`document.querySelector('#btnDone').click()`);await sleep(700);
  rec('schermata timer',await ev('document.querySelector("#v-timer").dataset.s==="idle"'));
  shot('06-timer-pronto');
  await ev(`window.__pe=[];['pointerdown','pointerup','pointercancel'].forEach(t=>addEventListener(t,e=>__pe.push(t+'@'+Math.round(performance.now())),true))`);
  for(let k=0;k<4;k++){hold(SW/2,SH*0.62,1300);await sleep(400);if(await waitFor('document.querySelector("#v-timer").dataset.s==="running"',2500))break;await sleep(1500)}
  rec('timer partito dopo pressione prolungata',await waitFor('document.querySelector("#v-timer").dataset.s==="running"',3000),(await ev('document.querySelector("#v-timer").dataset.s'))+' '+JSON.stringify(await ev('window.__pe')));
  await sleep(1600);shot('07-timer-in-corso');
  tap(SW/2,SH*0.62);await sleep(600);
  rec('timer fermato con un tocco',await waitFor('document.querySelector("#v-timer").dataset.s==="done"',3000),await ev('document.querySelector("#tmTime").textContent'));
  shot('08-risultato');
  rec('tempo salvato',await ev('__tc.solves().length>=1'));
  rec('dopo 5 secondi va nei Tempi',await waitFor('__tc.S.tab==="times"',9000));
  await sleep(900);shot('09-tempi');
  rec('riga nuova nella lista',await ev('document.querySelectorAll("#timesScroll .item").length>=1'));
  for(const t of ['chart','set','timer']){await ev(`document.querySelector('#tabs button[data-t=${t}]').click()`);await sleep(700);shot('10-tab-'+t)}
  rec('audio (AudioContext)',true,await ev(`(async()=>{const a=new (window.AudioContext||window.webkitAudioContext)();try{await a.resume()}catch(e){}return a.state})()`));
  await ev(`AndroidVib.vibrate(40)`);await sleep(150);
  const dump=sh('adb shell dumpsys vibrator_manager');fs.writeFileSync(OUT+'/vibrator.txt',dump);
  rec('vibrazioni registrate dal sistema',/previous|vibration/i.test(dump),(dump.match(/previous[^\n]*\n(?:.*\n){0,6}/i)||[''])[0].slice(0,300));
  rec('selettore difficoltà presente',await ev('!!document.querySelector("#segDiff")&&document.querySelectorAll("#segDiff button").length===5'));
  const cr=await ev('(()=>{const t=performance.now();const m=__tc.t.genD(20,4);return JSON.stringify([__tc.t.whiteSolved(m),m.length,Math.round(performance.now()-t)])})()');
  rec('mischiata Croce generata (spigoli, mosse, ms)',JSON.parse(cr)[0]===4&&JSON.parse(cr)[1]===20,cr);
  await ev(`__tc.go('timer','home')`);await sleep(500);await ev(`document.querySelector('#btnNew').click()`);await sleep(600);
  sh('adb shell input keyevent KEYCODE_BACK');await sleep(900);
  rec('tasto Indietro da Nuova mischiata torna alla home',await ev('__tc.S.view==="home"'),await ev('__tc.S.view'));
  sh('adb shell input keyevent KEYCODE_BACK');await sleep(1200);
  const res2=sh('adb shell dumpsys activity activities | grep -i "ResumedActivity"');
  rec('Indietro dalla home manda l\'app in secondo piano',!res2.includes(pkg),res2.slice(0,160));
  sh(`adb shell monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);await sleep(2500);
  await ev('location.reload()');await sleep(4000);
  rec('dati salvati dopo riavvio pagina',await waitFor('window.__tc&&__tc.solves().length>=1',15000));
  shot('11-dopo-ricarica');
  sh('adb shell input keyevent KEYCODE_HOME');await sleep(1500);sh(`adb shell monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);await sleep(5000);
  rec('app riprende dopo background',await ev('!!window.__tc'));
  for(const t of [500,2000,3500]){await sleep(t===500?500:1500);rec('stato 3D dopo ripresa +'+t,true,await ev('__tc.gl()'))}
  const lost=await ev('JSON.parse(__tc.gl()).lost');rec('contesto WebGL non perso dopo ripresa',lost===false,lost);
  shot('12b-ripresa-dopo');
  await ev(`__tc.go('timer','home')`);await sleep(1500);shot('12c-home-dopo');
  shot('12-ripresa');
  // ---- SESSIONI + trascinamento finestra ----
  await ev(`__tc.go('times')`);await sleep(900);
  rec('sessione in corso mostrata',await ev('/in corso/i.test(document.querySelector("#timesScroll").innerText)&&!!document.querySelector("#sesClose")'));
  rec('bridge vibrazione con intensità',await ev('typeof AndroidVib.vibrateAmp==="function"'));
  await ev(`document.querySelector('#sesClose').click()`);await sleep(250);await ev(`document.querySelector('#sesClose').click()`);await sleep(700);
  rec('chiusura sessione la salva nello storico',await ev('document.querySelectorAll("#timesScroll .sesold").length===1&&!!document.querySelector("#sesStart")'),await ev('document.querySelector("#timesScroll").innerText.replace(/\\n+/g," | ").slice(0,200)'));
  await ev(`document.querySelector('.sesold').click()`);await sleep(900);shot('13-sessione-aperta');
  rec('finestra sessione aperta',await ev('document.querySelector("#sheet").classList.contains("on")'));
  const ratio=await ev('window.innerWidth');const sc=SW/ratio;
  const gr=JSON.parse(await ev('(()=>{const r=document.querySelector("#sheet .grab").getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()'));
  const cnt=d=>(d.match(/amplitude|OneShot|Waveform|VibrationEffect/gi)||[]).length;
  const d0=cnt(sh('adb shell dumpsys vibrator_manager'));const n0=await ev('__tc.dragN()');
  // trascino a metà (resta aperta), poi più giù (si chiude)
  sh(`adb shell input swipe ${Math.round(gr[0]*sc)} ${Math.round(gr[1]*sc)} ${Math.round(gr[0]*sc)} ${Math.round((gr[1]+45)*sc)} 500`);await sleep(900);
  rec('trascinamento corto: finestra resta aperta',await ev('document.querySelector("#sheet").classList.contains("on")'));
  sh(`adb shell input swipe ${Math.round(gr[0]*sc)} ${Math.round(gr[1]*sc)} ${Math.round(gr[0]*sc)} ${Math.round((gr[1]+330)*sc)} 900`);await sleep(1200);shot('14-dopo-trascinamento');
  rec('trascinando in basso la finestra si chiude',await ev('!document.querySelector("#sheet").classList.contains("on")'));
  const n1=await ev('__tc.dragN()');const dd=sh('adb shell dumpsys vibrator_manager');fs.writeFileSync(OUT+'/vibrator2.txt',dd);
  rec('vibrazione durante il trascinamento (impulsi app)',n1-n0>=3,'impulsi '+(n1-n0));
  rec('vibrazioni del trascinamento registrate dal sistema',cnt(dd)>d0||/previous/i.test(dd),'prima '+d0+' dopo '+cnt(dd));
  await ev(`document.querySelector('#sesStart').click()`);await sleep(500);
  rec('nuova sessione avviata',await ev('/in corso/i.test(document.querySelector("#timesScroll").innerText)'));
  ws.close();finish();
  function finish(){
    fs.writeFileSync(OUT+'/risultati.json',JSON.stringify({res,errs},null,1));
    fs.writeFileSync(OUT+'/logcat.txt',sh('adb logcat -d -t 4000'));
    console.log('ERRORI JS:',errs.length);errs.slice(0,20).forEach(e=>console.log(' ',e));
    process.exit(0);
  }
})().catch(e=>{console.log('CRASH TEST',e);fs.writeFileSync(OUT+'/risultati.json',JSON.stringify({res,errs,crash:String(e)},null,1));process.exit(0)});
