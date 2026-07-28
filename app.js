const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  currentQuestion: 0,
  selectedAnswer: null,
  practiceStartedAt: Date.now(),
  practiceSeconds: 480,
  essay: localStorage.getItem('myteacher-ielts-essay') || '',
  vocabIndex: 0,
  recording: false,
  recordSeconds: 0,
  attemptId: null,
  attemptVersion: null,
  bootstrapped: false,
};

const api = async (path, options = {}) => {
  const response = await fetch(`/api${path}`, { headers: { 'content-type': 'application/json', authorization: 'Bearer dev-myteacher-token', ...(options.headers || {}) }, ...options });
  const data = await response.json(); if (!response.ok) throw new Error(data.error || 'API_ERROR'); return data;
};
async function bootstrap() {
  try {
    const [session, path] = await Promise.all([api('/auth/webview/exchange', { method: 'POST', body: '{}' }), api('/learning-path')]);
    state.bootstrapped = true;
    document.querySelector('.greeting p').textContent = `Salom, ${session.user.name} 👋`;
    document.querySelector('.today-copy b').textContent = `${path.today.skill}: ${path.today.title}`;
    document.querySelector('.today-copy small').textContent = `12 savol · evidence strategy · timed`;
  } catch (error) { console.warn('API unavailable: local fallback mode', error.message); }
}
bootstrap();
async function ensureAttempt(contentId = 'tfng-001', mode = 'practice') {
  if (state.attemptId) return;
  try { const { attempt } = await api('/attempts', { method: 'POST', body: JSON.stringify({ contentId, mode }) }); state.attemptId = attempt.id; state.attemptVersion = attempt.version; }
  catch (error) { console.warn('Attempt API unavailable', error.message); }
}
async function autosave(extra = {}) {
  if (!state.attemptId) return;
  try { const { attempt } = await api(`/attempts/${state.attemptId}/progress`, { method: 'PATCH', body: JSON.stringify({ version: state.attemptVersion, elapsedSeconds: 480 - state.practiceSeconds, ...extra }) }); state.attemptVersion = attempt.version; }
  catch (error) { console.warn('Autosave failed', error.message); }
}

const questions = [
  { text: 'City councils were responsible for starting the first urban gardens.', answer: 'False', evidence: '“Early projects were often started by volunteers, but several city councils now provide small grants…”', explanation: 'The statement says councils started the first gardens. The passage explicitly says volunteers started early projects, so the statement contradicts the text.', tip: 'TFNG rule: an explicit contradiction is False. “Not Given” faqat matn statementni na tasdiqlasa, na inkor qilsa ishlatiladi.' },
  { text: 'Urban gardens are intended to replace conventional farming.', answer: 'False', evidence: '“Researchers say the gardens do not replace large-scale farming…”', explanation: 'The passage directly states the opposite of the statement.', tip: 'Evidence topilgach, “replace” kabi kuchli so‘zlarni passage’dagi aniq ma’no bilan tekshiring.' },
  { text: 'All city residents have access to water provided by local councils.', answer: 'Not Given', evidence: 'The passage only says several councils provide water access for gardens.', explanation: 'We do not know whether all residents have this access. The text does not confirm or contradict the statement.', tip: '“All” absolute quantifier. Matnda universal coverage yo‘q bo‘lsa, taxmin qilmang.' },
];
const vocabulary = [
  {word:'alleviate', topic:'URBAN LIFE · COLLOCATION', meaning:'yengillashtirmoq, kamaytirmoq', example:'New parks can alleviate traffic congestion in city centres.'},
  {word:'compelling', topic:'EDUCATION · ADJECTIVE', meaning:'ishonarli, kuchli asoslangan', example:'The writer presents a compelling argument for public investment.'},
  {word:'play a pivotal role', topic:'SOCIETY · COLLOCATION', meaning:'hal qiluvchi rol o‘ynamoq', example:'Teachers play a pivotal role in a child’s development.'},
];

function showView(id) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === id));
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === id));
  $('.app-shell').scrollTo({top:0, behavior:'smooth'});
}
$$('[data-view]').forEach(btn => btn.addEventListener('click', () => { showView(btn.dataset.view); if (btn.dataset.view === 'practice-view') ensureAttempt(); }));

const skills = [ ['Listening','6.5',72], ['Reading','5.5',52], ['Writing','6.0',61], ['Speaking','6.0',64] ];
$('#skill-cards').innerHTML = skills.map(([name, band, progress]) => `<button class="skill" data-view="${name === 'Writing' ? 'writing-view' : name === 'Speaking' ? 'speaking-view' : 'practice-view'}"><div><span>${name}</span><b>${band}</b></div><small>${progress >= 65 ? 'On track' : 'Needs focus'}</small><div class="progress"><i style="width:${progress}%"></i></div></button>`).join('');
$('#skill-cards').querySelectorAll('[data-view]').forEach(btn => btn.addEventListener('click', () => { showView(btn.dataset.view); if (btn.dataset.view === 'practice-view') ensureAttempt(); }));

function renderQuestion() {
  const q = questions[state.currentQuestion];
  state.selectedAnswer = null;
  $('#q-number').textContent = `QUESTION ${state.currentQuestion + 1} OF ${questions.length}`;
  $('#question-text').textContent = q.text;
  $('#lesson-progress').style.width = `${((state.currentQuestion + 1) / questions.length) * 100}%`;
  $('#answer-options').innerHTML = ['True','False','Not Given'].map((option, index) => `<button class="answer-option" data-answer="${option}"><span>${String.fromCharCode(65+index)}</span>${option}</button>`).join('');
  $('#check-answer').disabled = true;
  $$('.answer-option').forEach(button => button.addEventListener('click', () => {
    $$('.answer-option').forEach(b => b.classList.remove('selected'));
    button.classList.add('selected'); state.selectedAnswer = button.dataset.answer; $('#check-answer').disabled = false; autosave({ answers: { [`q${state.currentQuestion + 1}`]: state.selectedAnswer } });
  }));
}
renderQuestion();
$('#check-answer').addEventListener('click', () => {
  const q = questions[state.currentQuestion]; const correct = state.selectedAnswer === q.answer;
  $('#feedback-title').textContent = correct ? 'Excellent reasoning.' : `Correct answer: ${q.answer}`;
  $('#feedback-body').textContent = q.explanation;
  $('#evidence-text').textContent = q.evidence; $('#next-tip').textContent = q.tip;
  $('#feedback-sheet').classList.remove('hidden');
});
$('#next-question').addEventListener('click', () => {
  $('#feedback-sheet').classList.add('hidden');
  if (state.currentQuestion < questions.length - 1) { state.currentQuestion++; renderQuestion(); }
  else { state.currentQuestion = 0; renderQuestion(); showView('analytics-view'); }
});
setInterval(() => { if ($('#practice-view').classList.contains('active') && state.practiceSeconds > 0) { state.practiceSeconds--; const m = String(Math.floor(state.practiceSeconds / 60)).padStart(2,'0'); const s = String(state.practiceSeconds % 60).padStart(2,'0'); $('#practice-timer').textContent = `${m}:${s}`; } }, 1000);

const essay = $('#essay'); essay.value = state.essay;
function updateWordCount() { const words = essay.value.trim() ? essay.value.trim().split(/\s+/).length : 0; $('#word-count').textContent = `${words} / 250 words`; localStorage.setItem('myteacher-ielts-essay', essay.value); }
essay.addEventListener('input', () => { updateWordCount(); clearTimeout(window.essaySaveTimer); window.essaySaveTimer = setTimeout(() => autosave({ draft: essay.value }), 750); }); updateWordCount();
$('#save-draft').addEventListener('click', () => { localStorage.setItem('myteacher-ielts-essay', essay.value); $('#save-state').textContent = 'Saved just now'; setTimeout(()=>$('#save-state').textContent='Saved locally', 1800); });
$('#evaluate-essay').addEventListener('click', async () => { try { await api('/ai/writing-evaluations', { method: 'POST', body: JSON.stringify({ essay: essay.value, taskType: 'academic_task_2' }) }); } catch (error) { console.warn('AI service fallback', error.message); } $('#evaluation').classList.remove('hidden'); $('#evaluation').scrollIntoView({behavior:'smooth',block:'nearest'}); });

let cardRevealed = false;
function renderCard() { const c = vocabulary[state.vocabIndex]; $('#card-topic').textContent=c.topic; $('#card-front').textContent=c.word; $('#card-back').innerHTML=`<b>${c.meaning}</b><p>${c.example}</p>`; $('#card-back').classList.toggle('hidden',!cardRevealed); $('#card-hint').classList.toggle('hidden',cardRevealed); $('#vocab-index').textContent=`${state.vocabIndex+1} / ${vocabulary.length}`; $('#vocab-progress-bar').style.width=`${((state.vocabIndex+1)/vocabulary.length)*100}%`; }
$('#flashcard').addEventListener('click',()=>{cardRevealed=true;renderCard()});
$('#recall-buttons').addEventListener('click',(e)=>{if(e.target.tagName!=='BUTTON')return; cardRevealed=false; state.vocabIndex=(state.vocabIndex+1)%vocabulary.length; renderCard();}); renderCard();

$('#mock-check').addEventListener('change', e => $('#start-mock').disabled = !e.target.checked);
$('#start-mock').addEventListener('click', async () => { state.attemptId = null; state.attemptVersion = null; await ensureAttempt('mini-mock-001', 'mock'); showView('practice-view'); state.practiceSeconds=540; $('#practice-timer').textContent='09:00'; });

let recordInterval;
$('#record-btn').addEventListener('click', () => {
  state.recording = !state.recording; const btn=$('#record-btn');
  btn.classList.toggle('active',state.recording); btn.innerHTML=state.recording?'<span>■</span> Stop recording':'<span>●</span> Record answer';
  $('#recording-status').textContent=state.recording?'Recording locally… speak naturally and develop your ideas.':'Recording saved · AI feedback will appear after upload.';
  if(state.recording) recordInterval=setInterval(()=>{state.recordSeconds++; $('#recording-time').textContent=`${String(Math.floor(state.recordSeconds/60)).padStart(2,'0')}:${String(state.recordSeconds%60).padStart(2,'0')}`},1000); else clearInterval(recordInterval);
});
