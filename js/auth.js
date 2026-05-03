// ── Particles
(function(){
  const c = document.getElementById('particles');
  if(!c) return;
  for(let i=0;i<30;i++){
    const p = document.createElement('div');
    p.className='particle';
    p.style.cssText=`--x:${Math.random()*100}%;--dur:${6+Math.random()*10}s;--delay:-${Math.random()*10}s`;
    c.appendChild(p);
  }
})();

// ── Tab switching
function switchTab(tab){
  const isLogin = tab==='login';
  document.getElementById('tab-login').classList.toggle('active', isLogin);
  document.getElementById('tab-signup').classList.toggle('active', !isLogin);
  document.getElementById('form-login').classList.toggle('active', isLogin);
  document.getElementById('form-signup').classList.toggle('active', !isLogin);
  document.getElementById('tab-indicator').classList.toggle('right', !isLogin);
  clearMessages();
}

function clearMessages(){
  ['login-error','signup-error','signup-success'].forEach(id=>{
    const el=document.getElementById(id);
    if(el){el.classList.add('hidden');el.textContent='';}
  });
}

// ── Toggle password visibility
function togglePassword(id, btn){
  const inp=document.getElementById(id);
  const isText=inp.type==='text';
  inp.type=isText?'password':'text';
  btn.style.opacity=isText?'0.5':'1';
}

// ── Password strength
document.getElementById('signup-password')?.addEventListener('input', function(){
  const val=this.value;
  const fill=document.getElementById('strength-fill');
  const label=document.getElementById('strength-label');
  let score=0;
  if(val.length>=8)score++;
  if(/[A-Z]/.test(val))score++;
  if(/[0-9]/.test(val))score++;
  if(/[^A-Za-z0-9]/.test(val))score++;
  const configs=[
    {w:'0%',bg:'transparent',txt:''},
    {w:'25%',bg:'#f87171',txt:'Weak'},
    {w:'50%',bg:'#fbbf24',txt:'Fair'},
    {w:'75%',bg:'#34d399',txt:'Good'},
    {w:'100%',bg:'#10b981',txt:'Strong'},
  ];
  const c=configs[score];
  if(fill){fill.style.width=c.w;fill.style.background=c.bg;}
  if(label){label.textContent=c.txt;label.style.color=c.bg;}
});

// ── Local user storage helpers
function getUsers(){ return JSON.parse(localStorage.getItem('acr_users')||'[]'); }
function saveUsers(u){ localStorage.setItem('acr_users', JSON.stringify(u)); }
function setCurrentUser(u){ localStorage.setItem('acr_user', JSON.stringify(u)); }

// ── Sign Up
async function handleSignup(e){
  e.preventDefault();
  const name=document.getElementById('signup-name').value.trim();
  const email=document.getElementById('signup-email').value.trim().toLowerCase();
  const pw=document.getElementById('signup-password').value;
  const errEl=document.getElementById('signup-error');
  const succEl=document.getElementById('signup-success');
  const btn=document.getElementById('signup-btn');

  errEl.classList.add('hidden'); succEl.classList.add('hidden');

  if(pw.length<8){
    showError(errEl,'Password must be at least 8 characters.'); return;
  }

  const users=getUsers();
  if(users.find(u=>u.email===email)){
    showError(errEl,'An account with this email already exists.'); return;
  }

  setLoading(btn,true);
  await delay(800); // simulate async

  const user={id:Date.now().toString(),name,email,pw:btoa(pw),createdAt:new Date().toISOString()};
  users.push(user);
  saveUsers(users);

  setLoading(btn,false);
  succEl.textContent='Account created! Signing you in…';
  succEl.classList.remove('hidden');

  await delay(1000);
  setCurrentUser({id:user.id,name:user.name,email:user.email});
  window.location.href='app.html';
}

// ── Login
async function handleLogin(e){
  e.preventDefault();
  const email=document.getElementById('login-email').value.trim().toLowerCase();
  const pw=document.getElementById('login-password').value;
  const errEl=document.getElementById('login-error');
  const btn=document.getElementById('login-btn');

  errEl.classList.add('hidden');
  setLoading(btn,true);
  await delay(700);

  const users=getUsers();
  const user=users.find(u=>u.email===email && u.pw===btoa(pw));

  if(!user){
    setLoading(btn,false);
    showError(errEl,'Invalid email or password.'); return;
  }

  setCurrentUser({id:user.id,name:user.name,email:user.email});
  window.location.href='app.html';
}

// ── Helpers
function showError(el,msg){ el.textContent=msg; el.classList.remove('hidden'); }
function delay(ms){ return new Promise(r=>setTimeout(r,ms)); }
function setLoading(btn,on){
  btn.disabled=on;
  btn.querySelector('.btn-text').style.display=on?'none':'inline';
  btn.querySelector('.btn-loader').classList.toggle('hidden',!on);
}
