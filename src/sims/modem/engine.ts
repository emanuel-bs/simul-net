// Motor do simulador de modem discado: comandos AT, sinais na linha telefônica, identificação (V.8bis e V.8),
// treinamento (V.34 e V.90) e o PPP (LCP, PAP ou CHAP e IPCP) até o primeiro datagrama IP.
// Os instantes da parte analógica são os da gravação real (public/audio/modem-discado-v90.mp3), medidos por análise
// espectral: o relógio do simulador e o áudio andam juntos. Depois do CONNECT o alto-falante do modem desliga e a
// gravação termina; o PPP segue com atrasos didáticos. Função pura: o mesmo parâmetro produz o mesmo trace.
import { COLORS, newTrace, type Column, type Field, type StateDef, type Trace } from '../../sim-core';
import { chapResposta, DESAFIO, DNS1, DNS2, IP_CLIENTE, IP_NAS, MAGIC_ISP, MAGIC_PC, NAS_NOME, NUMERO, OPT, pppFrame, PROTO, SENHA_ERRADA, SENHA_OK, USUARIO, type Body, type PppFrame } from './model';

export interface ModemParams {
  chamada: 'atende' | 'ocupado' | 'sem-tom' | 'nao-atende';
  linha: 'boa' | 'ruidosa' | 'ruim' | 'falha';
  auth: 'pap' | 'chap';
  senha: 'ok' | 'errada';
  dns: boolean;
}

export const C = { at: COLORS.tcp as string, tom: COLORS.plain as string, neg: '#B48EF0', ppp: COLORS.data as string, falha: COLORS.bad as string, dados: COLORS.enc as string };

export const COLS: Column[] = [
  { key: 'pc', label: 'Computador', sub: 'DTE: discador e PPP' },
  { key: 'mdm', label: 'Modem', sub: 'DCE analógico V.90' },
  { key: 'rede', label: 'Rede telefônica', sub: 'central e PSTN' },
  { key: 'isp', label: 'Provedor', sub: 'modem digital e servidor de acesso', addr: IP_NAS },
];

export const STATES: StateDef[] = [
  { key: 'tr', label: 'LED TR (terminal pronto)' },
  { key: 'oh', label: 'LED OH (fora do gancho)' },
  { key: 'cd', label: 'LED CD (portadora)' },
  { key: 'hs', label: 'LED HS (alta velocidade)' },
  { key: 'taxa', label: 'Taxa (bit/s)' },
  { key: 'fase', label: 'Fase do PPP' },
  { key: 'situacao', label: 'Situação' },
];

/** Trecho de sinal na linha e, quando existe, o ponto correspondente da gravação (ms). */
export interface Trecho {
  t0: number;
  t1: number;
  /** Instante da gravação que corresponde a t0; null quando o sinal não está na gravação. */
  r0: number | null;
  sinal: string;
  /** Valores da norma, para comparar com o que foi medido. */
  norma: string;
  /** O sinal no osciloscópio vem de uma conexão diferente da do cenário (por exemplo, a taxa). */
  aviso?: string;
}

/** Duração da gravação (ms) e instante em que o alto-falante desliga, depois do CONNECT. */
export const REC_FIM = 27000;
export const T_CONNECT = 26400;
/** Atraso de ida no enlace discado depois do CONNECT (ms, ilustrativo). */
const OW = 75;

const fmtTaxa = (n: number): string => String(n);
/** Taxas do V.90 no sentido do provedor para o assinante: 28 000 a 56 000 bit/s em passos de 8000/6 (V.90, seção 5.1). */
export const taxaV90 = (k: number): number => Math.floor(28000 + (k * 8000) / 6);

export function buildModem(P: ModemParams, _sub: string): Trace {
  const tr = newTrace(COLS, STATES, 2 * OW);
  const trechos: Trecho[] = [];
  const frames: { mid: number; f: PppFrame }[] = [];
  const terminal: { t: number; who: 'pc' | 'mdm'; text: string }[] = [];
  const R: Record<string, any> = { P, trechos, frames, terminal, result: 'ok', taxa: 0, up: 0, modo: '' };
  tr.raw = R;

  const ruim = P.linha === 'ruim';
  const down = P.linha === 'boa' ? taxaV90(16) : P.linha === 'ruidosa' ? taxaV90(11) : 26400;
  const up = P.linha === 'boa' ? 28800 : 26400;
  const aviso = P.linha === 'boa' ? undefined : 'A gravação é de uma conexão V.90 em linha boa; nesta linha o sinal real seria parecido, mas não idêntico.';

  /** Sinal analógico na linha: mensagem com instante fixo, sem tamanho de quadro, e o trecho correspondente da gravação. */
  const sinal = (t0: number, t1: number, from: string, to: string, label: string, o: { proto: string; color: string; fields: Field[]; info: string; about: string; norma: string; rec?: boolean; phase: string }) => {
    const m = tr.add(from, to, { at: t0, dur: t1 - t0, par: true, label, proto: o.proto, color: o.color, len: 0, fields: o.fields, info: o.info, about: o.about, phaseName: o.phase });
    trechos.push({ t0, t1, r0: o.rec === false ? null : t0, sinal: label, norma: o.norma, aviso: o.rec === false ? undefined : aviso });
    tr.t = Math.max(tr.t, t1);
    return m;
  };
  /** Linha de comando ou resposta entre o computador e o modem pela porta serial. */
  const at = (t: number, from: 'pc' | 'mdm', text: string, about: string, fields: Field[]) => {
    const bytes = from === 'pc' ? text.length + 1 : text.length + 4;
    terminal.push({ t, who: from, text });
    return tr.add(from, from === 'pc' ? 'mdm' : 'pc', { at: t, dur: 30, par: true, label: text, proto: from === 'pc' ? 'Comando AT' : 'Resultado', color: C.at, len: bytes, fields, info: text, about, phaseName: 'at' });
  };
  /** Quadro PPP entre o computador e o servidor de acesso: atravessa o modem e a rede sem ser interpretado. */
  const ppp = (t: number, from: 'pc' | 'isp', proto: number, code: number, id: number, body: Body, about: string, color = C.ppp) => {
    const f = pppFrame(proto, code, id, body);
    const m = tr.add(from, from === 'pc' ? 'isp' : 'pc', { at: t, dur: OW, par: true, label: proto === PROTO.IP ? 'IPv4' : f.codeName, proto: proto === PROTO.IP ? 'IPv4/PPP' : ({ 0xc021: 'LCP', 0xc023: 'PAP', 0xc223: 'CHAP', 0x8021: 'IPCP' } as Record<number, string>)[proto], color, len: f.bytes.length, fields: f.fields, info: about, about, phaseName: 'ppp' });
    frames.push({ mid: m.id, f });
    tr.t = Math.max(tr.t, t + OW);
    return m;
  };
  const fim = (t: number, result: string, texto: string, cls: 'est' | 'bad') => {
    R.result = result;
    tr.st(t, 'situacao', texto, cls);
    tr.mile(t, result === 'ok' ? 'Conectado' : 'Falha', texto);
  };
  const desliga = (t: number) => {
    tr.ev(t, 'mdm', 'volta ao gancho', '');
    tr.st(t, 'oh', 'apagado', 'closed');
    tr.st(t, 'cd', 'apagado', 'closed');
    tr.st(t, 'hs', 'apagado', 'closed');
  };

  // Estado inicial: o computador abriu a porta serial e ativou o DTR (LED TR).
  tr.st(0, 'tr', 'aceso', 'est');
  tr.st(0, 'oh', 'apagado', 'closed');
  tr.st(0, 'cd', 'apagado', 'closed');
  tr.st(0, 'hs', 'apagado', 'closed');
  tr.st(0, 'taxa', '-', 'closed');
  tr.st(0, 'fase', 'Dead', 'closed');
  tr.st(0, 'situacao', 'discando', 'warn');
  tr.mile(0, 'Início', 'porta serial aberta');

  // 1. Comandos AT (V.250). A gravação começa com a linha em silêncio.
  tr.phase('1. Comandos AT', 'at');
  trechos.push({ t0: 0, t1: 1500, r0: 0, sinal: 'linha em repouso', norma: 'sem sinal: o modem ainda está no gancho' });
  at(0, 'pc', 'ATZ', 'O discador restaura a configuração padrão do modem (V.250, seção 6.1.1).', [{ sec: 'Comando (V.250)' }, ['Linha', 'ATZ', 'prefixo AT e o comando Z, terminada por CR'], ['Z', 'Reset to default configuration', 'V.250, seção 6.1.1']]);
  at(150, 'mdm', 'OK', 'O modem aceitou o comando.', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'OK', 'código numérico 0'], ['Significado', 'comando executado', '']]);
  at(400, 'pc', 'AT&F', 'Configuração de fábrica (V.250, seção 6.1.2).', [{ sec: 'Comando (V.250)' }, ['Linha', 'AT&F', ''], ['&F', 'Set to factory-defined configuration', 'V.250, seção 6.1.2']]);
  at(550, 'mdm', 'OK', 'O modem aceitou o comando.', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'OK', 'código numérico 0']]);
  at(800, 'pc', 'ATDT' + NUMERO, 'Disca em tom (DTMF) o número do provedor (V.250, seções 6.3.1 e 6.3.1.3).', [{ sec: 'Comando (V.250, seção 6.3.1)' }, ['Linha', 'ATDT' + NUMERO, ''], ['D', 'Dial', 'disca e tenta a conexão'], ['T', 'Select tone dialling', 'modificador: discagem por tons (seção 6.3.1.3)'], ['Número', NUMERO, 'fictício; a gravação tem outro número']]);
  tr.ev(1000, 'mdm', 'fora do gancho', '');
  tr.st(1000, 'oh', 'aceso', 'est');
  sinal(1000, 1400, 'mdm', 'rede', 'Fora do gancho', { proto: 'Linha', color: C.tom, phase: 'at', rec: false, norma: 'laço de corrente contínua fechado', fields: [{ sec: 'Sinalização de linha' }, ['Ação', 'fecha o laço', 'a corrente no par telefônico avisa a central que o terminal quer discar'], ['Som', 'nenhum', 'não há tom: é uma mudança de corrente']], info: 'o modem ocupa a linha (off-hook)', about: 'O modem fecha o laço de corrente da linha, como um telefone tirado do gancho.' });

  // 2. Tom de discagem e DTMF.
  tr.phase('2. Discagem', 'disc');
  if (P.chamada === 'sem-tom') {
    tr.ev(1500, 'mdm', 'espera o tom de discagem', '');
    trechos.push({ t0: 1500, t1: 6500, r0: null, sinal: 'linha muda', norma: 'nenhum tom: a central não respondeu' });
    tr.wait(5000);
    tr.ev(6500, 'mdm', 'sem tom de discagem', 'bad');
    at(6500, 'mdm', 'NO DIALTONE', 'Nenhum tom de discagem foi detectado (V.250, seção 5.7.1, código 6).', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'NO DIALTONE', 'código numérico 6'], ['Causa', 'linha sem tom', 'fio desligado, linha cortada ou extensão em uso']]);
    desliga(6600);
    fim(6600, 'sem-tom', 'NO DIALTONE: linha sem tom de discagem', 'bad');
    tr.t = 6700;
    return tr;
  }
  sinal(1500, 1800, 'rede', 'mdm', 'Tom de discagem', { proto: 'Tom', color: C.tom, phase: 'disc', norma: 'na gravação: 350 + 440 Hz; o tom varia de país para país', fields: [{ sec: 'Sinal da central' }, ['Medido na gravação', '350 Hz + 440 Hz', 'dois tons contínuos somados'], ['Significado', 'linha livre', 'a central está pronta para receber os dígitos'], ['Observação', 'varia por país', 'no Brasil o tom de discagem tem outra frequência']], info: 'a central oferece o tom de discagem', about: 'A central indica que está pronta para receber o número.' });
  sinal(1800, 3900, 'mdm', 'rede', 'DTMF ' + NUMERO, { proto: 'DTMF', color: C.tom, phase: 'disc', norma: 'Q.23: grupo baixo 697, 770, 852, 941 Hz e grupo alto 1209, 1336, 1477, 1633 Hz', fields: [{ sec: 'Sinalização multifrequencial (ITU-T Q.23)' }, ['Grupo baixo', '697, 770, 852, 941 Hz', 'a linha do teclado'], ['Grupo alto', '1209, 1336, 1477, 1633 Hz', 'a coluna do teclado'], ['Cada dígito', 'dois tons simultâneos', 'um de cada grupo (código 2 de 4 mais 2 de 4)'], ['Na gravação', 'cerca de 0,1 s de tom e 0,1 s de pausa', 'os dígitos da gravação não são os deste número']], info: 'o modem disca o número em tons', about: 'Cada dígito é um par de frequências, um do grupo baixo e um do grupo alto (ITU-T Q.23).' });

  // 3. Chamada em curso.
  tr.phase('3. Chamada em curso', 'cham');
  if (P.chamada === 'ocupado') {
    sinal(3900, 6900, 'rede', 'mdm', 'Tom de ocupado', { proto: 'Tom', color: C.falha, phase: 'cham', rec: false, norma: 'tom interrompido em cadência curta; frequências definidas por cada país', fields: [{ sec: 'Sinal da central' }, ['Significado', 'destino ocupado', 'todas as linhas do provedor estão em uso'], ['Forma', 'tom interrompido', 'cadência mais rápida que a do sinal de chamada']], info: 'a central devolve o tom de ocupado', about: 'O número chamado está ocupado.' });
    tr.ev(6900, 'mdm', 'detecta o tom de ocupado', 'bad');
    at(6900, 'mdm', 'BUSY', 'O modem detectou o tom de ocupado (V.250, seção 5.7.1, código 7).', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'BUSY', 'código numérico 7'], ['Causa', 'linha ocupada', 'o discador pode tentar de novo mais tarde']]);
    desliga(7000);
    fim(7000, 'ocupado', 'BUSY: provedor ocupado', 'bad');
    tr.t = 7100;
    return tr;
  }
  sinal(3900, 5200, 'rede', 'isp', 'Sinal de chamada', { proto: 'Linha', color: C.tom, phase: 'cham', norma: 'na gravação, só ruído de linha: o modem não reproduz o sinal de chamada', fields: [{ sec: 'Sinalização de linha' }, ['Para o provedor', 'corrente de toque', 'a linha do banco de modems toca'], ['Para o assinante', 'sinal de chamada (ringback)', 'nesta gravação não se ouve: só o ruído da linha']], info: 'a central faz tocar a linha do provedor', about: 'A chamada é encaminhada ao banco de modems do provedor.' });
  if (P.chamada === 'nao-atende') {
    const tFim = 3900 + 30000;
    sinal(5200, tFim - 200, 'rede', 'isp', 'Sinal de chamada', { proto: 'Linha', color: C.tom, phase: 'cham', rec: false, norma: 'a linha toca e ninguém atende', fields: [{ sec: 'Sinalização de linha' }, ['Situação', 'sem atendimento', 'nenhum modem do provedor atende'], ['Tempo limite', 'S7 = 30 s', 'valor do cenário; o S7 vai de 1 a 255 s (V.250, seção 6.3.10)']], info: 'ninguém atende', about: 'O provedor não atende dentro do tempo limite S7.' });
    tr.ev(tFim, 'mdm', 'esgota o S7', 'bad');
    at(tFim, 'mdm', 'NO CARRIER', 'A conexão não se completou dentro do S7 (V.250, seções 6.3.1 e 6.3.10, código 3).', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'NO CARRIER', 'código numérico 3'], ['Causa', 'tempo S7 esgotado', 'sem o modificador @, a falta de atendimento também vira NO CARRIER']]);
    desliga(tFim + 100);
    fim(tFim + 100, 'nao-atende', 'NO CARRIER: o provedor não atendeu', 'bad');
    tr.t = tFim + 200;
    return tr;
  }
  tr.ev(6000, 'isp', 'atende a chamada', '');

  // 4. Identificação: V.8bis e V.8.
  tr.phase('4. Identificação (V.8bis e V.8)', 'v8');
  const v21 = (ch: 'L' | 'H') => (ch === 'L' ? 'V.21(L): canal 1, 1180 e 980 Hz' : 'V.21(H): canal 2, 1850 e 1650 Hz');
  sinal(6050, 6450, 'isp', 'mdm', 'CRe', { proto: 'V.8bis', color: C.neg, phase: 'v8', norma: 'V.8bis, Tabelas 1 e 2: 1375 + 2002 Hz e depois 400 Hz', fields: [{ sec: 'Sinal V.8bis (seções 6.3 e 7.1)' }, ['Sinal', 'CRe (Capabilities Request)', 'enviado pela estação que atende automaticamente'], ['Segmento 1', '1375 Hz + 2002 Hz', 'par de tons da estação que inicia a transação'], ['Segmento 2', '400 Hz', 'tom único que identifica o CRe'], ['Medido na gravação', 'cerca de 1370 e 2000 Hz, depois 400 Hz', 'confere com a Tabela 1 e a Tabela 2']], info: 'o modem do provedor pede as capacidades do outro lado', about: 'Pedido de capacidades do V.8bis, enviado por quem atendeu.' });
  sinal(6450, 7000, 'mdm', 'isp', 'CRd', { proto: 'V.8bis', color: C.neg, phase: 'v8', norma: 'V.8bis, Tabelas 1 e 2: 1529 + 2225 Hz e depois 1900 Hz', fields: [{ sec: 'Sinal V.8bis (seções 6.3 e 7.1)' }, ['Sinal', 'CRd', 'resposta da estação que chamou a um CRe'], ['Segmento 1', '1529 Hz + 2225 Hz', 'par de tons da estação que responde'], ['Segmento 2', '1900 Hz', 'tom único que identifica o CRd'], ['Medido na gravação', 'cerca de 1530 e 2220 Hz, depois 1900 Hz', 'confere com a norma']], info: 'o modem do assinante responde', about: 'Resposta do V.8bis, enviada por quem chamou.' });
  const msg8bis = (t0: number, t1: number, from: string, to: string, ch: 'L' | 'H') =>
    sinal(t0, t1, from, to, 'Mensagem V.8bis', { proto: 'V.8bis', color: C.neg, phase: 'v8', norma: 'V.8bis, seção 7.2: ' + v21(ch) + ', 300 bit/s', fields: [{ sec: 'Mensagem V.8bis (seção 7.2)' }, ['Modulação', v21(ch), 'FSK a 300 bit/s (ITU-T V.21)'], ['Canal', ch === 'L' ? 'baixo: mensagens de quem inicia' : 'alto: mensagens de quem responde', 'no V.8bis o canal depende do papel na transação, não de quem ligou'], ['Tipos possíveis', 'CL, CLR, MS, ACK, NAK', 'a análise do som não decodifica os bits; o tipo não é identificado']], info: 'mensagem V.8bis em V.21(' + ch + ')', about: 'Troca de capacidades em mensagens binárias a 300 bit/s.' });
  msg8bis(7050, 7750, 'isp', 'mdm', 'L');
  msg8bis(7850, 8650, 'mdm', 'isp', 'H');
  msg8bis(8650, 8950, 'isp', 'mdm', 'L');
  sinal(9800, 12000, 'isp', 'mdm', 'ANSam', { proto: 'V.8', color: C.neg, phase: 'v8', norma: 'V.8, seção 7.2: 2100 Hz, modulado em amplitude a 15 Hz, com inversão de fase a cada 450 ms', fields: [{ sec: 'Tom de resposta modificado (V.8, seção 7.2)' }, ['Portadora', '2100 Hz', 'tom de resposta'], ['Modulação', 'amplitude a 15 Hz', 'envoltória entre 0,8 e 1,2 da amplitude média'], ['Inversões de fase', 'a cada 450 ms', 'desligam os canceladores de eco da rede'], ['Medido na gravação', '2100 Hz de 9,8 s a 11,9 s', 'confere com a norma']], info: 'o provedor envia o tom de resposta', about: 'Tom de resposta do V.8: anuncia um modem que entende a negociação V.8.' });
  sinal(11000, 12900, 'mdm', 'isp', 'CM', { proto: 'V.8', color: C.neg, phase: 'v8', norma: 'V.8, seções 3.4 e 7.3: ' + v21('L') + ', 300 bit/s', fields: [{ sec: 'Call Menu (V.8, seção 7.3)' }, ['Quem envia', 'modem que chamou', 'só depois de detectar o ANSam'], ['Modulação', v21('L'), '300 bit/s'], ['Conteúdo', 'função da chamada e modulações disponíveis', 'aqui: dados, V.34 e disponibilidade de modem PCM (V.90)'], ['Repetição', 'sequências repetidas', 'até receber o JM']], info: 'o assinante lista as modulações que conhece', about: 'Menu de chamada: o que o modem do assinante sabe fazer.' });
  sinal(12000, 13000, 'isp', 'mdm', 'JM', { proto: 'V.8', color: C.neg, phase: 'v8', norma: 'V.8, seções 3.6 e 7.4: ' + v21('H') + ', 300 bit/s', fields: [{ sec: 'Joint Menu (V.8, seção 7.4)' }, ['Quem envia', 'modem que atendeu', 'depois de receber duas sequências CM idênticas'], ['Modulação', v21('H'), '300 bit/s'], ['Conteúdo', 'modos comuns às duas pontas', ruim ? 'V.34 e V.90 em comum; a escolha final depende da linha' : 'V.90 e V.34 em comum'], ['Medido na gravação', '1650 a 1850 Hz de 12,0 s a 13,0 s', 'confere com o V.21(H)']], info: 'o provedor responde com o menu comum', about: 'Menu conjunto: os modos que as duas pontas têm em comum.' });
  sinal(12900, 13050, 'mdm', 'isp', 'CJ', { proto: 'V.8', color: C.neg, phase: 'v8', norma: 'V.8, seção 3.5: três octetos de zeros em V.21(L)', fields: [{ sec: 'CM terminator (V.8, seção 3.5)' }, ['Conteúdo', '3 octetos 0x00', 'com bits de partida e de parada'], ['Função', 'confirma o JM e encerra o CM', 'a negociação V.8 termina aqui']], info: 'o assinante confirma e encerra o V.8', about: 'Fim da negociação de modo.' });

  // 5. Treinamento: fases 2, 3 e 4 do V.34 e do V.90.
  tr.phase('5. Treinamento da linha', 'trein');
  const both = (t0: number, t1: number, label: string, o: { norma: string; fields: Field[]; about: string }) => {
    sinal(t0, t1, 'isp', 'mdm', label, { proto: ruim ? 'V.34' : 'V.90', color: C.neg, phase: 'trein', norma: o.norma, fields: o.fields, info: label + ', do provedor', about: o.about });
    tr.add('mdm', 'isp', { at: t0, dur: t1 - t0, par: true, label, proto: ruim ? 'V.34' : 'V.90', color: C.neg, len: 0, fields: o.fields, info: label + ', do assinante', about: o.about, phaseName: 'trein' });
  };
  both(13100, 14700, 'Fase 2: sondagem', { norma: 'V.34, seções 10.1.2.3 e 10.1.2.4: INFO em DPSK a 600 bit/s (portadora 2400 Hz de quem atende, 1200 Hz de quem chama) e sondagem L1 e L2 com tons espaçados de 150 Hz', fields: [{ sec: 'Fase 2: sondagem e medição de distância (V.34, seção 11.2; V.90, seção 9.2)' }, ['INFO0', 'DPSK binário a 600 bit/s', 'capacidades de cada modem (V.34, seção 10.1.2.3)'], ['Portadoras', '2400 Hz (provedor), 1200 Hz (assinante)', 'medido na gravação: picos em 1200, 1800 e 2400 Hz'], ['L1 e L2', 'tons de 150 a 3750 Hz, espaçados de 150 Hz', 'sem 900, 1200, 1800 e 2400 Hz (V.34, seção 10.1.2.4)'], ['Para que serve', 'medir atenuação, ruído e atraso', 'e escolher a taxa de símbolos e a portadora']], about: 'Os modems trocam parâmetros e sondam a linha com um conjunto de tons.' });
  if (P.linha === 'falha') {
    both(14700, 17200, 'Fase 3: treino', { norma: 'V.34, seção 11.3: sinais embaralhados para treinar o equalizador e o cancelador de eco', fields: [{ sec: 'Fase 3 (V.34, seção 11.3)' }, ['Situação', 'o treino não converge', 'ruído ou distorção demais para qualquer taxa']], about: 'O treinamento não consegue ajustar o equalizador.' });
    tr.ev(17200, 'mdm', 'treino falhou: perde a portadora', 'bad');
    at(17300, 'mdm', 'NO CARRIER', 'A conexão não pôde ser estabelecida (V.250, seção 5.7.1, código 3).', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'NO CARRIER', 'código numérico 3'], ['Causa', 'treinamento sem sucesso', 'linha ruidosa demais ou com defeito']]);
    desliga(17400);
    fim(17400, 'portadora', 'NO CARRIER: o treinamento falhou', 'bad');
    tr.t = 17500;
    return tr;
  }
  both(14700, 17200, 'Fase 3: treino', { norma: 'V.34, seção 11.3, e V.90, seção 9.3: sinais embaralhados, de espectro largo, para o equalizador e o cancelador de eco', fields: [{ sec: 'Fase 3: equalizador e cancelador de eco (V.90, seção 9.3)' }, ['Sinal', 'dados embaralhados', 'som de chiado: espectro largo, sem tons'], ['Equalizador', 'compensa a resposta da linha', 'cada frequência chega com atenuação e atraso diferentes'], ['Cancelador de eco', 'separa o próprio sinal do sinal do outro lado', 'os dois sentidos usam a mesma banda ao mesmo tempo']], about: 'Treino do equalizador e do cancelador de eco.' });
  if (!ruim) {
    sinal(17200, 23500, 'isp', 'mdm', 'Fase 3: DIL', { proto: 'V.90', color: C.neg, phase: 'trein', norma: 'V.90, seções 8.4.1 e 9.3: sequência DIL, enviada pelo modem digital', fields: [{ sec: 'Digital Impairment Learning (V.90, seção 8.4.1)' }, ['Quem envia', 'modem digital do provedor', 'só existe no V.90'], ['Para que serve', 'medir as distorções do caminho digital', 'conversão da central, lei de quantização e perdas digitais'], ['Associação com o áudio', 'didática', 'o espectro não basta para identificar este trecho com certeza']], info: 'o provedor envia a sequência DIL', about: 'O modem analógico aprende como o caminho digital distorce os níveis PCM.' });
  } else {
    tr.ev(17200, 'mdm', 'linha não admite o V.90: segue no V.34', 'warn');
    sinal(17200, 23500, 'isp', 'mdm', 'Fase 3: treino V.34', { proto: 'V.34', color: C.neg, phase: 'trein', norma: 'V.34, seção 11.3', fields: [{ sec: 'Fase 3 (V.34, seção 11.3)' }, ['Situação', 'sem V.90', 'a análise da linha não permitiu o modo PCM; o V.90 prevê o retorno ao V.34 (V.90, seção 6)'], ['Consequência', 'os dois sentidos usam o V.34', 'até 33 600 bit/s']], info: 'treino em V.34', about: 'Os modems seguem no V.34.' });
  }
  both(23500, 26350, 'Fase 4: treino final', { norma: 'V.90, seção 9.4, e V.34, seção 11.4: treino final e escolha da taxa', fields: [{ sec: 'Fase 4: treinamento final (V.90, seção 9.4)' }, ['Sinal', 'dados embaralhados', 'ajuste fino do equalizador'], ['Taxa para o assinante', fmtTaxa(down) + ' bit/s', ruim ? 'V.34: de 2400 em 2400 bit/s até 33 600' : 'V.90: de 28 000 a 56 000 bit/s em passos de 8000/6 (V.90, seção 5.1)'], ['Taxa para o provedor', fmtTaxa(up) + ' bit/s', ruim ? 'V.34' : 'modulação V.34: 4800 a 28 800 bit/s, com 31 200 e 33 600 opcionais (V.90, seção 6.1)'], ['Controle de erros', 'V.42 (LAPM)', 'quando indicado no CM e no JM (V.8, seção 6.4)']], about: 'Treino final e acordo sobre a taxa em cada sentido.' });

  // CONNECT: o alto-falante desliga e a gravação termina.
  tr.ev(T_CONNECT, 'mdm', 'portadora estável; alto-falante desligado', '');
  tr.st(T_CONNECT, 'cd', 'aceso', 'est');
  tr.st(T_CONNECT, 'hs', ruim ? 'apagado' : 'aceso', ruim ? 'closed' : 'est');
  tr.st(T_CONNECT, 'taxa', fmtTaxa(down) + ' / ' + fmtTaxa(up), 'est');
  R.taxa = down;
  R.up = up;
  R.modo = ruim ? 'V.34' : 'V.90';
  at(T_CONNECT, 'mdm', 'CONNECT ' + down, 'O modem passou ao estado de dados (V.250, seção 5.7.1, código 1; o texto com a taxa depende do fabricante e do comando X).', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'CONNECT ' + down, 'código numérico 1, com texto do fabricante'], ['Modulação', ruim ? 'V.34' : 'V.90', ruim ? 'a linha não admitiu o V.90' : 'PCM para o assinante, V.34 para o provedor'], ['Daqui em diante', 'dados', 'o modem deixa de interpretar comandos e repassa os bytes']]);
  trechos.push({ t0: T_CONNECT, t1: REC_FIM, r0: T_CONNECT, sinal: 'alto-falante desligado', norma: 'os dados continuam na linha, mas o modem para de reproduzi-los', aviso });

  // 6. PPP: estabelecimento do enlace (LCP).
  tr.phase('6. PPP: LCP', 'lcp');
  const chap = P.auth === 'chap';
  let t = T_CONNECT + 300;
  tr.st(t, 'fase', 'Establish', 'warn');
  const optsPc = [OPT.accm(), OPT.magic(MAGIC_PC), OPT.pfc(), OPT.acfc()];
  const optsIsp = [OPT.accm(), OPT.auth(chap), OPT.magic(MAGIC_ISP), OPT.pfc(), OPT.acfc()];
  ppp(t, 'pc', PROTO.LCP, 1, 1, { opts: optsPc }, 'O computador propõe as opções do enlace (RFC 1661, seção 5.1).');
  ppp(t + 20, 'isp', PROTO.LCP, 1, 1, { opts: optsIsp }, 'O provedor propõe as suas opções, entre elas o protocolo de autenticação (RFC 1661, seção 6.2).');
  t += OW + 40;
  ppp(t, 'isp', PROTO.LCP, 2, 1, { opts: optsPc }, 'O provedor aceita todas as opções do computador, repetindo-as (RFC 1661, seção 5.2).');
  ppp(t + 20, 'pc', PROTO.LCP, 2, 1, { opts: optsIsp }, 'O computador aceita as opções do provedor, inclusive a autenticação ' + (chap ? 'CHAP' : 'PAP') + '.');
  t += OW + 40;
  tr.ev(t, 'pc', 'LCP aberto', '');

  // 7. Autenticação.
  tr.phase('7. Autenticação (' + (chap ? 'CHAP' : 'PAP') + ')', 'auth');
  tr.st(t, 'fase', 'Authenticate', 'warn');
  const segredo = P.senha === 'ok' ? SENHA_OK : SENHA_ERRADA;
  let aceito = P.senha === 'ok';
  if (!chap) {
    ppp(t, 'pc', PROTO.PAP, 1, 1, { pap: { user: USUARIO, pass: segredo } }, 'O computador envia o usuário e a senha, em texto (RFC 1334, seção 2.2.1).', C.falha);
    t += OW + 40;
    ppp(t, 'isp', PROTO.PAP, aceito ? 2 : 3, 1, { msg: aceito ? 'Login OK' : 'Senha incorreta' }, aceito ? 'O provedor aceita a autenticação (RFC 1334, seção 2.2.2).' : 'O provedor recusa a autenticação (RFC 1334, seção 2.2.2).', aceito ? C.ppp : C.falha);
  } else {
    ppp(t, 'isp', PROTO.CHAP, 1, 1, { chap: { value: DESAFIO, name: NAS_NOME, what: 'desafio: 16 bytes que o provedor escolhe (fixos no simulador)' } }, 'O provedor envia um desafio (RFC 1994, seção 4.1).');
    t += OW + 40;
    const resp = chapResposta(1, segredo, DESAFIO);
    R.chap = { id: 1, segredo, resposta: resp };
    ppp(t, 'pc', PROTO.CHAP, 2, 1, { chap: { value: resp, name: USUARIO, what: 'MD5(Identificador, segredo, desafio): a senha não trafega' } }, 'O computador responde com o hash MD5 do identificador, do segredo e do desafio (RFC 1994, seção 4.1).');
    t += OW + 40;
    aceito = P.senha === 'ok';
    ppp(t, 'isp', PROTO.CHAP, aceito ? 3 : 4, 1, { msg: aceito ? 'Bem-vindo' : 'Falha na autenticacao' }, aceito ? 'O provedor calculou o mesmo valor e aceita (RFC 1994, seção 4.2).' : 'O valor não confere com o que o provedor calculou (RFC 1994, seção 4.2).', aceito ? C.ppp : C.falha);
  }
  t += OW + 40;
  if (!aceito) {
    tr.phase('8. Encerramento', 'term');
    tr.st(t, 'fase', 'Terminate', 'bad');
    ppp(t, 'isp', PROTO.LCP, 5, 2, { raw: [], what: 'sem dados' }, 'Com a autenticação recusada, o provedor encerra o enlace (RFC 1661, seções 3.5 e 5.5).', C.falha);
    t += OW + 40;
    ppp(t, 'pc', PROTO.LCP, 6, 2, { raw: [], what: 'sem dados' }, 'O computador confirma o encerramento (RFC 1661, seção 5.5).', C.falha);
    t += OW + 200;
    tr.ev(t, 'isp', 'desliga a chamada', 'bad');
    tr.st(t, 'fase', 'Dead', 'closed');
    at(t + 100, 'mdm', 'NO CARRIER', 'A outra ponta desligou: a portadora sumiu (V.250, seção 5.7.1, código 3).', [{ sec: 'Resultado (V.250, seção 5.7.1)' }, ['Texto', 'NO CARRIER', 'código numérico 3'], ['Causa', 'o provedor desligou', 'depois de recusar a autenticação']]);
    desliga(t + 200);
    fim(t + 200, 'senha', 'autenticação recusada', 'bad');
    tr.t = t + 300;
    return tr;
  }

  // 8. Rede: IPCP.
  tr.phase('8. PPP: IPCP', 'ipcp');
  tr.st(t, 'fase', 'Network', 'warn');
  const pedido = (a: string, d1: string, d2: string) => [OPT.ip(a), ...(P.dns ? [OPT.dns1(d1), OPT.dns2(d2)] : [])];
  ppp(t, 'pc', PROTO.IPCP, 1, 1, { opts: pedido('0.0.0.0', '0.0.0.0', '0.0.0.0') }, 'O computador pede um endereço IP' + (P.dns ? ' e os servidores DNS' : '') + ', enviando zeros (RFC 1332, seção 3.3' + (P.dns ? '; RFC 1877' : '') + ').');
  ppp(t + 20, 'isp', PROTO.IPCP, 1, 1, { opts: [OPT.ip(IP_NAS)] }, 'O provedor informa o próprio endereço.');
  t += OW + 40;
  ppp(t, 'pc', PROTO.IPCP, 2, 1, { opts: [OPT.ip(IP_NAS)] }, 'O computador aceita o endereço do provedor.');
  ppp(t + 20, 'isp', PROTO.IPCP, 3, 1, { opts: pedido(IP_CLIENTE, DNS1, DNS2) }, 'Configure-Nak: o provedor recusa os zeros e sugere os valores que devem ser pedidos (RFC 1661, seção 5.3).');
  t += OW + 40;
  ppp(t, 'pc', PROTO.IPCP, 1, 2, { opts: pedido(IP_CLIENTE, DNS1, DNS2) }, 'O computador pede de novo, agora com os valores sugeridos.');
  t += OW + 40;
  ppp(t, 'isp', PROTO.IPCP, 2, 2, { opts: pedido(IP_CLIENTE, DNS1, DNS2) }, 'O provedor aceita: o computador passa a usar ' + IP_CLIENTE + '.');
  t += OW + 40;
  tr.ev(t, 'pc', 'IP ' + IP_CLIENTE + ', rota padrão pelo PPP', '');
  tr.st(t, 'fase', 'Network (IPCP aberto)', 'est');

  // 9. Primeiro datagrama.
  tr.phase('9. IP sobre PPP', 'dados');
  const dg = [0x45, 0x00, 0x00, 0x1c, 0x00, 0x01, 0x00, 0x00, 0x40, 0x11, 0x00, 0x00, ...IP_CLIENTE.split('.').map(Number), ...(P.dns ? DNS1 : IP_NAS).split('.').map(Number), 0xc3, 0x50, 0x00, 0x35, 0x00, 0x08, 0x00, 0x00];
  ppp(t, 'pc', PROTO.IP, 0, 0, { raw: dg, what: 'datagrama IPv4 com UDP para a porta 53; os checksums estão zerados no simulador' }, 'O primeiro datagrama IP atravessa o enlace dentro de um quadro PPP com Protocolo 0x0021 (RFC 1332, seção 2.1).', C.dados);
  t += OW + 40;
  fim(t, 'ok', 'conectado: ' + (ruim ? 'V.34' : 'V.90') + ' a ' + down + ' bit/s, IP ' + IP_CLIENTE, 'est');
  tr.t = t + 100;
  return tr;
}

/** Formata um instante (ms) como segundos, para o relógio e os rótulos. */
export const fmtTempo = (ms: number): string => (Math.round(ms / 10) / 100).toFixed(2).replace('.', ',') + ' s';
