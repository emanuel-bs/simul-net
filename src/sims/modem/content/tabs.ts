// Abas próprias do simulador de modem: painel do modem (LEDs e terminal), osciloscópio com as amostras reais da
// gravação, o áudio e as fases do PPP. O painel, o osciloscópio e as fases acompanham o relógio; a aba Áudio é fixa,
// para que a reprodução não seja interrompida a cada passo.
import { esc, type Trace } from '../../../sim-core';
import type { TabDef } from '../../../sim-core/ui';
import { fmtTempo, REC_FIM, type Trecho } from '../engine';
import { REC_DUR_MS, REC_PEAKS, REC_RATE, REC_RMS, REC_SAMPLES, REC_WAVES, REC_WIN_MS } from './gravacao';

/** Caminho do áudio, relativo à base do site. */
export const AUDIO = (import.meta.env?.BASE_URL ?? '/') + 'audio/modem-discado-v90.mp3';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
let waves: Int8Array | null = null;
/** Amostras da gravação (int8), decodificadas do base64 uma única vez. */
function amostras(): Int8Array {
  if (waves) return waves;
  const s = REC_WAVES.replace(/=+$/, '');
  const out = new Int8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((i + 2 < s.length ? B64.indexOf(s[i + 2]) : 0) << 6) | (i + 3 < s.length ? B64.indexOf(s[i + 3]) : 0);
    const b = [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
    for (let k = 0; k < 3 && o < out.length; k++) out[o++] = b[k] > 127 ? b[k] - 256 : b[k];
  }
  waves = out;
  return out;
}

/** Último valor de um estado até o instante dado. */
function estado(tr: Trace, key: string, now: number): { val: string; cls: string } {
  let v = { val: '-', cls: 'closed' };
  tr.states.forEach((s) => {
    if (s.key === key && s.t <= now + 1e-9) v = { val: s.val, cls: s.cls };
  });
  return v;
}

/** Trecho de sinal ativo no instante dado (o que começou por último). */
function trechoEm(tr: Trace, now: number): Trecho | null {
  let cur: Trecho | null = null;
  ((tr.raw.trechos || []) as Trecho[]).forEach((x) => {
    if (x.t0 <= now + 1e-9 && now < x.t1) cur = x;
  });
  return cur;
}

const led = (nome: string, desc: string, on: boolean): string =>
  '<div class="mdm-led"><span class="mdm-bulb' + (on ? ' on' : '') + '" aria-hidden="true"></span><b>' + nome + '</b><span>' + desc + ': ' + (on ? 'aceso' : 'apagado') + '</span></div>';

const painel: TabDef = {
  id: 'painel',
  label: 'Modem',
  render: (tr, ctx) => {
    const now = ctx.timeAt(ctx.c);
    const aceso = (k: string) => estado(tr, k, now).val === 'aceso';
    const emTransito = (f: (from: string, to: string) => boolean) => tr.msgs.some((m) => f(m.from, m.to) && m.tSend <= now + 1e-9 && now <= m.tArr + 1e-9);
    const sd = emTransito((from) => from === 'pc');
    const rd = emTransito((_f, to) => to === 'pc');
    let h = '<h3>Painel frontal do modem em ' + fmtTempo(now) + '</h3><div class="mdm-leds">';
    h += led('HS', 'alta velocidade', aceso('hs'));
    h += led('AA', 'atendimento automático', false);
    h += led('CD', 'portadora detectada', aceso('cd'));
    h += led('OH', 'fora do gancho', aceso('oh'));
    h += led('RD', 'recebendo dados', rd);
    h += led('SD', 'enviando dados', sd);
    h += led('TR', 'terminal pronto', aceso('tr'));
    h += '</div><p>SD e RD piscam quando passa um byte pela porta serial, nos dois sentidos. AA fica apagado porque o modem está ligando, e não esperando chamadas. Os nomes e o significado dos LEDs variam um pouco entre fabricantes.</p>';
    const linhas = ((tr.raw.terminal || []) as { t: number; who: string; text: string }[]).filter((l) => l.t <= now + 1e-9);
    h += '<h3>Terminal (porta serial)</h3><pre class="mdm-term">' + (linhas.length ? linhas.map((l) => (l.who === 'pc' ? '&gt; ' : '  ') + esc(l.text)).join('\n') : '(nada ainda)') + '</pre>';
    h += '<p class="muted">As linhas com "&gt;" são comandos do computador; as demais são respostas do modem. Depois do CONNECT, o modem não interpreta mais comandos: os bytes do PPP passam direto.</p>';
    return h;
  },
};

const W = 600;
const H = 180;
function onda(k: number): string {
  const s = amostras();
  const off = k * REC_SAMPLES;
  let pts = '';
  for (let i = 0; i < REC_SAMPLES; i++) {
    const v = s[off + i] || 0;
    pts += (i ? ' ' : '') + ((i * W) / (REC_SAMPLES - 1)).toFixed(1) + ',' + (H / 2 - (v / 127) * (H * 0.45)).toFixed(1);
  }
  return pts;
}

function grade(): string {
  let g = '';
  for (let i = 0; i <= 12; i++) g += '<line x1="' + (i * W) / 12 + '" y1="0" x2="' + (i * W) / 12 + '" y2="' + H + '" class="mdm-grid"/>';
  for (let i = 0; i <= 6; i++) g += '<line x1="0" y1="' + (i * H) / 6 + '" x2="' + W + '" y2="' + (i * H) / 6 + '" class="mdm-grid"/>';
  return g;
}

/** Envoltória da gravação inteira, com o trecho atual e o cursor. */
function envoltoria(rec: number | null, tc: Trecho | null): string {
  const n = REC_RMS.length;
  const bw = W / n;
  let h = '<svg class="mdm-env" viewBox="0 0 ' + W + ' 60" role="img" aria-label="Intensidade da gravação ao longo dos 27 segundos' + (rec !== null ? ', com o cursor em ' + fmtTempo(rec) : '') + '">';
  if (tc && tc.r0 !== null) {
    const a = (tc.r0 / REC_DUR_MS) * W;
    const b = (Math.min(REC_DUR_MS, tc.r0 + (tc.t1 - tc.t0)) / REC_DUR_MS) * W;
    h += '<rect x="' + a.toFixed(1) + '" y="0" width="' + Math.max(1, b - a).toFixed(1) + '" height="60" class="mdm-env-sel"/>';
  }
  REC_RMS.forEach((v, i) => {
    const hh = Math.max(1, (v / 60) * 56);
    h += '<rect x="' + (i * bw).toFixed(1) + '" y="' + (58 - hh).toFixed(1) + '" width="' + Math.max(1, bw - 0.4).toFixed(2) + '" height="' + hh.toFixed(1) + '" class="mdm-env-bar"/>';
  });
  if (rec !== null) h += '<line x1="' + ((rec / REC_DUR_MS) * W).toFixed(1) + '" y1="0" x2="' + ((rec / REC_DUR_MS) * W).toFixed(1) + '" y2="60" class="mdm-cursor"/>';
  return h + '</svg>';
}

const osc: TabDef = {
  id: 'osc',
  label: 'Osciloscópio',
  render: (tr, ctx) => {
    const now = ctx.timeAt(ctx.c);
    const tc = trechoEm(tr, now);
    const rec = tc && tc.r0 !== null ? Math.min(REC_DUR_MS - 1, tc.r0 + (now - tc.t0)) : null;
    const k = rec !== null ? Math.min(REC_RMS.length - 1, Math.floor(rec / REC_WIN_MS)) : -1;
    const ms = ((REC_SAMPLES / REC_RATE) * 1000).toFixed(2).replace('.', ',');
    let h = '<h3>Osciloscópio: ' + esc(tc ? tc.sinal : 'linha sem sinal') + '</h3>';
    const desc = rec !== null ? 'Forma de onda real da gravação em ' + fmtTempo(rec) + ', janela de ' + ms + ' ms' : 'Sem forma de onda: linha em repouso ou sinal fora da gravação';
    h += '<svg class="mdm-scope" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(desc) + '">' + grade();
    if (rec !== null) h += '<polyline points="' + onda(k) + '" class="mdm-wave"/>';
    else h += '<line x1="0" y1="' + H / 2 + '" x2="' + W + '" y2="' + H / 2 + '" class="mdm-wave"/>';
    h += '</svg>';
    if (rec !== null) {
      const pk = REC_PEAKS[k] || [];
      h += '<p><b>Gravação em ' + fmtTempo(rec) + '</b>: ' + REC_SAMPLES + ' amostras reais (' + ms + ' ms a ' + REC_RATE / 1000 + ' kHz). ' + (pk.length ? 'Picos medidos nesta janela de 100 ms: <b>' + pk.join(', ') + ' Hz</b>.' : 'Nesta janela de 100 ms não há tom dominante: ' + (REC_RMS[k] > 2 ? 'espectro largo (chiado).' : 'silêncio.')) + '</p>';
    } else if (tc) {
      h += '<p>Não há gravação deste sinal. ' + (now >= REC_FIM ? '' : 'O osciloscópio só mostra o que foi gravado: nada é sintetizado.') + '</p>';
    } else h += '<p>Nenhum sinal na linha neste instante.</p>';
    if (tc) h += '<p><b>Norma:</b> ' + esc(tc.norma) + '.</p>';
    if (tc && tc.aviso && rec !== null) h += '<p class="muted">' + esc(tc.aviso) + '</p>';
    if (tc && tc.sinal === 'alto-falante desligado') h += '<p class="muted">Depois do CONNECT, o PPP segue na linha, mas o modem não o reproduz e a gravação termina em ' + fmtTempo(REC_DUR_MS) + '.</p>';
    h += '<h3>Gravação inteira</h3>' + envoltoria(rec, tc) + '<p class="muted">Cada barra é a intensidade (RMS) de 100 ms. A faixa destacada é o trecho do sinal atual e a linha vertical, o instante mostrado.</p>';
    return h;
  },
};

const audio: TabDef = {
  id: 'audio',
  label: 'Áudio',
  render: (tr) => {
    let h = '<h3>Gravação de uma conexão V.90</h3><figure class="mdm-audio"><audio controls preload="none" src="' + AUDIO + '" aria-label="Gravação completa da conexão discada, 27 segundos"></audio><figcaption>Gravação completa (27 s). O relógio do simulador, em segundos, é o mesmo da gravação até o CONNECT.</figcaption></figure>';
    const tt = ((tr.raw.trechos || []) as Trecho[]).filter((x) => x.r0 !== null && x.t1 > x.t0);
    if (!tt.length) return h;
    h += '<h3>Ouvir cada trecho deste cenário</h3><table class="sc-msgs"><thead><tr><th>Sinal</th><th>Intervalo</th><th>Ouvir</th></tr></thead><tbody>';
    tt.forEach((x) => {
      const a = (x.r0 as number) / 1000;
      const b = Math.min(REC_DUR_MS, (x.r0 as number) + (x.t1 - x.t0)) / 1000;
      h += '<tr><td>' + esc(x.sinal) + '</td><td class="meaning">' + fmtTempo(a * 1000) + ' a ' + fmtTempo(b * 1000) + '</td><td><audio controls preload="none" src="' + AUDIO + '#t=' + a.toFixed(2) + ',' + b.toFixed(2) + '" aria-label="Ouvir ' + esc(x.sinal) + '"></audio></td></tr>';
    });
    h += '</tbody></table><p class="muted">Cada linha toca só o seu intervalo (fragmento de mídia <code>#t=início,fim</code>). Sinais que não estão na gravação, como o tom de ocupado, não aparecem aqui. O áudio só toca depois de um clique, por regra dos navegadores.</p>';
    return h;
  },
};

const FASES: [string, string][] = [
  ['Dead', 'sem enlace: antes do CONNECT ou depois de desligar'],
  ['Establish', 'o LCP negocia as opções do enlace'],
  ['Authenticate', 'PAP ou CHAP, se pedido no LCP'],
  ['Network', 'o IPCP configura o IP; depois, os datagramas passam'],
  ['Terminate', 'o LCP encerra o enlace (Terminate-Request e Ack)'],
];

const fases: TabDef = {
  id: 'fases',
  label: 'Fases do PPP',
  render: (tr, ctx) => {
    const now = ctx.timeAt(ctx.c);
    const atual = estado(tr, 'fase', now).val.split(' ')[0];
    let h = '<h3>Fases do PPP (RFC 1661, seção 3.2)</h3><table class="sc-msgs"><thead><tr><th>Fase</th><th>O que acontece</th><th>Agora</th></tr></thead><tbody>';
    FASES.forEach(([f, d]) => {
      h += '<tr><td>' + f + '</td><td class="meaning">' + d + '</td><td class="' + (f === atual ? 'osi-act' : 'osi-off') + '">' + (f === atual ? 'fase atual' : '') + '</td></tr>';
    });
    h += '</tbody></table><p>O PPP só sai da fase Dead quando o meio físico está pronto: aqui, no CONNECT do modem. Uma falha de autenticação leva direto à fase Terminate (RFC 1661, seção 3.5).</p>';
    return h;
  },
};

export const tabs: TabDef[] = [painel, osc, audio, fases];
