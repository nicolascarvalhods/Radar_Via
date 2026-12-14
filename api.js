// api.js — Integrações externas (OpenRouteService, Photon, Supabase e GeoJSON local)
import { distMetros, amostrar, prepararRota } from './risco.js';

const ORS_DIR = 'https://api.heigit.org/openrouteservice/v2/directions/';

export function getConfig() {
  const raw = Object.assign({ SUPABASE_URL: '', SUPABASE_KEY: '', ORS_KEY: '' }, window.CFG || {});
  return {
    SUPABASE_URL: String(raw.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''),
    SUPABASE_KEY: String(raw.SUPABASE_KEY || '').trim(),
    ORS_KEY: String(raw.ORS_KEY || '').trim(),
    ESCOLA:
      raw.ESCOLA && Number.isFinite(+raw.ESCOLA.lat) && Number.isFinite(+raw.ESCOLA.lng)
        ? { lat: +raw.ESCOLA.lat, lng: +raw.ESCOLA.lng }
        : null
  };
}

export function ors(url, opts = {}, orsKey = getConfig().ORS_KEY) {
  return fetch(url, {
    ...opts,
    headers: { Authorization: orsKey, ...(opts.headers || {}) }
  }).then(r => {
    if (!r.ok) throw new Error('ORS ' + r.status);
    return r.json();
  });
}

export function sb(path, opt = {}, cfg = getConfig()) {
  return fetch(cfg.SUPABASE_URL + '/rest/v1/' + path, {
    ...opt,
    headers: {
      apikey: cfg.SUPABASE_KEY,
      Authorization: 'Bearer ' + cfg.SUPABASE_KEY,
      'Content-Type': 'application/json',
      ...(opt.headers || {})
    }
  });
}

export async function rotasNativas(A, B, perfil, orsKey = getConfig().ORS_KEY) {
  const j = await ors(
    ORS_DIR + perfil + '/geojson',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coordinates: [
          [A.lng, A.lat],
          [B.lng, B.lat]
        ],
        instructions: false,
        alternative_routes: { target_count: 3, weight_factor: 1.6, share_factor: 0.6 }
      })
    },
    orsKey
  );
  return (j.features || []).map(f => ({
    coords: f.geometry.coordinates,
    dist: f.properties.summary.distance,
    dur: f.properties.summary.duration
  }));
}

export async function rota(pontos, perfil, options = null, orsKey = getConfig().ORS_KEY) {
  const body = { coordinates: pontos.map(p => [p.lng, p.lat]), instructions: false };
  if (options) body.options = options;
  const res = await ors(
    ORS_DIR + perfil + '/geojson',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    },
    orsKey
  );
  const f = res.features[0];
  return {
    coords: f.geometry.coordinates,
    dist: f.properties.summary.distance,
    dur: f.properties.summary.duration
  };
}

export async function rotaComInstrucoes(coords, perfil, orsKey = getConfig().ORS_KEY) {
  try {
    const j = await ors(
      ORS_DIR + perfil + '/geojson',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coordinates: amostrar(coords, 16),
          instructions: true,
          language: 'pt'
        })
      },
      orsKey
    );
    const f = j.features[0];
    const geo = prepararRota(f.geometry.coordinates);
    const passos = (f.properties.segments?.[0]?.steps || []).map(st => ({
      along: geo.acum[st.way_points?.[0]] ?? 0,
      instrucao: st.instruction || '',
      tipo: st.type
    }));
    return { geo, passos };
  } catch (e) {
    return { geo: prepararRota(coords), passos: [] };
  }
}

export async function fetchReverso(lat, lng) {
  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=5`);
    if (!r.ok) return null;
    const j = await r.json();
    const feats = j.features || [];
    const melhor =
      feats.find(f => f.properties?.street) ||
      feats.find(
        f =>
          f.properties?.name &&
          f.properties?.type !== 'postcode' &&
          !/^\d{5}-?\d{3}$/.test(f.properties.name)
      );
    const pr = melhor?.properties;
    if (!pr) return null;
    const rua = pr.street || pr.name || '';
    const num = pr.housenumber ? ', ' + pr.housenumber : '';
    const bairro = pr.district ? ' · ' + pr.district : '';
    return rua ? `${rua}${num}${bairro}` : null;
  } catch (e) {
    return null;
  }
}

export function expandirAbrev(txt) {
  const MAPA = {
    gen: 'General',
    dr: 'Doutor',
    prof: 'Professor',
    cel: 'Coronel',
    maj: 'Major',
    av: 'Avenida',
    r: 'Rua',
    trav: 'Travessa',
    'pça': 'Praça',
    pca: 'Praça'
  };
  return txt.replace(
    /\b(gen|dr|prof|cel|maj|av|trav|r|pça|pca)\.?(?=\s|,|$)/gi,
    (_, abrev) => MAPA[abrev.toLowerCase()]
  );
}

export async function buscarEnderecos(q, escola, orsKey = getConfig().ORS_KEY) {
  const qExp = expandirAbrev(q);
  const numeros = [...qExp.matchAll(/(?:^|[\s,])(\d{1,5})(?=$|[\s,])(?!\s+de\b)/g)];
  const numDigitado = numeros.length ? numeros[numeros.length - 1][1] : '';
  const consulta = /porto alegre/i.test(qExp) ? qExp : `${qExp}, Porto Alegre`;

  let orsP = Promise.resolve(null);
  if (orsKey) {
    const uOrs = new URL('https://api.heigit.org/pelias/v1/search');
    uOrs.search = new URLSearchParams({
      api_key: orsKey,
      text: consulta + ', RS, Brasil',
      size: 6,
      'focus.point.lon': escola.lng,
      'focus.point.lat': escola.lat,
      'boundary.country': 'BRA'
    });
    orsP = ors(uOrs, {}, orsKey);
  }

  const photonP = () =>
    fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(consulta)}&lat=${escola.lat}&lon=${escola.lng}&limit=6`
    ).then(r => (r.ok ? r.json() : null));

  const resOrs = (await Promise.allSettled([orsP]))[0];
  const orsVazio = !(resOrs.status === 'fulfilled' && resOrs.value?.features?.length);
  const resPhoton = orsVazio ? (await Promise.allSettled([photonP()]))[0] : { status: 'rejected' };

  const brutos = [];
  const addItem = (rua, num, bairro, lat, lng, fonte, precisao = '') => {
    if (!rua) return;
    if (lat < -30.25 || lat > -29.90 || lng < -51.35 || lng > -51.05) return;
    if (numDigitado && num && num !== numDigitado) return;
    const aproximado = ['centroid', 'interpolated', 'fallback'].includes(precisao);
    const exato = Boolean(num && !aproximado && (!numDigitado || num === numDigitado));
    const titulo = num ? `${rua}, ${num}` : numDigitado ? `${rua} · nº ${numDigitado} não encontrado` : rua;
    const subBase = [bairro, 'Porto Alegre', num && aproximado ? 'posição aproximada' : '']
      .filter(Boolean)
      .join(' · ');
    const sub = !num && numDigitado ? `${subBase} · confirme a entrada no mapa` : subBase;
    brutos.push({
      label: num ? `${rua}, ${num}${bairro ? ' · ' + bairro : ''}` : `${rua}${bairro ? ' · ' + bairro : ''}`,
      titulo,
      sub,
      lat,
      lng,
      exato,
      fonte,
      rua,
      numero: num,
      bairro,
      pedido: numDigitado,
      distEscola: distMetros(lat, lng, escola.lat, escola.lng)
    });
  };

  if (resOrs?.status === 'fulfilled' && resOrs.value?.features) {
    for (const f of resOrs.value.features) {
      const [lng, lat] = f.geometry.coordinates;
      const p = f.properties || {};
      addItem(
        p.street || p.name || '',
        p.housenumber || '',
        p.neighbourhood || p.borough || p.locality || '',
        lat,
        lng,
        'ors',
        p.accuracy || p.match_type || ''
      );
    }
  }

  if (resPhoton.status === 'fulfilled' && resPhoton.value?.features) {
    for (const f of resPhoton.value.features) {
      const [lng, lat] = f.geometry.coordinates;
      const p = f.properties || {};
      addItem(
        p.street || p.name || '',
        p.housenumber || '',
        p.district || p.suburb || p.locality || '',
        lat,
        lng,
        'photon'
      );
    }
  }

  brutos.sort((a, b) => b.exato - a.exato || a.distEscola - b.distEscola);
  const unicos = [];
  for (const item of brutos) {
    const chave = (item.label + '|' + item.exato).toLowerCase();
    if (!unicos.some(u => (u.label + '|' + u.exato).toLowerCase() === chave)) unicos.push(item);
    if (unicos.length >= 6) break;
  }
  return unicos;
}

export async function carregarDadosLocais() {
  const [s, p] = await Promise.all(
    ['sinistros_entorno.geojson', 'pontos_criticos.geojson'].map(u =>
      fetch(u).then(r => {
        if (!r.ok) throw new Error(u + ' ' + r.status);
        return r.json();
      })
    )
  );
  return { sinistros: s, pontosCriticos: p };
}

export async function carregarRelatosAprovados(cfg = getConfig()) {
  const r = await sb(
    'relatos?select=id,lat,lon,categoria,descricao,criado_em,confirmacoes&status=eq.aprovado',
    {},
    cfg
  );
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export async function enviarRelato({ lat, lon, categoria, descricao }, cfg = getConfig()) {
  const r = await sb(
    'relatos',
    {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        lat,
        lon,
        categoria,
        descricao: descricao ? String(descricao).trim().slice(0, 300) : null
      })
    },
    cfg
  );
  if (!r.ok) throw new Error(String(r.status));
  return true;
}

export async function confirmarRelato(relatoId, cliente, cfg = getConfig()) {
  const r = await sb(
    'confirmacoes',
    {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ relato_id: relatoId, cliente })
    },
    cfg
  );
  return r;
}

export async function registrarContribuicaoEndereco(info, ll, cfg = getConfig()) {
  if (!cfg.SUPABASE_URL) return;
  try {
    await sb(
      'contribuicoes_endereco',
      {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          rua: info.rua,
          numero: info.pedido,
          bairro: info.bairro || null,
          lat: ll.lat,
          lon: ll.lng,
          fonte: info.fonte || null,
          status: 'pendente'
        })
      },
      cfg
    );
  } catch (e) {}
}
