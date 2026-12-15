// Conformidade do simulador de modem com as RFCs do PPP e as recomendações ITU-T, independente das impressões digitais.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { scenarioParams } from '../../src/sim-core/ui';
import { taxaV90, type ModemParams } from '../../src/sims/modem/engine';
import { chapResposta, DESAFIO, fcs16, FCS_GOOD, md5, pppFrame, PROTO, SENHA_OK } from '../../src/sims/modem/model';
import { modemProtocol } from '../../src/sims/modem/protocol';
import { REC_PEAKS } from '../../src/sims/modem/content/gravacao';

const run = (over: Partial<ModemParams> = {}) => {
  const P = { ...scenarioParams(modemProtocol.controls, modemProtocol.scenarios[0]), ...over };
  return modemProtocol.build(P, 'dis');
};
const ppp = (tr: ReturnType<typeof run>) => (tr.raw.frames as { mid: number; f: ReturnType<typeof pppFrame> }[]).map((x) => ({ m: tr.msgs[x.mid], f: x.f }));

describe('PPP: quadro e FCS-16 (RFC 1662)', () => {
  it('todo quadro começa com Endereço 0xff e Controle 0x03 (seção 3.1)', () => {
    ppp(run()).forEach(({ f }) => expect(f.bytes.slice(0, 2)).toEqual([0xff, 0x03]));
  });
  it('conferido junto com o próprio FCS, todo quadro deixa o valor 0xf0b8 (apêndice C.2)', () => {
    for (const over of [{}, { auth: 'chap' as const }, { senha: 'errada' as const }]) ppp(run(over)).forEach(({ f }) => expect(fcs16(f.bytes)).toBe(FCS_GOOD));
  });
  it('um quadro com um bit trocado não confere', () => {
    const f = ppp(run())[0].f;
    const b = f.bytes.slice();
    b[5] ^= 0x01;
    expect(fcs16(b)).not.toBe(FCS_GOOD);
  });
  it('o campo Comprimento do LCP conta do Código ao fim dos dados (RFC 1661, seção 5)', () => {
    ppp(run()).filter(({ f }) => f.proto !== PROTO.IP).forEach(({ f }) => {
      const len = (f.bytes[6] << 8) | f.bytes[7];
      expect(len).toBe(f.bytes.length - 4 - 2);
    });
  });
});

describe('PPP: LCP, autenticação e IPCP', () => {
  it('a opção Authentication-Protocol leva 0xc023 para o PAP e 0xc223 com algoritmo 5 para o CHAP (RFC 1334, 2.1; RFC 1994, 3)', () => {
    const optAuth = (over: Partial<ModemParams>) => {
      const f = ppp(run(over)).find(({ m, f }) => m.from === 'isp' && f.proto === PROTO.LCP && f.code === 1)!.f;
      const i = f.bytes.indexOf(3, 8);
      return f.bytes.slice(i, i + f.bytes[i + 1]);
    };
    expect(optAuth({ auth: 'pap' })).toEqual([3, 4, 0xc0, 0x23]);
    expect(optAuth({ auth: 'chap' })).toEqual([3, 5, 0xc2, 0x23, 5]);
  });
  it('o MD5 do simulador confere com o da biblioteca do Node (RFC 1321)', () => {
    const msg = Array.from('The quick brown fox jumps over the lazy dog').map((c) => c.charCodeAt(0));
    expect(Buffer.from(md5(msg)).toString('hex')).toBe('9e107d9d372bb6826bd81d3542a419d6');
  });
  it('a resposta do CHAP é MD5(Identificador, segredo, desafio) (RFC 1994, seção 4.1)', () => {
    const esperado = createHash('md5').update(Buffer.from([1])).update(SENHA_OK).update(Buffer.from(DESAFIO)).digest();
    expect(Buffer.from(chapResposta(1, SENHA_OK, DESAFIO))).toEqual(esperado);
    const tr = run({ auth: 'chap' });
    const resp = ppp(tr).find(({ f }) => f.proto === PROTO.CHAP && f.code === 2)!.f;
    expect(resp.bytes[8]).toBe(16);
    expect(Buffer.from(resp.bytes.slice(9, 25))).toEqual(esperado);
  });
  it('a autenticação recusada leva ao Terminate-Request do LCP (RFC 1661, seção 3.5)', () => {
    for (const auth of ['pap', 'chap'] as const) {
      const fs = ppp(run({ auth, senha: 'errada' })).map(({ f }) => f);
      const nega = fs.findIndex((f) => (f.proto === PROTO.PAP && f.code === 3) || (f.proto === PROTO.CHAP && f.code === 4));
      expect(nega, auth).toBeGreaterThan(0);
      expect(fs[nega + 1].proto).toBe(PROTO.LCP);
      expect(fs[nega + 1].code).toBe(5);
      expect(fs.some((f) => f.proto === PROTO.IPCP), auth).toBe(false);
    }
  });
  it('o IPCP usa a opção 3 (IP-Address) e, com DNS, as opções 129 e 131 (RFC 1332, 3.3; RFC 1877)', () => {
    const req = ppp(run()).find(({ m, f }) => m.from === 'pc' && f.proto === PROTO.IPCP)!.f;
    const tipos: number[] = [];
    for (let i = 8; i < req.bytes.length - 2; i += req.bytes[i + 1]) tipos.push(req.bytes[i]);
    expect(tipos).toEqual([3, 129, 131]);
    const sem = ppp(run({ dns: false })).find(({ m, f }) => m.from === 'pc' && f.proto === PROTO.IPCP)!.f;
    expect(sem.bytes[8]).toBe(3);
    expect(sem.bytes.length).toBe(8 + 6 + 2);
  });
});

describe('Modem: taxas e códigos de resultado (ITU-T V.90 e V.250)', () => {
  it('as taxas do V.90 para o assinante vão de 28 000 a 56 000 bit/s em passos de 8000/6 (V.90, seção 5.1)', () => {
    expect(taxaV90(0)).toBe(28000);
    expect(taxaV90(21)).toBe(56000);
    for (const linha of ['boa', 'ruidosa'] as const) {
      const t = run({ linha }).raw.taxa as number;
      const k = ((t - 28000) * 6) / 8000;
      expect(Math.abs(k - Math.round(k)) * (8000 / 6), linha).toBeLessThan(1);
    }
  });
  it('a taxa para o provedor está entre as da V.90, seção 6.1 (4800 a 28 800 de 2400 em 2400, ou 31 200 e 33 600)', () => {
    const validas = [...Array.from({ length: 11 }, (_, i) => 4800 + 2400 * i), 31200, 33600];
    for (const linha of ['boa', 'ruidosa', 'ruim'] as const) expect(validas, linha).toContain(run({ linha }).raw.up);
  });
  it('cada falha termina com o código de resultado da V.250, seção 5.7.1', () => {
    const ultimo = (over: Partial<ModemParams>) => (run(over).raw.terminal as { text: string }[]).slice(-1)[0].text;
    expect(ultimo({ chamada: 'sem-tom' })).toBe('NO DIALTONE');
    expect(ultimo({ chamada: 'ocupado' })).toBe('BUSY');
    expect(ultimo({ chamada: 'nao-atende' })).toBe('NO CARRIER');
    expect(ultimo({ linha: 'falha' })).toBe('NO CARRIER');
    expect(ultimo({ senha: 'errada' })).toBe('NO CARRIER');
  });
  it('o PPP só começa depois do CONNECT (RFC 1661, seção 3.3)', () => {
    const tr = run();
    const connect = tr.msgs.find((m) => String(m.label).startsWith('CONNECT'))!;
    ppp(tr).forEach(({ m }) => expect(m.tSend).toBeGreaterThan(connect.tSend));
  });
});

describe('Gravação: os tons medidos conferem com as normas', () => {
  const perto = (k: number, f: number) => (REC_PEAKS[k] || []).some((p) => Math.abs(p - f) <= 30);
  it('tom de discagem com 350 e 440 Hz', () => expect(perto(16, 350) && perto(16, 440)).toBe(true));
  it('CRe: 1375 + 2002 Hz (V.8bis, Tabela 1)', () => expect(perto(62, 1375) && perto(62, 2002)).toBe(true));
  it('CRd: 1529 + 2225 Hz (V.8bis, Tabela 1)', () => expect(perto(67, 1529) && perto(67, 2225)).toBe(true));
  it('ANSam: 2100 Hz (V.8, seção 7.2)', () => expect(perto(104, 2100)).toBe(true));
});
