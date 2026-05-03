/* ============================================================
   APP.JS — AI Content Repurposer
   ============================================================ */

// ── State
const state = {
  user: null,
  apiKey: '',
  currentGeneration: null,
  pendingSave: null,
  sidebarCollapsed: false,
};

// ── Init
document.addEventListener('DOMContentLoaded', () => {
  const raw = localStorage.getItem('acr_user');
  if (!raw) { window.location.href = 'auth.html'; return; }
  state.user = JSON.parse(raw);
  state.apiKey = localStorage.getItem('acr_api_key') || '';

  initUser();
  initApiKey();
  renderSavedCount();
  renderHistory();
  renderSaved();
});

function initUser() {
  const { name, email } = state.user;
  const initial = name ? name[0].toUpperCase() : email[0].toUpperCase();
  document.getElementById('user-name').textContent = name || email;
  document.getElementById('user-avatar').textContent = initial;
}

function initApiKey() {
  if (state.apiKey) {
    document.getElementById('apiKeyInput').value = state.apiKey;
  }
}

// ── Sidebar
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (window.innerWidth <= 768) {
    sidebar.classList.toggle('mobile-open');
  } else {
    sidebar.classList.toggle('collapsed');
    state.sidebarCollapsed = sidebar.classList.contains('collapsed');
  }
}

// ── Navigation
function setView(view, el) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('view-' + view).classList.add('active');
  el.classList.add('active');
  const titles = { generate: 'Generate Content', saved: 'Saved Content', history: 'Generation History' };
  document.getElementById('page-title').textContent = titles[view] || view;
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar').classList.remove('mobile-open');
  }
  if (view === 'saved') renderSaved();
  if (view === 'history') renderHistory();
}

// ── Logout
function handleLogout() {
  localStorage.removeItem('acr_user');
  window.location.href = 'auth.html';
}

// ── Idea input
function onIdeaInput(el) {
  document.getElementById('charCount').textContent = `${el.value.length} / 2000`;
  const container = document.getElementById('ideaContainer');
  container.style.borderColor = el.value.length > 0 ? '' : '';
}

function clearIdea() {
  document.getElementById('ideaInput').value = '';
  document.getElementById('charCount').textContent = '0 / 2000';
}

// ── API Key
function toggleApiKey() {
  const body = document.getElementById('apiKeyBody');
  const chevron = document.querySelector('.api-key-toggle .chevron');
  const isHidden = body.classList.contains('hidden');
  body.classList.toggle('hidden', !isHidden);
  chevron.classList.toggle('open', isHidden);
}

function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) { showToast('Please enter your Groq API key.', 'error'); return; }
  state.apiKey = key;
  localStorage.setItem('acr_api_key', key);
  showToast('API key saved!', 'success');
  toggleApiKey();
}

// ── Get selected platforms
function getSelectedPlatforms() {
  return ['youtube','instagram','threads'].filter(p =>
    document.getElementById('plat-'+p)?.checked
  );
}

// ── Generate Content
async function generateContent() {
  const idea = document.getElementById('ideaInput').value.trim();
  const platforms = getSelectedPlatforms();

  if (!idea) { showToast('Please enter your content idea.', 'error'); return; }
  if (!platforms.length) { showToast('Select at least one platform.', 'error'); return; }

  const apiKey = state.apiKey || localStorage.getItem('acr_api_key') || '';
  if (!apiKey) {
    showToast('Add your Groq API key to generate content.', 'info');
    document.getElementById('apiKeyBody').classList.remove('hidden');
    document.querySelector('.api-key-toggle .chevron').classList.add('open');
    return;
  }

  setGenerating(true);

  try {
    const results = await callGroq(idea, platforms, apiKey);
    state.currentGeneration = { idea, platforms, results, timestamp: new Date().toISOString() };
    saveToHistory(state.currentGeneration);
    renderOutputCards(results, platforms);
    showToast('Content generated!', 'success');
  } catch (err) {
    console.error(err);
    showToast(err.message || 'Generation failed. Check your API key.', 'error');
    setGenerating(false);
    showEmpty();
  }
}

async function callGroq(idea, platforms, apiKey) {
  const platformPrompts = {
    youtube: 'YouTube Video Script (catchy title, hook, 3 key points, CTA)',
    instagram: 'Instagram Caption (engaging, emoji-rich, 5-8 relevant hashtags)',
    threads: 'Threads Post (short punchy thread, 3-5 tweets/posts in thread format)',
  };

  const platformList = platforms.map(p => `- ${platformPrompts[p]}`).join('\n');

  const prompt = `You are a viral content strategist. Transform the idea below into platform-ready content.

IDEA: "${idea}"

Generate content for these platforms:
${platformList}

Return a valid JSON object ONLY with this exact structure (no markdown, no extra text):
{
  "youtube": {
    "title": "Video title here",
    "hook": "Opening hook (first 15 seconds script)",
    "keyPoints": ["Point 1", "Point 2", "Point 3"],
    "cta": "Call to action"
  },
  "instagram": {
    "caption": "Full caption with emojis",
    "hashtags": "#tag1 #tag2 #tag3 #tag4 #tag5"
  },
  "threads": {
    "posts": ["Post 1 text", "Post 2 text", "Post 3 text", "Post 4 text"]
  }
}

Only include keys for platforms requested: ${platforms.join(', ')}.`;

  const res = await fetch(
    `https://api.groq.com/openai/v1/chat/completions`,
    {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.85,
        max_tokens: 2048,
        response_format: { type: "json_object" }
      })
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `API error ${res.status}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  const cleaned = text.replace(/```json|```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error('Failed to parse AI response. Please try again.');
  }
}

// ── Render output cards
function renderOutputCards(results, platforms) {
  setGenerating(false);
  document.getElementById('emptyState').classList.add('hidden');
  document.getElementById('skeletons').classList.add('hidden');

  const container = document.getElementById('outputCards');
  container.innerHTML = '';

  const platformConfig = {
    youtube: { label: 'YouTube', colorClass: 'youtube-card', dotClass: 'youtube-dot', icon: '▶' },
    instagram: { label: 'Instagram', colorClass: 'instagram-card', dotClass: 'instagram-dot', icon: '◈' },
    threads: { label: 'Threads', colorClass: 'threads-card', dotClass: 'threads-dot', icon: '◉' },
  };

  platforms.forEach((platform, i) => {
    const data = results[platform];
    if (!data) return;
    const cfg = platformConfig[platform];
    const card = document.createElement('div');
    card.className = `output-card ${cfg.colorClass}`;
    card.style.animationDelay = `${i * 0.12}s`;
    card.id = `card-${platform}`;

    const bodyHtml = buildCardBody(platform, data);
    const rawText = extractRawText(platform, data);

    card.innerHTML = `
      <div class="card-header">
        <div class="platform-tag">
          <div class="platform-dot ${cfg.dotClass}"></div>
          ${cfg.icon} ${cfg.label}
        </div>
        <div class="card-actions">
          <button class="card-action-btn" onclick="copyCard('${platform}')" id="copy-${platform}" title="Copy">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            Copy
          </button>
          <button class="card-action-btn" onclick="openSaveModal('${platform}')" id="save-${platform}" title="Save">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            Save
          </button>
        </div>
      </div>
      <div class="card-body" id="body-${platform}">${bodyHtml}</div>
    `;

    card._rawText = rawText;
    container.appendChild(card);
  });
}

function buildCardBody(platform, data) {
  if (platform === 'youtube') {
    const pts = (data.keyPoints||[]).map(p=>`<li>${p}</li>`).join('');
    return `
      <div class="card-section"><div class="card-section-label">Title</div><div class="card-section-text">${esc(data.title||'')}</div></div>
      <div class="card-section"><div class="card-section-label">Hook</div><div class="card-section-text">${esc(data.hook||'')}</div></div>
      ${pts?`<div class="card-section"><div class="card-section-label">Key Points</div><ul style="padding-left:18px;color:var(--text-sub);font-size:.88rem;line-height:1.8">${pts}</ul></div>`:''}
      <div class="card-section"><div class="card-section-label">CTA</div><div class="card-section-text">${esc(data.cta||'')}</div></div>
    `;
  }
  if (platform === 'instagram') {
    return `
      <div class="card-section"><div class="card-section-label">Caption</div><div class="card-section-text">${esc(data.caption||'')}</div></div>
      <div class="card-section"><div class="card-section-label">Hashtags</div><div class="card-section-text" style="color:var(--primary-light)">${esc(data.hashtags||'')}</div></div>
    `;
  }
  if (platform === 'threads') {
    const posts = (data.posts||[]).map((p,i)=>`
      <div class="card-section" style="border-left:2px solid var(--primary);padding-left:12px">
        <div class="card-section-label">Post ${i+1}</div>
        <div class="card-section-text">${esc(p)}</div>
      </div>`).join('');
    return posts;
  }
  return '';
}

function extractRawText(platform, data) {
  if (platform === 'youtube') {
    return `${data.title||''}\n\n${data.hook||''}\n\nKey Points:\n${(data.keyPoints||[]).map((p,i)=>`${i+1}. ${p}`).join('\n')}\n\nCTA: ${data.cta||''}`;
  }
  if (platform === 'instagram') {
    return `${data.caption||''}\n\n${data.hashtags||''}`;
  }
  if (platform === 'threads') {
    return (data.posts||[]).join('\n\n---\n\n');
  }
  return '';
}

function esc(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Copy
function copyCard(platform) {
  const card = document.getElementById(`card-${platform}`);
  const text = card?._rawText || document.getElementById(`body-${platform}`)?.innerText || '';
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById(`copy-${platform}`);
    if (btn) { btn.innerHTML = '<span>✓</span> Copied!'; setTimeout(()=>{ btn.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy'; }, 2000); }
    showToast('Copied to clipboard!', 'success');
  });
}

// ── Save Modal
let _savePlatform = null;
function openSaveModal(platform) {
  _savePlatform = platform;
  document.getElementById('saveLabel').value = '';
  document.getElementById('saveModal').classList.remove('hidden');
}
function closeSaveModal() {
  document.getElementById('saveModal').classList.add('hidden');
  _savePlatform = null;
}
function confirmSave() {
  if (!_savePlatform || !state.currentGeneration) return;
  const label = document.getElementById('saveLabel').value.trim() || state.currentGeneration.idea.slice(0,40);
  const saved = getSaved();
  const item = {
    id: Date.now().toString(),
    platform: _savePlatform,
    label,
    idea: state.currentGeneration.idea,
    data: state.currentGeneration.results[_savePlatform],
    savedAt: new Date().toISOString(),
  };
  saved.unshift(item);
  localStorage.setItem('acr_saved_'+state.user.id, JSON.stringify(saved));
  renderSavedCount();
  closeSaveModal();
  const btn = document.getElementById(`save-${_savePlatform}`);
  if (btn) { btn.classList.add('saved'); btn.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg> Saved'; }
  showToast('Content saved!', 'success');
}

// ── Saved storage
function getSaved() { return JSON.parse(localStorage.getItem('acr_saved_'+state.user?.id)||'[]'); }
function renderSavedCount() {
  const count = getSaved().length;
  document.getElementById('saved-count').textContent = count;
}

function renderSaved() {
  const grid = document.getElementById('savedGrid');
  const items = getSaved();
  if (!items.length) {
    grid.innerHTML=`<div class="empty-state"><div class="empty-icon"><span>🔖</span></div><h3>Nothing saved yet</h3><p>Generate content and click the bookmark icon to save it here.</p></div>`;
    return;
  }
  grid.innerHTML = items.map(item => {
    const text = extractRawText(item.platform, item.data).slice(0,180);
    const platformColors = {youtube:'#ff4444',instagram:'#e1306c',threads:'#aaa'};
    return `<div class="saved-card">
      <div class="saved-card-header">
        <span class="saved-card-label">🔖 ${esc(item.label)}</span>
        <span class="saved-card-time">${timeAgo(item.savedAt)}</span>
      </div>
      <div class="saved-card-body">${esc(text)}…</div>
      <div class="saved-card-footer">
        <span class="saved-platform-tag">
          <span style="width:8px;height:8px;border-radius:50%;background:${platformColors[item.platform]||'#aaa'};display:inline-block"></span>
          ${item.platform.charAt(0).toUpperCase()+item.platform.slice(1)}
        </span>
        <button class="delete-saved-btn" onclick="deleteSaved('${item.id}')" title="Delete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </div>
    </div>`;
  }).join('');
}

function deleteSaved(id) {
  const items = getSaved().filter(i => i.id !== id);
  localStorage.setItem('acr_saved_'+state.user.id, JSON.stringify(items));
  renderSaved();
  renderSavedCount();
  showToast('Item deleted.', 'info');
}

// ── History
function getHistory() { return JSON.parse(localStorage.getItem('acr_history_'+state.user?.id)||'[]'); }
function saveToHistory(gen) {
  const history = getHistory();
  history.unshift({ id: Date.now().toString(), idea: gen.idea, platforms: gen.platforms, timestamp: gen.timestamp });
  if(history.length > 50) history.pop();
  localStorage.setItem('acr_history_'+state.user.id, JSON.stringify(history));
}

function renderHistory() {
  const list = document.getElementById('historyList');
  const items = getHistory();
  if (!items.length) {
    list.innerHTML=`<div class="empty-state"><div class="empty-icon"><span>🕐</span></div><h3>No history yet</h3><p>Your generation history will appear here.</p></div>`;
    return;
  }
  const colors = {youtube:'#ff4444',instagram:'#e1306c',threads:'#aaa'};
  list.innerHTML = items.map(item => `
    <div class="history-item" onclick="reloadFromHistory('${item.id}')">
      <div class="history-meta">
        <div class="history-idea">${esc(item.idea)}</div>
        <div class="history-time">${timeAgo(item.timestamp)}</div>
      </div>
      <div class="history-platforms">
        ${item.platforms.map(p=>`<span class="history-plat-dot" style="background:${colors[p]||'#aaa'}" title="${p}"></span>`).join('')}
      </div>
    </div>
  `).join('');
}

function reloadFromHistory(id) {
  const item = getHistory().find(i=>i.id===id);
  if (!item) return;
  document.getElementById('ideaInput').value = item.idea;
  document.getElementById('charCount').textContent = `${item.idea.length} / 2000`;
  item.platforms.forEach(p => {
    const el = document.getElementById('plat-'+p);
    if (el) el.checked = true;
  });
  setView('generate', document.getElementById('nav-generate'));
  showToast('Idea loaded! Hit Generate to recreate.', 'info');
}

function clearHistory() {
  localStorage.removeItem('acr_history_'+state.user?.id);
  renderHistory();
  showToast('History cleared.', 'info');
}

// ── UI state helpers
function setGenerating(on) {
  const btn = document.getElementById('generateBtn');
  const loader = document.getElementById('generateLoader');
  const text = btn.querySelector('.generate-text');
  const icon = btn.querySelector('.generate-icon');
  btn.disabled = on;
  if (on) {
    text.textContent = 'Generating…';
    icon.classList.add('hidden');
    loader.classList.remove('hidden');
    document.getElementById('emptyState').classList.add('hidden');
    document.getElementById('skeletons').classList.remove('hidden');
    document.getElementById('outputCards').innerHTML = '';
  } else {
    text.textContent = 'Generate Content';
    icon.classList.remove('hidden');
    loader.classList.add('hidden');
    document.getElementById('skeletons').classList.add('hidden');
  }
}

function showEmpty() {
  document.getElementById('emptyState').classList.remove('hidden');
  document.getElementById('skeletons').classList.add('hidden');
}

// ── Toast
function showToast(msg, type='info') {
  const icons = { success:'✓', error:'✕', info:'✦' };
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type]||'✦'}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('exit');
    setTimeout(() => toast.remove(), 400);
  }, 3000);
}

// ── Time formatting
function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff/60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins/60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs/24)}d ago`;
}

// ── Close modal on overlay click
document.getElementById('saveModal')?.addEventListener('click', function(e) {
  if (e.target === this) closeSaveModal();
});
