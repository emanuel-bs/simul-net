// Modelo do simulador de modem: quadros PPP com bytes reais e os valores fixos do cenário.
// Quadro PPP em enquadramento semelhante ao HDLC (RFC 1662, seção 3.1): Endereço 0xff, Controle 0x03, Protocolo,
// pacote e FCS-16 (RFC 1662, apêndice C.2). Os bytes mostrados são os do quadro antes do byte stuffing e sem as
// flags 0x7e, e os campos Endereço, Controle e Protocolo vão sempre sem compressão (veja a aba Referência).
import type { Field } from '../../sim-core';

export const PROTO = { LCP: 0xc021, PAP: 0xc023, CHAP: 0xc223, IPCP: 0x8021, IP: 0x0021 } as const;
export const PROTO_NAME: Record<number, string> = { 0xc021: 'LCP', 0xc023: 'PAP', 0xc223: 'CHAP', 0x8021: 'IPCP', 0x0021: 'IPv4' };

/** Códigos do LCP e do IPCP (RFC 1661, seção 5; o IPCP usa os códigos 1 a 7, RFC 1332, seção 2). */
export const LCP_CODE: Record<number, string> = { 1: 'Configure-Request', 2: 'Configure-Ack', 3: 'Configure-Nak', 4: 'Configure-Reject', 5: 'Terminate-Request', 6: 'Terminate-Ack' };
/** Códigos do PAP (RFC 1334, seção 2.2). */
export const PAP_CODE: Record<number, string> = { 1: 'Authenticate-Request', 2: 'Authenticate-Ack', 3: 'Authenticate-Nak' };
/** Códigos do CHAP (RFC 1994, seção 4). */
export const CHAP_CODE: Record<number, string> = { 1: 'Challenge', 2: 'Response', 3: 'Success', 4: 'Failure' };

/** Valores do cenário (endereços de documentação da RFC 5737; número de telefone fictício). */
export const NUMERO = '5550123';
export const USUARIO = 'aluno';
export const SENHA_OK = 'segredo';
export const SENHA_ERRADA = 'segred0';
export const NAS_NOME = 'nas.provedor.example';
export const IP_NAS = '198.51.100.1';
export const IP_CLIENTE = '198.51.100.23';
export const DNS1 = '192.0.2.53';
export const DNS2 = '192.0.2.54';
export const MAGIC_PC = 0x1a2b3c4d;
export const MAGIC_ISP = 0x5e6f7081;
/** Desafio do CHAP: 16 bytes ilustrativos e fixos (um servidor real usa valores imprevisíveis, RFC 1994, seção 2.3). */
export const DESAFIO = [0x3f, 0x91, 0x0c, 0x5a, 0xe2, 0x47, 0x18, 0xb6, 0x7d, 0x23, 0xc9, 0x04, 0x6e, 0xf1, 0x88, 0x2b];

const h2 = (n: number): string => (n & 0xff).toString(16).padStart(2, '0');
const h4 = (n: number): string => '0x' + (n & 0xffff).toString(16).padStart(4, '0');
const h8 = (n: number): string => '0x' + (n >>> 0).toString(16).padStart(8, '0');
export const hexBytes = (b: number[]): string => b.map(h2).join(' ');
const ip = (s: string): number[] => s.split('.').map(Number);
const u32 = (n: number): number[] => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const ascii = (s: string): number[] => Array.from(s).map((c) => c.charCodeAt(0));

// FCS-16 da RFC 1662, apêndice C.2: polinômio x^16 + x^12 + x^5 + 1 em ordem refletida (0x8408).
const FCSTAB: number[] = (() => {
  const t: number[] = [];
  for (let b = 0; b < 256; b++) {
    let v = b;
    for (let i = 0; i < 8; i++) v = v & 1 ? (v >>> 1) ^ 0x8408 : v >>> 1;
    t.push(v & 0xffff);
  }
  return t;
})();
/** Valor do registrador depois de processar os bytes (início 0xffff, RFC 1662, apêndice C.2). */
export function fcs16(bytes: number[], init = 0xffff): number {
  let f = init;
  for (const b of bytes) f = (f >>> 8) ^ FCSTAB[(f ^ b) & 0xff];
  return f & 0xffff;
}
/** Valor que sobra quando o quadro é conferido junto com o próprio FCS (RFC 1662, apêndice C.2). */
export const FCS_GOOD = 0xf0b8;

// MD5 (RFC 1321), usado só para o valor de resposta do CHAP.
export function md5(msg: number[]): number[] {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const bytes = msg.slice();
  const bitLen = msg.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push(i < 4 ? (bitLen >>> (8 * i)) & 0xff : 0);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  for (let off = 0; off < bytes.length; off += 64) {
    const M: number[] = [];
    for (let i = 0; i < 16; i++) M.push((bytes[off + 4 * i] | (bytes[off + 4 * i + 1] << 8) | (bytes[off + 4 * i + 2] << 16) | (bytes[off + 4 * i + 3] << 24)) >>> 0);
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) [F, g] = [(B & C) | (~B & D), i];
      else if (i < 32) [F, g] = [(D & B) | (~D & C), (5 * i + 1) % 16];
      else if (i < 48) [F, g] = [B ^ C ^ D, (3 * i + 5) % 16];
      else [F, g] = [C ^ (B | ~D), (7 * i) % 16];
      const tmp = D;
      D = C;
      C = B;
      const x = (A + F + K[i] + M[g]) >>> 0;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((x << s) | (x >>> (32 - s)))) >>> 0;
      A = tmp;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  const out: number[] = [];
  [a0, b0, c0, d0].forEach((w) => {
    for (let i = 0; i < 4; i++) out.push((w >>> (8 * i)) & 0xff);
  });
  return out;
}

/** Valor de resposta do CHAP com MD5: MD5(Identificador, segredo, desafio), nessa ordem (RFC 1994, seção 4.1). */
export const chapResposta = (id: number, segredo: string, desafio: number[]): number[] => md5([id & 0xff, ...ascii(segredo), ...desafio]);

/** Opção de configuração (LCP ou IPCP): tipo, dados e a descrição mostrada na aba Mensagem. */
export interface Opt {
  type: number;
  data: number[];
  name: string;
  val: string;
  why: string;
}

export const OPT = {
  accm: (): Opt => ({ type: 2, data: u32(0), name: 'Opção 2: ACCM', val: h8(0), why: 'nenhum caractere de controle precisa de escape (RFC 1662, seção 7.1)' }),
  auth: (chap: boolean): Opt =>
    chap
      ? { type: 3, data: [0xc2, 0x23, 5], name: 'Opção 3: Authentication-Protocol', val: '0xc223, algoritmo 5', why: 'o provedor exige CHAP com MD5 (RFC 1994, seção 3)' }
      : { type: 3, data: [0xc0, 0x23], name: 'Opção 3: Authentication-Protocol', val: '0xc023', why: 'o provedor exige PAP (RFC 1334, seção 2.1)' },
  magic: (n: number): Opt => ({ type: 5, data: u32(n), name: 'Opção 5: Magic-Number', val: h8(n), why: 'detecta enlace em laço: cada ponta escolhe um número aleatório (RFC 1661, seção 6.4)' }),
  pfc: (): Opt => ({ type: 7, data: [], name: 'Opção 7: Protocol-Field-Compression', val: 'pedida', why: 'permite enviar o Protocolo em 1 byte depois que a rede abrir (RFC 1661, seção 6.5)' }),
  acfc: (): Opt => ({ type: 8, data: [], name: 'Opção 8: Address-and-Control-Field-Compression', val: 'pedida', why: 'permite omitir 0xff 0x03 depois que o enlace abrir (RFC 1661, seção 6.6)' }),
  ip: (a: string): Opt => ({ type: 3, data: ip(a), name: 'Opção 3: IP-Address', val: a, why: a === '0.0.0.0' ? 'zero: pede que o provedor atribua o endereço (RFC 1332, seção 3.3)' : 'endereço IPv4 desta ponta (RFC 1332, seção 3.3)' }),
  dns1: (a: string): Opt => ({ type: 129, data: ip(a), name: 'Opção 129: Primary-DNS', val: a, why: a === '0.0.0.0' ? 'zero: pede o servidor DNS primário (RFC 1877, seção 1.1)' : 'servidor DNS primário (RFC 1877, seção 1.1)' }),
  dns2: (a: string): Opt => ({ type: 131, data: ip(a), name: 'Opção 131: Secondary-DNS', val: a, why: a === '0.0.0.0' ? 'zero: pede o servidor DNS secundário (RFC 1877, seção 1.3)' : 'servidor DNS secundário (RFC 1877, seção 1.3)' }),
};

export interface PppFrame {
  proto: number;
  code: number;
  id: number;
  /** Bytes do quadro sem flags: Endereço, Controle, Protocolo, pacote e FCS (este em ordem de transmissão). */
  bytes: number[];
  fcs: number;
  fields: Field[];
  /** Nome do código, por exemplo Configure-Request. */
  codeName: string;
}

const codeNames = (proto: number): Record<number, string> => (proto === PROTO.PAP ? PAP_CODE : proto === PROTO.CHAP ? CHAP_CODE : LCP_CODE);
const RFC_OF: Record<number, string> = { 0xc021: 'RFC 1661, seção 5', 0xc023: 'RFC 1334, seção 2.2', 0xc223: 'RFC 1994, seção 4', 0x8021: 'RFC 1332, seção 2' };

/** Conteúdo do pacote: opções (LCP e IPCP), campos do PAP e do CHAP ou dados opacos. */
export type Body =
  | { opts: Opt[] }
  | { pap: { user: string; pass: string } }
  | { msg: string }
  | { chap: { value: number[]; name: string; what: string } }
  | { raw: number[]; what: string };

/** Monta um quadro PPP com os bytes reais e os campos mostrados na aba Mensagem. */
export function pppFrame(proto: number, code: number, id: number, body: Body): PppFrame {
  const data: number[] = [];
  const bodyFields: Field[] = [];
  if ('opts' in body) {
    body.opts.forEach((o) => {
      data.push(o.type, o.data.length + 2, ...o.data);
      bodyFields.push([o.name, o.val, o.why]);
    });
  } else if ('pap' in body) {
    const u = ascii(body.pap.user);
    const p = ascii(body.pap.pass);
    data.push(u.length, ...u, p.length, ...p);
    bodyFields.push(['Peer-ID', body.pap.user, 'nome do usuário, em texto (RFC 1334, seção 2.2.1)']);
    bodyFields.push(['Password', body.pap.pass, 'a senha vai em claro: quem captura a linha a lê', 'warn']);
  } else if ('msg' in body) {
    const m = ascii(body.msg);
    if (proto === PROTO.PAP) data.push(m.length);
    data.push(...m);
    bodyFields.push(['Mensagem', body.msg, 'texto para leitura humana, sem efeito no protocolo']);
  } else if ('chap' in body) {
    data.push(body.chap.value.length, ...body.chap.value, ...ascii(body.chap.name));
    bodyFields.push(['Value-Size', String(body.chap.value.length), 'tamanho do valor em bytes']);
    bodyFields.push(['Value', hexBytes(body.chap.value), body.chap.what]);
    bodyFields.push(['Name', body.chap.name, 'identificação de quem envia (RFC 1994, seção 4.1)']);
  } else {
    data.push(...body.raw);
    bodyFields.push(['Dados', body.raw.length + ' bytes', body.what]);
  }
  const isNet = proto === PROTO.IP;
  const pkt = isNet ? data : [code, id, ((data.length + 4) >> 8) & 0xff, (data.length + 4) & 0xff, ...data];
  const head = [0xff, 0x03, (proto >> 8) & 0xff, proto & 0xff];
  const fcs = fcs16([...head, ...pkt]) ^ 0xffff;
  const bytes = [...head, ...pkt, fcs & 0xff, (fcs >> 8) & 0xff];
  const codeName = isNet ? 'datagrama' : codeNames(proto)[code];
  const fields: Field[] = [
    { sec: 'Quadro PPP (RFC 1662, seção 3.1)' },
    ['Endereço', '0xff', 'todas as estações; o PPP não usa endereços'],
    ['Controle', '0x03', 'quadro não numerado (UI)'],
    ['Protocolo', h4(proto), PROTO_NAME[proto] + ' (RFC 1661, seção 2)'],
  ];
  if (!isNet) {
    fields.push({ sec: PROTO_NAME[proto] + ' (' + RFC_OF[proto] + ')' });
    fields.push(['Código', String(code), codeName]);
    fields.push(['Identificador', String(id), 'casa o pedido com a resposta']);
    fields.push(['Comprimento', String(pkt.length), 'bytes do pacote, do Código ao fim dos dados']);
  } else fields.push({ sec: 'Datagrama IPv4 (carga útil)' });
  fields.push(...bodyFields);
  fields.push({ sec: 'Verificação (RFC 1662, apêndice C.2)' });
  fields.push(['FCS-16', h4(fcs), 'complemento do CRC-16; vai com o byte menos significativo primeiro']);
  fields.push(['Bytes do quadro', hexBytes(bytes), bytes.length + ' bytes, sem as flags 0x7e e sem o byte stuffing']);
  return { proto, code, id, bytes, fcs, fields, codeName };
}
