/* BY FOSTER / VID-01 — teleprónter, sin librerías. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var all = function (selector, context) { return Array.prototype.slice.call((context || document).querySelectorAll(selector)); };
  var body = document.body, root = document.documentElement, area = $('readingArea');
  var prefix = 'byfoster-vertical-v1:';
  function load(key, fallback) { try { var value = localStorage.getItem(prefix + key); return value === null ? fallback : JSON.parse(value); } catch (e) { return fallback; } }
  function save(key, value) { try { localStorage.setItem(prefix + key, JSON.stringify(value)); } catch (e) {} }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function number(key, fallback, a, b) { var n = Number(load(key, fallback)); return isFinite(n) ? clamp(n,a,b) : fallback; }
  var settings = { zoom:number('zoom',100,60,200), brightness:number('brightness',85,35,100), margin:number('margin',9,4,20), unit:load('unit','sentence') === 'paragraph' ? 'paragraph':'sentence', mode:load('mode','fragment') === 'full' ? 'full':'fragment' };
  var done = load('done',{}), positions = load('positions',{}), last = load('last','V01');
  if (!done || typeof done !== 'object') done={}; if (!positions || typeof positions !== 'object') positions={};
  if(load('scriptRevision',0)!==2){positions={};save('positions',positions);save('scriptRevision',2);}
  var clips = all('#scriptLibrary article').map(function (node) { return {id:node.getAttribute('data-id'),title:node.getAttribute('data-title'),duration:node.getAttribute('data-duration'),group:node.getAttribute('data-group'),paragraphs:all('p',node).map(function(p){return p.textContent.trim();}),notes:node.querySelector('.production-note')}; });
  var current = null, units = [], index = 0, filter = 'all', clean = false, dialogOpen = false, dialogReturn = null, manualScrollTimer = 0, programUntil = 0;
  function clipById(id){return clips.filter(function(c){return c.id===id;})[0] || null;}
  if (!clipById(last)) last='V01';
  function bind(id, event, fn){ $(id).addEventListener(event,fn); }
  function text(id,value){$(id).textContent=value;}
  function focus(node){ if(!node) return; try{node.focus({preventScroll:true});}catch(e){node.focus();} }
  function setCss(name,value){root.style.setProperty(name,value);}
  function normalize(s){s=String(s).toLowerCase();return typeof s.normalize==='function'?s.normalize('NFD').replace(/[\u0300-\u036f]/g,''):s.replace(/[áàä]/g,'a').replace(/[éèë]/g,'e').replace(/[íìï]/g,'i').replace(/[óòö]/g,'o').replace(/[úùü]/g,'u');}
  function splitSentences(p){
    // Conserva las palabras y signos. Evita cortar abreviaturas comunes y cifras.
    var out=[], start=0, re=/[.!?](?:[”»"']?)(?=\s+[A-ZÁÉÍÓÚÑÜ¿¡])/g, match;
    while((match=re.exec(p))!==null){var end=match.index+match[0].length, part=p.slice(start,end).trim();if(/(?:\b(?:Sr|Sra|Dr|Dra|EE|UU|et al|p|pp|aprox|ej))\.$/i.test(part))continue; if(part){out.push(part);start=end;}}
    if(p.slice(start).trim())out.push(p.slice(start).trim());
    return out.length?out:[p];
  }
  function shortParts(s){
    // Preferir pausas naturales a partir de 20 palabras; límite de unas 35.
    var result=[], words=s.split(/\s+/);
    while(words.length>35){var at=30;for(var i=31;i>=17;i--){if(/[,;:—]$/.test(words[i])){at=i+1;break;}}result.push(words.slice(0,at).join(' '));words=words.slice(at);}
    if(words.length)result.push(words.join(' '));return result;
  }
  function makeUnits(clip){var result=[];clip.paragraphs.forEach(function(p,pi){var pieces=settings.unit==='paragraph'?[p]:splitSentences(p).reduce(function(a,s){return a.concat(shortParts(s));},[]);pieces.forEach(function(t){result.push({text:t,paragraph:pi});});});return result;}
  function indexOfParagraph(pi){for(var i=0;i<units.length;i++){if(units[i].paragraph===pi)return i;}return 0;}
  function remember(){if(!current||!units[index])return;positions[current.id]={unit:settings.unit,index:index,paragraph:units[index].paragraph};last=current.id;save('positions',positions);save('last',last);}
  function fitReader(){if(!current)return;var header=clean?0:document.querySelector('.topbar').getBoundingClientRect().height; $('reader').style.height=Math.max(180,window.innerHeight-header)+'px';}
  function applySettings(){
    var w=window.innerWidth||1280,h=window.innerHeight||720;
    var base=clamp(w*.036,26,92); if(h<600)base=Math.min(base,36);
    var px=Math.round(base*settings.zoom/100), light=Math.round(100+155*settings.brightness/100), color='rgb('+light+','+Math.max(0,light-4)+','+Math.min(255,light+5)+')';
    setCss('--reading-size',px+'px');setCss('--reading-margin',settings.margin+'%');setCss('--reading-color',color);
    // Aplicación directa adicional para navegadores con soporte CSS limitado.
    $('fragmentText').style.fontSize=px+'px';$('fragmentText').style.color=color;
    all('#fullView p').forEach(function(p){p.style.fontSize=px+'px';p.style.color=color;});
    text('fontValue',settings.zoom+'%');text('settingsFontValue',settings.zoom+'%');text('dimValue',settings.brightness+'%');text('marginValue',settings.margin+'%');text('unitButton',settings.unit==='sentence'?'Frases':'Párrafos');$('unitButton').setAttribute('aria-pressed',String(settings.unit==='sentence'));
    ['zoom','brightness','margin','unit','mode'].forEach(function(k){save(k,settings[k]);});fitReader();
  }
  function zoom(delta){settings.zoom=clamp(settings.zoom+delta,60,200);applySettings();if(current&&settings.mode==='full')scrollParagraph(units[index].paragraph);}
  function updateDashboard(){var count=0;all('.clip-card').forEach(function(card){var id=card.getAttribute('data-clip'),recorded=!!done[id];if(recorded)count++;card.classList.toggle('is-recorded',recorded);card.classList.toggle('is-last',id===last);card.querySelector('.card-state').textContent=recorded?'Grabada':id===last&&positions[id]?'En progreso':'Pendiente';});text('recordedCount',count+' de '+clips.length+' grabadas');text('continueButton',positions[last]?'Retomar '+last:'Comenzar '+last);applyFilter();}
  function applyFilter(){var q=normalize($('search').value.trim()), n=0;all('.clip-group').forEach(function(group){var visible=0;all('.clip-card',group).forEach(function(card){var id=card.getAttribute('data-clip'),matchFilter=filter==='all'||filter==='pending'&&!done[id]||filter==='done'&&!!done[id]||filter===group.getAttribute('data-group');var matches=matchFilter&&normalize(card.textContent).indexOf(q)!==-1;card.hidden=!matches;if(matches){visible++;n++;}});group.hidden=!visible;});$('empty').hidden=n>0;all('[data-filter]').forEach(function(btn){btn.setAttribute('aria-pressed',String(btn.getAttribute('data-filter')===filter));});}
  function updateRecord(){var recorded=!!done[current.id];text('recordButton',recorded?'✓ Grabada':'Marcar grabada');$('recordButton').setAttribute('aria-pressed',String(recorded));}
  function renderFull(){var host=$('fullView');host.textContent='';current.paragraphs.forEach(function(p,i){var node=document.createElement('p');node.setAttribute('data-paragraph',i);node.textContent=p;host.appendChild(node);});}
  function scrollParagraph(pi){var node=$('fullView').querySelector('[data-paragraph="'+pi+'"]');if(node){programUntil=Date.now()+300;area.scrollTop=Math.max(0,node.getBoundingClientRect().top-area.getBoundingClientRect().top+area.scrollTop-20);}}
  function render(scroll){if(!current)return;index=clamp(index,0,units.length-1);var full=settings.mode==='full', pi=units[index].paragraph, count=full?current.paragraphs.length:units.length, ordinal=full?pi+1:index+1;
    $('fragmentView').hidden=full;$('fullView').hidden=!full;text('fragmentText',units[index].text);text('fragmentCount',(full?'Párrafo ':'Fragmento ')+ordinal+' / '+count);text('fragmentType',pi===0?'GANCHO':pi===current.paragraphs.length-1?'CIERRE / CTA':'RELATO');text('modeButton',full?'Por fragmentos':'Guion completo');$('modeButton').setAttribute('aria-pressed',String(full));
    $('prevFragment').disabled=ordinal===1;text('nextFragment',ordinal===count?'Volver al índice':'Siguiente →');
    all('#fullView p').forEach(function(p,i){p.classList.toggle('current',i===pi);});applySettings();if(scroll!==false){if(full)scrollParagraph(pi);else area.scrollTop=0;}remember();
  }
  function setClean(on){clean=!!on;body.classList.toggle('clean-mode',clean);$('exitClean').hidden=!clean;$('focusButton').setAttribute('aria-pressed',String(clean));fitReader();if(current){if(settings.mode==='full')scrollParagraph(units[index].paragraph);else area.scrollTop=0;}if(clean)focus($('nextFragment'));else if(current)focus($('focusButton'));}
  function openClip(id,resume){var clip=clipById(id);if(!clip)return; if(current)remember();current=clip;units=makeUnits(clip);index=0;var pos=positions[id];if(resume!==false&&pos){index=pos.unit===settings.unit?clamp(Number(pos.index)||0,0,units.length-1):indexOfParagraph(Number(pos.paragraph)||0);}if(settings.mode==='full')index=indexOfParagraph(units[index].paragraph);$('dashboard').hidden=true;$('reader').hidden=false;body.classList.add('reader-active');window.scrollTo(0,0);text('readerMeta','VID-01 / '+clip.id+' · BLOQUE '+clip.group+' · '+clip.duration+' s aprox.');text('readerTitle',clip.title);$('notesButton').hidden=!clip.notes;var n=clips.indexOf(clip);$('prevClip').disabled=n===0;$('nextClip').disabled=n===clips.length-1;renderFull();updateRecord();render();focus($('nextFragment'));}
  function home(){if(current)remember();if(clean)setClean(false);current=null;$('reader').hidden=true;$('dashboard').hidden=false;body.classList.remove('reader-active');$('reader').style.height='';window.scrollTo(0,0);updateDashboard();focus($('continueButton'));}
  function route(){var id=location.hash.replace(/^#/,'').toUpperCase();if(clipById(id)){if(!current||current.id!==id)openClip(id,true);}else home();}
  function navigate(id){var hash='#'+id;if(location.hash===hash){if(id==='inicio')home();else openClip(id,true);}else location.hash=hash;}
  function step(delta){if(!current)return;var full=settings.mode==='full',pi=units[index].paragraph;if(delta>0&&(full?pi===current.paragraphs.length-1:index===units.length-1)){navigate('inicio');return;}if(full)index=indexOfParagraph(clamp(pi+delta,0,current.paragraphs.length-1));else index=clamp(index+delta,0,units.length-1);render();if($('prevFragment').disabled&&document.activeElement===$('prevFragment'))focus($('nextFragment'));}
  function switchMode(){if(!current)return;settings.mode=settings.mode==='full'?'fragment':'full';if(settings.mode==='full')index=indexOfParagraph(units[index].paragraph);render();}
  function reset(){if(current){index=0;render();focus($('nextFragment'));}}
  bind('homeButton','click',function(){navigate('inicio');});bind('continueButton','click',function(){navigate(last);});bind('search','input',applyFilter);all('[data-filter]').forEach(function(b){b.addEventListener('click',function(){filter=b.getAttribute('data-filter');applyFilter();});});
  bind('prevClip','click',function(){var c=clips[clips.indexOf(current)-1];if(c)navigate(c.id);});bind('nextClip','click',function(){var c=clips[clips.indexOf(current)+1];if(c)navigate(c.id);});
  bind('recordButton','click',function(){if(!current)return;done[current.id]=!done[current.id];save('done',done);updateRecord();});bind('fontDown','click',function(){zoom(-10);});bind('fontUp','click',function(){zoom(10);});bind('modeButton','click',switchMode);bind('restartButton','click',reset);bind('focusButton','click',function(){setClean(true);});bind('exitClean','click',function(){setClean(false);});bind('prevFragment','click',function(){step(-1);});bind('nextFragment','click',function(){step(1);});bind('repeatButton','click',function(){render();});
  area.addEventListener('scroll',function(){if(!current||settings.mode!=='full'||Date.now()<programUntil)return;clearTimeout(manualScrollTimer);manualScrollTimer=setTimeout(function(){if(!current||settings.mode!=='full')return;var boundary=area.getBoundingClientRect().top+area.clientHeight*.3,pi=0;all('#fullView p').forEach(function(p,i){if(p.getBoundingClientRect().top<=boundary)pi=i;});if(area.scrollHeight-area.scrollTop-area.clientHeight<4)pi=current.paragraphs.length-1;index=indexOfParagraph(pi);render(false);},120);});
  function openSettings(showNotes){if(dialogOpen)return;var noteMode=showNotes===true&&current&&current.notes;dialogOpen=true;dialogReturn=document.activeElement;
    $('settingsBody').hidden=!!noteMode;$('notesBody').hidden=!noteMode;$('notesBody').textContent='';
    if(noteMode)$('notesBody').appendChild(current.notes.cloneNode(true));
    text('settingsTitle',noteMode?'Notas de producción · '+current.id:'Ajustes de lectura');
    $('settings').hidden=false;$('settings').scrollTop=0;$('settingsBackdrop').hidden=false;body.classList.add('settings-open');
    $('settingsButton').setAttribute('aria-expanded',String(!noteMode));$('notesButton').setAttribute('aria-expanded',String(!!noteMode));text('notice','');focus($('closeSettings'));}
  function closeSettings(){if(!dialogOpen)return;dialogOpen=false;$('settings').hidden=true;$('settingsBackdrop').hidden=true;body.classList.remove('settings-open');$('settingsButton').setAttribute('aria-expanded','false');$('notesButton').setAttribute('aria-expanded','false');focus(dialogReturn);}
  bind('settingsButton','click',openSettings);bind('notesButton','click',function(){openSettings(true);});bind('closeSettings','click',closeSettings);bind('settingsBackdrop','click',closeSettings);bind('settingsFontDown','click',function(){zoom(-10);});bind('settingsFontUp','click',function(){zoom(10);});
  bind('dimDown','click',function(){settings.brightness=clamp(settings.brightness-5,35,100);applySettings();});bind('dimUp','click',function(){settings.brightness=clamp(settings.brightness+5,35,100);applySettings();});
  bind('marginDown','click',function(){settings.margin=clamp(settings.margin-1,4,20);applySettings();if(current&&settings.mode==='full')scrollParagraph(units[index].paragraph);});bind('marginUp','click',function(){settings.margin=clamp(settings.margin+1,4,20);applySettings();if(current&&settings.mode==='full')scrollParagraph(units[index].paragraph);});
  function changeUnit(unit){var pi=current?units[index].paragraph:0;settings.unit=unit;if(current){units=makeUnits(current);index=indexOfParagraph(pi);render();}else applySettings();}
  bind('unitButton','click',function(){changeUnit(settings.unit==='sentence'?'paragraph':'sentence');});
  bind('resetSettings','click',function(){settings.zoom=100;settings.brightness=85;settings.margin=9;settings.mode='fragment';changeUnit('sentence');applySettings();text('notice','Ajustes restablecidos.');});
  bind('fullscreenButton','click',function(){var active=document.fullscreenElement||document.webkitFullscreenElement;var fn=active?(document.exitFullscreen||document.webkitExitFullscreen):(root.requestFullscreen||root.webkitRequestFullscreen||root.webkitRequestFullScreen);if(!fn){text('notice','Este navegador no ofrece pantalla completa. El modo limpio sigue disponible.');return;}try{var promise=fn.call(active?document:root);if(promise&&promise.catch)promise.catch(function(){text('notice','El navegador no permitió activar pantalla completa.');});}catch(e){text('notice','El navegador no permitió cambiar la pantalla completa.');}});
  function fullscreenChange(){text('fullscreenButton',document.fullscreenElement||document.webkitFullscreenElement?'Salir':'Activar');fitReader();}document.addEventListener('fullscreenchange',fullscreenChange);document.addEventListener('webkitfullscreenchange',fullscreenChange);
  function candidates(){return all('button:not([disabled]), a[href], input, [tabindex="0"]',dialogOpen?$('settings'):document).filter(function(el){return el.getClientRects().length>0&&(!dialogOpen||$('settings').contains(el));});}
  function remoteMove(key){var active=document.activeElement,list=candidates();if(!list.length)return false;if(list.indexOf(active)<0){focus(list[0]);return true;}var r=active.getBoundingClientRect(), x=(r.left+r.right)/2,y=(r.top+r.bottom)/2,best=null,bestScore=Infinity;list.forEach(function(e){if(e===active)return;var t=e.getBoundingClientRect(),dx=(t.left+t.right)/2-x,dy=(t.top+t.bottom)/2-y,forward=key==='ArrowLeft'?-dx:key==='ArrowRight'?dx:key==='ArrowUp'?-dy:dy,side=(key==='ArrowLeft'||key==='ArrowRight')?Math.abs(dy):Math.abs(dx);if(forward<8)return;var score=forward+side*2.8+side*side/(forward+10);if(score<bestScore){best=e;bestScore=score;}});if(best){focus(best);var br=best.getBoundingClientRect();if(br.top<0||br.bottom>window.innerHeight){try{best.scrollIntoView({block:'center',inline:'nearest'});}catch(e){best.scrollIntoView();}}return true;}return false;}
  document.addEventListener('keydown',function(e){var key=e.key||({13:'Enter',27:'Escape',33:'PageUp',34:'PageDown',37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown'})[e.keyCode]||'',active=document.activeElement,typing=active&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    if(key==='Escape'){if(dialogOpen)closeSettings();else if(clean)setClean(false);else if(current)navigate('inicio');else return;e.preventDefault();return;}
    if(dialogOpen&&key==='Tab'){var list=candidates(),at=list.indexOf(active);if(list.length&&(e.shiftKey&&at<=0||!e.shiftKey&&at===list.length-1)){e.preventDefault();focus(e.shiftKey?list[list.length-1]:list[0]);}return;}
    if(typing)return;if(key.indexOf('Arrow')===0){if(active===area&&current){if(key==='ArrowDown'||key==='ArrowUp'){area.scrollTop+=(key==='ArrowDown'?1:-1)*Math.max(50,area.clientHeight*.2);e.preventDefault();return;}if(key==='ArrowLeft'||key==='ArrowRight'){step(key==='ArrowRight'?1:-1);e.preventDefault();return;}}if(remoteMove(key))e.preventDefault();return;}
    if(dialogOpen)return;if(key==='+'||key==='='){e.preventDefault();zoom(10);}else if(key==='-'||key==='_'){e.preventDefault();zoom(-10);}else if(key.toLowerCase()==='h'){e.preventDefault();navigate('inicio');}else if(current&&(key==='PageDown'||key==='PageUp')){e.preventDefault();step(key==='PageDown'?1:-1);}else if(current&&key.toLowerCase()==='r'){e.preventDefault();reset();}else if(current&&key.toLowerCase()==='f'){e.preventDefault();setClean(!clean);} });
  window.addEventListener('resize',function(){applySettings();});window.addEventListener('hashchange',route);applySettings();updateDashboard();route();
})();
