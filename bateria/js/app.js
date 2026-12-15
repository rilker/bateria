(function(){
"use strict";

/* ============================================================
   Bateria no Ar: mãos no ar (MediaPipe Hands), clique ou teclado.
   Sons: amostras reais (sons.js) tocadas com WebAudio.
   ============================================================ */

var PIECES = [
  { id:"chimbal",  name:"Chimbal",           key:"a", type:"hihat", sample:"hihat",  alt:"hihatOpen", pan:-.35, gain:.62, cym:true },
  { id:"caixa",    name:"Caixa",             key:"s", type:"snare", sample:"snare",  pan:-.12, gain:.95 },
  { id:"tom1",     name:"Tom 1",             key:"d", type:"tom",   sample:"tom1",   pan:-.10, gain:.85, freq:196 },
  { id:"bumbo",    name:"Bumbo",             key:"f", type:"kick",  sample:"kick",   pan:0,    gain:1.0 },
  { id:"tom2",     name:"Tom 2",             key:"g", type:"tom",   sample:"tom2",   pan:.12,  gain:.85, freq:165 },
  { id:"surdo",    name:"Surdo",             key:"h", type:"tom",   sample:"tom3",   pan:.30,  gain:.9,  freq:110 },
  { id:"conducao", name:"Prato de condução", key:"j", type:"ride",  sample:"ride",   alt:"rideBell", pan:.42, gain:.5, cym:true },
  { id:"ataque",   name:"Prato de ataque",   key:"k", type:"crash", sample:"crash",  pan:-.25, gain:.55, cym:true }
];
var byId = {};
PIECES.forEach(function(p){ byId[p.id]=p; });

var $ = function(id){ return document.getElementById(id); };
var stage=$("stage"), kit=$("kit"), video=$("cam"), canvas=$("handsCanvas"), ctx2d=canvas.getContext("2d");
var intro=$("intro"), statusEl=$("status"), statusTx=$("statusText"), message=$("message");
var hudName=$("hudName"), hudMeter=$("hudMeter");
var btnCam=$("btnCam"), btnDemo=$("btnDemo"), demoLabel=$("demoLabel"), btnRecord=$("btnRecord"), recordLabel=$("recordLabel");
var btnPlay=$("btnPlay"), btnLoop=$("btnLoop"), btnMetro=$("btnMetro"), beatLed=$("beatLed"), bpmOut=$("bpmOut");
var volumeEl=$("volume"), reverbEl=$("reverb"), sensEl=$("sensitivity");

/* ============================================================
   Artwork (inline SVG)
   ============================================================ */
var CHROME = '<stop offset="0%" stop-color="#f4f7fa"/><stop offset="45%" stop-color="#9aa3ac"/><stop offset="55%" stop-color="#d9dfe4"/><stop offset="100%" stop-color="#6d757e"/>';

function stand(x, yTop, yFoot, spread, uid){
  return '<line x1="'+x+'" y1="'+yTop+'" x2="'+x+'" y2="'+(yFoot-12)+'" stroke="#b4bcc3" stroke-width="4.5" stroke-linecap="round"/>'
    + '<line x1="'+x+'" y1="'+(yFoot-14)+'" x2="'+(x-spread)+'" y2="'+yFoot+'" stroke="#8b939b" stroke-width="3.5" stroke-linecap="round"/>'
    + '<line x1="'+x+'" y1="'+(yFoot-14)+'" x2="'+(x+spread)+'" y2="'+yFoot+'" stroke="#8b939b" stroke-width="3.5" stroke-linecap="round"/>'
    + '<line x1="'+x+'" y1="'+(yFoot-14)+'" x2="'+x+'" y2="'+(yFoot+3)+'" stroke="#6d757e" stroke-width="3" stroke-linecap="round"/>';
}
function cymbalDisk(uid, cx, cy, rx, ry, tone){
  var c = tone==="dark"
    ? ['#f1d79a','#c79a43','#9a6c22','#6a4512']
    : ['#fff1c4','#e8bf5c','#c08d2c','#7f5714'];
  var s = '<defs>'
    + '<radialGradient id="'+uid+'b" cx="42%" cy="30%" r="75%"><stop offset="0%" stop-color="'+c[0]+'"/><stop offset="40%" stop-color="'+c[1]+'"/><stop offset="78%" stop-color="'+c[2]+'"/><stop offset="100%" stop-color="'+c[3]+'"/></radialGradient>'
    + '<linearGradient id="'+uid+'sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    + '</defs>';
  s += '<ellipse cx="'+cx+'" cy="'+(cy+3)+'" rx="'+rx+'" ry="'+ry+'" fill="'+c[3]+'"/>';
  s += '<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'" fill="url(#'+uid+'b)"/>';
  for(var k=1;k<=9;k++){
    var f = 1 - k*0.085;
    s += '<ellipse cx="'+cx+'" cy="'+(cy - (1-f)*2)+'" rx="'+(rx*f).toFixed(1)+'" ry="'+(ry*f).toFixed(1)+'" fill="none" stroke="rgba(70,40,5,'+(k%2? .22 : .12)+')" stroke-width=".8"/>';
  }
  s += '<ellipse cx="'+(cx-rx*.18)+'" cy="'+(cy-ry*.25)+'" rx="'+(rx*.55)+'" ry="'+(ry*.22)+'" fill="url(#'+uid+'sh)" opacity=".7" transform="rotate(-6 '+cx+' '+cy+')"/>';
  s += '<ellipse cx="'+cx+'" cy="'+(cy-3)+'" rx="'+(rx*.2)+'" ry="'+(ry*.42)+'" fill="'+c[1]+'" stroke="rgba(70,40,5,.45)" stroke-width="1"/>';
  s += '<ellipse cx="'+(cx-2)+'" cy="'+(cy-5)+'" rx="'+(rx*.09)+'" ry="'+(ry*.16)+'" fill="'+c[0]+'" opacity=".8"/>';
  s += '<rect x="'+(cx-3)+'" y="'+(cy-12)+'" width="6" height="8" rx="2" fill="#2a2d33"/>';
  s += '<circle cx="'+cx+'" cy="'+(cy-13)+'" r="3.2" fill="#c9d0d6"/>';
  return s;
}
function svgCymbal(uid, tone){
  return '<svg viewBox="0 0 200 150" aria-hidden="true"><defs><linearGradient id="'+uid+'ch" x1="0" x2="1">'+CHROME+'</linearGradient></defs>'
    + stand(100, 40, 146, 30, uid)
    + cymbalDisk(uid, 100, 40, 96, 20, tone)
    + '</svg>';
}
function svgHihat(uid){
  return '<svg viewBox="0 0 200 160" aria-hidden="true"><defs><linearGradient id="'+uid+'ch" x1="0" x2="1">'+CHROME+'</linearGradient></defs>'
    + stand(100, 20, 156, 32, uid)
    + '<g opacity=".95">' + cymbalDisk(uid+"lo", 100, 52, 88, 16, "light").replace(/<rect[^>]*\/><circle[^>]*\/>/,"") + '</g>'
    + cymbalDisk(uid, 100, 44, 90, 17, "light")
    + '<rect x="95" y="16" width="10" height="14" rx="3" fill="#2a2d33"/><rect x="93" y="19" width="14" height="4" rx="2" fill="#c9d0d6"/>'
    + '</svg>';
}
function svgDrum(uid, shell, opts){
  opts = opts || {};
  var W=200, top=56, bot=opts.deep ? 132 : 118, rx=84, ry=26, legs = opts.floor;
  var s = '<svg viewBox="0 0 200 '+(legs?190:170)+'" aria-hidden="true"><defs>'
    + '<linearGradient id="'+uid+'sh" x1="0" x2="1"><stop offset="0" stop-color="'+shell[0]+'"/><stop offset=".3" stop-color="'+shell[1]+'"/><stop offset=".46" stop-color="'+shell[2]+'"/><stop offset=".56" stop-color="'+shell[1]+'"/><stop offset="1" stop-color="'+shell[0]+'"/></linearGradient>'
    + '<linearGradient id="'+uid+'ch" x1="0" x2="1">'+CHROME+'</linearGradient>'
    + '<linearGradient id="'+uid+'cv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".5" stop-color="#9aa3ac"/><stop offset="1" stop-color="#5d646c"/></linearGradient>'
    + '<radialGradient id="'+uid+'hd" cx="46%" cy="40%" r="70%"><stop offset="0" stop-color="#fbfaf6"/><stop offset=".7" stop-color="#ecebe4"/><stop offset="1" stop-color="#cfcdc4"/></radialGradient>'
    + '</defs>';
  if(legs){
    s += '<line x1="30" y1="'+(bot-6)+'" x2="20" y2="186" stroke="#b4bcc3" stroke-width="4.5" stroke-linecap="round"/>'
      +  '<line x1="170" y1="'+(bot-6)+'" x2="180" y2="186" stroke="#b4bcc3" stroke-width="4.5" stroke-linecap="round"/>'
      +  '<line x1="100" y1="'+(bot+18)+'" x2="100" y2="186" stroke="#b4bcc3" stroke-width="4.5" stroke-linecap="round"/>';
  } else {
    s += '<line x1="100" y1="'+bot+'" x2="100" y2="168" stroke="#b4bcc3" stroke-width="5" stroke-linecap="round"/>';
  }
  /* shell */
  s += '<path d="M'+(100-rx)+' '+top+' L'+(100-rx)+' '+bot+' A'+rx+' '+ry+' 0 0 0 '+(100+rx)+' '+bot+' L'+(100+rx)+' '+top+' Z" fill="url(#'+uid+'sh)"/>';
  if(opts.wires){ /* snare: metal shell beads */
    s += '<path d="M'+(100-rx)+' '+((top+bot)/2)+' A'+rx+' '+ry+' 0 0 0 '+(100+rx)+' '+((top+bot)/2)+'" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2"/>';
  }
  /* bottom hoop */
  s += '<path d="M'+(100-rx-2)+' '+(bot-3)+' A'+(rx+2)+' '+(ry+1)+' 0 0 0 '+(100+rx+2)+' '+(bot-3)+'" fill="none" stroke="url(#'+uid+'ch)" stroke-width="6"/>';
  /* lugs + tension rods */
  var n = opts.lugs || 5;
  for(var i=0;i<n;i++){
    var a = Math.PI * (0.12 + 0.76*i/(n-1));
    var x = 100 - Math.cos(a)*rx*0.97;
    var yOff = Math.sin(a)*ry;
    var lugH = (bot-top)*0.34, ly = top + (bot-top)*0.33 + yOff;
    var w = 7 * (0.6 + 0.4*Math.sin(a));
    s += '<line x1="'+x.toFixed(1)+'" y1="'+(top+yOff+3).toFixed(1)+'" x2="'+x.toFixed(1)+'" y2="'+ly.toFixed(1)+'" stroke="#b9c1c8" stroke-width="1.6"/>';
    s += '<line x1="'+x.toFixed(1)+'" y1="'+(ly+lugH).toFixed(1)+'" x2="'+x.toFixed(1)+'" y2="'+(bot+yOff-3).toFixed(1)+'" stroke="#b9c1c8" stroke-width="1.6"/>';
    s += '<rect x="'+(x-w/2).toFixed(1)+'" y="'+ly.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+lugH.toFixed(1)+'" rx="'+(w/2).toFixed(1)+'" fill="url(#'+uid+'cv)" stroke="rgba(0,0,0,.35)" stroke-width=".6"/>';
  }
  /* head + top hoop */
  s += '<ellipse cx="100" cy="'+top+'" rx="'+rx+'" ry="'+ry+'" fill="url(#'+uid+'hd)"/>';
  s += '<ellipse cx="100" cy="'+top+'" rx="'+(rx-9)+'" ry="'+(ry-3)+'" fill="none" stroke="rgba(0,0,0,.07)" stroke-width="2"/>';
  s += '<ellipse cx="100" cy="'+(top+1)+'" rx="'+(rx*.2)+'" ry="'+(ry*.2)+'" fill="rgba(0,0,0,.06)"/>';
  s += '<ellipse cx="100" cy="'+top+'" rx="'+(rx+1)+'" ry="'+(ry+1)+'" fill="none" stroke="url(#'+uid+'ch)" stroke-width="5"/>';
  s += '<ellipse cx="100" cy="'+(top-1.5)+'" rx="'+(rx+1)+'" ry="'+(ry+1)+'" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1"/>';
  if(!legs){ /* tom/snare mount */
    s += '<rect x="93" y="'+(bot-14)+'" width="14" height="10" rx="2" fill="#2a2d33" stroke="#9aa3ac" stroke-width="1"/>';
  }
  return s + '</svg>';
}
function svgKick(uid){
  var s = '<svg viewBox="0 0 220 226" aria-hidden="true"><defs>'
    + '<linearGradient id="'+uid+'ch" x1="0" x2="1">'+CHROME+'</linearGradient>'
    + '<radialGradient id="'+uid+'hoop" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#d24055"/><stop offset=".7" stop-color="#8e1426"/><stop offset="1" stop-color="#4a0912"/></radialGradient>'
    + '<radialGradient id="'+uid+'hd" cx="44%" cy="38%" r="70%"><stop offset="0" stop-color="#26292f"/><stop offset=".8" stop-color="#15171b"/><stop offset="1" stop-color="#0c0d10"/></radialGradient>'
    + '</defs>';
  s += '<line x1="40" y1="170" x2="14" y2="222" stroke="#b4bcc3" stroke-width="5" stroke-linecap="round"/>';
  s += '<line x1="180" y1="170" x2="206" y2="222" stroke="#b4bcc3" stroke-width="5" stroke-linecap="round"/>';
  s += '<circle cx="110" cy="108" r="102" fill="url(#'+uid+'hoop)"/>';
  s += '<circle cx="110" cy="108" r="102" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="2"/>';
  s += '<circle cx="110" cy="108" r="91" fill="url(#'+uid+'hd)" stroke="url(#'+uid+'ch)" stroke-width="3"/>';
  for(var i=0;i<10;i++){
    var a = i/10*Math.PI*2 + Math.PI/10;
    var x1 = 110 + Math.cos(a)*88, y1 = 108 + Math.sin(a)*88, x2 = 110 + Math.cos(a)*101, y2 = 108 + Math.sin(a)*101;
    s += '<line x1="'+x1.toFixed(1)+'" y1="'+y1.toFixed(1)+'" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="#c9d0d6" stroke-width="5" stroke-linecap="round"/>';
  }
  s += '<circle cx="110" cy="108" r="44" fill="none" stroke="rgba(242,169,59,.85)" stroke-width="2"/>';
  s += '<text x="110" y="102" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-weight="800" font-size="15" letter-spacing="2" fill="#eef0f3">BATERIA</text>';
  s += '<text x="110" y="122" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-weight="800" font-size="15" letter-spacing="3" fill="#f2a93b">NO AR</text>';
  s += '<circle cx="152" cy="150" r="13" fill="#050506" stroke="url(#'+uid+'ch)" stroke-width="2"/>';
  s += '<ellipse cx="80" cy="62" rx="40" ry="14" fill="rgba(255,255,255,.05)" transform="rotate(-30 80 62)"/>';
  return s + '</svg>';
}
var WINE = ["#3d0710","#8e1426","#d6566b"];
var STEEL = ["#4c535b","#a9b2ba","#eef2f5"];
function artFor(p){
  var uid = "g" + p.id;
  if(p.type==="crash") return svgCymbal(uid, "light");
  if(p.type==="ride")  return svgCymbal(uid, "dark");
  if(p.type==="hihat") return svgHihat(uid);
  if(p.type==="kick")  return svgKick(uid);
  if(p.type==="snare") return svgDrum(uid, STEEL, { wires:true, lugs:6 });
  if(p.id==="surdo")   return svgDrum(uid, WINE, { floor:true, deep:true, lugs:6 });
  return svgDrum(uid, WINE, { deep:true });
}

PIECES.forEach(function(p){
  var b = document.createElement("button");
  b.type = "button";
  b.className = "piece" + (p.cym ? " cym" : "");
  b.id = "p-" + p.id;
  b.setAttribute("aria-label", "Tocar " + p.name);
  b.innerHTML = '<span class="ring" aria-hidden="true"></span>'
    + '<span class="art">' + artFor(p) + '</span>'
    + '<span class="label">' + p.name + '<kbd>' + p.key.toUpperCase() + '</kbd></span>';
  b.addEventListener("pointerdown", function(ev){
    ev.preventDefault();
    hit(p.id, 0.78 + Math.random()*0.12, "clique", ev.shiftKey);
  });
  kit.appendChild(b);
  p.el = b;
});

/* ---------- status / message helpers ---------- */
function setStatus(text, mode){
  statusTx.textContent = text;
  statusEl.className = "status" + (mode ? " " + mode : "");
}
function showMessage(html, isError){
  message.innerHTML = html;
  message.className = "message" + (isError ? " error" : "");
  message.hidden = false;
}
function hideMessage(){ message.hidden = true; }

/* ============================================================
   Audio engine: real samples + room reverb
   ============================================================ */
var AC = null, master = null, dryBus = null, wetGain = null, noiseBuf = null;
var buffers = {}, samplesReady = false, openHatVoice = null;

function base64ToArrayBuffer(dataUri){
  var b64 = dataUri.slice(dataUri.indexOf(",")+1);
  var bin = atob(b64), len = bin.length, bytes = new Uint8Array(len);
  for(var i=0;i<len;i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function decode(ab){
  return new Promise(function(res, rej){
    var p = AC.decodeAudioData(ab, res, rej);
    if(p && p.then) p.then(res, rej);
  });
}
function makeImpulse(seconds, decay){
  var rate = AC.sampleRate, len = Math.round(rate*seconds), ir = AC.createBuffer(2, len, rate);
  for(var c=0;c<2;c++){
    var d = ir.getChannelData(c);
    for(var i=0;i<len;i++){
      var t = i/len;
      d[i] = (Math.random()*2-1) * Math.pow(1-t, decay) * (i < rate*0.008 ? i/(rate*0.008) : 1);
    }
  }
  return ir;
}
function volumeGain(){ return Math.pow(volumeEl.value/100, 1.3) * 1.1; }
function reverbGain(){ return (reverbEl.value/100) * 0.55; }

function ensureAudio(){
  if(AC){
    if(AC.state === "suspended") AC.resume();
    return AC;
  }
  var Ctor = window.AudioContext || window.webkitAudioContext;
  if(!Ctor) return null;
  AC = new Ctor({ latencyHint:"interactive" });
  master = AC.createGain(); master.gain.value = volumeGain();
  var comp = AC.createDynamicsCompressor();
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
  master.connect(comp); comp.connect(AC.destination);
  dryBus = AC.createGain(); dryBus.connect(master);
  var conv = AC.createConvolver(); conv.buffer = makeImpulse(1.4, 3.2);
  var revHP = AC.createBiquadFilter(); revHP.type = "highpass"; revHP.frequency.value = 220;
  wetGain = AC.createGain(); wetGain.gain.value = reverbGain();
  dryBus.connect(revHP); revHP.connect(conv); conv.connect(wetGain); wetGain.connect(master);
  var nlen = AC.sampleRate * 2;
  noiseBuf = AC.createBuffer(1, nlen, AC.sampleRate);
  var nd = noiseBuf.getChannelData(0);
  for(var i=0;i<nlen;i++) nd[i] = Math.random()*2-1;
  loadSamples();
  return AC;
}

function loadSamples(){
  var src = window.DRUM_SAMPLES;
  if(!src){
    setStatus("Arquivo de sons (sons.js) não encontrado: usando sons sintetizados", "warn");
    return;
  }
  var names = Object.keys(src);
  Promise.all(names.map(function(n){
    return decode(base64ToArrayBuffer(src[n])).then(function(buf){ buffers[n] = buf; }, function(){});
  })).then(function(){
    samplesReady = true;
    if(statusEl.className.indexOf("live") === -1 && !cameraOn){
      setStatus("Sons prontos. Toque nas peças, use o teclado ou ligue a câmera", "live");
    }
  });
}

volumeEl.addEventListener("input", function(){
  $("volOut").textContent = volumeEl.value;
  if(master) master.gain.setTargetAtTime(volumeGain(), AC.currentTime, 0.02);
});
reverbEl.addEventListener("input", function(){
  $("revOut").textContent = reverbEl.value;
  if(wetGain) wetGain.gain.setTargetAtTime(reverbGain(), AC.currentTime, 0.02);
});
sensEl.addEventListener("input", function(){ $("sensOut").textContent = sensEl.value; });

function playSample(p, name, v){
  var buf = buffers[name];
  if(!buf) return false;
  var t = AC.currentTime;
  var src = AC.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 1 + (Math.random()-0.5)*0.025;     /* leve variação, mais humano */
  var lp = AC.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1400 + 19000*Math.pow(v, 2);           /* batida fraca = som mais escuro */
  lp.Q.value = 0.5;
  var g = AC.createGain();
  g.gain.value = p.gain * (0.12 + 0.88*Math.pow(v, 1.5));
  var out = g;
  if(AC.createStereoPanner){
    var pan = AC.createStereoPanner(); pan.pan.value = p.pan; g.connect(pan); out = pan;
  }
  src.connect(lp); lp.connect(g); out.connect(dryBus);
  src.start(t);

  if(p.type === "hihat"){
    if(openHatVoice){ /* chimbal fechado abafa o aberto */
      try{ openHatVoice.gain.setTargetAtTime(0, t, 0.02); openHatVoice.src.stop(t + 0.15); }catch(e){}
      openHatVoice = null;
    }
    if(name === "hihatOpen") openHatVoice = { src:src, gain:g.gain };
  }
  return true;
}

/* ---------- fallback synth (only if sons.js is missing) ---------- */
function noiseSrc(){ var s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
function envGain(t, peak, decay){
  var g = AC.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  g.connect(dryBus);
  return g;
}
function synth(p, v){
  var t = AC.currentTime, o, n, f, g;
  if(p.type==="kick"){
    o = AC.createOscillator(); g = envGain(t, v, 0.42);
    o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(42, t+0.11);
    o.connect(g); o.start(t); o.stop(t+0.45);
  } else if(p.type==="tom"){
    o = AC.createOscillator(); g = envGain(t, 0.85*v, 0.5);
    o.frequency.setValueAtTime(p.freq*1.25, t); o.frequency.exponentialRampToValueAtTime(p.freq*0.62, t+0.16);
    o.connect(g); o.start(t); o.stop(t+0.55);
  } else {
    var dec = p.type==="snare" ? .17 : p.type==="hihat" ? .06 : p.type==="crash" ? 1.5 : .85;
    var fr  = p.type==="snare" ? 1900 : p.type==="hihat" ? 7600 : 5000;
    n = noiseSrc(); f = AC.createBiquadFilter(); g = envGain(t, (p.type==="snare"?.75:.35)*v, dec);
    f.type = p.type==="snare" ? "bandpass" : "highpass"; f.frequency.value = fr;
    n.connect(f); f.connect(g); n.start(t); n.stop(t+dec+0.1);
  }
}

function playPiece(p, v, alt){
  if(!ensureAudio()) return;
  v = Math.max(0.1, Math.min(1, v));
  var name = (alt && p.alt) ? p.alt : p.sample;
  if(!playSample(p, name, v)) synth(p, v);
}

/* ============================================================
   Hit handling + recording
   ============================================================ */
var recording = false, recordStart = 0, recorded = [];
var playingBack = false, playbackTimers = [], loopOn = false;
var hudTimer = null;

function hit(id, velocity, source, alt){
  var p = byId[id];
  if(!p) return;
  playPiece(p, velocity, alt);
  p.el.classList.remove("hit");
  void p.el.offsetWidth; /* reinicia a animação */
  p.el.classList.add("hit");
  clearTimeout(p.hitTimer);
  p.hitTimer = setTimeout(function(){ p.el.classList.remove("hit"); }, 700);

  hudName.textContent = p.name + (alt && p.alt ? (p.type==="hihat" ? " (aberto)" : " (cúpula)") : "");
  hudMeter.style.transition = "none";
  hudMeter.style.width = Math.round(Math.min(1, velocity)*100) + "%";
  clearTimeout(hudTimer);
  hudTimer = setTimeout(function(){ hudMeter.style.transition = "width .6s ease-out"; hudMeter.style.width = "0"; }, 90);

  if(recording && source !== "gravacao"){
    recorded.push({ id:id, t: performance.now() - recordStart, v: velocity, alt: !!alt });
    recordLabel.textContent = "Gravando · " + recorded.length;
  }
}

var KEYMAP = {};
PIECES.forEach(function(p){ KEYMAP[p.key] = p.id; });
KEYMAP[" "] = "bumbo";
document.addEventListener("keydown", function(ev){
  if(ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  var tag = (ev.target && ev.target.tagName) || "";
  if(tag==="INPUT" || tag==="TEXTAREA") return;
  var id = KEYMAP[ev.key.toLowerCase()];
  if(!id) return;
  if(ev.key === " ") ev.preventDefault();
  hit(id, 0.82 + Math.random()*0.1, "tecla", ev.shiftKey);
});

/* ---------- record / playback ---------- */
function stopPlayback(){
  playbackTimers.forEach(clearTimeout);
  playbackTimers = [];
  playingBack = false;
  btnPlay.textContent = "Repetir gravação";
  btnPlay.disabled = recorded.length === 0;
}
btnRecord.addEventListener("click", function(){
  ensureAudio();
  if(!recording){
    stopPlayback();
    recording = true; recorded = []; recordStart = performance.now();
    btnRecord.classList.add("recording");
    recordLabel.textContent = "Gravando · 0";
    btnPlay.disabled = true;
    showMessage("<strong>Gravando.</strong> Toque a bateria com as mãos, clicando ou pelo teclado. Aperte o botão de novo para parar.", false);
  } else {
    recording = false;
    btnRecord.classList.remove("recording");
    recordLabel.textContent = "Gravar";
    btnPlay.disabled = recorded.length === 0;
    if(recorded.length){
      showMessage("<strong>Ritmo gravado:</strong> " + recorded.length + (recorded.length===1?" batida":" batidas") + ". Aperte <strong>Repetir gravação</strong> para ouvir" + (loopOn ? " em loop." : "."), false);
    } else {
      showMessage("Nenhuma batida foi gravada. Aperte <strong>Gravar</strong> e toque alguma peça.", false);
    }
  }
});
function playRecordedOnce(){
  if(!recorded.length) return;
  playingBack = true;
  btnPlay.disabled = false;
  btnPlay.textContent = "Parar repetição";
  var last = recorded[recorded.length-1].t;
  recorded.forEach(function(ev){
    playbackTimers.push(setTimeout(function(){ hit(ev.id, ev.v, "gravacao", ev.alt); }, ev.t));
  });
  playbackTimers.push(setTimeout(function(){
    if(loopOn && playingBack){ playbackTimers = []; playRecordedOnce(); }
    else stopPlayback();
  }, last + 650));
}
btnPlay.addEventListener("click", function(){
  ensureAudio();
  if(playingBack){ stopPlayback(); return; }
  stopDemo();
  playRecordedOnce();
});
btnLoop.addEventListener("click", function(){
  loopOn = !loopOn;
  btnLoop.setAttribute("aria-pressed", loopOn ? "true" : "false");
});

/* ---------- demo groove ---------- */
var demoTimers = [], demoOn = false;
function stopDemo(){
  demoTimers.forEach(clearTimeout); demoTimers = []; demoOn = false;
  demoLabel.textContent = "Ouvir exemplo";
}
btnDemo.addEventListener("click", function(){
  ensureAudio();
  if(demoOn){ stopDemo(); return; }
  stopPlayback();
  demoOn = true;
  demoLabel.textContent = "Parar exemplo";
  var s16 = 60000/96/4; /* semicolcheia a 96 bpm */
  var seq = [], i;
  /* compassos 1-2: groove no chimbal */
  for(var bar=0; bar<2; bar++){
    var o = bar*16;
    for(i=0;i<16;i+=2) seq.push([o+i, "chimbal", i%4===0 ? .75 : .5, bar===1 && i===14]);
    seq.push([o+0,"bumbo",1],[o+6,"bumbo",.75],[o+10,"bumbo",.9],[o+4,"caixa",.95],[o+12,"caixa",.95],[o+15,"caixa",.3]);
  }
  seq.push([0,"ataque",.9]);
  /* compasso 3: condução */
  for(i=0;i<16;i+=2) seq.push([32+i, "conducao", i%4===0 ? .7 : .5, i===8]);
  seq.push([32,"bumbo",1],[32,"ataque",.85],[38,"bumbo",.8],[42,"bumbo",.9],[36,"caixa",.95],[44,"caixa",.95]);
  /* compasso 4: virada */
  seq.push([48,"bumbo",1],[48,"caixa",.8],[50,"caixa",.6],[52,"tom1",.9],[53,"tom1",.7],[54,"tom1",.85],
           [56,"tom2",.9],[57,"tom2",.7],[58,"tom2",.85],[60,"surdo",.95],[61,"surdo",.75],[62,"surdo",.9],[63,"caixa",.7]);
  seq.push([64,"ataque",1],[64,"bumbo",1]);
  seq.forEach(function(s){
    demoTimers.push(setTimeout(function(){ hit(s[1], s[2], "exemplo", s[3]); }, s[0]*s16));
  });
  demoTimers.push(setTimeout(stopDemo, 65*s16 + 600));
});

/* ---------- metronome ---------- */
var bpm = 100, metroOn = false, metroNext = 0, metroBeat = 0, metroTimer = null;
function renderBpm(){ bpmOut.innerHTML = bpm + "<small>BPM</small>"; }
function setBpm(v){ bpm = Math.max(40, Math.min(220, v)); renderBpm(); }
$("bpmDown").addEventListener("click", function(){ setBpm(bpm - 5); });
$("bpmUp").addEventListener("click", function(){ setBpm(bpm + 5); });
function metroClick(t, accent){
  var o = AC.createOscillator(), g = AC.createGain();
  o.frequency.value = accent ? 1760 : 1180;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.06);
  var delay = Math.max(0, (t - AC.currentTime)*1000);
  setTimeout(function(){
    beatLed.className = "beat-led on" + (accent ? " down" : "");
    setTimeout(function(){ beatLed.className = "beat-led"; }, 90);
  }, delay);
}
function metroTick(){
  while(metroNext < AC.currentTime + 0.12){
    metroClick(metroNext, metroBeat % 4 === 0);
    metroNext += 60 / bpm;
    metroBeat++;
  }
}
btnMetro.addEventListener("click", function(){
  if(!ensureAudio()) return;
  metroOn = !metroOn;
  btnMetro.setAttribute("aria-pressed", metroOn ? "true" : "false");
  if(metroOn){
    metroNext = AC.currentTime + 0.06; metroBeat = 0;
    metroTimer = setInterval(metroTick, 25);
  } else {
    clearInterval(metroTimer);
  }
});

/* ============================================================
   Camera + hand tracking (MediaPipe Hands, loaded on demand)
   ============================================================ */
var HANDS_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240";
var stream = null, handsModel = null, modelLoading = null;
var cameraOn = false, rafId = null, sending = false, lastSend = 0;
var handsSeenAt = 0;

function loadHandsScript(){
  if(window.Hands) return Promise.resolve();
  if(modelLoading) return modelLoading;
  modelLoading = new Promise(function(resolve, reject){
    var s = document.createElement("script");
    s.src = HANDS_CDN + "/hands.js";
    s.async = true;
    var timer = setTimeout(function(){ reject(new Error("timeout")); }, 25000);
    s.onload = function(){ clearTimeout(timer); window.Hands ? resolve() : reject(new Error("sem Hands")); };
    s.onerror = function(){ clearTimeout(timer); modelLoading = null; reject(new Error("falha ao baixar")); };
    document.head.appendChild(s);
  });
  return modelLoading;
}
function initModel(){
  if(handsModel) return handsModel;
  handsModel = new window.Hands({ locateFile: function(file){ return HANDS_CDN + "/" + file; } });
  handsModel.setOptions({ maxNumHands:2, modelComplexity:0, minDetectionConfidence:0.6, minTrackingConfidence:0.5 });
  handsModel.onResults(onHandResults);
  return handsModel;
}

function cameraErrorMessage(err){
  var name = err && err.name ? err.name : "";
  if(name === "NotAllowedError" || name === "SecurityError"){
    return "<strong>Permissão da câmera negada.</strong> Você pode tocar <strong>clicando nas peças ou pelo teclado</strong>. Para tentar de novo, libere a câmera nas permissões do navegador e aperte <strong>Ligar câmera</strong>.";
  }
  if(name === "NotFoundError" || name === "OverconstrainedError"){
    return "<strong>Nenhuma câmera encontrada</strong> neste aparelho. Toque <strong>clicando nas peças ou pelo teclado</strong>.";
  }
  if(name === "NotReadableError" || name === "AbortError"){
    return "<strong>A câmera está ocupada</strong> por outro aplicativo. Feche o outro app (uma chamada de vídeo, por exemplo) e tente de novo.";
  }
  return "<strong>Não consegui ligar a câmera.</strong> Toque clicando nas peças por enquanto e tente de novo daqui a pouco.";
}

function startCamera(){
  ensureAudio();
  hideMessage();
  intro.hidden = true;
  stage.scrollIntoView({ behavior:"smooth", block:"center" });
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    setStatus("Câmera indisponível neste navegador", "warn");
    showMessage("<strong>Este navegador não libera a câmera aqui.</strong> Toque <strong>clicando nas peças ou pelo teclado</strong>; a bateria funciona igual.", true);
    return;
  }
  btnCam.disabled = true;
  btnCam.textContent = "Ligando câmera…";
  setStatus("Pedindo permissão da câmera…", "loading");

  navigator.mediaDevices.getUserMedia({
    video: { facingMode:"user", width:{ ideal:1280 }, height:{ ideal:720 } },
    audio: false
  }).then(function(s){
    stream = s;
    video.srcObject = s;
    return video.play();
  }).then(function(){
    cameraOn = true;
    stage.classList.add("camera-on");
    btnCam.disabled = false;
    btnCam.textContent = "Desligar câmera";
    setStatus("Câmera ligada: carregando o reconhecimento das mãos…", "loading");
    return loadHandsScript();
  }).then(function(){
    if(!cameraOn) return;
    initModel();
    setStatus("Câmera ligada: levante as mãos e bata nas peças", "live");
    handsSeenAt = performance.now();
    frameLoop();
  }).catch(function(err){
    btnCam.disabled = false;
    if(stream){
      btnCam.textContent = "Desligar câmera";
      setStatus("Câmera ligada, mas o reconhecimento das mãos não carregou", "warn");
      showMessage("<strong>A câmera ligou, mas o reconhecimento das mãos não carregou</strong> (ele precisa de internet). Você pode tocar <strong>clicando nas peças</strong>, ou desligar e tentar de novo.", true);
    } else {
      cameraOn = false;
      stage.classList.remove("camera-on");
      btnCam.textContent = "Ligar câmera";
      setStatus("Câmera desligada", "warn");
      showMessage(cameraErrorMessage(err), true);
    }
  });
}

function stopCamera(){
  cameraOn = false;
  if(rafId) cancelAnimationFrame(rafId);
  rafId = null;
  if(stream){ stream.getTracks().forEach(function(t){ t.stop(); }); stream = null; }
  video.srcObject = null;
  stage.classList.remove("camera-on");
  ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  handState = [null, null];
  btnCam.textContent = "Ligar câmera";
  setStatus("Câmera desligada: toque clicando nas peças ou pelo teclado", "");
}

btnCam.addEventListener("click", function(){ if(cameraOn) stopCamera(); else startCamera(); });
$("btnStartCam").addEventListener("click", startCamera);
$("btnNoCam").addEventListener("click", function(){
  ensureAudio();
  intro.hidden = true;
  hideMessage();
  stage.scrollIntoView({ behavior:"smooth", block:"center" });
  setStatus("Modo clique e teclado: toque nas peças", samplesReady ? "live" : "loading");
});

/* ---------- frame loop ---------- */
function frameLoop(){
  if(!cameraOn) return;
  rafId = requestAnimationFrame(frameLoop);
  var now = performance.now();
  if(sending || !handsModel) return;
  if(video.readyState < 2) return;
  if(now - lastSend < 33) return; /* ~30 fps */
  lastSend = now;
  sending = true;
  handsModel.send({ image: video }).then(function(){ sending = false; }).catch(function(){ sending = false; });
}

/* ---------- coordinate mapping (mirrored + object-fit: cover) ---------- */
function mapPoint(lm){
  var rect = stage.getBoundingClientRect();
  var vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
  var scale = Math.max(rect.width/vw, rect.height/vh);
  var dw = vw*scale, dh = vh*scale;
  var ox = (rect.width - dw)/2, oy = (rect.height - dh)/2;
  return { x: ox + (1 - lm.x) * dw, y: oy + lm.y * dh };
}
function pieceZone(p){
  var sr = stage.getBoundingClientRect();
  var art = p.el.querySelector(".art").getBoundingClientRect();
  /* área "tocável": pele do tambor ou superfície do prato (não o pedestal) */
  var hot = p.cym ? [0.30, 0.42] : p.type==="kick" ? [0.48, 0.5] : [0.36, 0.42];
  return {
    cx: art.left - sr.left + art.width/2,
    cy: art.top - sr.top + art.height*hot[0],
    rx: Math.max(art.width/2, 30),
    ry: Math.max(art.height*hot[1], 30)
  };
}
function pieceAt(x, y){
  var best = null, bestD = Infinity;
  PIECES.forEach(function(p){
    var z = pieceZone(p);
    var dx = (x - z.cx)/z.rx, dy = (y - z.cy)/z.ry;
    var d = dx*dx + dy*dy;
    if(d <= 1.2 && d < bestD){ bestD = d; best = p; }
  });
  return best;
}

/* ---------- hand tracking + hit detection ---------- */
var handState = [null, null];
var CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]
];
var HAND_COLORS = ["#f2a93b", "#3ddc97"];
var STICK_LEN = 2.6; /* comprimento da baqueta em "tamanhos de mão" */
var stickMode = true;
var btnSticks = $("btnSticks");
btnSticks.addEventListener("click", function(){
  stickMode = !stickMode;
  btnSticks.setAttribute("aria-pressed", stickMode ? "true" : "false");
  handState = [null, null];
  showMessage(stickMode
    ? "<strong>Modo baquetas.</strong> Segure as baquetas (ou um lápis) com a mão fechada. A batida conta pela <strong>ponta da baqueta</strong>, desenhada sobre a imagem."
    : "<strong>Modo mãos.</strong> A batida conta pelo centro da palma da mão.", false);
});

function sensitivityThreshold(){
  var s = Number(sensEl.value);
  return 1.05 - (s-1) * (0.78/9); /* 1.05 (duro) .. 0.27 (leve) */
}

function onHandResults(results){
  if(!cameraOn) return;
  var rect = stage.getBoundingClientRect();
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var cw = Math.round(rect.width*dpr), ch = Math.round(rect.height*dpr);
  if(canvas.width !== cw || canvas.height !== ch){ canvas.width = cw; canvas.height = ch; }
  ctx2d.setTransform(dpr,0,0,dpr,0,0);
  ctx2d.clearRect(0,0,rect.width,rect.height);

  var hands = (results && results.multiHandLandmarks) || [];
  if(hands.length){
    handsSeenAt = performance.now();
    if(statusEl.className.indexOf("live") === -1 && cameraOn) setStatus("Mãos encontradas: bata nas peças", "live");
  } else if(cameraOn && performance.now() - handsSeenAt > 4000){
    setStatus("Câmera ligada: mostre as mãos para a câmera", "loading");
  }

  var now = performance.now();
  var threshold = sensitivityThreshold();

  hands.slice(0,2).forEach(function(lm, hi){
    var idx = [0,5,9,13,17], px=0, py=0;
    idx.forEach(function(i){ px += lm[i].x; py += lm[i].y; });
    var palm = mapPoint({ x: px/idx.length, y: py/idx.length });

    ctx2d.strokeStyle = HAND_COLORS[hi];
    ctx2d.lineWidth = 2.5;
    ctx2d.globalAlpha = 0.85;
    ctx2d.beginPath();
    CONNECTIONS.forEach(function(c){
      var a = mapPoint(lm[c[0]]), b = mapPoint(lm[c[1]]);
      ctx2d.moveTo(a.x,a.y); ctx2d.lineTo(b.x,b.y);
    });
    ctx2d.stroke();
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = HAND_COLORS[hi];
    lm.forEach(function(pt){
      var m = mapPoint(pt);
      ctx2d.beginPath(); ctx2d.arc(m.x,m.y,3,0,Math.PI*2); ctx2d.fill();
    });
    var prev = handState[hi];
    var contact = palm, stickTh = 1, stick = null;

    if(stickMode){
      /* Baqueta: sai da mão entre o polegar e o indicador, na direção do punho -> pegada.
         O comprimento acompanha o tamanho da mão (mais perto da câmera = maior). */
      var wr = mapPoint(lm[0]), th = mapPoint(lm[4]), ix = mapPoint(lm[5]), mid = mapPoint(lm[9]);
      var grip = { x:(th.x + ix.x)/2, y:(th.y + ix.y)/2 };
      var dx = grip.x - wr.x, dy = grip.y - wr.y, dl = Math.hypot(dx, dy) || 1;
      var handSize = Math.hypot(mid.x - wr.x, mid.y - wr.y);
      var ux = dx/dl, uy = dy/dl, L = handSize * STICK_LEN;
      var tip = { x: grip.x + ux*L, y: grip.y + uy*L };
      if(prev && prev.tip && now - prev.t < 350){ /* suaviza a ponta para não tremer */
        tip.x = prev.tip.x*0.35 + tip.x*0.65;
        tip.y = prev.tip.y*0.35 + tip.y*0.65;
      }
      var butt = { x: grip.x - ux*handSize*0.5, y: grip.y - uy*handSize*0.5 };
      stick = { tip:tip };
      contact = tip;
      stickTh = 1.35; /* a ponta anda mais rápido que a mão */

      ctx2d.lineCap = "round";
      ctx2d.strokeStyle = "rgba(0,0,0,.45)"; ctx2d.lineWidth = 9;
      ctx2d.beginPath(); ctx2d.moveTo(butt.x+2, butt.y+3); ctx2d.lineTo(tip.x+2, tip.y+3); ctx2d.stroke();
      var grad = ctx2d.createLinearGradient(butt.x, butt.y, tip.x, tip.y);
      grad.addColorStop(0, "#c98d4e"); grad.addColorStop(1, "#f3d29a");
      ctx2d.strokeStyle = grad; ctx2d.lineWidth = 7;
      ctx2d.beginPath(); ctx2d.moveTo(butt.x, butt.y); ctx2d.lineTo(tip.x, tip.y); ctx2d.stroke();
      ctx2d.beginPath(); ctx2d.arc(tip.x, tip.y, 6, 0, Math.PI*2);
      ctx2d.fillStyle = "#fff3dc"; ctx2d.fill();
      ctx2d.strokeStyle = HAND_COLORS[hi]; ctx2d.lineWidth = 3; ctx2d.stroke();
    } else {
      ctx2d.beginPath();
      ctx2d.arc(palm.x, palm.y, 17, 0, Math.PI*2);
      ctx2d.strokeStyle = HAND_COLORS[hi]; ctx2d.lineWidth = 3.5; ctx2d.stroke();
      ctx2d.beginPath();
      ctx2d.arc(palm.x, palm.y, 4.5, 0, Math.PI*2);
      ctx2d.fillStyle = "#ffffff"; ctx2d.fill();
    }

    var nx = contact.x / rect.width, ny = contact.y / rect.height;
    if(!prev || now - prev.t > 350 || Math.abs(nx-prev.nx) > 0.5 || Math.abs(ny-prev.ny) > 0.5){
      handState[hi] = { nx:nx, ny:ny, t:now, vy:0, armed:true, lastHitAt:0, tip: stick && stick.tip };
      return;
    }
    var dt = Math.max((now - prev.t)/1000, 0.001);
    var vyRaw = (ny - prev.ny) / dt;
    var vy = prev.vy*0.35 + vyRaw*0.65;
    var armed = prev.armed;
    if(vy < 0.08) armed = true;

    if(armed && vy > threshold*stickTh && now - prev.lastHitAt > 150){
      var p = pieceAt(contact.x, contact.y);
      if(p){
        var strength = Math.max(0, Math.min(1, (vy - 0.25*stickTh) / (1.9*stickTh)));
        hit(p.id, 0.35 + 0.65*strength, "mao", false);
        armed = false;
        prev.lastHitAt = now;
      }
    }
    handState[hi] = { nx:nx, ny:ny, t:now, vy:vy, armed:armed, lastHitAt:prev.lastHitAt, tip: stick && stick.tip };
  });

  if(hands.length === 0) handState = [null, null];
}

/* Prepara o áudio já ao abrir (decodifica os sons) e destrava no primeiro toque */
ensureAudio();
if(!window.DRUM_SAMPLES) synthOnlyNotice();
function synthOnlyNotice(){
  showMessage("<strong>O arquivo js/sons.js não foi encontrado</strong>. Mantenha a pasta js junto desta página para ouvir os sons reais.", true);
}
["pointerdown","keydown"].forEach(function(evt){
  document.addEventListener(evt, function(){ ensureAudio(); }, { once:true, capture:true });
});
})();
