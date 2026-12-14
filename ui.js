// ui.js — Manipulação de DOM, formatação, tema, gestos mobile e áudio/tela
import { RUAS, CATS } from './risco.js';

export const $ = id => document.getElementById(id);

export const esc = s =>
  String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

export const cap = s => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');
export const dataBR = iso => iso.split('-').reverse().join('/');
export const fmtKm = m => (m / 1000).toFixed(2).replace('.', ',') + ' km';
export const fmtMin = s => Math.max(1, Math.round(s / 60)) + ' min';
export const fmtDist = m =>
  m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';

export const COR = {
  atrop: '#dc2626',
  cicl: '#2563eb',
  outro: '#64748b',
  rel: '#0d9488',
  crit: '#d97706',
  rota: '#0d9488',
  rotaDark: '#10b981',
  alt: '#94a3b8'
};

export const CAT_ICONS = {
  sinalizacao:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  faixa_apagada:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>',
  via_precaria:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19L8 5M20 19L16 5M12 6v3m0 4v3"/></svg>',
  semaforo:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="17" r="1.5"/></svg>',
  iluminacao:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z"/></svg>',
  acessibilidade:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="4" r="2"/><path d="M6 9h12M12 9v6l-3 5M12 15l3 5"/></svg>',
  outro:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
};

export function corTipo(t) {
  return t === 'atrop' ? COR.atrop : t === 'relato' ? COR.rel : t === 'cicl' ? COR.cicl : COR.outro;
}

export const corSin = p =>
  p.tipo === 'ATROPELAMENTO' ? COR.atrop : p.vitimas_ciclistas > 0 ? COR.cicl : COR.outro;

export function popupSin(p) {
  const vit = [];
  if (p.vitimas_pedestres) {
    vit.push(`${p.vitimas_pedestres} pedestre${p.vitimas_pedestres > 1 ? 's' : ''}`);
  }
  if (p.vitimas_ciclistas) {
    vit.push(`${p.vitimas_ciclistas} ciclista${p.vitimas_ciclistas > 1 ? 's' : ''}`);
  }
  return `<div class="pop"><strong>${esc(cap(p.tipo))}</strong>
    <div>${esc(RUAS[p.rua] || p.rua)}${p.numero ? ', ' + p.numero : ''}</div>
    <div class="note">${dataBR(p.data)}${p.hora ? ' · ' + esc(p.hora) : ''}${p.periodo ? ' · ' + esc(cap(p.periodo)) : ''}</div>
    ${vit.length ? `<div>Vítimas: ${vit.join(' e ')}</div>` : ''}
    ${p.veiculos_envolvidos.length ? `<div>Veículos: ${esc(p.veiculos_envolvidos.join(', '))}</div>` : ''}</div>`;
}

export function isHorarioNoturno() {
  const h = new Date().getHours();
  return h >= 18 || h < 6;
}

export function aplicarTemaUI(modo) {
  const efetivo = modo === 'auto' ? (isHorarioNoturno() ? 'dark' : 'light') : modo;
  document.documentElement.setAttribute('data-theme', efetivo);
  $('temaIcon').textContent = efetivo === 'dark' ? '🌙' : '☀️';
  $('temaLabel').textContent =
    modo === 'auto'
      ? `Auto (${efetivo === 'dark' ? 'Noite' : 'Dia'})`
      : efetivo === 'dark'
      ? 'Noite'
      : 'Dia';
  return efetivo;
}

export function initBottomSheet(sheetEl, handleEl) {
  const states = ['peek', '', 'full'];
  let idx = 1;

  function setSheetState(st) {
    idx = Math.max(0, states.indexOf(st));
    sheetEl.className = st;
  }

  let startY = 0;
  let dragging = false;
  let suppressClick = false;

  handleEl.addEventListener('pointerdown', e => {
    startY = e.clientY;
    dragging = true;
    suppressClick = false;
    if (handleEl.setPointerCapture) {
      try {
        handleEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  });

  handleEl.addEventListener('pointerup', e => {
    if (!dragging) return;
    dragging = false;
    const dy = e.clientY - startY;
    if (Math.abs(dy) >= 28) {
      suppressClick = true;
      const nextIdx = dy < 0 ? Math.min(states.length - 1, idx + 1) : Math.max(0, idx - 1);
      setSheetState(states[nextIdx]);
    }
  });

  handleEl.addEventListener('pointercancel', () => {
    dragging = false;
  });

  handleEl.addEventListener('click', () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    setSheetState(states[(idx + 1) % states.length]);
  });

  return { setSheetState };
}

export function mostraStatus(t, tipo) {
  const el = $('status');
  el.textContent = t;
  el.className = tipo === 'aviso' ? 'notice' : 'note';
  el.hidden = !t;
}

export function falar(t, prioritario = false) {
  if (!('speechSynthesis' in window)) return;
  if (prioritario) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'pt-BR';
  speechSynthesis.speak(u);
}

export function renderCategorias(containerEl, onSelect) {
  containerEl.innerHTML = Object.entries(CATS)
    .map(
      ([k, v]) =>
        `<button class="cat" type="button" role="radio" aria-checked="false" data-k="${k}">${CAT_ICONS[k] || ''}<span>${esc(v)}</span></button>`
    )
    .join('');

  containerEl.onclick = e => {
    const b = e.target.closest('.cat');
    if (!b) return;
    document.querySelectorAll('.cat').forEach(x => x.setAttribute('aria-checked', x === b));
    onSelect(b.dataset.k);
  };
}

export function chipHTML(v, rotulo, grupo) {
  return `<button class="chip" type="button" aria-pressed="true" data-g="${grupo}" data-v="${esc(v)}">${esc(rotulo)}</button>`;
}
