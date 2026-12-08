
/* =========================================================================
   FÍSICA PARA CONCURSOS — motor do curso
   ========================================================================= */
(function(){
"use strict";

const G = 10; // aceleração da gravidade simplificada p/ cálculos de sala de aula

/* ---------- utilidades ---------- */
function fmt(n, dec){ if(!isFinite(n)) return '—'; return n.toLocaleString('pt-BR',{minimumFractionDigits:dec||0, maximumFractionDigits:dec||2}); }
function el(tag, cls, html){ const e=document.createElement(tag); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; }
function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
function lerp(a,b,t){ return a+(b-a)*t; }
/* registro de limpeza: cada simulação com animação (requestAnimationFrame/setInterval)
   registra aqui sua função de parada, para não deixar loops rodando ao trocar de módulo */
let _simCleanup = null;
function onSimCleanup(fn){ _simCleanup = fn; }
function runSimCleanup(){ if(_simCleanup){ try{ _simCleanup(); }catch(e){} _simCleanup=null; } }

/* ---------- geração do prompt de IA ---------- */
const HELP_TYPES = [
  {id:'zero',   label:'Explique do zero'},
  {id:'desenhe',label:'Desenhe para mim'},
  {id:'porque',  label:'Por que isso acontece?'},
  {id:'teste',  label:'Me teste'}
];

function introForHelpType(id){
  switch(id){
    case 'zero': return 'Explique o conceito abaixo começando do absoluto zero, como se eu nunca tivesse estudado Física antes. Evite jargões sem explicar.';
    case 'desenhe': return 'Antes de explicar, desenhe um diagrama simples do fenômeno (pode ser em ASCII art, ou um diagrama no formato Mermaid começando com "graph TD" ou "flowchart TD"). Depois, explique o diagrama em palavras.';
    case 'porque': return 'Foque em explicar POR QUE esse fenômeno físico acontece — a causa física, não apenas a fórmula pronta — antes de qualquer outra coisa.';
    case 'teste': return 'Não explique o conteúdo ainda. Em vez disso, me faça 3 perguntas de múltipla escolha, no estilo de banca de concurso (CESPE/Cebraspe ou FGV), uma de cada vez, esperando minha resposta antes de passar para a próxima. No final, me dê o gabarito comentado, explicando cada alternativa.';
  }
  return '';
}

function buildPrompt(module, helpTypeId, doubt){
  const lines = [];
  lines.push('Você é um professor de Física especializado em preparar candidatos para concursos de Corpo de Bombeiros Militar no Brasil (soldado/oficial).');
  lines.push('');
  lines.push('Tema da aula: ' + module.topicForAI);
  lines.push('Fórmula principal envolvida: ' + module.formula);
  lines.push('');
  lines.push(introForHelpType(helpTypeId));
  lines.push('');
  if(helpTypeId !== 'teste'){
    lines.push('Responda nesta ordem, com linguagem simples e direta, no máximo um parágrafo curto por item:');
    lines.push('1. O que é (definição simples do conceito).');
    lines.push('2. Por que isso cai na prova de concurso de bombeiro (contexto/relevância prática).');
    lines.push('3. A fórmula, o que cada letra significa e em que unidade (SI) ela é medida.');
    lines.push('4. Um exemplo resolvido passo a passo, usando uma situação real de bombeiro (mangueira, resgate, incêndio, mergulho, escada etc.).');
    lines.push('5. Termine com UMA pergunta curta para testar se eu entendi.');
  }
  if(doubt && doubt.trim()){
    lines.push('');
    lines.push('Minha dúvida específica é: "' + doubt.trim() + '"');
  }
  return lines.join('\n');
}

/* ---------- painel de FAQ (teoria) ---------- */
function renderTheory(container, module){
  const t = module.theory;
  container.innerHTML = '';
  const p = el('div','panel');
  p.appendChild(el('div','eyebrow', 'Módulo ' + module.num + ' · Teoria'));
  p.appendChild(el('h2', null, module.title));
  p.appendChild(el('p', null, t.intro));
  const analogy = el('div','analogy-box');
  analogy.innerHTML = '<b>Analogia do bombeiro:</b> ' + t.analogy;
  p.appendChild(analogy);

  const formulas = t.formulas || (module.formula ? [{title:'Fórmula principal', formula:module.formula, vars:t.vars, description:'', example:t.example}] : []);
  formulas.forEach((f, idx)=>{
    const fb = el('div','formula-box');
    let html = '<div class="fb-title">📐 '+(f.title || ('Fórmula '+(idx+1)))+'</div><code>'+f.formula+'</code>';
    if(f.description){ html += '<p class="fb-desc">'+f.description+'</p>'; }
    if(f.vars && f.vars.length){
      html += '<ul>' + f.vars.map(v=>'<li><b>'+v[0]+'</b> — '+v[1]+'</li>').join('') + '</ul>';
    }
    fb.innerHTML = html;
    p.appendChild(fb);
    if(f.example){
      const ex = el('div','example-box');
      let exHtml = '<div class="fb-title">✅ Exemplo resolvido</div><p style="margin:0;">'+f.example.statement+'</p>';
      exHtml += '<ol>' + f.example.steps.map(s=>'<li>'+s+'</li>').join('') + '</ol>';
      exHtml += '<div class="ex-result">'+f.example.result+'</div>';
      ex.innerHTML = exHtml;
      p.appendChild(ex);
    }
  });

  t.faqs.forEach(f=>{
    const d = document.createElement('details');
    d.className='faq';
    const s = document.createElement('summary'); s.textContent = f.q;
    const pp = document.createElement('p'); pp.textContent = f.a;
    d.appendChild(s); d.appendChild(pp);
    p.appendChild(d);
  });

  if(t.references && t.references.length){
    const rb = el('div','ref-box');
    rb.innerHTML = '<div class="fb-title">📚 Referências bibliográficas</div><ul class="ref-list">' +
      t.references.map(r=>'<li>'+r+'</li>').join('') + '</ul>';
    p.appendChild(rb);
  }
  container.appendChild(p);
}

/* ---------- simulado (quiz) ---------- */
function renderQuiz(container, module){
  container.innerHTML = '';
  if(!module.quiz || !module.quiz.length){ container.style.display='none'; return; }
  container.style.display='block';
  const wrap = el('div');
  wrap.innerHTML = '<div class="eyebrow">Simulado</div><h3>📝 Teste seus conhecimentos (5 questões)</h3>'+
    '<div class="quiz-score" id="quizScore"></div>'+
    '<div id="quizQuestions"></div>'+
    '<div class="quiz-actions"><button class="btn btn-primary" id="quizSubmit">Corrigir simulado</button>'+
    '<button class="btn" id="quizRedo" style="display:none;">🔄 Refazer simulado</button></div>';
  container.appendChild(wrap);
  const qWrap = wrap.querySelector('#quizQuestions');
  module.quiz.forEach((item, qi)=>{
    const fs = document.createElement('fieldset');
    fs.className = 'quiz-q';
    fs.dataset.qi = qi;
    const legend = el('legend', null, (qi+1)+'. '+item.q);
    fs.appendChild(legend);
    item.options.forEach((opt, oi)=>{
      const label = el('label','quiz-opt');
      label.innerHTML = '<input type="radio" name="quiz-'+module.id+'-'+qi+'" value="'+oi+'"> <span>'+String.fromCharCode(65+oi)+') '+opt+'</span>';
      fs.appendChild(label);
    });
    fs.appendChild(el('div','quiz-feedback'));
    qWrap.appendChild(fs);
  });
  const submitBtn = wrap.querySelector('#quizSubmit');
  const redoBtn = wrap.querySelector('#quizRedo');
  const scoreBox = wrap.querySelector('#quizScore');
  submitBtn.addEventListener('click', ()=>{
    let allAnswered = true;
    module.quiz.forEach((item, qi)=>{
      const fs = qWrap.querySelector('fieldset[data-qi="'+qi+'"]');
      if(!fs.querySelector('input[type=radio]:checked')) allAnswered = false;
    });
    if(!allAnswered){
      scoreBox.className = 'quiz-score show';
      scoreBox.style.color = 'var(--warn)';
      scoreBox.textContent = 'Responda todas as 5 questões antes de corrigir.';
      return;
    }
    let score = 0;
    module.quiz.forEach((item, qi)=>{
      const fs = qWrap.querySelector('fieldset[data-qi="'+qi+'"]');
      const checked = fs.querySelector('input[type=radio]:checked');
      const chosen = parseInt(checked.value,10);
      const correct = chosen === item.correct;
      if(correct) score++;
      fs.classList.add('graded');
      fs.classList.toggle('correct', correct);
      fs.classList.toggle('incorrect', !correct);
      fs.querySelectorAll('.quiz-opt').forEach((lab, oi)=>{
        lab.classList.toggle('correct-answer', oi===item.correct);
        lab.querySelector('input').disabled = true;
      });
      const fb = fs.querySelector('.quiz-feedback');
      fb.className = 'quiz-feedback ' + (correct?'ok':'bad');
      fb.textContent = (correct ? '✓ Certo! ' : '✗ Errado. A alternativa correta é '+String.fromCharCode(65+item.correct)+'. ') + item.explain;
    });
    scoreBox.className = 'quiz-score show';
    scoreBox.style.color = '';
    scoreBox.textContent = 'Você acertou ' + score + ' de 5 questões.';
    submitBtn.style.display = 'none';
    redoBtn.style.display = 'inline-block';
  });
  redoBtn.addEventListener('click', ()=>{ renderQuiz(container, module); });
}

/* ---------- painel "em breve" ---------- */
function renderSoon(container, module){
  container.innerHTML = '';
  const p = el('div','panel');
  p.style.gridColumn = '1 / -1';
  p.innerHTML = '<div class="soon-box"><div class="big">🚧</div><h3>'+module.title+'</h3>'+
    '<p>Este módulo está em construção e chega em breve. Continue avançando ou volte depois!</p></div>';
  container.appendChild(p);
}

/* =========================================================================
   MÓDULOS IMPLEMENTADOS
   ========================================================================= */

const MODULES = [];

/* ---- 1. MECÂNICA — CINEMÁTICA ---- */
MODULES.push({
  id:'cinematica', num:1, implemented:true,
  title:'Cinemática: Movimento e Resgate',
  topicForAI:'Cinemática (MU, MUV e queda livre) — equações de Torricelli, posição e velocidade',
  formula:'s = s0 + v0·t + ½·a·t²  |  v = v0 + a·t  |  v² = v0² + 2·a·Δs',
  theory:{
    intro:'Cinemática estuda o movimento sem se preocupar com suas causas: posição, velocidade e aceleração ao longo do tempo. É a base de quase toda questão de Física em concurso.',
    analogy:'Pense numa viatura saindo do quartel: a velocidade com que ela acelera e o tempo que leva para chegar à ocorrência são exatamente o que a cinemática calcula.',
    formulas:[
      {
        title:'Função horária da velocidade (MUV)',
        formula:'v = v0 + a·t',
        description:'Dá a velocidade em qualquer instante t, a partir da velocidade inicial e de uma aceleração constante. Se a=0, o movimento é uniforme (MU) e v permanece igual a v0.',
        vars:[['v','velocidade no instante t (m/s)'],['v0','velocidade inicial, em t=0 (m/s)'],['a','aceleração, constante (m/s²)'],['t','tempo decorrido (s)']],
        example:{
          statement:'Uma viatura parte a 5 m/s e acelera a 3 m/s² durante 4 s. Qual a velocidade final?',
          steps:['v = v0 + a·t','v = 5 + 3×4 = 17 m/s'],
          result:'Velocidade final: 17 m/s.'
        }
      },
      {
        title:'Função horária da posição (MUV)',
        formula:'s = s0 + v0·t + ½·a·t²',
        description:'Dá a posição (ou o deslocamento, se s0=0) em qualquer instante t. É a área sob a curva v×t.',
        vars:[['s','posição no instante t (m)'],['s0','posição inicial (m)'],['v0','velocidade inicial (m/s)'],['a','aceleração (m/s²)'],['t','tempo (s)']],
        example:{
          statement:'Mantendo a viatura do exemplo anterior (v0=5 m/s, a=3 m/s²), qual a distância percorrida em 4 s?',
          steps:['s = v0·t + ½·a·t² (tomando s0=0)','s = (5×4) + (0,5×3×4²) = 20 + 24 = 44 m'],
          result:'Distância percorrida: 44 m.'
        }
      },
      {
        title:'Equação de Torricelli',
        formula:'v² = v0² + 2·a·Δs',
        description:'Relaciona velocidade e deslocamento sem usar o tempo — muito útil quando o tempo não é dado no enunciado, como em frenagens e quedas.',
        vars:[['v','velocidade final (m/s)'],['v0','velocidade inicial (m/s)'],['a','aceleração (m/s²)'],['Δs','deslocamento (m)']],
        example:{
          statement:'Um objeto é abandonado (v0=0) de 20 m de altura, em queda livre (g≈10 m/s²). Com que velocidade atinge o solo?',
          steps:['v² = v0² + 2·g·Δs','v² = 0 + 2×10×20 = 400','v = √400'],
          result:'v = 20 m/s.'
        }
      }
    ],
    faqs:[
      {q:'Qual a diferença entre MU e MUV?', a:'No Movimento Uniforme (MU) a velocidade não muda. No Movimento Uniformemente Variado (MUV) existe aceleração constante, ou seja, a velocidade cresce ou diminui de forma regular.'},
      {q:'Queda livre é um caso especial de quê?', a:'É um MUV em que a aceleração é a da gravidade (g ≈ 10 m/s²) e o objeto parte, em geral, do repouso em queda vertical.'},
      {q:'Isso cai na prova?', a:'Sim — é um dos temas mais recorrentes, geralmente cobrado com um pequeno problema numérico envolvendo tempo de reação, frenagem de viatura ou queda de um objeto.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 1 — Mecânica. 10ª ed. Rio de Janeiro: LTC. Cap. 2 (Movimento Retilíneo) e Cap. 4 (Movimento em Duas e Três Dimensões).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 1 — Mecânica. 5ª ed. São Paulo: Blucher. Cap. 2 (Cinemática).',
      'YOUNG, H. D.; FREEDMAN, R. A. <i>Física I — Mecânica</i>. 14ª ed. São Paulo: Pearson. Cap. 2 (Movimento Retilíneo).'
    ]
  },
  quiz:[
    {q:'Um veículo parte do repouso com aceleração constante de 2 m/s². Qual sua velocidade após 5 s?', options:['5 m/s','10 m/s','2 m/s','25 m/s'], correct:1, explain:'v = v0 + a·t = 0 + 2×5 = 10 m/s.'},
    {q:'Em um Movimento Uniforme (MU), o que permanece constante?', options:['A posição','A velocidade','A aceleração, diferente de zero','O deslocamento'], correct:1, explain:'No MU a velocidade é constante; a aceleração é nula.'},
    {q:'Um objeto é abandonado (v0=0) de 20 m de altura. Use g=10 m/s². Quanto tempo leva para atingir o solo?', options:['1 s','2 s','4 s','10 s'], correct:1, explain:'t = √(2h/g) = √(40/10) = 2 s.'},
    {q:'Uma viatura reduz a velocidade de 20 m/s para 0 em 4 s, com desaceleração constante. Qual o valor da aceleração?', options:['-5 m/s²','5 m/s²','-20 m/s²','-0,2 m/s²'], correct:0, explain:'a = (v−v0)/t = (0−20)/4 = −5 m/s².'},
    {q:'Em questões de concurso, o tempo de reação do motorista antes de começar a frear é geralmente tratado como:', options:['Movimento acelerado','Movimento uniforme (velocidade constante)','Repouso','Queda livre'], correct:1, explain:'Durante o tempo de reação o veículo mantém a mesma velocidade, caracterizando um MU, até o início da frenagem.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Viatura na pista</h3>
      <canvas id="cinCanvas" width="480" height="180" aria-label="Pista com a viatura se movendo"></canvas>
      <div class="sim-controls">
        <div class="control-row">
          <label>Tipo de movimento</label>
          <div class="seg" id="cinMode">
            <button data-mode="mu">MU</button>
            <button data-mode="muv">MUV</button>
            <button data-mode="queda">Queda livre</button>
          </div>
        </div>
        <div class="control-row" id="row-v0"><label>Velocidade inicial (v0): <span class="val" id="v-v0">10</span> m/s</label>
          <input type="range" id="s-v0" min="0" max="40" step="1" value="10"></div>
        <div class="control-row" id="row-a"><label>Aceleração (a): <span class="val" id="v-a">2</span> m/s²</label>
          <input type="range" id="s-a" min="-10" max="10" step="0.5" value="2"></div>
        <div class="control-row" id="row-h"><label>Altura de queda (h): <span class="val" id="v-h">20</span> m</label>
          <input type="range" id="s-h" min="1" max="80" step="1" value="20"></div>
        <div class="control-row"><label>Tempo (t): <span class="val" id="v-t">3</span> s</label>
          <input type="range" id="s-t" min="0" max="12" step="0.1" value="3"></div>
        <button class="btn btn-primary" id="cinPlay" style="align-self:flex-start;">▶ Simular movimento</button>
      </div>
      <div class="readout-grid" id="cinReadout"></div>
      <div class="status-box" id="cinStatus">Ajuste os controles ou clique em Simular para ver o movimento em ação.</div>
    `;
    const cv = root.querySelector('#cinCanvas'), ctx = cv.getContext('2d');
    let mode='mu';
    let animT = null; // tempo "ao vivo" durante a animação; null = usa o slider
    let rafId = null;
    const rowV0=root.querySelector('#row-v0'), rowA=root.querySelector('#row-a'), rowH=root.querySelector('#row-h');
    const sV0=root.querySelector('#s-v0'), sA=root.querySelector('#s-a'), sH=root.querySelector('#s-h'), sT=root.querySelector('#s-t');
    const playBtn = root.querySelector('#cinPlay');
    root.querySelector('#cinMode').addEventListener('click', e=>{
      const b = e.target.closest('button'); if(!b) return;
      mode = b.dataset.mode;
      root.querySelectorAll('#cinMode button').forEach(x=>x.classList.toggle('active', x===b));
      rowV0.style.display = mode==='queda' ? 'none':'block';
      rowA.style.display = mode==='muv' ? 'block':'none';
      rowH.style.display = mode==='queda' ? 'block':'none';
      stopAnim(); draw();
    });
    root.querySelector('#cinMode button[data-mode="mu"]').classList.add('active');
    rowA.style.display='none'; rowH.style.display='none';
    [sV0,sA,sH,sT].forEach(s=>s.addEventListener('input', ()=>{ stopAnim(); draw(); }));

    function stopAnim(){ if(rafId){ cancelAnimationFrame(rafId); rafId=null; } animT=null; playBtn.textContent='▶ Simular movimento'; }
    onSimCleanup(stopAnim);

    playBtn.addEventListener('click', ()=>{
      if(rafId){ stopAnim(); draw(); return; }
      const tFinal = parseFloat(sT.value);
      const startTime = performance.now();
      playBtn.textContent='⏸ Reiniciar';
      function step(now){
        const elapsed = (now-startTime)/1000;
        animT = Math.min(elapsed, tFinal);
        draw();
        if(elapsed < tFinal){ rafId = requestAnimationFrame(step); }
        else { rafId=null; animT=null; playBtn.textContent='▶ Simular movimento'; draw(); }
      }
      rafId = requestAnimationFrame(step);
    });

    function draw(){
      const v0 = parseFloat(sV0.value), a = parseFloat(sA.value), h = parseFloat(sH.value);
      const t = animT!==null ? animT : parseFloat(sT.value);
      root.querySelector('#v-v0').textContent = v0;
      root.querySelector('#v-a').textContent = a;
      root.querySelector('#v-h').textContent = h;
      root.querySelector('#v-t').textContent = t.toFixed(1);

      let s, v, readouts=[], note='';
      if(mode==='mu'){
        s = v0 * t; v = v0;
        readouts = [['Deslocamento (s)', fmt(s,1)+' m'], ['Velocidade (v)', fmt(v,1)+' m/s']];
      } else if(mode==='muv'){
        s = v0*t + 0.5*a*t*t; v = v0 + a*t;
        readouts = [['Deslocamento (s)', fmt(s,1)+' m'], ['Velocidade (v)', fmt(v,1)+' m/s']];
        note = a<0 && v<=0 ? ' A viatura já parou antes desse instante.' : '';
      } else {
        const tQueda = Math.sqrt(2*h/G);
        const tc = Math.min(t, tQueda);
        s = 0.5*G*tc*tc; v = G*tc;
        readouts = [['Altura caída', fmt(s,1)+' m de '+fmt(h,0)+' m'], ['Velocidade (v)', fmt(v,1)+' m/s'], ['Tempo até o solo', fmt(tQueda,2)+' s']];
      }
      root.querySelector('#cinReadout').innerHTML = readouts.map(r=>'<div class="readout"><div class="k">'+r[0]+'</div><div class="v">'+r[1]+'</div></div>').join('');

      const statusBox = root.querySelector('#cinStatus');
      statusBox.className='status-box ok';
      statusBox.textContent = (animT!==null ? '▶ Simulando... ' : '') + (mode==='queda'
        ? 'Corpo em queda livre — velocidade cresce ' + G + ' m/s a cada segundo.' + note
        : 'Movimento calculado a partir dos controles.' + note);

      // desenho
      ctx.clearRect(0,0,cv.width,cv.height);
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border');
      ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(20,140); ctx.lineTo(460,140); ctx.stroke();
      let frac;
      if(mode==='queda'){
        frac = clamp(s/Math.max(h,1),0,1);
        const y = 20 + frac*110;
        ctx.font='28px sans-serif'; ctx.fillText('🧑‍🚒', 230, y);
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted');
        ctx.font='12px sans-serif'; ctx.fillText('chão', 6, 152);
      } else {
        const maxS = 200; // escala
        frac = clamp(Math.abs(s)/maxS,0,1);
        const x = 30 + frac*400*Math.sign(s||1);
        // rastro
        ctx.strokeStyle='rgba(79,140,255,.35)'; ctx.lineWidth=3;
        ctx.beginPath(); ctx.moveTo(30,132); ctx.lineTo(clamp(x,10,440),132); ctx.stroke();
        ctx.font='26px sans-serif'; ctx.fillText('🚒', clamp(x,10,440), 132);
      }
    }
    draw();
  }
});

/* ---- 3. HIDROSTÁTICA ---- */
MODULES.push({
  id:'hidrostatica', num:3, implemented:true,
  title:'Hidrostática: Pressão e Empuxo',
  topicForAI:'Hidrostática — Teorema de Stevin e Princípio de Arquimedes',
  formula:'P = P0 + ρ·g·h   |   E = ρfluido·g·Vsubmerso',
  theory:{
    intro:'A pressão dentro de um líquido em repouso aumenta com a profundidade. É por isso que um mergulhador sente mais pressão nos ouvidos quanto mais fundo desce, e é a base para entender bombas e mangueiras de incêndio.',
    analogy:'Em um mergulho de resgate, a pressão que o bombeiro sente aumenta quanto mais fundo ele desce — é o Teorema de Stevin agindo diretamente sobre o corpo dele.',
    formulas:[
      {
        title:'Teorema de Stevin (pressão hidrostática)',
        formula:'P = P0 + ρ·g·h',
        description:'A pressão em um ponto de um líquido em repouso cresce linearmente com a profundidade, somada à pressão atmosférica que empurra a superfície livre. Não depende do formato do recipiente — só da coluna de líquido acima do ponto.',
        vars:[['P','pressão total no ponto (Pa ou kPa)'],['P0','pressão atmosférica ≈ 101,3 kPa'],['ρ','densidade do fluido (kg/m³; água=1000)'],['g','gravidade ≈ 10 m/s²'],['h','profundidade (m)']],
        example:{
          statement:'Um mergulhador de resgate está a 8 m de profundidade na água doce (ρ=1000 kg/m³). Qual a pressão total que ele sofre?',
          steps:['Pressão da coluna de água = ρ·g·h = 1000×10×8 = 80.000 Pa = 80 kPa','P = P0 + ρ·g·h = 101,3 + 80 = 181,3 kPa'],
          result:'Pressão total ≈ 181,3 kPa.'
        }
      },
      {
        title:'Princípio de Arquimedes (empuxo)',
        formula:'E = ρfluido·g·Vsubmerso',
        description:'Todo corpo submerso (total ou parcialmente) recebe do fluido uma força vertical para cima, igual ao peso do volume de fluido que ele desloca. É o que decide se um corpo afunda, flutua ou fica em equilíbrio entre duas águas.',
        vars:[['E','empuxo (N)'],['ρfluido','densidade do fluido deslocado (kg/m³)'],['g','gravidade ≈ 10 m/s²'],['Vsubmerso','volume da parte submersa do corpo (m³)']],
        example:{
          statement:'Uma boia de resgate desloca 0,02 m³ de água do mar (ρ≈1025 kg/m³) quando totalmente submersa. Qual o empuxo máximo que ela recebe?',
          steps:['E = ρfluido·g·V','E = 1025×10×0,02 = 205 N'],
          result:'Empuxo ≈ 205 N.'
        }
      }
    ],
    faqs:[
      {q:'O que é pressão hidrostática?', a:'É a pressão exercida por um fluido em repouso devido ao seu próprio peso. Ela depende apenas da profundidade, da densidade do fluido e da gravidade — não do formato do recipiente.'},
      {q:'Por que a pressão não depende da forma do recipiente?', a:'Porque o que importa é a coluna de líquido acima do ponto, ou seja, só a altura (profundidade) conta, não a largura ou o volume total.'},
      {q:'O que é o empuxo (Arquimedes)?', a:'É a força que o fluido faz para cima sobre um corpo submerso, igual ao peso do volume de fluido deslocado. Decide se um objeto flutua, afunda ou fica em equilíbrio.'},
      {q:'Isso cai na prova?', a:'Muito. É um dos temas mais cobrados em provas de bombeiro, ligado a mergulho, salvatagem e operação de bombas.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 14 (Fluidos).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2 — Fluidos, Oscilações e Ondas, Calor. 5ª ed. São Paulo: Blucher. Cap. 1 (Estática dos Fluidos).',
      'BRASIL. Corpo de Bombeiros Militar. Manuais de mergulho autônomo e operações aquáticas — noções de pressão hidrostática aplicadas ao mergulho de resgate.'
    ]
  },
  quiz:[
    {q:'A pressão hidrostática em um ponto de um líquido depende de:', options:['Do formato do recipiente','Da profundidade, densidade do fluido e gravidade','Apenas da área da superfície','Da cor do líquido'], correct:1, explain:'Pelo Teorema de Stevin, P = P0 + ρ·g·h — só a profundidade, a densidade e g importam.'},
    {q:'Um mergulhador desce de 5 m para 15 m de profundidade na água (ρ=1000 kg/m³, g=10 m/s²). Qual o aumento de pressão?', options:['10 kPa','100 kPa','1000 kPa','50 kPa'], correct:1, explain:'ΔP = ρ·g·Δh = 1000×10×10 = 100.000 Pa = 100 kPa.'},
    {q:'Um corpo flutua parcialmente submerso em água, em equilíbrio. Isso significa que:', options:['O empuxo é menor que o peso','O empuxo é igual ao peso','O corpo não sofre ação de nenhuma força','A densidade do corpo é maior que a da água'], correct:1, explain:'Em flutuação, o empuxo (peso do volume deslocado) equilibra exatamente o peso do corpo.'},
    {q:'Qual a unidade de empuxo no Sistema Internacional?', options:['Pascal (Pa)','Newton (N)','kg/m³','m³'], correct:1, explain:'Empuxo é uma força, logo é medido em Newtons (N).'},
    {q:'Por que um colete salva-vidas ajuda uma pessoa a flutuar?', options:['Ele aumenta o peso da pessoa','Ele aumenta o volume submerso, aumentando o empuxo','Ele diminui a densidade da água','Ele elimina a pressão hidrostática'], correct:1, explain:'Mais volume deslocado significa mais empuxo (E=ρ·g·V), suficiente para equilibrar o peso da pessoa.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Mergulho de resgate</h3>
      <canvas id="hsCanvas" width="480" height="220" aria-label="Reservatório com sensor de pressão"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Profundidade (h): <span class="val" id="hs-vh">0</span> m</label>
          <input type="range" id="hs-h" min="0" max="30" step="0.5" value="0"></div>
      </div>
      <div class="readout-grid" id="hsReadout"></div>
      <div class="status-box ok" id="hsStatus">Desça o sensor para medir a pressão na profundidade.</div>

      <h3 style="margin-top:22px;">Princípio de Arquimedes</h3>
      <div class="sim-controls">
        <div class="control-row"><label>Material do objeto</label>
          <select id="arqMaterial">
            <option value="700">Madeira (≈700 kg/m³)</option>
            <option value="25">Isopor (≈25 kg/m³)</option>
            <option value="2700">Alumínio (≈2700 kg/m³)</option>
            <option value="7800">Aço (≈7800 kg/m³)</option>
          </select>
        </div>
        <div class="control-row"><label>Volume submerso: <span class="val" id="arq-vv">2</span> L</label>
          <input type="range" id="arq-v" min="0.5" max="10" step="0.5" value="2"></div>
      </div>
      <div class="status-box" id="arqStatus"></div>
    `;
    const cv = root.querySelector('#hsCanvas'), ctx = cv.getContext('2d');
    const sh = root.querySelector('#hs-h');
    const rho = 1000; // água

    function drawTank(h){
      ctx.clearRect(0,0,cv.width,cv.height);
      const top=20, bottom=200, left=140, right=340;
      ctx.fillStyle = 'rgba(79,140,255,.25)';
      ctx.fillRect(left, top, right-left, bottom-top);
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border');
      ctx.lineWidth=2; ctx.strokeRect(left, top, right-left, bottom-top);
      const frac = h/30;
      const sensorY = top + frac*(bottom-top-10) + 5;
      ctx.beginPath(); ctx.moveTo(left-20, sensorY); ctx.lineTo(right+20, sensorY);
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--warn');
      ctx.setLineDash([5,4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.font='22px sans-serif'; ctx.fillStyle='#000';
      ctx.fillText('🧑‍🚒', left+70, sensorY+8);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.font='12px sans-serif';
      ctx.fillText('superfície', left-5, top-6);
      ctx.fillText('fundo (30 m)', left-5, bottom+16);
    }
    function updateHS(){
      const h = parseFloat(sh.value);
      root.querySelector('#hs-vh').textContent = h;
      const P0 = 101.3; // kPa (atmosférica)
      const P = P0 + (rho*G*h)/1000; // kPa
      root.querySelector('#hsReadout').innerHTML =
        '<div class="readout"><div class="k">Pressão atmosférica</div><div class="v">'+fmt(P0,1)+' kPa</div></div>'+
        '<div class="readout"><div class="k">Pressão da coluna de água</div><div class="v">'+fmt(rho*G*h/1000,1)+' kPa</div></div>'+
        '<div class="readout"><div class="k">Pressão total (P)</div><div class="v">'+fmt(P,1)+' kPa</div></div>';
      const st = root.querySelector('#hsStatus');
      if(h===0){ st.className='status-box warn'; st.textContent='Na superfície, só atua a pressão atmosférica.'; }
      else { st.className='status-box ok'; st.textContent='A cada metro a mais de profundidade, a pressão sobe cerca de '+fmt(rho*G/1000,1)+' kPa.'; }
      drawTank(h);
    }
    sh.addEventListener('input', updateHS); updateHS();

    const matSel = root.querySelector('#arqMaterial'), vSlider = root.querySelector('#arq-v');
    function updateArq(){
      const dens = parseFloat(matSel.value), vLitros = parseFloat(vSlider.value);
      root.querySelector('#arq-vv').textContent = vLitros;
      const vM3 = vLitros/1000;
      const empuxo = rho*G*vM3; // N
      const peso = dens*G*vM3; // N (considerando objeto totalmente desse material e volume)
      const st = root.querySelector('#arqStatus');
      let msg = 'Empuxo = '+fmt(empuxo,2)+' N  |  Peso do objeto = '+fmt(peso,2)+' N.  ';
      if(peso > empuxo){ st.className='status-box warn'; msg += 'O objeto afunda (peso maior que o empuxo).'; }
      else if(Math.abs(peso-empuxo)<0.05){ st.className='status-box ok'; msg += 'O objeto fica em equilíbrio, flutuando totalmente submerso.'; }
      else { st.className='status-box ok'; msg += 'O objeto flutua (empuxo maior que o peso).'; }
      st.textContent = msg;
    }
    matSel.addEventListener('change', updateArq); vSlider.addEventListener('input', updateArq); updateArq();
  }
});

/* ---- 4. HIDRÁULICA — PRENSA DE PASCAL ---- */
MODULES.push({
  id:'hidraulica', num:4, implemented:true,
  title:'Hidráulica: Princípio de Pascal',
  topicForAI:'Hidráulica — Princípio de Pascal (prensas e elevadores hidráulicos)',
  formula:'F1/A1 = F2/A2',
  theory:{
    intro:'O Princípio de Pascal diz que a pressão aplicada em um ponto de um líquido em repouso se transmite integralmente a todos os pontos do líquido. É o que permite multiplicar forças em macacos e elevadores hidráulicos.',
    analogy:'A escada mecânica e os macacos hidráulicos usados para abrir portas em resgates funcionam assim: uma pequena força em um pistão fino vira uma força enorme no pistão largo.',
    formulas:[
      {
        title:'Definição de pressão',
        formula:'P = F/A',
        description:'Pressão é a força aplicada dividida pela área sobre a qual ela age. É a grandeza que o Princípio de Pascal garante ser a mesma em qualquer ponto de um líquido em repouso.',
        vars:[['P','pressão (Pa ou N/cm²)'],['F','força aplicada (N)'],['A','área (m² ou cm²)']],
        example:{
          statement:'Uma força de 20 N é aplicada sobre um pistão de área 4 cm². Qual a pressão gerada?',
          steps:['P = F/A','P = 20/4 = 5 N/cm²'],
          result:'Pressão = 5 N/cm².'
        }
      },
      {
        title:'Princípio de Pascal (multiplicação de força)',
        formula:'F1/A1 = F2/A2',
        description:'Como a pressão se transmite integralmente por todo o líquido, a razão força/área é igual nos dois pistões de um sistema hidráulico — por isso um pistão pequeno pode gerar uma força enorme em um pistão grande.',
        vars:[['F1, F2','força aplicada em cada pistão (N)'],['A1, A2','área de cada pistão (mesma unidade, ex. cm²)']],
        example:{
          statement:'Em um macaco hidráulico, aplica-se F1=20 N em um pistão de área A1=4 cm². O pistão de saída tem A2=60 cm². Qual a força obtida?',
          steps:['A pressão é igual nos dois lados: F1/A1 = F2/A2','F2 = F1×(A2/A1) = 20×(60/4) = 20×15'],
          result:'F2 = 300 N.'
        }
      }
    ],
    faqs:[
      {q:'Por que uma força pequena pode levantar algo pesado?', a:'Porque a pressão é igual nos dois pistões (F/A constante). Se a área do segundo pistão é muito maior, a força nele também será muito maior, mantendo a mesma pressão.'},
      {q:'O que eu "perco" em troca de multiplicar a força?', a:'Distância/deslocamento: o pistão maior se move bem menos do que o pistão pequeno, para o volume de líquido deslocado ser o mesmo dos dois lados.'},
      {q:'Isso cai na prova?', a:'Sim, principalmente em questões sobre macacos hidráulicos, prensas e sistemas de freio.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 14 (Fluidos — Princípio de Pascal).',
      'YOUNG, H. D.; FREEDMAN, R. A. <i>Física II — Termodinâmica e Ondas</i>. 14ª ed. São Paulo: Pearson. Cap. 12 (Mecânica dos Fluidos).'
    ]
  },
  quiz:[
    {q:'Em uma prensa hidráulica, aplica-se 100 N em um pistão de área 5 cm², e o outro pistão tem 50 cm². Qual a força obtida no pistão maior?', options:['100 N','500 N','1000 N','10 N'], correct:2, explain:'F2 = F1×(A2/A1) = 100×(50/5) = 1000 N.'},
    {q:'O Princípio de Pascal afirma que a pressão aplicada a um fluido em repouso:', options:['Diminui com a distância','Se transmite integralmente a todos os pontos do fluido','Só atua no ponto de aplicação','Depende do material do recipiente'], correct:1, explain:'Essa transmissão integral é o que permite multiplicar forças em sistemas hidráulicos.'},
    {q:'Em um macaco hidráulico, o que se "perde" ao multiplicar a força?', options:['Energia, que desaparece','Deslocamento — o pistão maior se move menos que o pequeno','Pressão','Nada se perde'], correct:1, explain:'O volume de líquido deslocado é o mesmo nos dois lados; como a área do pistão grande é maior, ele se desloca proporcionalmente menos.'},
    {q:'Dois pistões têm áreas A1=10 cm² e A2=40 cm². Se a pressão no sistema é 5 N/cm², qual a força no pistão maior?', options:['50 N','200 N','400 N','5 N'], correct:1, explain:'F2 = P×A2 = 5×40 = 200 N.'},
    {q:'Esse princípio é usado em qual equipamento comum em operações de resgate?', options:['Lanterna','Macaco/desencarcerador hidráulico','Capacete','Machado'], correct:1, explain:'Desencarceradores e macacos hidráulicos usam exatamente o Princípio de Pascal para multiplicar força.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Elevador hidráulico</h3>
      <canvas id="pascalCanvas" width="480" height="200" aria-label="Dois pistões de áreas diferentes"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Força aplicada F1: <span class="val" id="pa-vf">50</span> N</label>
          <input type="range" id="pa-f" min="5" max="200" step="5" value="50"></div>
        <div class="control-row"><label>Área do pistão 1 (A1): <span class="val" id="pa-va1">10</span> cm²</label>
          <input type="range" id="pa-a1" min="2" max="40" step="1" value="10"></div>
        <div class="control-row"><label>Área do pistão 2 (A2): <span class="val" id="pa-va2">100</span> cm²</label>
          <input type="range" id="pa-a2" min="20" max="400" step="10" value="100"></div>
        <button class="btn btn-primary" id="paPush" style="align-self:flex-start;">⬇ Aplicar força no pistão 1</button>
      </div>
      <div class="readout-grid" id="paReadout"></div>
      <div class="status-box ok" id="paStatus"></div>
    `;
    const cv = root.querySelector('#pascalCanvas'), ctx = cv.getContext('2d');
    const f1s=root.querySelector('#pa-f'), a1s=root.querySelector('#pa-a1'), a2s=root.querySelector('#pa-a2');
    const pushBtn = root.querySelector('#paPush');
    let pushFrac = 0, rafId = null; // 0=repouso, 1=pistão 1 totalmente empurrado
    function stopAnim(){ if(rafId){ cancelAnimationFrame(rafId); rafId=null; } }
    onSimCleanup(stopAnim);
    pushBtn.addEventListener('click', ()=>{
      stopAnim();
      const start = performance.now(), dur=900, goingDown = pushFrac < 0.5;
      pushBtn.disabled = true;
      function step(now){
        const t = clamp((now-start)/dur, 0, 1);
        pushFrac = goingDown ? t : 1-t;
        draw();
        if(t<1){ rafId=requestAnimationFrame(step); } else { rafId=null; pushBtn.disabled=false; }
      }
      rafId = requestAnimationFrame(step);
    });
    function update(){ draw(); }
    function draw(){
      const F1=parseFloat(f1s.value), A1=parseFloat(a1s.value), A2=parseFloat(a2s.value);
      root.querySelector('#pa-vf').textContent=F1;
      root.querySelector('#pa-va1').textContent=A1;
      root.querySelector('#pa-va2').textContent=A2;
      const pressao = F1/A1; // N/cm²
      const F2 = pressao*A2;
      root.querySelector('#paReadout').innerHTML =
        '<div class="readout"><div class="k">Pressão no sistema</div><div class="v">'+fmt(pressao,2)+' N/cm²</div></div>'+
        '<div class="readout"><div class="k">Força resultante (F2)</div><div class="v">'+fmt(F2,0)+' N</div></div>'+
        '<div class="readout"><div class="k">Multiplicação de força</div><div class="v">×'+fmt(A2/A1,1)+'</div></div>';
      root.querySelector('#paStatus').textContent = 'Com '+fmt(F1,0)+' N no pistão pequeno, você levanta '+fmt(F2,0)+' N no pistão grande — pressão igual nos dois lados.';

      ctx.clearRect(0,0,cv.width,cv.height);
      const baseY=170, floorY=175;
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(10,floorY); ctx.lineTo(470,floorY); ctx.stroke();
      // deslocamento do pistão 1 para baixo, e do pistão 2 para cima (proporcional, volume constante)
      const desloc1 = pushFrac*28;
      const desloc2 = pushFrac*28*(A1/A2); // pistão largo sobe bem menos
      // cilindro 1 (esquerda, estreito)
      const w1 = 20+clamp(A1,2,40)*0.8, x1=90-w1/2;
      ctx.fillStyle='rgba(79,140,255,.22)'; ctx.fillRect(x1, 70, w1, 100);
      ctx.strokeRect(x1,70,w1,100);
      ctx.fillStyle='#8899bb'; ctx.fillRect(x1, 60+desloc1, w1, 10);
      ctx.font='11px sans-serif'; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.fillText('A1', x1+w1/2-8, 90);
      // cilindro 2 (direita, largo)
      const w2 = 20+clamp(A2,20,400)*0.4, x2=360-w2/2;
      ctx.fillStyle='rgba(79,140,255,.22)'; ctx.fillRect(x2, 70, w2, 100);
      ctx.strokeRect(x2,70,w2,100);
      const liftFrac = clamp(A2/A1,1,40)/40;
      ctx.fillStyle='#8899bb'; ctx.fillRect(x2, 60-liftFrac*30+30*liftFrac-desloc2, w2, 10);
      ctx.fillText('A2', x2+w2/2-8, 90);
      // tubo conectando
      ctx.strokeStyle='rgba(79,140,255,.6)'; ctx.lineWidth=6;
      ctx.beginPath(); ctx.moveTo(x1+w1, 165); ctx.lineTo(x2, 165); ctx.stroke();
    }
    [f1s,a1s,a2s].forEach(s=>s.addEventListener('input', update)); draw();
  }
});

/* ---- 5. HIDRODINÂMICA ---- */
MODULES.push({
  id:'hidrodinamica', num:5, implemented:true,
  title:'Hidrodinâmica: Vazão e Bernoulli',
  topicForAI:'Hidrodinâmica — Equação da Continuidade e Princípio de Bernoulli aplicados a mangueiras e bombas',
  formula:'Q = A·v (continuidade)   |   P + ½·ρ·v² + ρ·g·h = constante (Bernoulli)',
  theory:{
    intro:'Hidrodinâmica estuda fluidos em movimento. A equação da continuidade explica por que a água sai com mais força de um bocal estreito, e Bernoulli relaciona pressão, velocidade e altura num fluido em escoamento.',
    analogy:'Quando o bombeiro aperta o bocal da mangueira, a área diminui e a água sai em jato forte — é a mesma física de tampar parcialmente a saída de uma mangueira de jardim.',
    formulas:[
      {
        title:'Equação da continuidade',
        formula:'Q = A·v',
        description:'Em um fluido incompressível escoando por um tubo, a vazão é a mesma em qualquer seção. Se a área diminui, a velocidade aumenta na mesma proporção — por isso apertar o bocal faz a água sair mais rápido.',
        vars:[['Q','vazão (m³/s ou L/s)'],['A','área da seção (m²)'],['v','velocidade do fluido (m/s)']],
        example:{
          statement:'Uma bomba fornece vazão de 6 L/s (0,006 m³/s) por um bocal de área 3 cm² (0,0003 m²). Qual a velocidade de saída da água?',
          steps:['Q = A·v → v = Q/A','v = 0,006 / 0,0003'],
          result:'v = 20 m/s.'
        }
      },
      {
        title:'Princípio de Bernoulli',
        formula:'P + ½·ρ·v² + ρ·g·h = constante',
        description:'Para um fluido ideal em escoamento, a soma da pressão, da energia cinética e da energia potencial gravitacional (por unidade de volume) é constante ao longo de uma linha de corrente: onde a velocidade é maior, a pressão é menor.',
        vars:[['P','pressão estática (Pa)'],['ρ','densidade do fluido (água=1000 kg/m³)'],['v','velocidade do fluido (m/s)'],['g','gravidade ≈ 10 m/s²'],['h','altura em relação a uma referência (m)']],
        example:{
          statement:'Em um trecho horizontal (h constante) de uma mangueira, a água acelera de 2 m/s para 8 m/s ao passar por um estreitamento. O que acontece com a pressão nesse ponto?',
          steps:['Como h não muda, P + ½ρv² é constante','v aumentou de 2 para 8 m/s, logo ½ρv² aumentou'],
          result:'Para a soma permanecer constante, a pressão P diminui no estreitamento.'
        }
      }
    ],
    faqs:[
      {q:'Por que a mangueira "chuta" quando a água sai com força?', a:'Pela 3ª Lei de Newton: a água é lançada para frente com uma força, e a reação empurra a mangueira (e o bombeiro) para trás. Quanto maior a velocidade de saída, maior o efeito.'},
      {q:'O que é vazão (Q)?', a:'É o volume de fluido que passa por uma seção por unidade de tempo (Q = A·v). Em uma bomba, a vazão costuma ser fixada; reduzir a área do bocal aumenta a velocidade de saída.'},
      {q:'O que diz o Princípio de Bernoulli?', a:'Em um fluido ideal em escoamento, onde a velocidade é maior, a pressão é menor (e vice-versa), mantendo a soma de energia por volume constante.'},
      {q:'Isso cai na prova?', a:'É um dos assuntos mais cobrados, aplicado diretamente ao combate a incêndio (bombas, mangueiras, esguichos).'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 14 (Fluidos — Continuidade e Bernoulli).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2. 5ª ed. São Paulo: Blucher. Cap. 1 (Dinâmica dos Fluidos).',
      'BRASIL. Corpo de Bombeiros Militar. Manual de hidráulica aplicada ao combate a incêndio (bombas, mangueiras e esguichos).'
    ]
  },
  quiz:[
    {q:'Pela equação da continuidade (Q=A·v), ao diminuir a área do bocal mantendo a vazão constante, a velocidade de saída da água:', options:['Diminui','Aumenta','Permanece igual','Se torna zero'], correct:1, explain:'Como Q=A·v é constante, se A diminui, v deve aumentar proporcionalmente.'},
    {q:'Uma bomba fornece vazão de 8 L/s por um bocal de área 4 cm². Qual a velocidade aproximada de saída?', options:['2 m/s','20 m/s','200 m/s','0,2 m/s'], correct:1, explain:'Q=0,008 m³/s, A=0,0004 m²; v=Q/A=20 m/s.'},
    {q:'Segundo o Princípio de Bernoulli, em um fluido ideal, onde a velocidade é maior, a pressão é:', options:['Maior','Menor','Igual','Infinita'], correct:1, explain:'Bernoulli: a soma P + ½ρv² + ρgh é constante; se v aumenta, P diminui.'},
    {q:'Por que a mangueira de incêndio "empurra" o bombeiro para trás ao jorrar água?', options:['Pelo peso da mangueira','Pela reação à força de lançamento da água (3ª Lei de Newton)','Porque a água está fria','Apenas pela pressão atmosférica'], correct:1, explain:'A água é lançada para frente com força; a reação empurra a mangueira (e o bombeiro) para trás.'},
    {q:'Em um sistema de bombeamento, o que representa a vazão (Q)?', options:['A pressão da água','A velocidade da água','O volume de fluido que passa por uma seção por unidade de tempo','A força da bomba'], correct:2, explain:'Vazão é volume por tempo (ex.: L/s ou m³/s).'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Mangueira e bomba</h3>
      <canvas id="hdCanvas" width="480" height="150" aria-label="Mangueira com bocal ajustável"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Diâmetro do bocal</label>
          <div class="seg" id="bocalSeg">
            <button data-d="6">Fino</button>
            <button data-d="12">Médio</button>
            <button data-d="20">Grosso</button>
          </div>
        </div>
        <button class="btn btn-primary" id="btnBomba" style="align-self:flex-start;">🚿 Acionar bomba</button>
      </div>
      <div class="readout-grid" id="hdReadout"></div>
      <div class="status-box warn" id="hdStatus">Bomba desligada — sem pressão na linha.</div>

      <h3 style="margin-top:22px;">Princípio de Bernoulli</h3>
      <div class="sim-controls">
        <div class="control-row"><label>Velocidade no ponto 2 (v2): <span class="val" id="bn-vv2">4</span> m/s</label>
          <input type="range" id="bn-v2" min="1" max="12" step="0.5" value="4"></div>
        <div class="control-row"><label>Diferença de altura (h2−h1): <span class="val" id="bn-vh">0</span> m</label>
          <input type="range" id="bn-h" min="-5" max="5" step="0.5" value="0"></div>
      </div>
      <div class="status-box" id="bnStatus"></div>
    `;
    const cv=root.querySelector('#hdCanvas'), ctx=cv.getContext('2d');
    const Q_FIXA = 0.004; // m³/s (vazão fixa da bomba, simplificada)
    let diametroMM = 12, bombaLigada=false, rafId=null;
    // partículas de água dentro do cano (x entre 20 e 460)
    let particles = Array.from({length:14}, (_,i)=> 20 + i*31);
    root.querySelector('#bocalSeg button[data-d="12"]').classList.add('active');
    root.querySelector('#bocalSeg').addEventListener('click', e=>{
      const b=e.target.closest('button'); if(!b) return;
      diametroMM = parseFloat(b.dataset.d);
      root.querySelectorAll('#bocalSeg button').forEach(x=>x.classList.toggle('active', x===b));
      updateReadouts();
    });
    root.querySelector('#btnBomba').addEventListener('click', ()=>{ bombaLigada = !bombaLigada; updateReadouts(); });
    function stopAnim(){ if(rafId){ cancelAnimationFrame(rafId); rafId=null; } }
    onSimCleanup(stopAnim);

    function updateReadouts(){
      const raioM = (diametroMM/1000)/2;
      const area = Math.PI*raioM*raioM;
      const st = root.querySelector('#hdStatus');
      if(!bombaLigada){
        root.querySelector('#hdReadout').innerHTML='';
        st.className='status-box warn'; st.textContent='Bomba desligada — sem pressão, sem vazão.';
        return;
      }
      const v = Q_FIXA/area;
      root.querySelector('#hdReadout').innerHTML =
        '<div class="readout"><div class="k">Vazão (Q)</div><div class="v">'+fmt(Q_FIXA*1000,1)+' L/s</div></div>'+
        '<div class="readout"><div class="k">Área do bocal</div><div class="v">'+fmt(area*1e4,2)+' cm²</div></div>'+
        '<div class="readout"><div class="k">Velocidade de saída (v)</div><div class="v">'+fmt(v,1)+' m/s</div></div>';
      st.className='status-box ok';
      st.textContent = diametroMM<=6 ? 'Bocal fino: menor área, maior velocidade de saída (jato forte e longo).' :
                        diametroMM>=20 ? 'Bocal grosso: maior área, menor velocidade (jato curto, mais volume de água).' :
                        'Bocal médio: equilíbrio entre alcance e volume de água.';
    }

    function frame(){
      ctx.clearRect(0,0,cv.width,cv.height);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.strokeRect(20,60,380,25);
      const bocalH = 10+diametroMM*1.3;
      ctx.strokeRect(400,70-bocalH/2+12.5,40,bocalH);
      if(bombaLigada){
        const raioM = (diametroMM/1000)/2, area = Math.PI*raioM*raioM;
        const v = Q_FIXA/area;
        const speedPx = clamp(v*1.6, 2, 14);
        ctx.fillStyle='rgba(79,140,255,.55)';
        particles = particles.map(x=>{
          let nx = x + speedPx;
          if(nx>475) nx = 20 + (nx-475);
          return nx;
        });
        particles.forEach(x=>{
          if(x<460){ ctx.beginPath(); ctx.arc(x,72,3,0,Math.PI*2); ctx.fill(); }
          else { // jato saindo do bocal
            ctx.beginPath(); ctx.arc(clamp(x,460,478),72,2.2,0,Math.PI*2); ctx.fill();
          }
        });
      } else {
        ctx.fillStyle='rgba(136,153,187,.4)';
        particles.forEach(x=>{ if(x<460){ ctx.beginPath(); ctx.arc(x,72,3,0,Math.PI*2); ctx.fill(); } });
      }
      rafId = requestAnimationFrame(frame);
    }
    updateReadouts();
    rafId = requestAnimationFrame(frame);

    const v2s = root.querySelector('#bn-v2'), hs = root.querySelector('#bn-h');
    function updateBernoulli(){
      const v1 = 2, P1 = 150; // kPa, ponto de referência fixo
      const v2 = parseFloat(v2s.value), dh = parseFloat(hs.value);
      root.querySelector('#bn-vv2').textContent = v2;
      root.querySelector('#bn-vh').textContent = dh;
      const rho=1000;
      // P1 + 0.5 rho v1^2 = P2 + 0.5 rho v2^2 + rho g dh  => P2 em kPa
      const P2 = P1 + 0.5*rho*(v1*v1 - v2*v2)/1000 - rho*G*dh/1000;
      const st = root.querySelector('#bnStatus');
      if(P2 < 0){ st.className='status-box warn'; st.textContent='Pressão calculada ficaria negativa neste cenário simplificado — ajuste os valores.'; }
      else { st.className='status-box ok'; st.textContent='No ponto 2, a pressão estimada é '+fmt(P2,1)+' kPa (ponto 1 fixo em '+P1+' kPa e v1 = '+v1+' m/s). '+(v2>v1?'Como a velocidade aumentou, a pressão caiu — efeito Bernoulli.':'Como a velocidade diminuiu, a pressão subiu.'); }
    }
    v2s.addEventListener('input', updateBernoulli); hs.addEventListener('input', updateBernoulli); updateBernoulli();
  }
});

/* ---- 6. TERMOLOGIA ---- */
MODULES.push({
  id:'termologia', num:6, implemented:true,
  title:'Termologia: Propagação de Calor',
  topicForAI:'Termologia — condução, convecção e radiação térmica no comportamento do fogo',
  formula:'Condução: Φ = k·A·ΔT / L   (lei de Fourier simplificada)',
  theory:{
    intro:'Calor se propaga de três formas: condução (contato direto, sólidos), convecção (movimento de fluidos aquecidos) e radiação (ondas eletromagnéticas, não precisa de meio material). Entender isso é essencial para prever o comportamento do fogo.',
    analogy:'Em um incêndio, a fumaça e o ar quente sobem por convecção, o metal da porta esquenta por condução, e o calor que você sente à distância da chama chega por radiação.',
    formulas:[
      {
        title:'Lei de Fourier (condução)',
        formula:'Φ = k·A·ΔT / L',
        description:'A taxa de calor que atravessa um material por condução é proporcional à condutividade térmica do material, à área de contato e à diferença de temperatura, e inversamente proporcional à espessura percorrida. Convecção e radiação (as outras duas formas de propagação do calor) são tratadas qualitativamente nas provas de concurso, sem fórmula fechada cobrada com a mesma frequência.',
        vars:[['Φ','taxa de calor transferido por condução (W)'],['k','condutividade térmica do material (W/m·°C)'],['A','área da seção (m²)'],['ΔT','diferença de temperatura entre as extremidades (°C)'],['L','comprimento/espessura do material (m)']],
        example:{
          statement:'Uma barra de ferro (k=80 W/m·°C) tem área de seção 0,0004 m² e 0,5 m de comprimento. Se há 100°C de diferença entre as pontas, qual a taxa de calor conduzido?',
          steps:['Φ = k·A·ΔT / L = 80×0,0004×100 / 0,5'],
          result:'Φ = 6,4 W.'
        }
      }
    ],
    faqs:[
      {q:'Qual material conduz calor mais rápido?', a:'Metais como alumínio e ferro são bons condutores (alta condutividade térmica k); madeira e ar são isolantes (k baixo), conduzindo calor muito mais devagar.'},
      {q:'Por que o teto de um cômodo em chamas fica mais quente primeiro?', a:'Por convecção: o ar quente é menos denso e sobe, acumulando calor e gases quentes na parte superior do ambiente — por isso bombeiros se abaixam ao entrar em incêndios.'},
      {q:'Radiação precisa de ar para se propagar?', a:'Não. Radiação térmica se propaga até no vácuo, por isso você sente o calor de uma fogueira mesmo sem tocar nela ou sem vento soprando o calor até você.'},
      {q:'Isso cai na prova?', a:'Sim, é um tema clássico, muitas vezes junto com teoria da combustão e propagação de incêndios.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 18 (Temperatura, Calor e a 1ª Lei da Termodinâmica).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2. 5ª ed. São Paulo: Blucher. Cap. 6 e 7 (Calor e Propagação do Calor).',
      'BRASIL. Corpo de Bombeiros Militar. Manual de combate a incêndio — comportamento do fogo e transferência de calor (condução, convecção, radiação).'
    ]
  },
  quiz:[
    {q:'Qual processo de transferência de calor não precisa de um meio material?', options:['Condução','Convecção','Radiação','Nenhum deles'], correct:2, explain:'Radiação se propaga por ondas eletromagnéticas, funcionando até no vácuo.'},
    {q:'Por que a fumaça e o calor se acumulam no teto durante um incêndio?', options:['Por condução','Por convecção — o ar quente é menos denso e sobe','Por radiação','Por reflexão'], correct:1, explain:'O ar aquecido fica menos denso e sobe, acumulando gases quentes na parte superior do ambiente.'},
    {q:'Um material com alta condutividade térmica (k) conduz calor:', options:['Mais lentamente','Mais rapidamente','Não conduz calor','Apenas por radiação'], correct:1, explain:'Quanto maior k, mais rápido o calor se propaga pelo material (Lei de Fourier).'},
    {q:'Entre madeira, ferro e alumínio, qual é o melhor isolante térmico?', options:['Alumínio','Ferro','Madeira','Todos conduzem igual'], correct:2, explain:'A madeira tem condutividade térmica muito menor que os metais, isolando melhor o calor.'},
    {q:'Sentir o calor de uma chama à distância, sem vento e sem tocar nela, é um exemplo de:', options:['Condução','Convecção','Radiação','Dilatação'], correct:2, explain:'A energia térmica chega por ondas eletromagnéticas (radiação), independente de contato ou movimento de ar.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Condução em uma barra metálica</h3>
      <canvas id="termCanvas" width="480" height="110" aria-label="Barra aquecida mostrando gradiente de temperatura"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Material</label>
          <select id="termMaterial">
            <option value="210">Alumínio (alta condutividade)</option>
            <option value="80">Ferro (condutividade média)</option>
            <option value="0.15">Madeira (isolante)</option>
          </select>
        </div>
        <div class="control-row"><label>Tempo de aquecimento: <span class="val" id="term-vt">2</span> s</label>
          <input type="range" id="term-t" min="0" max="10" step="0.5" value="2"></div>
        <button class="btn btn-primary" id="termPlay" style="align-self:flex-start;">▶ Aquecer em tempo real</button>
      </div>
      <div class="status-box ok" id="termStatus"></div>

      <h3 style="margin-top:22px;">Convecção e radiação</h3>
      <canvas id="procCanvas" width="480" height="120" aria-label="Animação de convecção e radiação"></canvas>
      <div class="seg" id="procSeg">
        <button data-p="conducao" class="active">Condução</button>
        <button data-p="conveccao">Convecção</button>
        <button data-p="radiacao">Radiação</button>
      </div>
      <div class="status-box" id="procStatus" style="margin-top:10px;"></div>
    `;
    const cv=root.querySelector('#termCanvas'), ctx=cv.getContext('2d');
    const matSel=root.querySelector('#termMaterial'), tSlider=root.querySelector('#term-t');
    const playBtn = root.querySelector('#termPlay');
    let liveT = null, rafId1 = null;
    function tempColor(frac){
      // frac 0 (frio) -> 1 (quente): azul a vermelho
      const r = Math.round(60+frac*195), g = Math.round(90-frac*70), b = Math.round(220-frac*210);
      return 'rgb('+clamp(r,0,255)+','+clamp(g,0,255)+','+clamp(b,0,255)+')';
    }
    function stopAnim1(){ if(rafId1){ cancelAnimationFrame(rafId1); rafId1=null; } liveT=null; playBtn.textContent='▶ Aquecer em tempo real'; }
    playBtn.addEventListener('click', ()=>{
      if(rafId1){ stopAnim1(); updateTerm(); return; }
      const tFinal = parseFloat(tSlider.value);
      const start = performance.now();
      playBtn.textContent='⏸ Reiniciar';
      function step(now){
        liveT = Math.min((now-start)/1000, tFinal);
        updateTerm();
        if(liveT < tFinal){ rafId1=requestAnimationFrame(step); } else { rafId1=null; liveT=null; playBtn.textContent='▶ Aquecer em tempo real'; updateTerm(); }
      }
      rafId1 = requestAnimationFrame(step);
    });
    function updateTerm(){
      const k = parseFloat(matSel.value);
      const t = liveT!==null ? liveT : parseFloat(tSlider.value);
      root.querySelector('#term-vt').textContent = t.toFixed(1);
      ctx.clearRect(0,0,cv.width,cv.height);
      const barY=40, barH=30, barX=40, barW=400;
      const n=40;
      // velocidade de propagação proporcional a k (normalizada)
      const reach = clamp((k/210)*t*1.1 + 0.03, 0.02, 1);
      for(let i=0;i<n;i++){
        const x0 = i/n;
        const heat = Math.max(0, 1 - x0/reach);
        ctx.fillStyle = tempColor(heat);
        ctx.fillRect(barX + i*(barW/n), barY, barW/n+1, barH);
      }
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.strokeRect(barX,barY,barW,barH);
      ctx.font='20px sans-serif'; ctx.fillText('🔥', barX-10, barY+24);
      const st = root.querySelector('#termStatus');
      const nome = k>=200?'alumínio':k>=50?'ferro':'madeira';
      st.textContent = (liveT!==null?'▶ Aquecendo... ':'') + 'Com '+nome+', o calor se propagou por cerca de '+fmt(reach*100,0)+'% da barra em '+t.toFixed(1)+' s. '+(k<1?'Materiais isolantes propagam calor muito devagar.':'Metais conduzem calor rapidamente.');
    }
    matSel.addEventListener('change', ()=>{ stopAnim1(); updateTerm(); }); tSlider.addEventListener('input', ()=>{ stopAnim1(); updateTerm(); }); updateTerm();

    const procMsgs = {
      conducao:'Condução: o calor passa de partícula a partícula por contato direto, sem transporte de matéria. É assim que uma porta de metal esquenta durante um incêndio do outro lado.',
      conveccao:'Convecção: o ar (ou água) aquecido fica menos denso, sobe, e é substituído por fluido mais frio, criando uma circulação. Em incêndios, gases quentes e fumaça se acumulam no teto por isso.',
      radiacao:'Radiação: energia térmica se propaga em ondas eletromagnéticas, sem precisar de um meio material — por isso você sente o calor de uma chama à distância, inclusive através do vácuo.'
    };
    let procTipo = 'conducao';
    root.querySelector('#procSeg').addEventListener('click', e=>{
      const b=e.target.closest('button'); if(!b) return;
      procTipo = b.dataset.p;
      root.querySelectorAll('#procSeg button').forEach(x=>x.classList.toggle('active', x===b));
      root.querySelector('#procStatus').textContent = procMsgs[procTipo];
    });
    root.querySelector('#procStatus').textContent = procMsgs.conducao;

    // animação contínua do processo selecionado
    const pcv = root.querySelector('#procCanvas'), pctx = pcv.getContext('2d');
    let rafId2 = null, phase = 0;
    function stopAnim2(){ if(rafId2) cancelAnimationFrame(rafId2); rafId2=null; }
    function animProc(){
      phase += 0.035;
      pctx.clearRect(0,0,pcv.width,pcv.height);
      const border = getComputedStyle(document.documentElement).getPropertyValue('--border');
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent');
      const danger = getComputedStyle(document.documentElement).getPropertyValue('--danger');
      if(procTipo==='conducao'){
        pctx.font='24px sans-serif'; pctx.fillText('🔥',20,90);
        pctx.strokeStyle=border; pctx.lineWidth=2; pctx.strokeRect(60,70,380,20);
        for(let i=0;i<10;i++){
          const x = 65+i*37 + 8*Math.sin(phase*2+i);
          const heat = clamp(1-i/9,0,1);
          pctx.fillStyle = tempColor(heat);
          pctx.beginPath(); pctx.arc(x,80,6,0,Math.PI*2); pctx.fill();
        }
      } else if(procTipo==='conveccao'){
        pctx.font='22px sans-serif'; pctx.fillText('🔥',225,105);
        for(let i=0;i<8;i++){
          const t = ((phase*20+i*14)%100)/100;
          const x = 180+((i*53)%140);
          const y = 95 - t*80;
          pctx.fillStyle = 'rgba(255,'+Math.round(140-t*100)+','+Math.round(60-t*50)+','+(1-t*0.6)+')';
          pctx.beginPath(); pctx.arc(x,y,5,0,Math.PI*2); pctx.fill();
        }
        pctx.font='11px sans-serif'; pctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
        pctx.fillText('ar quente sobe', 360, 25);
      } else {
        pctx.font='26px sans-serif'; pctx.fillText('🔥',40,65);
        pctx.strokeStyle = danger; pctx.lineWidth=2;
        for(let i=0;i<4;i++){
          const r = 20+((phase*40+i*25)%160);
          pctx.globalAlpha = clamp(1-r/160,0,1);
          pctx.beginPath(); pctx.arc(55,60,r,-0.5,0.5); pctx.stroke();
        }
        pctx.globalAlpha=1;
        pctx.font='22px sans-serif'; pctx.fillText('🧑‍🚒', 350, 70);
      }
      rafId2 = requestAnimationFrame(animProc);
    }
    rafId2 = requestAnimationFrame(animProc);

    onSimCleanup(()=>{ stopAnim1(); stopAnim2(); });
  }
});

/* ---- 2. DINÂMICA E ESTÁTICA ---- */
MODULES.push({
  id:'dinamica-estatica', num:2, implemented:true,
  title:'Dinâmica e Estática: Plano Inclinado',
  topicForAI:'Dinâmica e Estática — Leis de Newton, decomposição de forças e atrito em plano inclinado',
  formula:'Px = m·g·senθ | N = m·g·cosθ | Fat = μ·N',
  theory:{
    intro:'A Dinâmica estuda as forças que causam ou alteram o movimento (Leis de Newton). Em um plano inclinado, o peso se decompõe em uma componente que "empurra" o corpo rampa abaixo e outra que pressiona a rampa, equilibrada pela normal.',
    analogy:'Descer uma vítima por uma prancha inclinada ou arrastar um equipamento por uma rampa: quanto maior o ângulo, maior a tendência de escorregar, e o atrito é o que pode segurar a carga no lugar.',
    formulas:[
      {
        title:'2ª Lei de Newton',
        formula:'F = m·a',
        description:'A força resultante sobre um corpo é igual ao produto de sua massa pela aceleração que ela produz. É a lei fundamental da Dinâmica: toda vez que há aceleração, existe uma força resultante não nula na mesma direção.',
        vars:[['F','força resultante (N)'],['m','massa do corpo (kg)'],['a','aceleração produzida (m/s²)']],
        example:{
          statement:'Uma força resultante de 60 N é aplicada sobre um equipamento de 20 kg. Qual a aceleração produzida?',
          steps:['F = m·a → a = F/m','a = 60/20'],
          result:'a = 3 m/s².'
        }
      },
      {
        title:'Decomposição do peso no plano inclinado',
        formula:'Px = m·g·senθ   |   N = m·g·cosθ',
        description:'No plano inclinado, o peso (m·g) é decomposto em duas componentes: Px, paralela à rampa, que tende a puxar o corpo rampa abaixo; e Py, perpendicular à rampa, equilibrada pela força normal N, que a superfície faz de volta.',
        vars:[['m','massa (kg)'],['g','gravidade ≈ 10 m/s²'],['θ','ângulo do plano com a horizontal'],['Px','componente do peso paralela ao plano (N)'],['N','força normal, igual à componente perpendicular do peso em equilíbrio (N)']],
        example:{
          statement:'Um bloco de 20 kg está sobre um plano inclinado a 37° (sen37°≈0,6; cos37°≈0,8). Quais as componentes do peso?',
          steps:['Px = m·g·senθ = 20×10×0,6 = 120 N','N = m·g·cosθ = 20×10×0,8 = 160 N'],
          result:'Px = 120 N — N = 160 N.'
        }
      },
      {
        title:'Força de atrito',
        formula:'Fat = μ·N',
        description:'A força de atrito máxima que a superfície pode exercer é proporcional à força normal entre as superfícies, pelo coeficiente de atrito μ. Se a componente do peso que puxa o corpo rampa abaixo superar esse valor, o corpo desliza.',
        vars:[['Fat','força de atrito (N)'],['μ','coeficiente de atrito (adimensional)'],['N','força normal (N)']],
        example:{
          statement:'Com N=160 N e coeficiente de atrito μ=0,4, qual é a força de atrito máxima, e o bloco do exemplo anterior (Px=120 N) desliza?',
          steps:['Fat máximo = μ·N = 0,4×160 = 64 N','Como Px (120 N) > Fat máximo (64 N), a força resultante não é nula'],
          result:'O bloco desliza, com aceleração a = (Px−Fat)/m = (120−64)/20 = 2,8 m/s².'
        }
      }
    ],
    faqs:[
      {q:'O que diz a 1ª Lei de Newton (Inércia)?', a:'Um corpo em repouso ou em movimento retilíneo uniforme permanece assim, a menos que uma força resultante diferente de zero atue sobre ele.'},
      {q:'O que é a força normal?', a:'É a força de reação da superfície, sempre perpendicular a ela, que equilibra a componente do peso que "aperta" o corpo contra o plano.'},
      {q:'Por que rampas mais íngremes aumentam o risco de escorregar?', a:'Porque a componente do peso paralela à rampa (Px=m·g·senθ) cresce com o ângulo, enquanto a normal — e o atrito máximo que ela permite — diminui.'},
      {q:'Isso cai na prova?', a:'Sim — é a base de qualquer questão envolvendo forças, equilíbrio, atrito e as Leis de Newton.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 1 — Mecânica. 10ª ed. Rio de Janeiro: LTC. Cap. 5 (Força e Movimento I) e Cap. 6 (Força e Movimento II — Atrito).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 1 — Mecânica. 5ª ed. São Paulo: Blucher. Cap. 4 (Leis de Newton) e Cap. 5 (Aplicações das Leis de Newton).',
      'YOUNG, H. D.; FREEDMAN, R. A. <i>Física I — Mecânica</i>. 14ª ed. São Paulo: Pearson. Cap. 4 e 5 (Leis do Movimento de Newton e suas Aplicações).'
    ]
  },
  quiz:[
    {q:'Um bloco de 10 kg está em um plano inclinado a 30°, sem atrito (g=10 m/s²). Qual a componente do peso paralela ao plano?', options:['50 N','100 N','86,6 N','10 N'], correct:0, explain:'Px = m·g·sen30° = 10×10×0,5 = 50 N.'},
    {q:'A força normal em um plano inclinado é sempre:', options:['Igual ao peso total','Perpendicular à superfície de contato','Paralela ao movimento','Maior que o peso'], correct:1, explain:'A normal é, por definição, perpendicular à superfície de contato.'},
    {q:'Se o atrito estático for suficiente, o que acontece com o bloco na rampa?', options:['Ele acelera','Ele permanece em equilíbrio (repouso)','Ele sobe sozinho','Nada pode ser dito'], correct:1, explain:'Quando o atrito máximo supera a componente do peso paralela ao plano, o bloco não desliza.'},
    {q:'Qual Lei de Newton explica por que, ao puxar uma corda, ela "puxa" de volta sua mão?', options:['1ª Lei (Inércia)','2ª Lei (F=ma)','3ª Lei (Ação e Reação)','Lei de Hooke'], correct:2, explain:'Toda ação gera uma reação de mesma intensidade e direção oposta — a 3ª Lei de Newton.'},
    {q:'Em um resgate, ao aumentar o ângulo de uma rampa usada para descer uma maca, o risco de escorregamento tende a:', options:['Diminuir','Aumentar','Não mudar','Depender só do peso'], correct:1, explain:'Com o ângulo maior, Px cresce e a normal (e o atrito máximo) diminui, facilitando o deslizamento.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Carga em um plano inclinado</h3>
      <canvas id="planoCanvas" width="480" height="220" aria-label="Bloco em um plano inclinado"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Ângulo (θ): <span class="val" id="pl-vang">30</span>°</label>
          <input type="range" id="pl-ang" min="0" max="60" step="1" value="30"></div>
        <div class="control-row"><label>Massa (m): <span class="val" id="pl-vm">10</span> kg</label>
          <input type="range" id="pl-m" min="1" max="50" step="1" value="10"></div>
        <div class="control-row"><label>Coeficiente de atrito (μ): <span class="val" id="pl-vmu">0.3</span></label>
          <input type="range" id="pl-mu" min="0" max="1" step="0.05" value="0.3"></div>
      </div>
      <div class="readout-grid" id="plReadout"></div>
      <div class="status-box" id="plStatus"></div>
    `;
    const cv = root.querySelector('#planoCanvas'), ctx = cv.getContext('2d');
    const angS=root.querySelector('#pl-ang'), mS=root.querySelector('#pl-m'), muS=root.querySelector('#pl-mu');
    let fracPos = 0.15, rafId=null, lastTime=null;
    function stopAnim(){ if(rafId){ cancelAnimationFrame(rafId); rafId=null; } lastTime=null; }
    onSimCleanup(stopAnim);
    function loop(now){
      if(lastTime===null) lastTime=now;
      const dt = (now-lastTime)/1000; lastTime=now;
      draw(dt);
      rafId = requestAnimationFrame(loop);
    }
    function draw(dt){
      const angDeg = parseFloat(angS.value), m = parseFloat(mS.value), mu = parseFloat(muS.value);
      root.querySelector('#pl-vang').textContent = angDeg;
      root.querySelector('#pl-vm').textContent = m;
      root.querySelector('#pl-vmu').textContent = mu.toFixed(2);
      const rad = angDeg*Math.PI/180;
      const Px = m*G*Math.sin(rad), N = m*G*Math.cos(rad), FatMax = mu*N;
      const desliza = Px > FatMax;
      const a = desliza ? (Px-FatMax)/m : 0;
      root.querySelector('#plReadout').innerHTML =
        '<div class="readout"><div class="k">Peso (P)</div><div class="v">'+fmt(m*G,1)+' N</div></div>'+
        '<div class="readout"><div class="k">Componente Px</div><div class="v">'+fmt(Px,1)+' N</div></div>'+
        '<div class="readout"><div class="k">Normal (N)</div><div class="v">'+fmt(N,1)+' N</div></div>'+
        '<div class="readout"><div class="k">Atrito máximo</div><div class="v">'+fmt(FatMax,1)+' N</div></div>';
      const st = root.querySelector('#plStatus');
      if(desliza){ st.className='status-box warn'; st.textContent='O bloco DESLIZA rampa abaixo — Px ('+fmt(Px,1)+' N) supera o atrito máximo ('+fmt(FatMax,1)+' N). Aceleração ≈ '+fmt(a,2)+' m/s².'; }
      else { st.className='status-box ok'; st.textContent='O bloco permanece em EQUILÍBRIO — o atrito ('+fmt(FatMax,1)+' N) é suficiente para segurar a componente do peso ('+fmt(Px,1)+' N).'; }

      // avança a posição do bloco se estiver deslizando (animação contínua); senão mantém parado
      if(desliza && dt){
        fracPos += (a*0.04 + 0.03)*dt*2;
        if(fracPos > 0.95) fracPos = 0.15; // reinicia a descida
      } else if(dt){
        fracPos = clamp(fracPos, 0.1, 0.9); // mantém posição parada quando em equilíbrio
      }

      ctx.clearRect(0,0,cv.width,cv.height);
      const baseX=40, baseY=200, len=380;
      const topX = baseX+len*Math.cos(rad), topY = baseY-len*Math.sin(rad);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(baseX,baseY); ctx.lineTo(baseX+len,baseY); ctx.lineTo(topX,topY); ctx.closePath(); ctx.stroke();
      ctx.fillStyle='rgba(79,140,255,.12)'; ctx.fill();
      const frac = desliza ? fracPos : 0.55;
      const bx = baseX + len*frac*Math.cos(rad), by = baseY - len*frac*Math.sin(rad);
      ctx.save(); ctx.translate(bx,by); ctx.rotate(-rad);
      ctx.fillStyle = desliza ? getComputedStyle(document.documentElement).getPropertyValue('--danger') : getComputedStyle(document.documentElement).getPropertyValue('--good');
      ctx.fillRect(-16,-28,32,28);
      ctx.restore();
      ctx.font='12px sans-serif'; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.fillText(angDeg+'°', baseX+34, baseY-8);
    }
    [angS,mS,muS].forEach(s=>s.addEventListener('input', ()=>{ if(!rafId) draw(0); }));
    rafId = requestAnimationFrame(loop);
  }
});

/* ---- 7. CALORIMETRIA E DILATAÇÃO ---- */
MODULES.push({
  id:'calorimetria', num:7, implemented:true,
  title:'Calorimetria e Dilatação Térmica',
  topicForAI:'Calorimetria e Dilatação Térmica — calor sensível, calor latente e dilatação linear de sólidos',
  formula:'Q = m·c·ΔT (sensível) | Q = m·L (latente) | ΔL = L0·α·ΔT',
  theory:{
    intro:'Calor sensível muda a temperatura de um corpo; calor latente muda seu estado físico sem alterar a temperatura. Já a dilatação térmica faz materiais aumentarem de tamanho quando aquecidos.',
    analogy:'A água de um treinamento de combate a incêndio continua a 100°C enquanto ferve (calor latente), e tubulações metálicas de um prédio em chamas se dilatam e podem empenar ou romper com o calor.',
    formulas:[
      {
        title:'Calor sensível',
        formula:'Q = m·c·ΔT',
        description:'Calor sensível é a energia térmica trocada que altera a temperatura de um corpo, sem mudar seu estado físico. Quanto maior o calor específico do material, mais energia é necessária para aquecê-lo em 1°C.',
        vars:[['Q','quantidade de calor (J)'],['m','massa (kg)'],['c','calor específico (J/kg·°C; água=4200)'],['ΔT','variação de temperatura (°C)']],
        example:{
          statement:'2 kg de água (c=4200 J/kg°C) recebem 8400 J de calor. Qual a variação de temperatura?',
          steps:['ΔT = Q/(m·c)','ΔT = 8400/(2×4200) = 1°C'],
          result:'A água esquenta 1°C.'
        }
      },
      {
        title:'Calor latente',
        formula:'Q = m·L',
        description:'Calor latente é a energia trocada durante uma mudança de estado físico (fusão, vaporização etc.), consumida inteiramente na reorganização das moléculas — por isso a temperatura não muda enquanto dura a transformação.',
        vars:[['Q','quantidade de calor (J)'],['m','massa que muda de estado (kg)'],['L','calor latente da substância/transformação (J/kg)']],
        example:{
          statement:'Para vaporizar 1 kg de água em ebulição é necessário um calor latente de vaporização L≈2.260.000 J/kg. Quanta energia é preciso fornecer para vaporizar 0,5 kg de água já a 100°C?',
          steps:['Q = m·L','Q = 0,5×2.260.000'],
          result:'Q = 1.130.000 J (1,13 MJ), sem que a temperatura suba acima de 100°C.'
        }
      },
      {
        title:'Dilatação linear',
        formula:'ΔL = L0·α·ΔT',
        description:'Sólidos aumentam de comprimento quando aquecidos, proporcionalmente ao comprimento inicial, ao coeficiente de dilatação linear do material e à variação de temperatura.',
        vars:[['ΔL','variação de comprimento (m)'],['L0','comprimento inicial (m)'],['α','coeficiente de dilatação linear do material (/°C)'],['ΔT','variação de temperatura (°C)']],
        example:{
          statement:'Uma barra de ferro de 3 m (α=12×10⁻⁶/°C) sofre uma variação de 150°C em um incêndio. Quanto ela se dilata?',
          steps:['ΔL = L0·α·ΔT','ΔL = 3×0,000012×150 = 0,0054 m'],
          result:'A barra se dilata 5,4 mm.'
        }
      }
    ],
    faqs:[
      {q:'Qual a diferença entre calor sensível e calor latente?', a:'Calor sensível (Q=m·c·ΔT) altera a temperatura do corpo. Calor latente (Q=m·L) é usado inteiramente para mudar o estado físico, sem variar a temperatura durante a mudança.'},
      {q:'Por que a água não passa de 100°C enquanto ferve?', a:'Porque, durante a ebulição, todo o calor fornecido é usado para romper as ligações entre as moléculas (calor latente), não para aumentar a temperatura.'},
      {q:'Por que isso importa para o bombeiro?', a:'Estruturas metálicas se dilatam com o calor e perdem resistência mecânica, podendo ceder; o vapor d’água gerado no combate ao fogo também consome grande quantidade de energia térmica do ambiente.'},
      {q:'Isso cai na prova?', a:'Sim, frequentemente em questões sobre mudança de estado físico e comportamento de materiais em incêndios.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 18 (Temperatura, Calor e a 1ª Lei da Termodinâmica).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2. 5ª ed. São Paulo: Blucher. Cap. 5 (Dilatação Térmica) e Cap. 6 (Calorimetria).'
    ]
  },
  quiz:[
    {q:'2 kg de água recebem 8400 J de calor (c=4200 J/kg°C). Qual a variação de temperatura?', options:['1°C','2°C','4°C','10°C'], correct:0, explain:'ΔT = Q/(m·c) = 8400/(2×4200) = 1°C.'},
    {q:'Durante a mudança de estado (ex.: fervura), a temperatura da substância:', options:['Aumenta rapidamente','Permanece constante','Diminui','Varia aleatoriamente'], correct:1, explain:'Todo o calor fornecido é usado na mudança de estado (calor latente), sem alterar a temperatura.'},
    {q:'O que é calor latente?', options:['Calor que muda a temperatura','Calor envolvido na mudança de estado, sem variar a temperatura','Calor perdido para o ambiente','Calor gerado por atrito'], correct:1, explain:'Calor latente (Q=m·L) é usado para mudar de fase, não para alterar a temperatura.'},
    {q:'Uma barra de metal aquecida sofre dilatação linear. O que NÃO influencia o quanto ela se dilata?', options:['Comprimento inicial','Coeficiente de dilatação do material','Variação de temperatura','Cor da barra'], correct:3, explain:'ΔL = L0·α·ΔT depende do comprimento inicial, do coeficiente α do material e de ΔT — a cor não entra na fórmula.'},
    {q:'Por que estruturas metálicas podem ceder durante incêndios prolongados?', options:['Porque o metal perde massa','Porque o calor causa dilatação e perda de resistência mecânica','Porque o metal vira líquido instantaneamente','Porque o metal fica mais leve'], correct:1, explain:'O aquecimento prolongado dilata e enfraquece estruturalmente o metal, podendo levar ao colapso.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Aquecendo água</h3>
      <div class="sim-controls">
        <div class="control-row"><label>Massa de água: <span class="val" id="cal-vm">1</span> kg</label>
          <input type="range" id="cal-m" min="0.5" max="5" step="0.5" value="1"></div>
        <div class="control-row"><label>Calor fornecido (Q): <span class="val" id="cal-vq">4200</span> J</label>
          <input type="range" id="cal-q" min="0" max="50000" step="500" value="4200"></div>
      </div>
      <canvas id="calCanvas" width="480" height="100" aria-label="Panela de água aquecendo"></canvas>
      <div class="readout-grid" id="calReadout"></div>
      <div class="status-box ok" id="calStatus"></div>

      <h3 style="margin-top:22px;">Dilatação linear</h3>
      <canvas id="dilCanvas" width="480" height="90" aria-label="Barra se dilatando com o calor"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Material</label>
          <select id="dilMat">
            <option value="0.000012">Ferro (α≈12×10⁻⁶ /°C)</option>
            <option value="0.000023">Alumínio (α≈23×10⁻⁶ /°C)</option>
            <option value="0.0000009">Vidro comum (α≈0,9×10⁻⁶ /°C)</option>
          </select>
        </div>
        <div class="control-row"><label>Variação de temperatura (ΔT): <span class="val" id="dil-vt">100</span> °C</label>
          <input type="range" id="dil-t" min="0" max="300" step="10" value="100"></div>
      </div>
      <div class="status-box" id="dilStatus"></div>
    `;
    const mS=root.querySelector('#cal-m'), qS=root.querySelector('#cal-q');
    const c = 4200; // J/kg°C, água
    const T_INICIAL = 20;
    const calCv = root.querySelector('#calCanvas'), calCtx = calCv.getContext('2d');
    let fervendo = false, rafCal = null, bubblePhase = 0;
    function stopCalAnim(){ if(rafCal) cancelAnimationFrame(rafCal); rafCal=null; }
    function calFrame(){
      bubblePhase += 0.05;
      calCtx.clearRect(0,0,calCv.width,calCv.height);
      // panela
      calCtx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); calCtx.lineWidth=2;
      calCtx.strokeRect(80,20,320,60);
      calCtx.fillStyle='rgba(79,140,255,.18)'; calCtx.fillRect(81,21,318,58);
      calCtx.font='22px sans-serif'; calCtx.fillText('🔥', 220, 95);
      if(fervendo){
        calCtx.fillStyle='rgba(255,255,255,.7)';
        for(let i=0;i<7;i++){
          const bx = 100+i*42 + 6*Math.sin(bubblePhase*2+i);
          const by = 70 - ((bubblePhase*18+i*13)%58);
          const r = 2.5 + (i%3);
          calCtx.beginPath(); calCtx.arc(bx,by,r,0,Math.PI*2); calCtx.fill();
        }
      }
      rafCal = requestAnimationFrame(calFrame);
    }
    rafCal = requestAnimationFrame(calFrame);
    function updateCal(){
      const m=parseFloat(mS.value), Q=parseFloat(qS.value);
      root.querySelector('#cal-vm').textContent = m;
      root.querySelector('#cal-vq').textContent = Q;
      const deltaTparaFerver = 100 - T_INICIAL;
      const QparaFerver = m*c*deltaTparaFerver;
      const st = root.querySelector('#calStatus');
      let tempoFinal, situacao;
      fervendo = Q > QparaFerver;
      if(Q <= QparaFerver){
        tempoFinal = T_INICIAL + Q/(m*c);
        situacao = 'Toda a energia aumenta a temperatura da água (calor sensível).';
      } else {
        tempoFinal = 100;
        const sobra = Q - QparaFerver;
        situacao = 'A água atingiu 100°C e o calor excedente ('+fmt(sobra,0)+' J) está sendo usado para vaporizar a água (calor latente), sem subir a temperatura.';
      }
      root.querySelector('#calReadout').innerHTML =
        '<div class="readout"><div class="k">Temperatura final</div><div class="v">'+fmt(tempoFinal,1)+' °C</div></div>'+
        '<div class="readout"><div class="k">Energia p/ ferver</div><div class="v">'+fmt(QparaFerver,0)+' J</div></div>';
      st.className = Q>QparaFerver ? 'status-box warn' : 'status-box ok';
      st.textContent = situacao;
    }
    [mS,qS].forEach(s=>s.addEventListener('input', updateCal)); updateCal();

    const cv=root.querySelector('#dilCanvas'), ctx=cv.getContext('2d');
    const matS=root.querySelector('#dilMat'), tS=root.querySelector('#dil-t');
    const L0 = 2; // m
    function updateDil(){
      const alpha=parseFloat(matS.value), dT=parseFloat(tS.value);
      root.querySelector('#dil-vt').textContent = dT;
      const deltaL = L0*alpha*dT;
      const st = root.querySelector('#dilStatus');
      st.textContent = 'Uma barra de '+L0+' m se dilata '+fmt(deltaL*1000,2)+' mm (de '+L0+' m para '+fmt(L0+deltaL,5)+' m) com essa variação de temperatura.';
      ctx.clearRect(0,0,cv.width,cv.height);
      const baseW=300, extra=clamp(deltaL*4000,0,150);
      ctx.fillStyle='rgba(255,108,106,.3)';
      ctx.fillRect(60,35,baseW+extra,20);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.strokeRect(60,35,baseW+extra,20);
      ctx.font='11px sans-serif'; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.fillText('comprimento inicial: '+L0+' m', 60, 25);
    }
    matS.addEventListener('change', updateDil); tS.addEventListener('input', updateDil); updateDil();
    onSimCleanup(stopCalAnim);
  }
});

/* ---- 8. TERMODINÂMICA DOS GASES ---- */
MODULES.push({
  id:'termodinamica', num:8, implemented:true,
  title:'Termodinâmica dos Gases',
  topicForAI:'Termodinâmica — Lei Geral dos Gases e transformações isotérmica, isobárica e isovolumétrica',
  formula:'P1·V1/T1 = P2·V2/T2',
  theory:{
    intro:'A Lei Geral dos Gases relaciona pressão, volume e temperatura de um gás. Transformações especiais fixam uma dessas grandezas: isotérmica (T constante), isobárica (P constante) e isovolumétrica (V constante).',
    analogy:'Cilindros de ar comprimido usados em Equipamentos de Proteção Respiratória (EPR) contêm gás a alta pressão; se aquecidos perto do fogo, a pressão interna pode subir perigosamente mesmo sem mudar de volume.',
    formulas:[
      {
        title:'Lei Geral dos Gases',
        formula:'P1·V1/T1 = P2·V2/T2',
        description:'Relaciona pressão, volume e temperatura absoluta (em Kelvin) de uma massa fixa de gás entre dois estados. As três transformações particulares abaixo são casos especiais dessa lei, fixando uma grandeza de cada vez.',
        vars:[['P1, P2','pressão nos estados 1 e 2 (atm ou Pa)'],['V1, V2','volume nos estados 1 e 2 (L ou m³)'],['T1, T2','temperatura absoluta nos estados 1 e 2 (Kelvin)']],
        example:{
          statement:'Um gás ocupa 4 L a 2 atm e 300 K. Se passar para 6 L a 400 K, qual a nova pressão?',
          steps:['P1·V1/T1 = P2·V2/T2','2×4/300 = P2×6/400','P2 = (2×4×400)/(300×6)'],
          result:'P2 ≈ 1,78 atm.'
        }
      },
      {
        title:'Lei de Gay-Lussac (transformação isovolumétrica)',
        formula:'P1/T1 = P2/T2  (V constante)',
        description:'A volume constante, a pressão de um gás é diretamente proporcional à sua temperatura absoluta. É o risco central em cilindros de gás (como os de EPR) deixados perto do fogo: o volume não muda, mas a pressão interna pode subir perigosamente.',
        vars:[['P1, P2','pressão nos estados 1 e 2 (atm ou Pa)'],['T1, T2','temperatura absoluta nos estados 1 e 2 (Kelvin)']],
        example:{
          statement:'Um cilindro de gás a volume constante está a 2 atm e 300 K. Se for aquecido (perto do fogo) até 450 K, qual a nova pressão?',
          steps:['Volume constante → P1/T1 = P2/T2','P2 = P1×(T2/T1) = 2×(450/300)'],
          result:'P2 = 3 atm — a pressão aumentou 50% só pelo aquecimento.'
        }
      },
      {
        title:'Lei de Boyle (transformação isotérmica)',
        formula:'P1·V1 = P2·V2  (T constante)',
        description:'À temperatura constante, a pressão e o volume de um gás são inversamente proporcionais: comprimir o gás em um recipiente aumenta sua pressão na mesma proporção.',
        vars:[['P1, P2','pressão nos estados 1 e 2 (atm ou Pa)'],['V1, V2','volume nos estados 1 e 2 (L ou m³)']],
        example:{
          statement:'Um gás está a 2 atm e 4 L. Se for comprimido isotermicamente para 2 L, qual a nova pressão?',
          steps:['P1·V1 = P2·V2','2×4 = P2×2'],
          result:'P2 = 4 atm.'
        }
      }
    ],
    faqs:[
      {q:'O que é uma transformação isotérmica?', a:'É aquela em que a temperatura do gás permanece constante; nela, P·V permanece constante (Lei de Boyle).'},
      {q:'O que é uma transformação isovolumétrica?', a:'É aquela em que o volume do gás não muda; a pressão varia proporcionalmente à temperatura (Lei de Gay-Lussac).'},
      {q:'Por que um cilindro de gás não deve ser exposto ao calor?', a:'Porque, a volume constante, o aumento de temperatura eleva muito a pressão interna, podendo causar uma explosão, fenômeno conhecido como BLEVE.'},
      {q:'Isso cai na prova?', a:'Sim, principalmente relacionado à segurança de cilindros e vasos de pressão em incêndios.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 19 (Teoria Cinética dos Gases).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2. 5ª ed. São Paulo: Blucher. Cap. 8 (Gases Ideais) e Cap. 9 (1ª Lei da Termodinâmica).',
      'BRASIL. Corpo de Bombeiros Militar. Manuais de segurança com vasos de pressão e risco de BLEVE (Boiling Liquid Expanding Vapor Explosion).'
    ]
  },
  quiz:[
    {q:'Em uma transformação isotérmica, o que permanece constante?', options:['Pressão','Volume','Temperatura','Apenas a massa'], correct:2, explain:'Isotérmica vem de "iso" (igual) + "térmica" (temperatura) — a temperatura não muda.'},
    {q:'Um gás está a 2 atm e 4 L. Se for comprimido isotermicamente para 2 L, qual a nova pressão?', options:['1 atm','2 atm','4 atm','8 atm'], correct:2, explain:'P1V1=P2V2 → 2×4=P2×2 → P2=4 atm.'},
    {q:'Por que cilindros de ar comprimido (EPR) não devem ser expostos a fontes de calor?', options:['Porque o ar vaza mais rápido','Porque o aumento de temperatura a volume constante eleva perigosamente a pressão interna','Porque o metal esfria','Porque isso não representa risco'], correct:1, explain:'A volume constante, P/T é constante (Gay-Lussac): aumentar T aumenta P proporcionalmente, podendo romper o cilindro.'},
    {q:'Uma transformação isovolumétrica (isocórica) mantém constante:', options:['A pressão','A temperatura','O volume','A massa molar'], correct:2, explain:'Isovolumétrica = volume constante.'},
    {q:'A explosão de um vaso de pressão superaquecido (ex.: cilindro de gás) é conhecida pela sigla:', options:['BLEVE','CO2','GLP','EPR'], correct:0, explain:'BLEVE (Boiling Liquid Expanding Vapor Explosion) é o termo técnico para esse tipo de explosão.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Cilindro de gás</h3>
      <canvas id="gasCanvas" width="480" height="160" aria-label="Cilindro com pistão e gás"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Transformação</label>
          <div class="seg" id="gasSeg">
            <button data-t="isotermica">Isotérmica</button>
            <button data-t="isobarica">Isobárica</button>
            <button data-t="isovolumetrica">Isovolumétrica</button>
          </div>
        </div>
        <div class="control-row"><label>Variação aplicada: <span class="val" id="gas-vx">1.5</span>×</label>
          <input type="range" id="gas-x" min="0.3" max="3" step="0.1" value="1.5"></div>
      </div>
      <div class="readout-grid" id="gasReadout"></div>
      <div class="status-box" id="gasStatus"></div>
    `;
    const cv=root.querySelector('#gasCanvas'), ctx=cv.getContext('2d');
    const P1=2, V1=4, T1=300; // atm, L, K (estado de referência)
    let tipo='isotermica';
    root.querySelector('#gasSeg button[data-t="isotermica"]').classList.add('active');
    root.querySelector('#gasSeg').addEventListener('click', e=>{
      const b=e.target.closest('button'); if(!b) return;
      tipo=b.dataset.t;
      root.querySelectorAll('#gasSeg button').forEach(x=>x.classList.toggle('active', x===b));
      update();
    });
    const xS = root.querySelector('#gas-x');
    // partículas de gás (posições relativas 0..1 dentro da área ocupada pelo gás)
    let molecules = Array.from({length:16}, ()=>({x:Math.random(), y:Math.random(), vx:(Math.random()-0.5), vy:(Math.random()-0.5)}));
    let rafId=null, lastPistonX=320;
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; }
    onSimCleanup(stopAnim);
    function computeState(){
      const x = parseFloat(xS.value);
      let P2,V2,T2,label;
      if(tipo==='isotermica'){ T2=T1; V2=V1*x; P2=(P1*V1)/V2; label='Temperatura mantida constante.'; }
      else if(tipo==='isobarica'){ P2=P1; V2=V1*x; T2=(P1*V1*T1)/(P1*V2); label='Pressão mantida constante.'; }
      else { V2=V1; T2=T1*x; P2=(P1*V1*T2)/(V2*T1); label='Volume mantido constante.'; }
      return {x,P2,V2,T2,label};
    }
    function update(){
      const {x} = computeState();
      root.querySelector('#gas-vx').textContent = x.toFixed(1);
    }
    function frame(){
      const {P2,V2,T2,label} = computeState();
      root.querySelector('#gasReadout').innerHTML =
        '<div class="readout"><div class="k">Pressão (P2)</div><div class="v">'+fmt(P2,2)+' atm</div></div>'+
        '<div class="readout"><div class="k">Volume (V2)</div><div class="v">'+fmt(V2,2)+' L</div></div>'+
        '<div class="readout"><div class="k">Temperatura (T2)</div><div class="v">'+fmt(T2,0)+' K</div></div>';
      const st=root.querySelector('#gasStatus');
      st.className = P2>6 ? 'status-box warn' : 'status-box ok';
      st.textContent = label+' Estado de referência: P1='+P1+' atm, V1='+V1+' L, T1='+T1+' K.'+(P2>6?' Atenção: pressão elevada, risco de ruptura do vaso.':'');

      ctx.clearRect(0,0,cv.width,cv.height);
      const cylX=100, cylY=30, cylW=280, cylH=100;
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.strokeRect(cylX,cylY,cylW,cylH);
      const vFrac = clamp(V2/ (V1*3), 0.1, 1);
      const pistonX = cylX + cylW*(1-vFrac);
      lastPistonX = pistonX;
      ctx.fillStyle='rgba(255,182,72,.18)';
      ctx.fillRect(pistonX, cylY, cylX+cylW-pistonX, cylH);
      // moléculas: velocidade proporcional à temperatura (agitação térmica)
      const speedScale = clamp(T2/300, 0.3, 3);
      const gasLeft = pistonX, gasRight = cylX+cylW;
      molecules.forEach(mo=>{
        mo.x += mo.vx*speedScale*0.004;
        mo.y += mo.vy*speedScale*0.012;
        if(mo.x<0||mo.x>1) mo.vx*=-1;
        if(mo.y<0||mo.y>1) mo.vy*=-1;
        mo.x = clamp(mo.x,0,1); mo.y = clamp(mo.y,0,1);
        const px = gasLeft + mo.x*(gasRight-gasLeft);
        const py = cylY + 6 + mo.y*(cylH-12);
        ctx.fillStyle = 'rgba(255,182,72,.9)';
        ctx.beginPath(); ctx.arc(px,py,3,0,Math.PI*2); ctx.fill();
      });
      ctx.fillStyle='#8899bb'; ctx.fillRect(pistonX-6,cylY-6,10,cylH+12);
      ctx.font='12px sans-serif'; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.fillText('gás', cylX+cylW-30, cylY-10);
      rafId = requestAnimationFrame(frame);
    }
    xS.addEventListener('input', update);
    update();
    rafId = requestAnimationFrame(frame);
  }
});

/* ---- 9. ELETRICIDADE — LEI DE OHM ---- */
MODULES.push({
  id:'eletricidade', num:9, implemented:true,
  title:'Eletricidade: Lei de Ohm',
  topicForAI:'Eletricidade Básica — Lei de Ohm, potência elétrica e risco de incêndio por curto-circuito',
  formula:'V = R·I  |  P = V·I = R·I²',
  theory:{
    intro:'A Lei de Ohm relaciona tensão (V), resistência (R) e corrente elétrica (I) em um circuito simples. A potência dissipada em forma de calor (efeito Joule) é o que pode causar incêndios de origem elétrica.',
    analogy:'Um curto-circuito reduz drasticamente a resistência do caminho elétrico; a corrente dispara e a potência dissipada (calor) aumenta violentamente, podendo incendiar a fiação.',
    formulas:[
      {
        title:'Lei de Ohm',
        formula:'V = R·I',
        description:'Para um resistor ôhmico, a tensão aplicada é diretamente proporcional à corrente elétrica que o atravessa, sendo a resistência a constante de proporcionalidade.',
        vars:[['V','tensão elétrica (volts, V)'],['R','resistência (ohms, Ω)'],['I','corrente elétrica (ampères, A)']],
        example:{
          statement:'Um resistor de 5 Ω é percorrido por uma corrente de 4 A. Qual a tensão sobre ele?',
          steps:['V = R·I','V = 5×4'],
          result:'V = 20 V.'
        }
      },
      {
        title:'Potência elétrica (efeito Joule)',
        formula:'P = V·I = R·I²',
        description:'A potência dissipada em forma de calor em um resistor pode ser calculada tanto pelo produto tensão×corrente quanto diretamente por R·I². Essa segunda forma mostra por que uma corrente muito alta (como em um curto-circuito) gera calor de forma explosiva: o efeito cresce com o quadrado da corrente.',
        vars:[['P','potência elétrica dissipada (watts, W)'],['V','tensão elétrica (V)'],['I','corrente elétrica (A)'],['R','resistência (Ω)']],
        example:{
          statement:'O mesmo resistor de 5 Ω, com corrente de 4 A (V=20 V), dissipa quanta potência?',
          steps:['P = V·I = 20×4 = 80 W','Conferindo: P = R·I² = 5×4² = 5×16 = 80 W'],
          result:'Potência dissipada: 80 W.'
        }
      }
    ],
    faqs:[
      {q:'O que diz a Lei de Ohm?', a:'A tensão elétrica é igual ao produto da resistência pela corrente: V = R·I. Conhecendo duas dessas grandezas, calcula-se a terceira.'},
      {q:'Por que um curto-circuito gera tanto calor?', a:'Porque a resistência do caminho cai muito, fazendo a corrente subir bastante; como P=R·I², o I² muito alto gera grande quantidade de calor mesmo com R baixo.'},
      {q:'O que é potência elétrica e qual sua unidade?', a:'É a taxa de energia elétrica transformada por unidade de tempo, medida em Watts (W).'},
      {q:'Isso cai na prova?', a:'Sim, incêndios de origem elétrica são um tema clássico e cobrado com frequência.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 3 — Eletromagnetismo. 10ª ed. Rio de Janeiro: LTC. Cap. 26 (Corrente e Resistência) e Cap. 27 (Circuitos).',
      'YOUNG, H. D.; FREEDMAN, R. A. <i>Física III — Eletromagnetismo</i>. 14ª ed. São Paulo: Pearson. Cap. 25 (Corrente, Resistência e Força Eletromotriz).',
      'BRASIL. Corpo de Bombeiros Militar. Manuais de prevenção e combate a incêndios de origem elétrica.'
    ]
  },
  quiz:[
    {q:'Pela Lei de Ohm, se a tensão é 12 V e a resistência é 4 Ω, qual a corrente elétrica?', options:['3 A','48 A','0,33 A','16 A'], correct:0, explain:'I = V/R = 12/4 = 3 A.'},
    {q:'Em um curto-circuito, a resistência do circuito fica:', options:['Muito alta','Muito baixa','Igual a zero absoluto','Infinita'], correct:1, explain:'O curto cria um caminho de resistência muito baixa, elevando drasticamente a corrente.'},
    {q:'A potência elétrica dissipada em um resistor é dada por:', options:['P=V/I','P=V·I','P=I/V','P=V+I'], correct:1, explain:'A potência elétrica é o produto da tensão pela corrente: P=V·I.'},
    {q:'Qual a unidade de potência elétrica no SI?', options:['Volt','Ampère','Watt','Ohm'], correct:2, explain:'A unidade de potência é o Watt (W).'},
    {q:'Por que fiações sobrecarregadas são um risco de incêndio?', options:['A resistência do fio dissipa mais calor (efeito Joule) do que consegue perder para o ambiente','Porque a tensão se torna negativa','Porque o fio perde cor','Não há risco real'], correct:0, explain:'O excesso de corrente gera calor (P=R·I²) acima da capacidade de dissipação do fio, podendo inflamar o isolamento.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Circuito simples com lâmpada</h3>
      <canvas id="ohmCanvas" width="480" height="150" aria-label="Lâmpada acesa conforme a potência"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Tensão (V): <span class="val" id="oh-vv">12</span> V</label>
          <input type="range" id="oh-v" min="1" max="220" step="1" value="12"></div>
        <div class="control-row"><label>Resistência (R): <span class="val" id="oh-vr">6</span> Ω</label>
          <input type="range" id="oh-r" min="0.5" max="100" step="0.5" value="6"></div>
      </div>
      <div class="readout-grid" id="ohReadout"></div>
      <div class="status-box" id="ohStatus"></div>
    `;
    const cv=root.querySelector('#ohmCanvas'), ctx=cv.getContext('2d');
    const vS=root.querySelector('#oh-v'), rS=root.querySelector('#oh-r');
    let rafId=null, dots=[0,0.33,0.66];
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; }
    onSimCleanup(stopAnim);
    // caminho do fio: retângulo ao redor da lâmpada
    const path = [[60,120],[60,30],[420,30],[420,120],[60,120]];
    function pointOnPath(t){
      const total = path.length-1;
      const idx = Math.floor(t*total), f = (t*total)-idx;
      const a = path[clamp(idx,0,total-1)], b = path[clamp(idx+1,0,total-1)];
      return [lerp(a[0],b[0],f), lerp(a[1],b[1],f)];
    }
    function frame(){
      const V=parseFloat(vS.value), R=parseFloat(rS.value);
      root.querySelector('#oh-vv').textContent=V;
      root.querySelector('#oh-vr').textContent=R;
      const I = V/R, P = V*I;
      root.querySelector('#ohReadout').innerHTML =
        '<div class="readout"><div class="k">Corrente (I)</div><div class="v">'+fmt(I,2)+' A</div></div>'+
        '<div class="readout"><div class="k">Potência (P)</div><div class="v">'+fmt(P,1)+' W</div></div>';
      const st = root.querySelector('#ohStatus');
      const risco = P > 1500;
      st.className = risco ? 'status-box warn' : 'status-box ok';
      st.textContent = risco ? 'Potência muito alta — resistência baixa ou tensão alta demais, como em um curto-circuito: risco real de superaquecimento.' : 'Circuito dentro de valores típicos de uma instalação residencial simples.';
      ctx.clearRect(0,0,cv.width,cv.height);
      // fio
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=3;
      ctx.beginPath(); path.forEach((p,i)=>i===0?ctx.moveTo(p[0],p[1]):ctx.lineTo(p[0],p[1])); ctx.stroke();
      // corrente: pontos animados, velocidade proporcional a I
      const speed = clamp(I*0.0025, 0.001, 0.02);
      dots = dots.map(d=>(d+speed)%1);
      ctx.fillStyle = risco ? 'rgba(255,92,106,.9)' : 'rgba(79,140,255,.9)';
      dots.forEach(d=>{ const [x,y]=pointOnPath(d); ctx.beginPath(); ctx.arc(x,y,4,0,Math.PI*2); ctx.fill(); });
      // lâmpada com brilho pulsante
      const pulse = 1 + 0.08*Math.sin(performance.now()/120);
      const brightness = clamp((P/200)*pulse,0.05,1);
      const cx=240, cy=75, rad=35;
      const color = risco ? '255,92,106' : '255,182,72';
      ctx.beginPath(); ctx.arc(cx,cy,rad,0,Math.PI*2);
      ctx.fillStyle='rgba('+color+','+brightness.toFixed(2)+')'; ctx.fill();
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2; ctx.stroke();
      ctx.font='22px sans-serif'; ctx.fillText('💡', cx-14, cy+8);
      rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
  }
});

/* ---- 10. CIRCUITOS ELÉTRICOS ---- */
MODULES.push({
  id:'circuitos', num:10, implemented:true,
  title:'Circuitos Elétricos: Série e Paralelo',
  topicForAI:'Circuitos Elétricos — associação de resistores em série e em paralelo',
  formula:'Série: Req = R1+R2  |  Paralelo: 1/Req = 1/R1+1/R2',
  theory:{
    intro:'Resistores podem ser associados em série (um após o outro, mesma corrente em todos) ou em paralelo (mesma tensão em todos, correntes diferentes). Isso define a resistência equivalente do circuito.',
    analogy:'Luzes de Natal antigas eram ligadas em série (uma queima, todas apagam); já as tomadas de uma casa são ligadas em paralelo (cada aparelho funciona de forma independente).',
    formulas:[
      {
        title:'Associação em série',
        formula:'Req = R1 + R2 + ...',
        description:'Em série, os resistores formam um único caminho para a corrente, que é a mesma em todos eles; a resistência equivalente é simplesmente a soma das resistências individuais.',
        vars:[['Req','resistência equivalente (Ω)'],['R1, R2, ...','resistências individuais associadas em série (Ω)']],
        example:{
          statement:'Dois resistores de 10 Ω cada são ligados em série. Qual a resistência equivalente?',
          steps:['Req = R1 + R2','Req = 10 + 10'],
          result:'Req = 20 Ω.'
        }
      },
      {
        title:'Associação em paralelo',
        formula:'1/Req = 1/R1 + 1/R2 + ...',
        description:'Em paralelo, todos os resistores recebem a mesma tensão, mas a corrente se divide entre os ramos; o inverso da resistência equivalente é a soma dos inversos de cada resistência.',
        vars:[['Req','resistência equivalente (Ω)'],['R1, R2, ...','resistências individuais associadas em paralelo (Ω)']],
        example:{
          statement:'Dois resistores, R1=6 Ω e R2=3 Ω, são ligados em paralelo a uma fonte de 12 V. Qual a resistência equivalente e a corrente total?',
          steps:['1/Req = 1/R1 + 1/R2 = 1/6 + 1/3 = 1/6 + 2/6 = 3/6','Req = 2 Ω','Itotal = V/Req = 12/2'],
          result:'Req = 2 Ω — Corrente total = 6 A.'
        }
      }
    ],
    faqs:[
      {q:'Como somar resistores em série?', a:'Basta somar diretamente os valores: Req = R1 + R2 + ... A corrente é igual em todos os resistores da série.'},
      {q:'Como somar resistores em paralelo?', a:'O inverso da resistência equivalente é a soma dos inversos: 1/Req = 1/R1 + 1/R2 + ... A tensão é igual em todos os ramos.'},
      {q:'Por que instalações residenciais usam paralelo?', a:'Para que cada aparelho receba a tensão nominal da rede e funcione de forma independente — se um "queima", os outros continuam funcionando.'},
      {q:'Isso cai na prova?', a:'Sim, é um dos temas mais clássicos de eletricidade básica em concursos.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 3 — Eletromagnetismo. 10ª ed. Rio de Janeiro: LTC. Cap. 27 (Circuitos).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 3 — Eletromagnetismo. 5ª ed. São Paulo: Blucher. Cap. 4 (Circuitos de Corrente Contínua).'
    ]
  },
  quiz:[
    {q:'Em um circuito em série, a corrente elétrica em cada componente é:', options:['Diferente em cada um','A mesma em todos','Sempre zero','Depende da cor do fio'], correct:1, explain:'Em série, há um único caminho para a corrente, logo ela é igual em todos os componentes.'},
    {q:'Em um circuito em paralelo, a tensão em cada ramo é:', options:['Diferente','A mesma, igual à da fonte','Sempre zero','Soma das correntes'], correct:1, explain:'Todos os ramos em paralelo estão ligados aos mesmos dois nós, logo têm a mesma tensão.'},
    {q:'Dois resistores de 10 Ω cada em série. Qual a resistência equivalente?', options:['5 Ω','10 Ω','20 Ω','100 Ω'], correct:2, explain:'Req = R1+R2 = 10+10 = 20 Ω.'},
    {q:'Dois resistores de 10 Ω cada em paralelo. Qual a resistência equivalente?', options:['5 Ω','10 Ω','20 Ω','2 Ω'], correct:0, explain:'1/Req = 1/10+1/10 = 2/10 → Req = 5 Ω.'},
    {q:'Por que, em instalações residenciais, os aparelhos são ligados em paralelo e não em série?', options:['Para que todos recebam a mesma tensão e funcionem de forma independente','Para gastar mais energia','Para diminuir a tensão da rede','Não há motivo técnico'], correct:0, explain:'Em paralelo, cada aparelho opera na tensão nominal da rede, independentemente dos demais.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Associação de resistores</h3>
      <canvas id="circCanvas" width="480" height="150" aria-label="Resistores em série ou paralelo"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Configuração</label>
          <div class="seg" id="circSeg">
            <button data-c="serie">Série</button>
            <button data-c="paralelo">Paralelo</button>
          </div>
        </div>
        <div class="control-row"><label>R1: <span class="val" id="ci-vr1">10</span> Ω</label>
          <input type="range" id="ci-r1" min="1" max="100" step="1" value="10"></div>
        <div class="control-row"><label>R2: <span class="val" id="ci-vr2">20</span> Ω</label>
          <input type="range" id="ci-r2" min="1" max="100" step="1" value="20"></div>
        <div class="control-row"><label>Tensão da fonte (V): <span class="val" id="ci-vv">12</span> V</label>
          <input type="range" id="ci-v" min="1" max="220" step="1" value="12"></div>
      </div>
      <div class="readout-grid" id="ciReadout"></div>
      <div class="status-box ok" id="ciStatus"></div>
    `;
    const cv=root.querySelector('#circCanvas'), ctx=cv.getContext('2d');
    let config='serie';
    root.querySelector('#circSeg button[data-c="serie"]').classList.add('active');
    root.querySelector('#circSeg').addEventListener('click', e=>{
      const b=e.target.closest('button'); if(!b) return;
      config=b.dataset.c;
      root.querySelectorAll('#circSeg button').forEach(x=>x.classList.toggle('active', x===b));
      update();
    });
    const r1S=root.querySelector('#ci-r1'), r2S=root.querySelector('#ci-r2'), vS=root.querySelector('#ci-v');
    let rafId=null, dSerie=0, dPar1=0, dPar2=0;
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; }
    onSimCleanup(stopAnim);
    function update(){ /* valores recalculados a cada frame */ }
    function frame(){
      const R1=parseFloat(r1S.value), R2=parseFloat(r2S.value), V=parseFloat(vS.value);
      root.querySelector('#ci-vr1').textContent=R1;
      root.querySelector('#ci-vr2').textContent=R2;
      root.querySelector('#ci-vv').textContent=V;
      let Req, I1,I2,Itot;
      if(config==='serie'){ Req=R1+R2; Itot=V/Req; I1=Itot; I2=Itot; }
      else { Req=1/(1/R1+1/R2); Itot=V/Req; I1=V/R1; I2=V/R2; }
      root.querySelector('#ciReadout').innerHTML =
        '<div class="readout"><div class="k">Req</div><div class="v">'+fmt(Req,2)+' Ω</div></div>'+
        '<div class="readout"><div class="k">Corrente total</div><div class="v">'+fmt(Itot,2)+' A</div></div>'+
        '<div class="readout"><div class="k">Corrente em R1</div><div class="v">'+fmt(I1,2)+' A</div></div>'+
        '<div class="readout"><div class="k">Corrente em R2</div><div class="v">'+fmt(I2,2)+' A</div></div>';
      root.querySelector('#ciStatus').textContent = config==='serie'
        ? 'Em série, a mesma corrente ('+fmt(Itot,2)+' A) passa pelos dois resistores.'
        : 'Em paralelo, os dois resistores recebem a mesma tensão ('+V+' V), mas correntes diferentes.';

      ctx.clearRect(0,0,cv.width,cv.height);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.font='12px sans-serif'; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent');
      if(config==='serie'){
        ctx.strokeRect(60,65,150,20); ctx.strokeRect(260,65,150,20);
        ctx.beginPath(); ctx.moveTo(20,75); ctx.lineTo(60,75); ctx.moveTo(210,75); ctx.lineTo(260,75); ctx.moveTo(410,75); ctx.lineTo(460,75); ctx.stroke();
        ctx.fillText('R1', 120, 60); ctx.fillText('R2', 320, 60);
        dSerie = (dSerie + clamp(Itot*0.004,0.002,0.03)) % 1;
        for(let i=0;i<4;i++){
          const d = (dSerie + i*0.25) % 1;
          const x = 20 + d*440;
          ctx.fillStyle=accent; ctx.beginPath(); ctx.arc(x,75,3.5,0,Math.PI*2); ctx.fill();
        }
      } else {
        ctx.strokeRect(150,30,150,20); ctx.strokeRect(150,100,150,20);
        ctx.beginPath();
        ctx.moveTo(20,75); ctx.lineTo(150,75); ctx.moveTo(150,40); ctx.lineTo(150,110);
        ctx.moveTo(300,40); ctx.lineTo(300,110); ctx.moveTo(300,75); ctx.lineTo(460,75);
        ctx.stroke();
        ctx.fillText('R1', 210, 25); ctx.fillText('R2', 210, 125);
        dPar1 = (dPar1 + clamp(I1*0.004,0.002,0.03)) % 1;
        dPar2 = (dPar2 + clamp(I2*0.004,0.002,0.03)) % 1;
        const x1 = 150 + dPar1*150, x2 = 150 + dPar2*150;
        ctx.fillStyle=accent;
        ctx.beginPath(); ctx.arc(x1,40,3.5,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x2,110,3.5,0,Math.PI*2); ctx.fill();
      }
      rafId = requestAnimationFrame(frame);
    }
    [r1S,r2S,vS].forEach(s=>s.addEventListener('input', update));
    rafId = requestAnimationFrame(frame);
  }
});

/* ---- 11. ELETROSTÁTICA E ELETROMAGNETISMO ---- */
MODULES.push({
  id:'eletrostatica', num:11, implemented:true,
  title:'Eletrostática e Eletromagnetismo',
  topicForAI:'Eletrostática e Eletromagnetismo — Lei de Coulomb e campo magnético de eletroímãs',
  formula:'F = k·|q1·q2|/d²  (Coulomb, k≈9×10⁹ N·m²/C²)',
  theory:{
    intro:'Cargas elétricas de mesmo sinal se repelem, e de sinais opostos se atraem, com uma força que diminui rapidamente com a distância (Lei de Coulomb). Correntes elétricas também criam campos magnéticos, usados em eletroímãs.',
    analogy:'É parecido com dois ímãs: aproximar polos iguais custa força (repulsão), e polos opostos "grudam" sozinhos (atração) — com cargas elétricas funciona de forma semelhante.',
    formulas:[
      {
        title:'Lei de Coulomb',
        formula:'F = k·|q1·q2|/d²',
        description:'A força elétrica entre duas cargas pontuais é proporcional ao produto das cargas e inversamente proporcional ao quadrado da distância entre elas — a mesma estrutura matemática da Lei da Gravitação Universal de Newton.',
        vars:[['F','força elétrica entre as cargas (N)'],['k','constante eletrostática ≈ 9×10⁹ N·m²/C²'],['q1, q2','valores das cargas (Coulombs, C)'],['d','distância entre as cargas (m)']],
        example:{
          statement:'Duas cargas de 2 μC (2×10⁻⁶ C) cada estão separadas por 3 m. Qual a força elétrica entre elas?',
          steps:['F = k·|q1·q2|/d² = 9×10⁹ × (2×10⁻⁶×2×10⁻⁶) / 3²','F = 9×10⁹ × 4×10⁻¹² / 9'],
          result:'F = 0,004 N = 4 mN.'
        }
      },
      {
        title:'Campo magnético de um solenoide (eletroímã)',
        formula:'B = μ0·n·I',
        description:'Dentro de uma bobina (solenoide) percorrida por corrente, o campo magnético é proporcional ao número de espiras por unidade de comprimento e à corrente elétrica — por isso eletroímãs usam muitas espiras e correntes intensas para gerar campos fortes.',
        vars:[['B','intensidade do campo magnético (Tesla, T)'],['μ0','permeabilidade magnética do vácuo ≈ 4π×10⁻⁷ T·m/A'],['n','número de espiras por metro de comprimento da bobina'],['I','corrente elétrica (A)']]
      }
    ],
    faqs:[
      {q:'Cargas de mesmo sinal se atraem ou repelem?', a:'Se repelem. Cargas de sinais opostos (uma positiva e uma negativa) se atraem.'},
      {q:'O que acontece com a força elétrica se a distância dobra?', a:'Ela cai para 1/4 do valor original, pois a Lei de Coulomb tem o quadrado da distância no denominador.'},
      {q:'O que é um eletroímã?', a:'É um dispositivo que cria um campo magnético pela passagem de corrente elétrica por uma bobina; quanto maior a corrente e o número de espiras, mais forte o campo.'},
      {q:'Isso cai na prova?', a:'Aparece com menor frequência que hidráulica, mas ainda é cobrado em concursos de bombeiro, especialmente a Lei de Coulomb.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 3 — Eletromagnetismo. 10ª ed. Rio de Janeiro: LTC. Cap. 22 (Campos Elétricos) e Cap. 29 (Campos Magnéticos Gerados por Correntes).',
      'YOUNG, H. D.; FREEDMAN, R. A. <i>Física III — Eletromagnetismo</i>. 14ª ed. São Paulo: Pearson. Cap. 21 (Carga Elétrica e Campo Elétrico) e Cap. 28 (Fontes de Campo Magnético).'
    ]
  },
  quiz:[
    {q:'Duas cargas de sinais opostos se:', options:['Repelem','Atraem','Não interagem','Se anulam instantaneamente'], correct:1, explain:'Cargas de sinais diferentes sempre se atraem.'},
    {q:'Se a distância entre duas cargas dobra, a força elétrica entre elas:', options:['Dobra','Cai pela metade','Cai para 1/4','Não muda'], correct:2, explain:'F ∝ 1/d²: dobrando d, a força cai para 1/4 do valor original.'},
    {q:'O que determina a intensidade do campo magnético de um eletroímã, de forma simplificada?', options:['Apenas a cor do fio','A corrente elétrica e o número de espiras da bobina','Apenas o comprimento do fio','A temperatura ambiente'], correct:1, explain:'Quanto maior a corrente e mais espiras na bobina, mais intenso o campo magnético gerado.'},
    {q:'A unidade de carga elétrica no SI é:', options:['Ampère','Volt','Coulomb','Ohm'], correct:2, explain:'A carga elétrica é medida em Coulombs (C).'},
    {q:'Cargas de mesmo sinal, ambas positivas por exemplo, se:', options:['Atraem','Repelem','Ficam neutras','Trocam elétrons imediatamente'], correct:1, explain:'Cargas de mesmo sinal sempre se repelem.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Duas cargas elétricas</h3>
      <canvas id="coulombCanvas" width="480" height="140" aria-label="Duas cargas elétricas se atraindo ou repelindo"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Carga 1</label>
          <div class="seg" id="q1Seg"><button data-s="1">Positiva</button><button data-s="-1">Negativa</button></div></div>
        <div class="control-row"><label>Carga 2</label>
          <div class="seg" id="q2Seg"><button data-s="1">Positiva</button><button data-s="-1">Negativa</button></div></div>
        <div class="control-row"><label>Distância (d): <span class="val" id="co-vd">2</span> m</label>
          <input type="range" id="co-d" min="0.5" max="10" step="0.5" value="2"></div>
        <button class="btn btn-primary" id="coRelease" style="align-self:flex-start;">▶ Soltar as cargas</button>
      </div>
      <div class="readout-grid" id="coReadout"></div>
      <div class="status-box ok" id="coStatus"></div>

      <h3 style="margin-top:22px;">Eletroímã</h3>
      <div class="sim-controls">
        <div class="control-row"><label>Corrente: <span class="val" id="em-vi">2</span> A</label>
          <input type="range" id="em-i" min="0.5" max="10" step="0.5" value="2"></div>
        <div class="control-row"><label>Número de espiras: <span class="val" id="em-vn">100</span></label>
          <input type="range" id="em-n" min="10" max="500" step="10" value="100"></div>
      </div>
      <div class="status-box" id="emStatus"></div>
    `;
    const cv=root.querySelector('#coulombCanvas'), ctx=cv.getContext('2d');
    let s1=1, s2=-1;
    root.querySelector('#q1Seg button[data-s="1"]').classList.add('active');
    root.querySelector('#q2Seg button[data-s="-1"]').classList.add('active');
    const releaseBtn = root.querySelector('#coRelease');
    let px1=140, px2=340, vel1=0, vel2=0, released=false, rafId=null;
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; released=false; vel1=0; vel2=0; releaseBtn.textContent='▶ Soltar as cargas'; }
    onSimCleanup(stopAnim);
    function resetPositions(){ px1=140; px2=340; }
    root.querySelector('#q1Seg').addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b)return; s1=parseFloat(b.dataset.s); root.querySelectorAll('#q1Seg button').forEach(x=>x.classList.toggle('active',x===b)); stopAnim(); resetPositions(); draw(); });
    root.querySelector('#q2Seg').addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b)return; s2=parseFloat(b.dataset.s); root.querySelectorAll('#q2Seg button').forEach(x=>x.classList.toggle('active',x===b)); stopAnim(); resetPositions(); draw(); });
    const dS=root.querySelector('#co-d');
    const k=9e9, q=1e-6; // carga fixa de 1 micro-Coulomb para fins didáticos
    releaseBtn.addEventListener('click', ()=>{
      if(released){ stopAnim(); resetPositions(); draw(); return; }
      released = true; releaseBtn.textContent='↺ Reposicionar';
      function step(){
        const d = Math.max(Math.abs(px2-px1),20);
        const atracao = (s1*s2) < 0;
        const accel = clamp(3000/(d*d), 0.02, 2) * (atracao ? 1 : -1);
        vel1 -= accel*0.5; vel2 += accel*0.5;
        vel1*=0.995; vel2*=0.995;
        px1 += vel1; px2 += vel2;
        px1 = clamp(px1, 40, 440); px2 = clamp(px2, 40, 440);
        draw();
        if(Math.abs(px2-px1) > 24 && Math.abs(px2-px1) < 420){ rafId = requestAnimationFrame(step); }
        else { rafId=null; }
      }
      rafId = requestAnimationFrame(step);
    });
    function draw(){
      const atracao = (s1*s2) < 0;
      const dReal = parseFloat(dS.value);
      root.querySelector('#co-vd').textContent = dReal;
      const F = k*q*q/(dReal*dReal);
      root.querySelector('#coReadout').innerHTML =
        '<div class="readout"><div class="k">Força (F)</div><div class="v">'+fmt(F,3)+' N</div></div>';
      root.querySelector('#coStatus').textContent = (released ? '▶ ' : '') + (atracao ? 'Cargas de sinais opostos: força de ATRAÇÃO' + (released?' — observe-as se aproximando.':'.') : 'Cargas de mesmo sinal: força de REPULSÃO' + (released?' — observe-as se afastando.':'.'));
      ctx.clearRect(0,0,cv.width,cv.height);
      const cy=70, x1=px1, x2=px2;
      ctx.font='26px sans-serif';
      ctx.fillText(s1>0?'⊕':'⊖', x1-13, cy+9);
      ctx.fillText(s2>0?'⊕':'⊖', x2-13, cy+9);
      ctx.strokeStyle = atracao ? getComputedStyle(document.documentElement).getPropertyValue('--good') : getComputedStyle(document.documentElement).getPropertyValue('--danger');
      ctx.lineWidth=2;
      const arrowDir = atracao ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(x1+20, cy-30); ctx.lineTo(x1+20+arrowDir*20, cy-30); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x2-20, cy-30); ctx.lineTo(x2-20-arrowDir*20, cy-30); ctx.stroke();
    }
    dS.addEventListener('input', draw); draw();

    const iS=root.querySelector('#em-i'), nS=root.querySelector('#em-n');
    function updateEm(){
      const I=parseFloat(iS.value), n=parseFloat(nS.value);
      root.querySelector('#em-vi').textContent=I;
      root.querySelector('#em-vn').textContent=n;
      const campoRelativo = (I*n)/1000;
      root.querySelector('#emStatus').textContent = 'Intensidade relativa do campo magnético ∝ '+fmt(campoRelativo,2)+' (aumenta com a corrente e o número de espiras).';
    }
    [iS,nS].forEach(s=>s.addEventListener('input', updateEm)); updateEm();
  }
});

/* ---- 12. ÓPTICA ---- */
MODULES.push({
  id:'optica', num:12, implemented:true,
  title:'Óptica: Espelhos e Lentes',
  topicForAI:'Óptica Geométrica — equação de espelhos/lentes, formação e classificação de imagens',
  formula:'1/f = 1/do + 1/di   |   m = −di/do',
  theory:{
    intro:'Espelhos e lentes formam imagens a partir da reflexão ou refração da luz. A posição e o tipo de imagem — real/virtual, direita/invertida, ampliada/reduzida — dependem da distância do objeto e da distância focal.',
    analogy:'Lanternas e faróis de viaturas usam espelhos parabólicos para concentrar a luz; óculos de proteção e máscaras usam lentes para corrigir ou proteger a visão.',
    formulas:[
      {
        title:'Equação dos pontos conjugados (Gauss)',
        formula:'1/f = 1/do + 1/di',
        description:'Relaciona a distância focal de um espelho ou lente com a distância do objeto e a distância em que a imagem se forma. Convenção usual: di positivo indica imagem real; di negativo indica imagem virtual.',
        vars:[['f','distância focal (cm)'],['do','distância do objeto até a lente/espelho (cm)'],['di','distância da imagem (cm)']],
        example:{
          statement:'Uma lente convergente tem f=10 cm. Um objeto é colocado a do=15 cm. Onde se forma a imagem?',
          steps:['1/f = 1/do + 1/di → 1/di = 1/10 − 1/15 = (3−2)/30 = 1/30'],
          result:'di = 30 cm (imagem real, pois di é positivo).'
        }
      },
      {
        title:'Ampliação linear transversal',
        formula:'m = −di/do',
        description:'Indica o quanto a imagem é maior ou menor que o objeto, e sua orientação: |m|>1 é ampliada, |m|<1 é reduzida; m negativo indica imagem invertida, m positivo indica imagem direita.',
        vars:[['m','ampliação (sem unidade)'],['di','distância da imagem (cm)'],['do','distância do objeto (cm)']],
        example:{
          statement:'Com do=15 cm e di=30 cm (exemplo anterior), qual a ampliação da imagem?',
          steps:['m = −di/do','m = −30/15 = −2'],
          result:'m = −2: imagem invertida e ampliada 2 vezes.'
        }
      }
    ],
    faqs:[
      {q:'O que é imagem real e imagem virtual?', a:'Imagem real se forma onde os raios de luz realmente se cruzam, podendo ser projetada em uma tela; imagem virtual é formada pelo prolongamento dos raios, e não pode ser projetada.'},
      {q:'Espelho côncavo e convexo: qual a diferença?', a:'O côncavo pode formar imagens reais ou virtuais, dependendo da posição do objeto; o convexo, como em retrovisores, sempre forma imagens virtuais, direitas e reduzidas, com campo de visão maior.'},
      {q:'O que representa "f" na equação dos espelhos e lentes?', a:'A distância focal, que depende da curvatura do espelho/lente e define onde os raios paralelos convergem (ou parecem divergir).'},
      {q:'Isso cai na prova?', a:'Aparece com menor frequência, mas é cobrado principalmente sobre reflexão, refração e tipos de imagem.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 4 — Óptica e Física Moderna. 10ª ed. Rio de Janeiro: LTC. Cap. 34 (Imagens).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 4 — Ótica, Relatividade, Física Quântica. 2ª ed. São Paulo: Blucher. Cap. 1 (Óptica Geométrica).'
    ]
  },
  quiz:[
    {q:'Uma lente convergente forma, para um objeto além do ponto focal, uma imagem geralmente:', options:['Virtual e direita','Real e invertida','Sempre do mesmo tamanho do objeto','Nunca se forma'], correct:1, explain:'Para objetos além do foco em lentes convergentes, a imagem é real e invertida.'},
    {q:'Um espelho convexo, como os usados em retrovisores, forma imagens:', options:['Reais e ampliadas','Virtuais e reduzidas','Invertidas e reais','Não forma imagem'], correct:1, explain:'O espelho convexo sempre forma imagens virtuais, direitas e reduzidas.'},
    {q:'Na equação 1/f = 1/do + 1/di, o que representa "f"?', options:['A distância focal','A distância do objeto','A distância da imagem','A altura do objeto'], correct:0, explain:'"f" é a distância focal do espelho ou lente.'},
    {q:'Qual fenômeno óptico explica a formação de imagem em um espelho plano?', options:['Refração','Reflexão','Difração','Polarização'], correct:1, explain:'Espelhos formam imagem por reflexão da luz.'},
    {q:'Lentes divergentes sempre formam imagens:', options:['Reais e invertidas','Virtuais, direitas e reduzidas','Ampliadas e reais','Fora do eixo óptico'], correct:1, explain:'Lentes divergentes sempre produzem imagens virtuais, direitas e menores que o objeto.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Lente convergente</h3>
      <canvas id="opCanvas" width="480" height="160" aria-label="Formação de imagem por lente"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Distância focal (f): <span class="val" id="op-vf">10</span> cm</label>
          <input type="range" id="op-f" min="2" max="30" step="1" value="10"></div>
        <div class="control-row"><label>Distância do objeto (do): <span class="val" id="op-vo">25</span> cm</label>
          <input type="range" id="op-o" min="1" max="60" step="1" value="25"></div>
      </div>
      <div class="readout-grid" id="opReadout"></div>
      <div class="status-box ok" id="opStatus"></div>
    `;
    const cv=root.querySelector('#opCanvas'), ctx=cv.getContext('2d');
    const fS=root.querySelector('#op-f'), oS=root.querySelector('#op-o');
    function update(){
      const f=parseFloat(fS.value), doo=parseFloat(oS.value);
      root.querySelector('#op-vf').textContent=f;
      root.querySelector('#op-vo').textContent=doo;
      const inv = (1/f) - (1/doo);
      const di = inv !== 0 ? 1/inv : Infinity;
      const m = -di/doo;
      let tipo;
      if(!isFinite(di)){ tipo='Imagem imprópria — objeto exatamente no foco, raios saem paralelos, imagem no infinito.'; }
      else if(di>0){ tipo = 'Imagem REAL e ' + (m<0?'INVERTIDA':'DIREITA') + (Math.abs(m)>1?', AMPLIADA.':', REDUZIDA.'); }
      else { tipo = 'Imagem VIRTUAL e DIREITA, ' + (Math.abs(m)>1?'AMPLIADA.':'REDUZIDA.'); }
      root.querySelector('#opReadout').innerHTML =
        '<div class="readout"><div class="k">Distância da imagem (di)</div><div class="v">'+(isFinite(di)?fmt(di,1)+' cm':'∞')+'</div></div>'+
        '<div class="readout"><div class="k">Ampliação (m)</div><div class="v">'+(isFinite(m)?fmt(m,2):'—')+'</div></div>';
      root.querySelector('#opStatus').textContent = tipo;

      ctx.clearRect(0,0,cv.width,cv.height);
      const axisY=80, lensX=240, scale=3, focalPx = f*scale*0.4;
      const border=getComputedStyle(document.documentElement).getPropertyValue('--border');
      const accent=getComputedStyle(document.documentElement).getPropertyValue('--accent');
      const good=getComputedStyle(document.documentElement).getPropertyValue('--good');
      const danger=getComputedStyle(document.documentElement).getPropertyValue('--danger');
      const warn=getComputedStyle(document.documentElement).getPropertyValue('--warn');
      const muted=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.strokeStyle=border; ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(10,axisY); ctx.lineTo(470,axisY); ctx.stroke();
      // pontos focais
      ctx.fillStyle=muted;
      ctx.beginPath(); ctx.arc(lensX-focalPx,axisY,2.5,0,Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(lensX+focalPx,axisY,2.5,0,Math.PI*2); ctx.fill();
      ctx.font='10px sans-serif'; ctx.fillText('F', lensX-focalPx-3, axisY+14); ctx.fillText('F', lensX+focalPx-3, axisY+14);
      ctx.lineWidth=3; ctx.strokeStyle=accent;
      ctx.beginPath(); ctx.moveTo(lensX,20); ctx.lineTo(lensX,140); ctx.stroke();
      const objX = clamp(lensX - doo*scale*0.4, 12, 470);
      const objTopY = axisY-30;
      // objeto
      ctx.strokeStyle=good; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(objX,axisY); ctx.lineTo(objX,objTopY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(objX-4,objTopY+6); ctx.lineTo(objX,objTopY); ctx.lineTo(objX+4,objTopY+6); ctx.stroke();

      if(isFinite(di)){
        const imgX = clamp(lensX + di*scale*0.4*Math.sign(di), 12, 470);
        const imgTopY = axisY - clamp(-30*m,-70,70);
        const real = di>0;
        const rayColor = real ? danger : warn;
        ctx.strokeStyle = rayColor; ctx.lineWidth=1.3;
        if(real) ctx.setLineDash([]); else ctx.setLineDash([4,3]);
        // Raio 1: paralelo ao eixo até a lente, depois (real) converge no foco-imagem / (virtual) extensão até a imagem
        ctx.beginPath(); ctx.moveTo(objX,objTopY); ctx.lineTo(lensX,objTopY); ctx.lineTo(imgX,imgTopY); ctx.stroke();
        // Raio 2: passa pelo centro da lente, sem desviar
        ctx.beginPath(); ctx.moveTo(objX,objTopY); ctx.lineTo(imgX,imgTopY); ctx.stroke();
        // Raio 3: passa pelo foco-objeto antes da lente, sai paralelo ao eixo até a lente
        ctx.beginPath(); ctx.moveTo(objX,objTopY); ctx.lineTo(lensX, axisY); ctx.lineTo(imgX, imgTopY); ctx.stroke();
        ctx.setLineDash([]);
        // imagem
        ctx.lineWidth=2;
        ctx.beginPath(); ctx.moveTo(imgX,axisY); ctx.lineTo(imgX,imgTopY); ctx.stroke();
        ctx.beginPath();
        const arrowUp = imgTopY < axisY;
        ctx.moveTo(imgX-4, imgTopY+(arrowUp?6:-6)); ctx.lineTo(imgX,imgTopY); ctx.lineTo(imgX+4, imgTopY+(arrowUp?6:-6)); ctx.stroke();
      }
      ctx.font='11px sans-serif'; ctx.fillStyle=muted;
      ctx.fillText('objeto', objX-14, objTopY-6); ctx.fillText('lente', lensX-12, 15);
    }
    [fS,oS].forEach(s=>s.addEventListener('input', update)); update();
  }
});

/* ---- 13. ONDULATÓRIA ---- */
MODULES.push({
  id:'ondulatoria', num:13, implemented:true,
  title:'Ondulatória',
  topicForAI:'Ondulatória — frequência, comprimento de onda, período e velocidade de propagação',
  formula:'v = λ·f   |   T = 1/f',
  theory:{
    intro:'Ondas transportam energia sem transportar matéria. A velocidade de propagação, a frequência e o comprimento de onda estão sempre relacionados pela equação fundamental da ondulatória.',
    analogy:'O rádio comunicador usado pelo bombeiro transmite por ondas eletromagnéticas: a frequência do canal define, junto com a velocidade da luz, o comprimento de onda do sinal.',
    formulas:[
      {
        title:'Equação fundamental da ondulatória',
        formula:'v = λ·f',
        description:'A velocidade de propagação de uma onda é o produto do comprimento de onda pela frequência. Para uma velocidade fixa (ex.: o som no ar), frequência e comprimento de onda variam de forma inversamente proporcional.',
        vars:[['v','velocidade de propagação (m/s)'],['λ','comprimento de onda (m)'],['f','frequência (Hz)']],
        example:{
          statement:'Uma onda sonora se propaga a 340 m/s com frequência de 170 Hz. Qual seu comprimento de onda?',
          steps:['v = λ·f → λ = v/f','λ = 340/170'],
          result:'λ = 2 m.'
        }
      },
      {
        title:'Período',
        formula:'T = 1/f',
        description:'O período é o tempo necessário para completar uma oscilação, e é o inverso da frequência.',
        vars:[['T','período (s)'],['f','frequência (Hz)']],
        example:{
          statement:'Para a mesma onda sonora de 170 Hz, qual o seu período?',
          steps:['T = 1/f','T = 1/170 ≈ 0,0059 s'],
          result:'T ≈ 5,9 ms.'
        }
      }
    ],
    faqs:[
      {q:'O que é frequência de uma onda?', a:'É o número de oscilações completas realizadas por segundo, medida em Hertz (Hz).'},
      {q:'O que é comprimento de onda?', a:'É a distância entre dois pontos equivalentes consecutivos da onda, por exemplo, entre duas cristas.'},
      {q:'Como frequência e comprimento de onda se relacionam, para uma velocidade fixa?', a:'São inversamente proporcionais: se a frequência aumenta, o comprimento de onda diminui, mantendo v=λ·f constante.'},
      {q:'Isso cai na prova?', a:'Aparece com menor frequência, geralmente em questões conceituais básicas sobre ondas.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 16 (Ondas I).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2. 5ª ed. São Paulo: Blucher. Cap. 10 (Ondas).'
    ]
  },
  quiz:[
    {q:'A relação fundamental entre velocidade, frequência e comprimento de onda é:', options:['v=λ/f','v=λ·f','v=f/λ','v=λ+f'], correct:1, explain:'A equação fundamental da ondulatória é v=λ·f.'},
    {q:'Se a frequência de uma onda aumenta e a velocidade permanece constante, o comprimento de onda:', options:['Aumenta','Diminui','Permanece igual','Se torna infinito'], correct:1, explain:'Como v=λ·f é constante, se f aumenta, λ deve diminuir.'},
    {q:'Ondas de rádio usadas em comunicação de bombeiros se propagam:', options:['Apenas no vácuo','No ar e no vácuo, pois são ondas eletromagnéticas','Apenas em meios sólidos','Não se propagam'], correct:1, explain:'Ondas eletromagnéticas não precisam de meio material, propagando-se também no vácuo.'},
    {q:'O número de oscilações completas por segundo de uma onda é chamado de:', options:['Amplitude','Frequência','Período','Comprimento de onda'], correct:1, explain:'Frequência é o número de oscilações por segundo, em Hertz.'},
    {q:'O período (T) de uma onda se relaciona com a frequência (f) por:', options:['T=f','T=1/f','T=f²','T=2f'], correct:1, explain:'Período e frequência são inversamente proporcionais: T=1/f.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Onda em uma corda</h3>
      <canvas id="ondaCanvas" width="480" height="150" aria-label="Onda senoidal"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Velocidade de propagação (v): <span class="val" id="on-vv">8</span> m/s</label>
          <input type="range" id="on-v" min="1" max="20" step="1" value="8"></div>
        <div class="control-row"><label>Frequência (f): <span class="val" id="on-vf">2</span> Hz</label>
          <input type="range" id="on-f" min="0.5" max="10" step="0.5" value="2"></div>
      </div>
      <div class="readout-grid" id="onReadout"></div>
    `;
    const cv=root.querySelector('#ondaCanvas'), ctx=cv.getContext('2d');
    const vS=root.querySelector('#on-v'), fS=root.querySelector('#on-f');
    let phase=0, rafId=null, lastTs=null;
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; lastTs=null; }
    onSimCleanup(stopAnim);
    function frame(ts){
      if(lastTs===null) lastTs=ts;
      const dt=(ts-lastTs)/1000; lastTs=ts;
      const v=parseFloat(vS.value), f=parseFloat(fS.value);
      root.querySelector('#on-vv').textContent=v;
      root.querySelector('#on-vf').textContent=f;
      const lambda = v/f, T = 1/f;
      root.querySelector('#onReadout').innerHTML =
        '<div class="readout"><div class="k">Comprimento de onda (λ)</div><div class="v">'+fmt(lambda,2)+' m</div></div>'+
        '<div class="readout"><div class="k">Período (T)</div><div class="v">'+fmt(T,2)+' s</div></div>';
      ctx.clearRect(0,0,cv.width,cv.height);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--accent'); ctx.lineWidth=2.5;
      ctx.beginPath();
      const amp=40, midY=75, pxPerM = 40;
      const pxWavelength = clamp(lambda*pxPerM, 10, 2000);
      phase += dt * v * (2*Math.PI/pxWavelength) * pxPerM * 0.6; // avança a fase proporcional à velocidade
      for(let x=0;x<=460;x++){
        const y = midY + amp*Math.sin(2*Math.PI*x/pxWavelength - phase);
        if(x===0) ctx.moveTo(x+10,y); else ctx.lineTo(x+10,y);
      }
      ctx.stroke();
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border');
      ctx.beginPath(); ctx.moveTo(10,midY); ctx.lineTo(470,midY); ctx.stroke();
      rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
  }
});

/* ---- 14. ACÚSTICA ---- */
MODULES.push({
  id:'acustica', num:14, implemented:true,
  title:'Acústica e Efeito Doppler',
  topicForAI:'Acústica — altura, intensidade sonora e Efeito Doppler (sirenes)',
  formula:"f' = f·v_som/(v_som ∓ v_fonte)   (v_som ≈ 340 m/s)",
  theory:{
    intro:'O som é uma onda mecânica que precisa de um meio material para se propagar. Sua frequência determina a altura (grave/agudo) e sua amplitude está ligada à intensidade (volume).',
    analogy:'A sirene de uma viatura parece mais aguda quando ela se aproxima de você e mais grave quando se afasta — esse é o Efeito Doppler, muito perceptível em deslocamentos de emergência.',
    formulas:[
      {
        title:'Efeito Doppler (fonte em movimento, observador parado)',
        formula:"f' = f·v_som/(v_som ∓ v_fonte)",
        description:'Usa-se o sinal "−" no denominador quando a fonte se aproxima (frequência percebida aumenta) e o sinal "+" quando a fonte se afasta (frequência percebida diminui). O observador e o meio (ar) são considerados parados nesta versão simplificada.',
        vars:[['f','frequência emitida pela fonte (Hz)'],["f'",'frequência percebida pelo observador (Hz)'],['v_som','velocidade do som no ar ≈ 340 m/s'],['v_fonte','velocidade da fonte sonora (m/s)']],
        example:{
          statement:'Uma viatura emite sirene de 500 Hz. Qual a frequência percebida quando ela se aproxima a 30 m/s, e quando se afasta na mesma velocidade?',
          steps:["Aproximando: f' = f·v_som/(v_som − v_fonte) = 500×340/(340−30) = 500×340/310 ≈ 548 Hz","Afastando: f' = f·v_som/(v_som + v_fonte) = 500×340/(340+30) = 500×340/370 ≈ 459 Hz"],
          result:"Aproximando-se: ≈548 Hz (mais agudo). Afastando-se: ≈459 Hz (mais grave)."
        }
      }
    ],
    faqs:[
      {q:'O que determina se um som é grave ou agudo?', a:'A frequência: sons de alta frequência são agudos, e de baixa frequência são graves.'},
      {q:'Por que a sirene muda de tom quando a viatura passa por você?', a:'Pelo Efeito Doppler: ao se aproximar, as frentes de onda chegam mais "comprimidas" (frequência percebida maior); ao se afastar, chegam mais "espaçadas" (frequência percebida menor).'},
      {q:'O som se propaga no vácuo?', a:'Não. Diferente da luz, o som é uma onda mecânica e precisa de um meio material (ar, água, sólido) para se propagar.'},
      {q:'Isso cai na prova?', a:'O Efeito Doppler é o ponto mais cobrado desse tema, justamente pela ligação direta com sirenes de viaturas.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 17 (Ondas II — Efeito Doppler).',
      'YOUNG, H. D.; FREEDMAN, R. A. <i>Física II — Termodinâmica e Ondas</i>. 14ª ed. São Paulo: Pearson. Cap. 16 (Som e Audição).'
    ]
  },
  quiz:[
    {q:'A "altura" (agudo/grave) de um som está relacionada a:', options:['Sua intensidade','Sua frequência','Seu timbre','Sua velocidade'], correct:1, explain:'A frequência da onda sonora define se o som é agudo (alta frequência) ou grave (baixa frequência).'},
    {q:'O Efeito Doppler explica por que a sirene de uma viatura parece:', options:['Mudar de tom conforme ela se aproxima ou se afasta','Ficar sempre no mesmo tom','Desaparecer instantaneamente','Ficar mais grave ao se aproximar'], correct:0, explain:'O Efeito Doppler causa a variação perceptível de frequência conforme a fonte se aproxima ou se afasta.'},
    {q:'Quando a fonte sonora se aproxima do observador, a frequência percebida:', options:['Diminui','Aumenta','Não muda','Vira zero'], correct:1, explain:'A aproximação "comprime" as ondas, aumentando a frequência percebida (som mais agudo).'},
    {q:'A intensidade sonora é geralmente medida em:', options:['Hertz','Decibéis (dB)','Metros','Newtons'], correct:1, explain:'Intensidade sonora (volume percebido) é medida em decibéis (dB).'},
    {q:'O som necessita de qual tipo de meio para se propagar?', options:['Material (sólido, líquido ou gasoso)','Apenas vácuo','Nenhum meio','Apenas luz'], correct:0, explain:'Sendo uma onda mecânica, o som precisa de um meio material para se propagar, diferente da luz.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Sirene da viatura (Efeito Doppler)</h3>
      <div class="sim-controls">
        <div class="control-row"><label>Frequência emitida (f): <span class="val" id="ac-vf">600</span> Hz</label>
          <input type="range" id="ac-f" min="200" max="2000" step="50" value="600"></div>
        <div class="control-row"><label>Velocidade da viatura: <span class="val" id="ac-vs">20</span> m/s</label>
          <input type="range" id="ac-s" min="0" max="40" step="1" value="20"></div>
        <div class="control-row"><label>Movimento</label>
          <div class="seg" id="acSeg"><button data-m="aprox">Aproximando</button><button data-m="afasta">Afastando</button></div></div>
      </div>
      <canvas id="acCanvas" width="480" height="130" aria-label="Viatura se movendo com frentes de onda sonora"></canvas>
      <div class="readout-grid" id="acReadout"></div>
      <div class="status-box ok" id="acStatus"></div>
    `;
    const fS=root.querySelector('#ac-f'), sS=root.querySelector('#ac-s');
    const V_SOM = 340;
    let mov='aprox';
    root.querySelector('#acSeg button[data-m="aprox"]').classList.add('active');
    root.querySelector('#acSeg').addEventListener('click', e=>{
      const b=e.target.closest('button'); if(!b) return;
      mov=b.dataset.m;
      root.querySelectorAll('#acSeg button').forEach(x=>x.classList.toggle('active', x===b));
      carX = mov==='aprox' ? 20 : 440;
      wavefronts = [];
    });
    const cv = root.querySelector('#acCanvas'), ctx = cv.getContext('2d');
    const obsX = 460, obsY = 65;
    let carX = 20, wavefronts = [], rafId=null, lastEmit=0;
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; }
    onSimCleanup(stopAnim);
    function update(){
      const f=parseFloat(fS.value), vf=parseFloat(sS.value);
      root.querySelector('#ac-vf').textContent=f;
      root.querySelector('#ac-vs').textContent=vf;
      const fPercebida = mov==='aprox' ? f*(V_SOM/(V_SOM-vf)) : f*(V_SOM/(V_SOM+vf));
      root.querySelector('#acReadout').innerHTML =
        '<div class="readout"><div class="k">Frequência percebida</div><div class="v">'+fmt(fPercebida,0)+' Hz</div></div>';
      root.querySelector('#acStatus').textContent = mov==='aprox'
        ? 'A viatura se aproxima: o som é percebido mais AGUDO ('+fmt(fPercebida,0)+' Hz, acima dos '+f+' Hz emitidos).'
        : 'A viatura se afasta: o som é percebido mais GRAVE ('+fmt(fPercebida,0)+' Hz, abaixo dos '+f+' Hz emitidos).';
      return {f,vf};
    }
    [fS,sS].forEach(s=>s.addEventListener('input', update));
    function frame(ts){
      const {f,vf} = update();
      const dirSign = mov==='aprox' ? 1 : -1;
      const carSpeedPx = clamp(vf*0.12, 0.3, 6);
      carX += dirSign*carSpeedPx*0.6;
      if(carX>470 || carX<10){ carX = mov==='aprox'?20:440; wavefronts=[]; }
      // emite uma frente de onda periodicamente (frequência visual proporcional a f, limitada)
      if(ts - lastEmit > clamp(500 - f/6, 60, 480)){ wavefronts.push({x:carX, r:0}); lastEmit = ts; }
      wavefronts = wavefronts.filter(w=>w.r<300).map(w=>({x:w.x, r:w.r + 2.2}));
      ctx.clearRect(0,0,cv.width,cv.height);
      const border=getComputedStyle(document.documentElement).getPropertyValue('--border');
      ctx.strokeStyle=border; ctx.lineWidth=1;
      wavefronts.forEach(w=>{
        ctx.globalAlpha = clamp(1-w.r/300,0.05,0.6);
        ctx.beginPath(); ctx.arc(w.x,65,w.r,0,Math.PI*2); ctx.stroke();
      });
      ctx.globalAlpha=1;
      ctx.font='26px sans-serif'; ctx.fillText('🚨', carX-13, 73);
      ctx.font='22px sans-serif'; ctx.fillText('🧑', obsX-11, 73);
      ctx.font='11px sans-serif'; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      ctx.fillText('observador', obsX-24, 95);
      rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
  }
});

/* ---- 15. OSCILAÇÕES E PÊNDULO SIMPLES ---- */
MODULES.push({
  id:'oscilacoes', num:15, implemented:true,
  title:'Oscilações e Pêndulo Simples',
  topicForAI:'Oscilações — período do pêndulo simples e conservação de energia mecânica',
  formula:'T = 2π·√(L/g)',
  theory:{
    intro:'Um pêndulo simples oscila com um período que depende apenas do comprimento do fio e da gravidade local — não depende da massa nem, para pequenas amplitudes, da amplitude do movimento.',
    analogy:'Uma corda de resgate com uma pessoa presa na ponta, balançando, comporta-se de forma semelhante a um pêndulo, o que ajuda a prever seu movimento.',
    formulas:[
      {
        title:'Período do pêndulo simples',
        formula:'T = 2π·√(L/g)',
        description:'Para pequenas oscilações, o período de um pêndulo simples não depende da massa nem da amplitude — apenas do comprimento do fio e da gravidade local.',
        vars:[['T','período de oscilação (s)'],['L','comprimento do fio/corda (m)'],['g','aceleração da gravidade local (m/s²)']],
        example:{
          statement:'Uma corda de 1 m de comprimento balança como um pêndulo na Terra (g=10 m/s²). Qual o período de oscilação?',
          steps:['T = 2π·√(L/g) = 2π·√(1/10) = 2π×0,316'],
          result:'T ≈ 1,99 s (praticamente 2 segundos por oscilação completa).'
        }
      },
      {
        title:'Conservação da energia mecânica',
        formula:'Em = Ec + Ep = constante',
        description:'Sem atrito, a energia mecânica total do pêndulo se conserva: no ponto mais alto (extremos), toda a energia é potencial (Ec=0); no ponto mais baixo, toda a energia é cinética (Ep mínima) e a velocidade é máxima.',
        vars:[['Em','energia mecânica total (J)'],['Ec','energia cinética, Ec=½·m·v² (J)'],['Ep','energia potencial gravitacional, Ep=m·g·h (J)']]
      }
    ],
    faqs:[
      {q:'O período do pêndulo depende da massa?', a:'Não. Para pequenas oscilações, o período depende apenas do comprimento do fio (L) e da aceleração da gravidade (g), não da massa do corpo.'},
      {q:'O que acontece com o período em locais de gravidade menor, como a Lua?', a:'O período aumenta, pois T é inversamente proporcional à raiz quadrada de g — com g menor, o pêndulo oscila mais devagar.'},
      {q:'O que se conserva durante a oscilação, sem atrito?', a:'A energia mecânica total (cinética + potencial) se conserva; a potencial é máxima nos extremos e a cinética é máxima no ponto mais baixo.'},
      {q:'Isso cai na prova?', a:'Aparece com menor frequência, em geral em questões conceituais sobre o período do pêndulo.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 2 — Gravitação, Ondas e Termodinâmica. 10ª ed. Rio de Janeiro: LTC. Cap. 15 (Oscilações).',
      'MOYSÉS NUSSENZVEIG, H. <i>Curso de Física Básica</i>, vol. 2. 5ª ed. São Paulo: Blucher. Cap. 4 (Movimento Harmônico Simples).'
    ]
  },
  quiz:[
    {q:'O período de um pêndulo simples depende de:', options:['Da massa do pêndulo','Do comprimento do fio e da gravidade local','Apenas da amplitude','Da cor do fio'], correct:1, explain:'T=2π√(L/g) depende apenas de L e g, não da massa.'},
    {q:'Se o comprimento do pêndulo aumenta, o período:', options:['Diminui','Aumenta','Não muda','Vira negativo'], correct:1, explain:'T é proporcional à raiz quadrada de L: aumentando L, o período aumenta.'},
    {q:'Na Lua, onde a gravidade é menor que na Terra, um mesmo pêndulo teria um período:', options:['Menor','Maior','Igual','Zero'], correct:1, explain:'T é inversamente proporcional à raiz de g; com g menor, o período é maior.'},
    {q:'Durante a oscilação de um pêndulo sem atrito, o que se conserva?', options:['Apenas a energia cinética','Apenas a energia potencial','A energia mecânica total','Nada se conserva'], correct:2, explain:'A energia mecânica total (cinética + potencial) permanece constante na ausência de atrito.'},
    {q:'No ponto mais baixo da trajetória do pêndulo, a velocidade é:', options:['Mínima','Máxima','Zero','Igual à do ponto mais alto'], correct:1, explain:'No ponto mais baixo, toda a energia potencial se converteu em cinética, resultando na velocidade máxima.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Pêndulo simples</h3>
      <canvas id="pendCanvas" width="480" height="200" aria-label="Pêndulo simples oscilando"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Comprimento (L): <span class="val" id="pe-vl">2</span> m</label>
          <input type="range" id="pe-l" min="0.5" max="10" step="0.5" value="2"></div>
        <div class="control-row"><label>Gravidade local</label>
          <select id="pe-g">
            <option value="10">Terra (g≈10 m/s²)</option>
            <option value="1.6">Lua (g≈1,6 m/s²)</option>
            <option value="3.7">Marte (g≈3,7 m/s²)</option>
          </select>
        </div>
      </div>
      <div class="readout-grid" id="peReadout"></div>
    `;
    const cv=root.querySelector('#pendCanvas'), ctx=cv.getContext('2d');
    const lS=root.querySelector('#pe-l'), gS=root.querySelector('#pe-g');
    let elapsed=0, rafId=null, lastTs=null;
    const amplitude = Math.PI/6; // amplitude pequena (~30°), consistente com T=2π√(L/g)
    function stopAnim(){ if(rafId) cancelAnimationFrame(rafId); rafId=null; lastTs=null; }
    onSimCleanup(stopAnim);
    function frame(ts){
      if(lastTs===null) lastTs=ts;
      const dt=(ts-lastTs)/1000; lastTs=ts;
      const L=parseFloat(lS.value), g=parseFloat(gS.value);
      root.querySelector('#pe-vl').textContent=L;
      const T = 2*Math.PI*Math.sqrt(L/g);
      root.querySelector('#peReadout').innerHTML =
        '<div class="readout"><div class="k">Período (T)</div><div class="v">'+fmt(T,2)+' s</div></div>'+
        '<div class="readout"><div class="k">Frequência</div><div class="v">'+fmt(1/T,2)+' Hz</div></div>';
      elapsed += dt;
      const ang = amplitude * Math.cos(2*Math.PI*elapsed/T); // MHS: θ(t) = θ0·cos(2π t/T)
      ctx.clearRect(0,0,cv.width,cv.height);
      const pivotX=240, pivotY=20;
      const lenPx = clamp(L*15, 20, 160);
      const bobX = pivotX + lenPx*Math.sin(ang), bobY = pivotY + lenPx*Math.cos(ang);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(pivotX,pivotY); ctx.lineTo(bobX,bobY); ctx.stroke();
      // arco da trajetória
      ctx.setLineDash([3,4]);
      ctx.beginPath(); ctx.arc(pivotX,pivotY,lenPx, Math.PI/2-amplitude, Math.PI/2+amplitude); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(pivotX,pivotY,4,0,Math.PI*2); ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted'); ctx.fill();
      ctx.beginPath(); ctx.arc(bobX,bobY,14,0,Math.PI*2); ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--accent'); ctx.fill();
      rafId = requestAnimationFrame(frame);
    }
    [lS,gS].forEach(s=>s.addEventListener('input', ()=>{ elapsed=0; }));
    rafId = requestAnimationFrame(frame);
  }
});

/* ---- 16. FÍSICA MODERNA ---- */
MODULES.push({
  id:'fisica-moderna', num:16, implemented:true,
  title:'Física Moderna',
  topicForAI:'Física Moderna — efeito fotoelétrico e decaimento radioativo (meia-vida)',
  formula:'Ec = h·f − W   |   N = N0·(1/2)^(t/T)',
  theory:{
    intro:'O efeito fotoelétrico mostra que a luz pode arrancar elétrons de um metal, desde que sua frequência seja suficiente. Já o decaimento radioativo descreve como a quantidade de material radioativo diminui pela metade a cada "meia-vida".',
    analogy:'Em acidentes envolvendo materiais radioativos, conhecer a meia-vida ajuda as equipes a estimar por quanto tempo uma área permanecerá perigosa.',
    formulas:[
      {
        title:'Efeito fotoelétrico (equação de Einstein)',
        formula:'Ec = h·f − W',
        description:'A energia cinética máxima de um elétron ejetado é a energia do fóton incidente (h·f) menos a função trabalho do material. Só há emissão de elétrons se h·f ≥ W; aumentar a intensidade da luz sem aumentar a frequência não provoca emissão, pois cada fóton continua com a mesma energia.',
        vars:[['Ec','energia cinética do elétron emitido (eV ou J)'],['h','constante de Planck (≈4,136×10⁻¹⁵ eV·s)'],['f','frequência da luz incidente (Hz)'],['W','função trabalho do material (eV)']],
        example:{
          statement:'Luz de frequência 9×10¹⁴ Hz incide sobre sódio (W≈2,3 eV). Qual a energia cinética máxima do elétron emitido?',
          steps:['Energia do fóton: h·f = 4,136×10⁻¹⁵ × 9×10¹⁴ ≈ 3,72 eV','Ec = h·f − W = 3,72 − 2,3'],
          result:'Ec ≈ 1,42 eV (há emissão, pois h·f > W).'
        }
      },
      {
        title:'Decaimento radioativo (meia-vida)',
        formula:'N = N0·(1/2)^(t/T)',
        description:'A cada intervalo de tempo igual a uma meia-vida (T), a quantidade de material radioativo cai pela metade. É uma decadência exponencial, independente da quantidade inicial.',
        vars:[['N','quantidade restante no instante t'],['N0','quantidade inicial'],['t','tempo decorrido'],['T','meia-vida do material (mesma unidade de t)']],
        example:{
          statement:'Uma amostra radioativa de 800 g tem meia-vida de 5 dias. Quanto restará após 15 dias?',
          steps:['Número de meias-vidas decorridas: n = t/T = 15/5 = 3','N = N0×(1/2)ⁿ = 800×(1/2)³ = 800/8'],
          result:'Restarão 100 g da amostra original.'
        }
      }
    ],
    faqs:[
      {q:'O que é a função trabalho de um material?', a:'É a energia mínima necessária para arrancar um elétron da superfície do material; a luz só provoca emissão se sua energia (h·f) for maior ou igual a esse valor.'},
      {q:'O que é meia-vida?', a:'É o tempo necessário para que metade dos núcleos de uma amostra radioativa decaia, se transformando em outro elemento/isótopo.'},
      {q:'Depois de duas meias-vidas, quanto sobra da amostra original?', a:'Sobra 1/4 (metade da metade): após n meias-vidas, resta (1/2)ⁿ da quantidade inicial.'},
      {q:'Isso cai na prova?', a:'Aparece com menor frequência, mas a meia-vida é relevante em questões sobre resposta a acidentes radiológicos.'}
    ],
    references:[
      'HALLIDAY, D.; RESNICK, R.; WALKER, J. <i>Fundamentos de Física</i>, vol. 4 — Óptica e Física Moderna. 10ª ed. Rio de Janeiro: LTC. Cap. 38 (Fótons e Ondas de Matéria) e Cap. 43 (Física Nuclear).',
      'EISBERG, R.; RESNICK, R. <i>Física Quântica</i>. Rio de Janeiro: Campus. Cap. 2 (Efeito Fotoelétrico) e Cap. 16 (Física Nuclear).',
      'CNEN — Comissão Nacional de Energia Nuclear. Noções básicas de radioproteção e meia-vida de radionuclídeos, aplicadas à resposta a acidentes radiológicos.'
    ]
  },
  quiz:[
    {q:'O efeito fotoelétrico só ocorre quando a frequência da luz incidente é:', options:['Menor que a frequência de corte','Maior ou igual à frequência de corte, ligada à função trabalho','Sempre, independente da frequência','Igual a zero'], correct:1, explain:'É preciso que h·f seja maior ou igual à função trabalho W para haver emissão de elétrons.'},
    {q:'A meia-vida de um material radioativo é o tempo necessário para:', options:['Toda a amostra decair','Metade da amostra decair','Um quarto da amostra decair','A amostra dobrar'], correct:1, explain:'Meia-vida é, por definição, o tempo para metade dos núcleos decaírem.'},
    {q:'Após duas meias-vidas, a quantidade restante de material radioativo é:', options:['1/2','1/4','1/8','0'], correct:1, explain:'N=N0×(1/2)²=N0/4 — restam 25% da quantidade original.'},
    {q:'Em um acidente radiológico, entender a meia-vida ajuda a estimar:', options:['A cor da radiação','Por quanto tempo a área permanecerá com risco significativo','O peso do material','A temperatura do local'], correct:1, explain:'A meia-vida indica a taxa de decaimento, ajudando a prever por quanto tempo a radioatividade continuará relevante.'},
    {q:'No efeito fotoelétrico, a energia cinética do elétron emitido aumenta quando:', options:['A frequência da luz aumenta, acima da frequência de corte','A intensidade da luz aumenta, mantendo a frequência','A luz é desligada','O material muda de cor'], correct:0, explain:'Ec = h·f − W: aumentando f (acima do limiar), Ec aumenta; a intensidade afeta apenas a quantidade de elétrons emitidos, não a energia de cada um.'}
  ],
  initSim(root){
    root.innerHTML = `
      <div class="eyebrow">Simulação</div>
      <h3>Decaimento radioativo</h3>
      <canvas id="decCanvas" width="480" height="140" aria-label="Curva de decaimento radioativo"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Meia-vida (T): <span class="val" id="de-vt">10</span> dias</label>
          <input type="range" id="de-t" min="1" max="30" step="1" value="10"></div>
        <div class="control-row"><label>Tempo decorrido: <span class="val" id="de-vd">10</span> dias</label>
          <input type="range" id="de-d" min="0" max="60" step="1" value="10"></div>
        <button class="btn btn-primary" id="decPlay" style="align-self:flex-start;">▶ Avançar o tempo</button>
      </div>
      <div class="readout-grid" id="deReadout"></div>

      <h3 style="margin-top:22px;">Efeito fotoelétrico</h3>
      <canvas id="fotoCanvas" width="480" height="110" aria-label="Luz incidindo sobre uma placa metálica"></canvas>
      <div class="sim-controls">
        <div class="control-row"><label>Frequência da luz (×10¹⁴ Hz): <span class="val" id="fo-vf">6</span></label>
          <input type="range" id="fo-f" min="1" max="15" step="0.5" value="6"></div>
        <div class="control-row"><label>Função trabalho do material (eV)</label>
          <select id="fo-w">
            <option value="2.3">Sódio (≈2,3 eV)</option>
            <option value="4.3">Cobre (≈4,3 eV)</option>
            <option value="5.1">Platina (≈5,1 eV)</option>
          </select>
        </div>
      </div>
      <div class="status-box" id="foStatus"></div>
    `;
    const cv=root.querySelector('#decCanvas'), ctx=cv.getContext('2d');
    const tS=root.querySelector('#de-t'), dS=root.querySelector('#de-d');
    const decPlay = root.querySelector('#decPlay');
    let decRaf=null;
    function stopDecAnim(){ if(decRaf) cancelAnimationFrame(decRaf); decRaf=null; decPlay.textContent='▶ Avançar o tempo'; }
    decPlay.addEventListener('click', ()=>{
      if(decRaf){ stopDecAnim(); return; }
      decPlay.textContent='⏸ Parar';
      function step(){
        let t = parseFloat(dS.value) + 0.3;
        if(t > 60){ t = 0; }
        dS.value = t;
        updateDec();
        decRaf = requestAnimationFrame(step);
      }
      decRaf = requestAnimationFrame(step);
    });
    function updateDec(){
      const T=parseFloat(tS.value), t=parseFloat(dS.value);
      root.querySelector('#de-vt').textContent=T;
      root.querySelector('#de-vd').textContent=fmt(t,1);
      const frac = Math.pow(0.5, t/T);
      root.querySelector('#deReadout').innerHTML =
        '<div class="readout"><div class="k">Fração restante</div><div class="v">'+fmt(frac*100,1)+' %</div></div>'+
        '<div class="readout"><div class="k">Meias-vidas decorridas</div><div class="v">'+fmt(t/T,2)+'</div></div>';
      ctx.clearRect(0,0,cv.width,cv.height);
      ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--accent'); ctx.lineWidth=2.5;
      ctx.beginPath();
      for(let x=0;x<=460;x++){
        const dias = (x/460)*60;
        const y = 120 - 100*Math.pow(0.5, dias/T);
        if(x===0) ctx.moveTo(x+10,y); else ctx.lineTo(x+10,y);
      }
      ctx.stroke();
      const markX = 10+(t/60)*460;
      ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--danger');
      ctx.beginPath(); ctx.arc(markX, 120-100*frac, 4,0,Math.PI*2); ctx.fill();
    }
    [tS,dS].forEach(s=>s.addEventListener('input', ()=>{ stopDecAnim(); updateDec(); })); updateDec();

    const foF=root.querySelector('#fo-f'), foW=root.querySelector('#fo-w');
    const h_eV = 4.136e-15; // eV·s
    const fcv = root.querySelector('#fotoCanvas'), fctx = fcv.getContext('2d');
    let fotoRaf=null, electrons=[], lastElecEmit=0;
    function fotoFrame(ts){
      const freq = parseFloat(foF.value)*1e14;
      root.querySelector('#fo-vf').textContent = parseFloat(foF.value);
      const W = parseFloat(foW.value);
      const energiaFoton = h_eV*freq;
      const emite = energiaFoton >= W;
      const st = root.querySelector('#foStatus');
      if(emite){
        const Ec = energiaFoton - W;
        st.className='status-box ok';
        st.textContent = 'Energia do fóton ('+fmt(energiaFoton,2)+' eV) supera a função trabalho ('+W+' eV): HÁ emissão de elétrons, com energia cinética de '+fmt(Ec,2)+' eV.';
      } else {
        st.className='status-box warn';
        st.textContent = 'Energia do fóton ('+fmt(energiaFoton,2)+' eV) é menor que a função trabalho ('+W+' eV): NÃO há emissão de elétrons, independente da intensidade da luz.';
      }
      fctx.clearRect(0,0,fcv.width,fcv.height);
      // placa metálica
      fctx.fillStyle='#8899bb'; fctx.fillRect(220,20,20,70);
      fctx.font='11px sans-serif'; fctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted');
      fctx.fillText('metal', 212, 100);
      // raios de luz incidindo
      fctx.strokeStyle='rgba(255,220,80,.8)'; fctx.lineWidth=2;
      for(let i=0;i<4;i++){ fctx.beginPath(); fctx.moveTo(30+i*40, 10+i*6); fctx.lineTo(220, 40+i*8); fctx.stroke(); }
      fctx.font='20px sans-serif'; fctx.fillText('💡', 10, 40);
      if(emite){
        if(ts-lastElecEmit > 220){ electrons.push({x:242, y:40+Math.random()*30, vx: 1.5+Math.random()}); lastElecEmit=ts; }
      }
      electrons = electrons.filter(e=>e.x<470).map(e=>({...e, x:e.x+e.vx*2}));
      fctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--danger');
      electrons.forEach(e=>{ fctx.beginPath(); fctx.arc(e.x,e.y,3.5,0,Math.PI*2); fctx.fill(); });
      fotoRaf = requestAnimationFrame(fotoFrame);
    }
    foF.addEventListener('input', ()=>{ electrons=[]; }); foW.addEventListener('change', ()=>{ electrons=[]; });
    fotoRaf = requestAnimationFrame(fotoFrame);

    onSimCleanup(()=>{ stopDecAnim(); if(fotoRaf) cancelAnimationFrame(fotoRaf); });
  }
});

MODULES.sort((a,b)=>a.num-b.num);

/* =========================================================================
   MOTOR DO CURSO (estado, render, navegação)
   ========================================================================= */
const STORAGE_KEY = 'fisica-concursos-state-v1';
let state = { currentIndex:0, completed:{}, theme:'dark', helpType:'zero' };
try{
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if(saved) state = Object.assign(state, saved);
}catch(e){ /* localStorage indisponível — segue com padrão */ }

function persist(){
  try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }catch(e){}
}

function applyTheme(){
  document.documentElement.setAttribute('data-theme', state.theme);
  document.getElementById('themeToggle').textContent = state.theme==='dark' ? '🌙' : '☀️';
}
document.getElementById('themeToggle').addEventListener('click', ()=>{
  state.theme = state.theme==='dark' ? 'light' : 'dark';
  applyTheme(); persist();
});

function renderStepper(){
  const sw = document.getElementById('stepper');
  sw.innerHTML='';
  MODULES.forEach((m, i)=>{
    if(i>0){ const line = el('div','step-line'+(state.completed[MODULES[i-1].id]?' done':'')); sw.appendChild(line); }
    const btn = el('button','step'+(i===state.currentIndex?' current':'')+(state.completed[m.id]?' done':'')+(!m.implemented?' soon':''));
    btn.setAttribute('aria-current', i===state.currentIndex ? 'step' : 'false');
    const circle = el('span','step-circle', state.completed[m.id] ? '✓' : (m.implemented? m.num : '…'));
    const label = el('span','step-label', m.title.split(':')[0]);
    btn.appendChild(circle); btn.appendChild(label);
    btn.addEventListener('click', ()=>{ state.currentIndex=i; renderAll(); });
    sw.appendChild(btn);
  });
}

function renderHeader(){
  const total = MODULES.length;
  const done = Object.keys(state.completed).length;
  const pct = Math.round((done/total)*100);
  document.getElementById('progressFill').style.width = pct+'%';
  document.getElementById('progressPct').textContent = pct+'%';
  document.getElementById('progressBar').setAttribute('aria-valuenow', pct);
  document.getElementById('moduleIndicator').textContent = 'Módulo '+(state.currentIndex+1)+' de '+total;
}

function renderAIPanel(module){
  const typesWrap = document.getElementById('helpTypes');
  typesWrap.innerHTML='';
  HELP_TYPES.forEach(h=>{
    const b = el('button','btn help-type-btn'+(h.id===state.helpType?' active':''), h.label);
    b.addEventListener('click', ()=>{
      state.helpType = h.id;
      typesWrap.querySelectorAll('.help-type-btn').forEach(x=>x.classList.remove('active'));
      b.classList.add('active');
      updatePromptBox(module);
    });
    typesWrap.appendChild(b);
  });
  updatePromptBox(module);
}
function updatePromptBox(module){
  const doubt = document.getElementById('doubtInput').value;
  document.getElementById('promptBox').value = buildPrompt(module, state.helpType, doubt);
}

function renderLesson(){
  runSimCleanup();
  const module = MODULES[state.currentIndex];
  const area = document.getElementById('lessonArea');
  area.innerHTML='';
  if(!module.implemented){
    renderSoon(area, module);
    document.getElementById('aiToggle').parentElement.style.display='none';
    document.getElementById('quizPanel').style.display='none';
  } else {
    const theoryCol = el('div');
    renderTheory(theoryCol, module);
    const simCol = el('div','panel');
    const inner = el('div');
    module.initSim(inner);
    simCol.appendChild(inner);
    area.appendChild(theoryCol);
    area.appendChild(simCol);
    renderQuiz(document.getElementById('quizPanel'), module);
    document.getElementById('aiToggle').parentElement.style.display='block';
    renderAIPanel(module);
  }
  document.getElementById('btnBack').disabled = state.currentIndex===0;
  document.getElementById('btnNext').textContent = state.currentIndex===MODULES.length-1 ? 'Concluir' : 'Continuar →';
}

function renderAll(){
  renderStepper(); renderHeader(); renderLesson();
  document.getElementById('aiBody').classList.remove('open');
  document.getElementById('aiToggle').setAttribute('aria-expanded','false');
  window.scrollTo({top:0, behavior:'smooth'});
}

/* ---------- navegação ---------- */
document.getElementById('btnBack').addEventListener('click', ()=>{
  if(state.currentIndex>0){ state.currentIndex--; persist(); renderAll(); }
});
document.getElementById('btnNext').addEventListener('click', ()=>{
  const m = MODULES[state.currentIndex];
  state.completed[m.id] = true;
  if(state.currentIndex < MODULES.length-1){ state.currentIndex++; }
  persist(); renderAll();
});
document.getElementById('btnSkip').addEventListener('click', ()=>{
  if(state.currentIndex < MODULES.length-1){ state.currentIndex++; persist(); renderAll(); }
});

/* ---------- painel de IA: abrir/fechar, dúvida, copiar ---------- */
document.getElementById('aiToggle').addEventListener('click', function(){
  const body = document.getElementById('aiBody');
  const open = !body.classList.contains('open');
  body.classList.toggle('open', open);
  this.setAttribute('aria-expanded', open ? 'true':'false');
});
document.getElementById('doubtInput').addEventListener('input', ()=>{
  updatePromptBox(MODULES[state.currentIndex]);
});
document.getElementById('copyBtn').addEventListener('click', async ()=>{
  const box = document.getElementById('promptBox');
  const fb = document.getElementById('copyFeedback');
  try{
    await navigator.clipboard.writeText(box.value);
  }catch(e){
    box.select();
    try{ document.execCommand('copy'); }catch(e2){}
  }
  fb.classList.add('show');
  setTimeout(()=>fb.classList.remove('show'), 1600);
});

/* ---------- início ---------- */
applyTheme();
renderAll();

})();
