"use strict";
var $ = function(id){ return document.getElementById(id); };

var MOVES = {
  pedra:   { name:"Pedra",   emoji:"✊", beats:"tesoura", verb:"quebra" },
  papel:   { name:"Papel",   emoji:"✋", beats:"pedra",   verb:"cobre" },
  tesoura: { name:"Tesoura", emoji:"✌️", beats:"papel",   verb:"corta" }
};
var MOVE_KEYS = ["pedra","papel","tesoura"];

var state = {
  cameraOn:false, playing:false, sound:true,
  detected:null, confidence:0, scores:{pedra:0,papel:0,tesoura:0}, lastSeenAt:0,
  you:0, cpu:0, ties:0, streak:0, bestStreak:0, round:0,
  mode:"livre", matchYou:0, matchCpu:0, matchOver:false, history:[]
};

/* ================= Classificador de gesto ================= */
function dist(a,b){ var dx=a.x-b.x, dy=a.y-b.y; return Math.sqrt(dx*dx+dy*dy); }
function clamp01(v){ return v<0?0:(v>1?1:v); }

/* Quão esticado está um dedo: 1 = reto, 0 = bem dobrado.
   base = nó inicial do dedo (5 indicador, 9 médio, 13 anelar, 17 mindinho). */
function straightness(lm, base){
  var seg = dist(lm[base],lm[base+1]) + dist(lm[base+1],lm[base+2]) + dist(lm[base+2],lm[base+3]);
  var r = dist(lm[base],lm[base+3]) / (seg || 0.001);
  return clamp01((r - 0.42) / 0.50);
}

function classifyGesture(lm){
  var idx = straightness(lm,5), mid = straightness(lm,9),
      ring = straightness(lm,13), pinky = straightness(lm,17);
  var palm = dist(lm[0],lm[9]) || 0.001;
  /* abertura do V entre indicador e médio */
  var spread = clamp01((dist(lm[8],lm[12])/palm - 0.18) / 0.55);
  var scores = {
    pedra:   ((1-idx) + (1-mid) + (1-ring) + (1-pinky)) / 4,
    papel:   (idx + mid + ring + pinky) / 4,
    tesoura: 0.85 * ((idx + mid + (1-ring) + (1-pinky)) / 4) + 0.15 * spread
  };
  return scores;
}

function pickGesture(scores){
  var sorted = MOVE_KEYS.map(function(k){ return {move:k, score:scores[k]}; })
    .sort(function(a,b){ return b.score - a.score; });
  var top = sorted[0], second = sorted[1];
  var conf = clamp01(top.score*0.72 + (top.score - second.score)*0.95);
  var recognized = top.score >= 0.64 && conf >= 0.45;
  return { move: recognized ? top.move : null, leader: top.move, confidence: conf, topScore: top.score };
}

/* ================= Som (sintetizado, sem arquivo) ================= */
var audioCtx = null;
function beep(freq, dur, delay, type, gain){
  if(!state.sound) return;
  try{
    if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if(audioCtx.state === "suspended") audioCtx.resume();
    var t = audioCtx.currentTime + (delay || 0);
    var osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type || "sine"; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }catch(e){ /* sem som, o jogo continua */ }
}
function soundChant(i){ beep([392,440,494][i] || 440, 0.16, 0, "triangle", 0.18); }
function soundJa(){ beep(784, 0.28, 0, "triangle", 0.22); }
function soundWin(){ [523,659,784,1047].forEach(function(f,i){ beep(f,0.22,i*0.11,"triangle",0.2); }); }
function soundLose(){ beep(330,0.25,0,"sawtooth",0.07); beep(233,0.4,0.16,"sawtooth",0.07); }
function soundTie(){ beep(440,0.18,0,"sine",0.15); beep(440,0.18,0.2,"sine",0.15); }

/* ================= Interface ================= */
function setStatus(msg, isErr){
  var el = $("status");
  el.textContent = msg;
  el.className = "status" + (isErr ? " err" : "");
}
function setResult(html, cls){
  var el = $("result");
  el.innerHTML = html;
  el.className = "result" + (cls ? " " + cls : "");
}
function renderScore(){
  $("scoreYou").textContent = state.you;
  $("scoreCpu").textContent = state.cpu;
  $("scoreTies").textContent = state.ties;
  $("streak").textContent = state.streak;
  $("bestStreak").textContent = state.bestStreak;
  $("roundNum").textContent = state.round;
  var py = $("pipsYou").children, pc = $("pipsCpu").children, i;
  for(i=0;i<3;i++){
    py[i].className = i < state.matchYou ? "on" : "";
    pc[i].className = i < state.matchCpu ? "on" : "";
  }
}
function renderHistory(){
  var box = $("historyList");
  if(!state.history.length){
    box.innerHTML = '<p class="history-empty">Nenhuma rodada ainda. A primeira é sua!</p>';
    return;
  }
  box.innerHTML = state.history.slice(-10).map(function(h){
    var mark = h.result === "win" ? "✓ você" : (h.result === "lose" ? "✗ cpu" : "= empate");
    return '<span class="' + h.result[0] + '">' + MOVES[h.you].emoji + " × " + MOVES[h.cpu].emoji + " " + mark + "</span>";
  }).join("");
}
function renderMeters(){
  MOVE_KEYS.forEach(function(k){
    var meter = $("meter-" + k);
    var pct = Math.round(state.scores[k] * 100);
    meter.querySelector(".bar i").style.width = pct + "%";
    meter.querySelector(".pct").textContent = state.cameraOn ? pct + "%" : "—";
    meter.classList.toggle("leader", state.cameraOn && state.detected === k);
  });
  var badge = $("detected"), txt = $("detectedText");
  if(!state.cameraOn){ badge.hidden = true; return; }
  badge.hidden = false;
  if(state.detected){
    txt.textContent = MOVES[state.detected].emoji + " " + MOVES[state.detected].name +
      " • certeza " + Math.round(state.confidence*100) + "%";
  } else if(Date.now() - state.lastSeenAt < 900){
    txt.textContent = "ajuste a mão…";
  } else {
    txt.textContent = "procurando sua mão…";
  }
}
function setFighters(youMove, cpuMove, shaking){
  $("handYou").textContent = youMove ? MOVES[youMove].emoji : "✊";
  $("handCpu").textContent = cpuMove ? MOVES[cpuMove].emoji : "✊";
  $("nameYou").textContent = youMove ? MOVES[youMove].name : "…";
  $("nameCpu").textContent = cpuMove ? MOVES[cpuMove].name : "…";
  $("fighterYou").classList.toggle("shaking", !!shaking);
  $("fighterCpu").classList.toggle("shaking", !!shaking);
  $("fighterYou").classList.remove("winner","loser","reveal");
  $("fighterCpu").classList.remove("winner","loser","reveal");
}
function setPlayingUI(playing){
  state.playing = playing;
  $("btnMain").disabled = playing;
  document.querySelectorAll(".manual button").forEach(function(b){ b.disabled = playing; });
  $("modeFree").disabled = playing;
  $("modeBo5").disabled = playing;
}
function updateMainButton(){
  var btn = $("btnMain");
  if(state.matchOver){
    btn.textContent = "🏆 Nova partida";
  } else if(state.cameraOn){
    btn.textContent = state.round === 0 ? "✊ Jogar — pedra, papel, tesoura, JÁ!" : "✊ Jogar de novo";
  } else {
    btn.textContent = "📷 Ligar câmera";
  }
  $("manualLabel").textContent = state.cameraOn
    ? "Ou toque numa jogada, sem usar a mão:"
    : "Sem câmera? Toque na sua jogada:";
}
function confettiBurst(){
  if(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var box = $("confetti");
  var colors = ["#f2762e","#2aa7b5","#ffd23e","#1d9e6c","#ffffff"];
  for(var i=0;i<44;i++){
    var p = document.createElement("i");
    var size = 6 + Math.random()*7;
    p.style.width = size + "px";
    p.style.height = (size*0.55) + "px";
    p.style.left = (Math.random()*100) + "%";
    p.style.background = colors[i % colors.length];
    box.appendChild(p);
    var drift = (Math.random()-0.5) * 220;
    var fall = box.clientHeight + 60;
    var anim = p.animate([
      { transform:"translate(0,0) rotate(0deg)", opacity:1 },
      { transform:"translate(" + drift + "px," + fall + "px) rotate(" + (360 + Math.random()*540) + "deg)", opacity:0.9 }
    ], { duration: 1300 + Math.random()*900, easing:"cubic-bezier(.2,.7,.4,1)", delay: Math.random()*180 });
    anim.onfinish = (function(el){ return function(){ el.remove(); }; })(p);
  }
}

/* ================= Jogo ================= */
function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

function chantWord(word, isJa){
  var el = $("chantWord");
  el.textContent = word;
  el.className = isJa ? "ja" : "";
  void el.offsetWidth; /* reinicia a animação */
  el.classList.add("pop");
}

function judge(you, cpu){
  if(you === cpu) return "tie";
  return MOVES[you].beats === cpu ? "win" : "lose";
}

function finishRound(youMove){
  var cpuMove = MOVE_KEYS[Math.floor(Math.random()*3)];
  var result = judge(youMove, cpuMove);
  state.round++;
  setFighters(youMove, cpuMove, false);
  $("fighterYou").classList.add("reveal");
  $("fighterCpu").classList.add("reveal");
  chantWord("", false);

  var youM = MOVES[youMove], cpuM = MOVES[cpuMove];
  var detail = "Você: " + youM.emoji + " " + youM.name + " &nbsp;×&nbsp; Computador: " + cpuM.emoji + " " + cpuM.name;

  if(result === "win"){
    state.you++; state.streak++;
    if(state.streak > state.bestStreak) state.bestStreak = state.streak;
    if(state.mode === "bo5") state.matchYou++;
    $("fighterYou").classList.add("winner");
    $("fighterCpu").classList.add("loser");
    setResult("🎉 Você ganhou!<small>" + detail + " — " + youM.name.toLowerCase() + " " + youM.verb + " " + cpuM.name.toLowerCase() + ".</small>", "win");
    soundWin(); confettiBurst();
  } else if(result === "lose"){
    state.cpu++; state.streak = 0;
    if(state.mode === "bo5") state.matchCpu++;
    $("fighterCpu").classList.add("winner");
    $("fighterYou").classList.add("loser");
    setResult("🤖 Computador ganhou<small>" + detail + " — " + cpuM.name.toLowerCase() + " " + cpuM.verb + " " + youM.name.toLowerCase() + ". De novo!</small>", "lose");
    soundLose();
  } else {
    state.ties++;
    setResult("🤝 Empate!<small>" + detail + " — os dois jogaram " + youM.name.toLowerCase() + ".</small>", "tie");
    soundTie();
  }

  state.history.push({you:youMove, cpu:cpuMove, result:result});

  if(state.mode === "bo5" && (state.matchYou >= 3 || state.matchCpu >= 3)){
    state.matchOver = true;
    if(state.matchYou >= 3){
      setResult("🏆 Você venceu a melhor de 5!<small>Placar da partida: " + state.matchYou + " a " + state.matchCpu + ". Campeão! Toque em Nova partida para revanche.</small>", "champion");
      soundWin(); setTimeout(confettiBurst, 350);
    } else {
      setResult("🤖 O computador venceu a melhor de 5<small>Placar da partida: " + state.matchCpu + " a " + state.matchYou + ". Toque em Nova partida e busca a revanche!</small>", "champion");
      soundLose();
    }
  }

  renderScore(); renderHistory(); updateMainButton();
  setPlayingUI(false);
}

/* Captura o gesto logo depois do JÁ: dá um instante para a mão
   sair do punho da contagem e mostrar a jogada. O computador só
   escolhe depois da captura, então ninguém espia ninguém. */
function captureGesture(){
  return new Promise(function(resolve){
    var samples = {}, best = null, started = Date.now();
    var timer = setInterval(function(){
      if(state.detected){
        samples[state.detected] = (samples[state.detected] || 0) + 1 + state.confidence;
        best = state.detected;
      }
      var elapsed = Date.now() - started;
      if(elapsed >= 480 && best){
        clearInterval(timer);
        var winner = best, topScore = -1;
        Object.keys(samples).forEach(function(k){
          if(samples[k] > topScore){ topScore = samples[k]; winner = k; }
        });
        resolve(winner);
      } else if(elapsed >= 1600){
        clearInterval(timer);
        resolve(best); /* pode ser null: mão não vista */
      } else if(elapsed >= 700 && !best){
        chantWord("Mostre a mão! ✋", false);
      }
    }, 60);
  });
}

function playRound(manualMove){
  if(state.playing) return;
  if(state.matchOver){ resetMatch(); }
  setPlayingUI(true);
  document.querySelectorAll(".manual button").forEach(function(b){
    b.classList.toggle("picked", b.dataset.move === manualMove);
  });
  setFighters(null, null, true);
  $("nameYou").textContent = "balança o punho…";
  $("nameCpu").textContent = "balança o punho…";
  setResult("Prepare a mão…<small>" + (manualMove
    ? "Você já escolheu. O computador escolhe no JÁ!"
    : "Balance o punho na contagem e mostre a jogada no JÁ!") + "</small>");

  var words = ["Pedra…", "Papel…", "Tesoura…"];
  var chain = Promise.resolve();
  words.forEach(function(w, i){
    chain = chain.then(function(){
      chantWord(w, false); soundChant(i);
      return wait(680);
    });
  });
  chain.then(function(){
    chantWord("JÁ!", true); soundJa();
    if(manualMove){
      return wait(320).then(function(){ finishRound(manualMove); });
    }
    return captureGesture().then(function(move){
      if(!move){
        chantWord("", false);
        setFighters(null, null, false);
        $("nameYou").textContent = "não vi a mão";
        $("nameCpu").textContent = "esperando…";
        setResult("👀 Não vi sua mão!<small>Rodada cancelada, ninguém pontuou. Mostre a mão inteira para a câmera, com boa luz, e jogue de novo.</small>", "tie");
        setPlayingUI(false); updateMainButton();
        return;
      }
      finishRound(move);
    });
  });
}

function resetMatch(){
  state.matchYou = 0; state.matchCpu = 0; state.matchOver = false;
  renderScore(); updateMainButton();
}
function resetAll(){
  state.you = 0; state.cpu = 0; state.ties = 0;
  state.streak = 0; state.bestStreak = 0; state.round = 0;
  state.history = [];
  resetMatch(); renderHistory();
  setFighters(null, null, false);
  $("nameYou").textContent = "pronto?";
  $("nameCpu").textContent = "pronto?";
  chantWord("", false);
  setResult("Placar zerado!<small>Ligue a câmera ou toque em pedra, papel ou tesoura para começar.</small>");
  updateMainButton();
}

function setMode(mode){
  state.mode = mode;
  document.body.classList.toggle("bo5", mode === "bo5");
  $("modeFree").setAttribute("aria-pressed", mode === "livre" ? "true" : "false");
  $("modeBo5").setAttribute("aria-pressed", mode === "bo5" ? "true" : "false");
  resetMatch();
  setStatus(mode === "bo5"
    ? "Melhor de 5: quem ganhar 3 rodadas primeiro leva a partida. Empate não conta."
    : "Modo livre: jogue quantas rodadas quiser.");
}

/* ================= Câmera + MediaPipe Hands ================= */
var video = $("video"), overlay = $("overlay"), octx = overlay.getContext("2d");
var stream = null, hands = null, rafId = null, sending = false, ema = null;

function loadScript(src){
  return new Promise(function(resolve, reject){
    var s = document.createElement("script");
    s.src = src; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}
function resizeOverlay(){
  var stage = $("stage");
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  overlay.width = Math.round(stage.clientWidth * dpr);
  overlay.height = Math.round(stage.clientHeight * dpr);
}
window.addEventListener("resize", resizeOverlay);

function drawLandmarks(lm){
  var w = overlay.width, h = overlay.height;
  octx.clearRect(0,0,w,h);
  if(!lm || !video.videoWidth) return;
  /* o vídeo usa object-fit:cover — reproduz o mesmo corte nos pontos */
  var scale = Math.max(w / video.videoWidth, h / video.videoHeight);
  var dw = video.videoWidth * scale, dh = video.videoHeight * scale;
  var ox = (w - dw) / 2, oy = (h - dh) / 2;
  function px(p){ return [w - (ox + p.x * dw), oy + p.y * dh]; } /* espelhado igual ao vídeo */
  var conn = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
              [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  octx.strokeStyle = "rgba(42,167,181,.95)";
  octx.lineWidth = Math.max(2, w/240);
  octx.lineCap = "round";
  octx.beginPath();
  conn.forEach(function(c){
    var a = px(lm[c[0]]), b = px(lm[c[1]]);
    octx.moveTo(a[0], a[1]); octx.lineTo(b[0], b[1]);
  });
  octx.stroke();
  lm.forEach(function(p, i){
    var a = px(p);
    octx.beginPath();
    octx.arc(a[0], a[1], i % 4 === 0 ? Math.max(4, w/130) : Math.max(3, w/180), 0, Math.PI*2);
    octx.fillStyle = i % 4 === 0 ? "#f2762e" : "#ffffff";
    octx.fill();
  });
}

function onResults(results){
  var lm = results.multiHandLandmarks && results.multiHandLandmarks[0];
  drawLandmarks(lm || null);
  if(!lm){
    if(Date.now() - state.lastSeenAt > 500){
      state.detected = null; state.confidence = 0;
      state.scores = {pedra:0, papel:0, tesoura:0};
      ema = null;
    }
    renderMeters();
    return;
  }
  state.lastSeenAt = Date.now();
  var raw = classifyGesture(lm);
  if(!ema) ema = raw;
  MOVE_KEYS.forEach(function(k){ ema[k] = ema[k]*0.5 + raw[k]*0.5; });
  state.scores = {pedra:ema.pedra, papel:ema.papel, tesoura:ema.tesoura};
  var pick = pickGesture(state.scores);
  state.detected = pick.move;
  state.confidence = pick.confidence;
  renderMeters();
}

function frameLoop(){
  if(!state.cameraOn) return;
  if(hands && video.readyState >= 2 && !sending){
    sending = true;
    hands.send({image:video}).then(
      function(){ sending = false; },
      function(){ sending = false; }
    );
  }
  rafId = requestAnimationFrame(frameLoop);
}

function stopStream(){
  if(stream){ stream.getTracks().forEach(function(t){ t.stop(); }); stream = null; }
}
function cameraFailed(msg){
  state.cameraOn = false;
  stopStream();
  video.hidden = true; video.srcObject = null;
  $("stageEmpty").hidden = false;
  $("btnStop").hidden = true;
  $("btnMain").disabled = false;
  drawLandmarks(null);
  state.detected = null;
  renderMeters(); updateMainButton();
  setStatus(msg, true);
}

function startCamera(){
  var btn = $("btnMain");
  btn.disabled = true;
  btn.textContent = "Ligando a câmera…";
  setStatus("Pedindo permissão da câmera e carregando o reconhecimento da mão…");

  var mediaReady = (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    ? navigator.mediaDevices.getUserMedia({video:{facingMode:"user", width:{ideal:960}, height:{ideal:720}}, audio:false})
    : Promise.reject({name:"NotFoundError"});
  var libReady = window.Hands ? Promise.resolve()
    : loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/hands.js");

  mediaReady.then(function(s){ stream = s; }).catch(function(){ /* tratado abaixo */ });

  Promise.all([mediaReady, libReady]).then(function(res){
    stream = res[0];
    if(!window.Hands) throw new Error("hands-lib");
    video.srcObject = stream;
    return video.play();
  }).then(function(){
    hands = new window.Hands({ locateFile:function(file){
      return "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/" + file;
    }});
    hands.setOptions({maxNumHands:1, modelComplexity:1, minDetectionConfidence:0.6, minTrackingConfidence:0.5});
    hands.onResults(onResults);
    state.cameraOn = true; ema = null;
    video.hidden = false;
    $("stageEmpty").hidden = true;
    $("btnStop").hidden = false;
    btn.disabled = false;
    resizeOverlay();
    renderMeters(); updateMainButton();
    setStatus("Câmera ligada! Faça pedra, papel ou tesoura e confira a leitura aqui embaixo. Depois toque em Jogar.");
    $("readingHint").textContent = "Faça um gesto e confira: a barra maior é o que o programa entendeu. Se trocar, abra mais os dedos (papel), feche bem o punho (pedra) ou separe o V (tesoura).";
    frameLoop();
  }).catch(function(err){
    if(err && err.message === "hands-lib"){
      cameraFailed("O reconhecimento da mão não carregou — ele precisa de internet na primeira vez. Confira a conexão e toque em Ligar câmera de novo, ou jogue tocando nos botões.");
    } else if(err && (err.name === "NotAllowedError" || err.name === "SecurityError")){
      cameraFailed("A câmera não foi autorizada. Toque em Ligar câmera e permita o uso — ou jogue sem câmera, tocando em pedra, papel ou tesoura.");
    } else if(err && (err.name === "NotFoundError" || err.name === "OverconstrainedError")){
      cameraFailed("Não encontrei uma câmera neste aparelho. Sem problema: jogue tocando em pedra, papel ou tesoura aqui embaixo.");
    } else if(err && err.name === "NotReadableError"){
      cameraFailed("A câmera está ocupada por outro aplicativo. Feche o outro app e tente de novo — ou jogue pelos botões.");
    } else {
      /* pode ser a biblioteca que falhou ao baixar */
      if(!window.Hands){
        cameraFailed("O reconhecimento da mão não carregou — ele precisa de internet na primeira vez. Confira a conexão e tente de novo, ou jogue tocando nos botões.");
      } else {
        cameraFailed("Não consegui ligar a câmera agora. Tente de novo, ou jogue tocando em pedra, papel ou tesoura.");
      }
    }
  });
}

function stopCamera(){
  state.cameraOn = false;
  if(rafId) cancelAnimationFrame(rafId);
  stopStream();
  video.srcObject = null; video.hidden = true;
  $("stageEmpty").hidden = false;
  $("btnStop").hidden = true;
  drawLandmarks(null);
  state.detected = null; state.confidence = 0;
  state.scores = {pedra:0, papel:0, tesoura:0};
  renderMeters(); updateMainButton();
  setStatus("Câmera desligada. Sua imagem nunca saiu do aparelho. Dá para continuar jogando pelos botões.");
}

/* ================= Botões ================= */
$("btnMain").addEventListener("click", function(){
  beep(660, 0.08, 0, "triangle", 0.1); /* destrava o som no toque */
  if(state.matchOver){
    resetMatch();
    setResult("Nova partida!<small>" + (state.cameraOn
      ? "Toque em Jogar e mostre a mão no JÁ!"
      : "Ligue a câmera ou toque numa jogada.") + "</small>");
    updateMainButton();
    return;
  }
  if(state.cameraOn) playRound(null);
  else startCamera();
});
$("btnStop").addEventListener("click", stopCamera);
document.querySelectorAll(".manual button").forEach(function(b){
  b.addEventListener("click", function(){
    beep(660, 0.08, 0, "triangle", 0.1);
    playRound(b.dataset.move);
  });
});
$("modeFree").addEventListener("click", function(){ setMode("livre"); });
$("modeBo5").addEventListener("click", function(){ setMode("bo5"); });
$("btnReset").addEventListener("click", resetAll);
$("btnSound").addEventListener("click", function(){
  state.sound = !state.sound;
  this.textContent = state.sound ? "🔊 Som ligado" : "🔇 Som desligado";
  this.setAttribute("aria-pressed", state.sound ? "true" : "false");
  if(state.sound) beep(784, 0.12, 0, "triangle", 0.15);
});
document.addEventListener("keydown", function(e){
  if(state.playing) return;
  var k = e.key.toLowerCase();
  if(k === "1") playRound("pedra");
  else if(k === "2") playRound("papel");
  else if(k === "3") playRound("tesoura");
  else if(k === " " && state.cameraOn){ e.preventDefault(); playRound(null); }
});

renderScore(); renderHistory(); renderMeters(); updateMainButton(); resizeOverlay();
