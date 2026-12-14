// risco.js — Motor geoespacial e cálculo de exposição ao risco (módulo puro)

export const ESCOLA_PADRAO = { lat: -30.04425, lng: -51.21282 };
export const RAIO_COBERTURA_M = 2500;
export const CRIT_RAIO = 45;

// Bounding box alinhada com a constraint CHECK do PostgreSQL/Supabase
export const AREA_ESTUDO_BBOX = {
  latMin: -30.10,
  latMax: -30.00,
  lonMin: -51.26,
  lonMax: -51.16
};

export const RISCO = {
  raio: 28,
  expoente: 1.4,
  pesoAtrop: 3.5,
  pesoCicl: 2.0,
  pesoOutro: 1.0,
  pesoRelato: 1.6,
  queda: 0.85,
  confExtra: 0.2,
  confMax: 5,
  pesoDistKm: 1.8
};

export const RUAS = {
  'AV JOAO PESSOA': 'Av. João Pessoa',
  'AV AZENHA': 'Av. Azenha',
  'AV JERONIMO DE ORNELAS': 'Av. Jerônimo de Ornelas'
};

export const CATS = {
  sinalizacao: 'Sinalização ruim',
  faixa_apagada: 'Faixa apagada',
  via_precaria: 'Calçada / via ruim',
  semaforo: 'Semáforo curto',
  iluminacao: 'Pouca iluminação',
  acessibilidade: 'Sem acessibilidade',
  outro: 'Outro problema'
};

const cap = s => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');

export function dentroAreaEstudo(lat, lon, bbox = AREA_ESTUDO_BBOX) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= bbox.latMin &&
    lat <= bbox.latMax &&
    lon >= bbox.lonMin &&
    lon <= bbox.lonMax
  );
}

export function distMetros(lat1, lon1, lat2, lon2) {
  const kx = 111320 * Math.cos((lat1 * Math.PI) / 180);
  const ky = 110540;
  return Math.hypot((lon2 - lon1) * kx, (lat2 - lat1) * ky);
}

export function prepararRota(coords) {
  const lon0 = coords[0][0];
  const lat0 = coords[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const xy = coords.map(([lo, la]) => [(lo - lon0) * kx, (la - lat0) * ky]);
  const acum = [0];
  for (let i = 1; i < xy.length; i++) {
    acum.push(acum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  }
  return { xy, acum, total: acum[acum.length - 1], lon0, lat0, kx, ky };
}

export function projetar(geo, lon, lat) {
  const x = (lon - geo.lon0) * geo.kx;
  const y = (lat - geo.lat0) * geo.ky;
  let best = { d: Infinity, along: 0 };
  for (let i = 1; i < geo.xy.length; i++) {
    const [ax, ay] = geo.xy[i - 1];
    const [bx, by] = geo.xy[i];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    const d = Math.hypot(ax + t * dx - x, ay + t * dy - y);
    if (d < best.d) {
      best = { d, along: geo.acum[i - 1] + t * (geo.acum[i] - geo.acum[i - 1]) };
    }
  }
  return best;
}

export function amostrar(coords, n = 16) {
  if (coords.length <= n + 2) return coords;
  const out = [coords[0]];
  for (let k = 1; k <= n; k++) {
    out.push(coords[Math.round((k * (coords.length - 1)) / (n + 1))]);
  }
  out.push(coords[coords.length - 1]);
  return out;
}

export function avaliarPosicao(nav, lon, lat) {
  const p = projetar(nav.geo, lon, lat);
  const restante = Math.max(0, nav.geo.total - p.along);
  const eventos = [];

  if (restante <= 25 && !nav.anunciados.has('chegada')) {
    nav.anunciados.add('chegada');
    eventos.push({ tipo: 'chegada', texto: 'Você chegou ao destino.' });
  }

  for (const c of nav.criticos) {
    const a = c.along - p.along;
    if (a > 0 && a <= 150 && !nav.anunciados.has('c' + c.nome)) {
      nav.anunciados.add('c' + c.nome);
      eventos.push({
        tipo: 'critico',
        texto: `Atenção: ponto crítico em ${Math.round(a)} metros, ${c.nome}.`
      });
    }
  }

  nav.passos.forEach((ps, i) => {
    const a = ps.along - p.along;
    if (a <= 200 && a > 30 && !nav.anunciados.has('p200' + i)) {
      nav.anunciados.add('p200' + i);
      eventos.push({ tipo: 'passo', texto: `Em ${Math.round(a)} metros, ${ps.instrucao}` });
    }
    if (a <= 30 && a > -15 && !nav.anunciados.has('p30' + i)) {
      nav.anunciados.add('p30' + i);
      eventos.push({ tipo: 'passo', texto: ps.instrucao });
    }
  });

  const prox = nav.passos.find(ps => ps.along - p.along > -15);
  return {
    offset: p.d,
    restante,
    eventos,
    proximo: prox
      ? { texto: prox.instrucao, dist: Math.max(0, Math.round(prox.along - p.along)), tipo: prox.tipo }
      : null
  };
}

export function temRetorno(coords) {
  if (!coords || coords.length < 3) return false;
  const lat0 = coords[0][1];
  const lon0 = coords[0][0];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const pts = coords.map(([lo, la]) => [(lo - lon0) * kx, (la - lat0) * ky]);

  for (let i = 1; i < pts.length - 1; i++) {
    const v1x = pts[i][0] - pts[i - 1][0];
    const v1y = pts[i][1] - pts[i - 1][1];
    const v2x = pts[i + 1][0] - pts[i][0];
    const v2y = pts[i + 1][1] - pts[i][1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 > 5 && l2 > 5 && (v1x * v2x + v1y * v2y) / (l1 * l2) < -0.91) return true;
  }

  const acum = [0];
  for (let i = 1; i < pts.length; i++) {
    acum.push(acum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  for (let i = 0; i < pts.length - 2; i++) {
    for (let j = i + 2; j < pts.length; j++) {
      if (acum[j] - acum[i] > 45 && Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) < 14) {
        return true;
      }
    }
  }
  return false;
}

export function saoMuitoParecidas(r1, r2) {
  const c1 = r1.coords;
  const c2 = r2.coords;
  if (!c1.length || !c2.length) return false;
  const lat0 = c1[0][1];
  const lon0 = c1[0][0];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const seg1 = c1.map(([lo, la]) => [(lo - lon0) * kx, (la - lat0) * ky]);
  const amostras = 24;
  let perto = 0;

  for (let k = 0; k <= amostras; k++) {
    const [lo, la] = c2[Math.floor((k * (c2.length - 1)) / amostras)];
    const x = (lo - lon0) * kx;
    const y = (la - lat0) * ky;
    let d = Infinity;
    for (let i = 1; i < seg1.length; i++) {
      const [ax, ay] = seg1[i - 1];
      const [bx, by] = seg1[i];
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      d = Math.min(d, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
    if (d < 22) perto++;
  }
  return perto / (amostras + 1) >= 0.78;
}

export function candidatas(A, B) {
  const ky = 110540;
  const kx = 111320 * Math.cos((A.lat * Math.PI) / 180);
  const dx = (B.lng - A.lng) * kx;
  const dy = (B.lat - A.lat) * ky;
  const len = Math.hypot(dx, dy);
  if (len < 160) return [];
  const nx = -dy / len;
  const ny = dx / len;
  const o1 = Math.min(120, Math.max(85, len * 0.15));
  const o2 = Math.min(180, Math.max(135, len * 0.24));
  const pontos = [];

  for (const t of [0.5, 0.3, 0.7]) {
    const bx = A.lng + (B.lng - A.lng) * t;
    const by = A.lat + (B.lat - A.lat) * t;
    const offs = t === 0.5 ? [o1, -o1, o2, -o2] : [o1, -o1];
    for (const o of offs) {
      pontos.push({ lat: by + (o * ny) / ky, lng: bx + (o * nx) / kx });
    }
  }
  return pontos;
}

export function buildAvoidPolygons(pontosRisco, A, B, maxCentros = 3) {
  const centros = [];
  for (const h of pontosRisco) {
    if (distMetros(h.lat, h.lon, A.lat, A.lng) < 55) continue;
    if (distMetros(h.lat, h.lon, B.lat, B.lng) < 55) continue;
    if (centros.some(c => distMetros(h.lat, h.lon, c.lat, c.lon) < 50)) continue;
    centros.push({ lat: h.lat, lon: h.lon });
    if (centros.length >= maxCentros) break;
  }
  if (!centros.length) return null;
  const dLat = 0.00024;
  const dLon = 0.00028;
  return {
    type: 'MultiPolygon',
    coordinates: centros.map(c => [[
      [c.lon - dLon, c.lat - dLat],
      [c.lon + dLon, c.lat - dLat],
      [c.lon + dLon, c.lat + dLat],
      [c.lon - dLon, c.lat + dLat],
      [c.lon - dLon, c.lat - dLat]
    ]])
  };
}

export function distAoTrajeto(seg, x, y) {
  let d = Infinity;
  for (let i = 1; i < seg.length; i++) {
    const [ax, ay] = seg[i - 1];
    const [bx, by] = seg[i];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return d;
}

export function distRotaPonto(coords, lat, lon) {
  const lon0 = coords[0][0];
  const lat0 = coords[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const seg = coords.map(([lo, la]) => [(lo - lon0) * kx, (la - lat0) * ky]);
  return distAoTrajeto(seg, (lon - lon0) * kx, (lat - lat0) * ky);
}

export function construirPontosRisco(sinistros, relatos, anoAtual = new Date().getFullYear(), P = RISCO) {
  const ptsSin = (sinistros || [])
    .filter(f => !f.properties.possivel_duplicidade)
    .map(f => {
      const p = f.properties;
      const [lo, la] = f.geometry.coordinates;
      const atrop = p.tipo === 'ATROPELAMENTO';
      const cicl = p.vitimas_ciclistas > 0;
      return {
        lat: la,
        lon: lo,
        tipo: atrop ? 'atrop' : cicl ? 'cicl' : 'outro',
        fator: Math.pow(P.queda, Math.max(0, anoAtual - p.ano)),
        txt: `${cap(p.tipo)} · ${RUAS[p.rua] || p.rua}${p.numero ? ', ' + p.numero : ''} (${p.ano})`
      };
    });

  const ptsRel = (relatos || []).map(x => {
    const nome = CATS[x.categoria] || x.categoria;
    return {
      lat: x.lat,
      lon: x.lon,
      tipo: 'relato',
      txt: 'Relato: ' + nome,
      fator: 1 + Math.min(x.confirmacoes || 0, P.confMax) * P.confExtra
    };
  });

  return [...ptsSin, ...ptsRel];
}

export function risco(coords, dist, pts, P = RISCO) {
  const lon0 = coords[0][0];
  const lat0 = coords[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const seg = coords.map(([lo, la]) => [(lo - lon0) * kx, (la - lat0) * ky]);
  const hits = [];
  let total = 0;

  for (const e of pts) {
    const d = distAoTrajeto(seg, (e.lon - lon0) * kx, (e.lat - lat0) * ky);
    if (d < P.raio) {
      const base =
        e.tipo === 'atrop'
          ? P.pesoAtrop
          : e.tipo === 'cicl'
          ? P.pesoCicl
          : e.tipo === 'relato'
          ? P.pesoRelato
          : P.pesoOutro;
      const w = base * e.fator * Math.pow(1 - d / P.raio, P.expoente);
      total += w;
      hits.push({ txt: e.txt, tipo: e.tipo, lat: e.lat, lon: e.lon, d, w });
    }
  }
  const km = Math.max(dist, 50) / 1000;
  return { total, score: total + P.pesoDistKm * km, hits };
}

export function rankear(cands, pts, P = RISCO) {
  const av = cands
    .map(r => Object.assign({}, r, risco(r.coords, r.dist, pts, P)))
    .sort((a, b) => a.score - b.score || a.total - b.total || a.dist - b.dist);
  const uni = [];
  for (const r of av) {
    if (!uni.some(u => saoMuitoParecidas(u, r))) uni.push(r);
  }
  return uni;
}

export function removerDominadas(lista) {
  return lista.filter(
    (b, i) =>
      !lista.some(
        (a, j) =>
          j !== i &&
          a.dist <= b.dist &&
          a.hits.length <= b.hits.length &&
          a.total <= b.total &&
          (a.dist < b.dist || a.hits.length < b.hits.length || a.total < b.total)
      )
  );
}

export function rodarDiagnosticoSensibilidade(cand, rotas, pts, funil = {}) {
  if (!cand || !cand.length || !rotas || !rotas.length) {
    return 'Calcule uma rota antes de rodar o diagnóstico.';
  }
  const linhaFunil = `Funil: ${funil.tentativas} requisições, ${funil.recebidas} trajetos recebidos, ${funil.semVolta} sem retorno em U, ${funil.noLimite} dentro de +35%, ${funil.distintas} distintos, ${funil.finais} não-dominados.`;
  if ((funil.distintas || 0) < 2) {
    return linhaFunil + ' Apenas um trajeto distinto encontrado para este par.';
  }

  const alvo = Math.round(rotas[0].dist);
  const grade = [];
  for (const raio of [20, 28, 40]) {
    for (const pesoAtrop of [2, 3.5, 5]) {
      for (const pesoOutro of [0.5, 1, 2]) {
        for (const expoente of [1, 1.4, 2]) {
          grade.push({ ...RISCO, raio, pesoAtrop, pesoOutro, expoente });
        }
      }
    }
  }

  let mantida = 0;
  const venc = {};
  for (const P of grade) {
    const top = Math.round(rankear(cand, pts, P)[0].dist);
    venc[top + ' m'] = (venc[top + ' m'] || 0) + 1;
    if (top === alvo) mantida++;
  }
  const lista = Object.entries(venc)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} (${n}×)`)
    .join(', ');

  return `${linhaFunil} O vencedor se manteve em ${mantida} de ${grade.length} combinações (${lista}).`;
}
