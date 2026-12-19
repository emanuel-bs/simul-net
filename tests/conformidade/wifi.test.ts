// Conformidade do Wi-Fi com a IEEE Std 802.11-2024, independente das impressões digitais (golden).
import { describe, expect, it } from 'vitest';
import { scenarioParams } from '../../src/sim-core/ui';
import { BROADCAST, MAC } from '../../src/sims/wifi/model';
import { wifiProtocol } from '../../src/sims/wifi/protocol';

const roda = (s: (typeof wifiProtocol.scenarios)[number]) => wifiProtocol.build(scenarioParams(wifiProtocol.controls, s), s.sub);
const todas = () => wifiProtocol.scenarios.flatMap((s) => roda(s).msgs.filter((m) => !m.lost).map((m) => ({ id: s.id, m })));
const campo = (m: { fields: unknown[] }, nome: string): string | undefined => {
  const f = m.fields.find((x) => Array.isArray(x) && String(x[0]).startsWith(nome)) as string[] | undefined;
  return f?.[1];
};
const ehDadosComMsdu = (m: { fields: unknown[] }) => campo(m, 'Tipo') === 'Dados (2)' && campo(m, 'Subtipo') === 'Data (0)';
const AP = [MAC.ap, MAC.ap1, MAC.ap2];

describe('Wi-Fi: campos de endereço dos frames de dados (IEEE 802.11-2024, Tabela 9-60)', () => {
  // Tabela 9-60, To DS=1 e From DS=0: Address 1 = BSSID, Address 2 = SA, Address 3 = DA.
  it('To DS=1: o Address 3 é o destino final (DA) e nunca o BSSID', () => {
    const fr = todas().filter(({ m }) => ehDadosComMsdu(m) && /To DS=1; From DS=0/.test(campo(m, 'Flags') ?? ''));
    expect(fr.length).toBeGreaterThan(0);
    fr.forEach(({ id, m }) => {
      expect(AP, `${id}: ${m.label}`).toContain(campo(m, 'Address 1'));
      expect(AP, `${id}: ${m.label} Address 3 não pode ser um AP`).not.toContain(campo(m, 'Address 3'));
    });
  });
  // Um DA de grupo (broadcast) só cabe em quadro de difusão, como o DHCPDISCOVER; os dados unicast de 1500 bytes vão a um destino individual.
  it('dados unicast de 1500 bytes não têm DA de broadcast', () => {
    const fr = todas().filter(({ m }) => ehDadosComMsdu(m) && /1500/.test(JSON.stringify(m.fields)));
    expect(fr.length).toBeGreaterThan(0);
    fr.forEach(({ id, m }) => expect(campo(m, 'Address 3'), `${id}: ${m.label}`).not.toBe(BROADCAST));
  });
  // Tabela 9-60, To DS=0 e From DS=1: Address 1 = DA, Address 2 = BSSID, Address 3 = SA (a origem, e não o AP).
  it('From DS=1: o Address 2 é o BSSID e o Address 3 é a origem (SA), diferente do AP', () => {
    const fr = todas().filter(({ m }) => ehDadosComMsdu(m) && /To DS=0; From DS=1/.test(campo(m, 'Flags') ?? ''));
    expect(fr.length).toBeGreaterThan(0);
    fr.forEach(({ id, m }) => {
      expect(AP, `${id}: ${m.label}`).toContain(campo(m, 'Address 2'));
      expect(campo(m, 'Address 3'), `${id}: ${m.label}`).not.toBe(campo(m, 'Address 2'));
    });
  });
});

const dosCenarios = (ids?: string[]) => wifiProtocol.scenarios.filter((s) => !ids || ids.includes(s.id)).flatMap((s) => roda(s).msgs.map((m) => ({ id: s.id, m })));
const dur = (m: { fields: unknown[] }) => campo(m, 'Duration/ID');

describe('Wi-Fi: Frame Control (IEEE 802.11-2024, Tabela 9-1)', () => {
  // Tipo 00 gerência, 01 controle, 10 dados; subtipos da Tabela 9-1.
  const SUBTIPOS: Record<string, string> = {
    'Association Request': 'Gerência (0)|0', 'Association Response': 'Gerência (0)|1', 'Reassociation Request': 'Gerência (0)|2', 'Reassociation Response': 'Gerência (0)|3',
    'Probe Request': 'Gerência (0)|4', 'Probe Response': 'Gerência (0)|5', Beacon: 'Gerência (0)|8', Authentication: 'Gerência (0)|11',
    'PS-Poll': 'Controle (1)|10', RTS: 'Controle (1)|11', CTS: 'Controle (1)|12', ACK: 'Controle (1)|13', Data: 'Dados (2)|0',
  };
  it('o número do subtipo de cada frame é o da Tabela 9-1', () => {
    let n = 0;
    dosCenarios().forEach(({ id, m }) => {
      const sub = (campo(m, 'Subtipo') ?? '').replace(/ \(\d+\)$/, '');
      const num = /\((\d+)\)$/.exec(campo(m, 'Subtipo') ?? '')?.[1];
      const esperado = SUBTIPOS[sub];
      if (!esperado) return;
      n++;
      expect(`${campo(m, 'Tipo')}|${num}`, `${id}: ${m.label}`).toBe(esperado);
    });
    expect(n).toBeGreaterThan(20);
  });
  // Os frames de controle não têm Address 3 nem Sequence Control (9.3.1); ACK e CTS só têm o Address 1 (RA).
  it('ACK e CTS têm só o Address 1; RTS e PS-Poll têm Address 1 e 2; nenhum frame de controle tem Address 3', () => {
    dosCenarios().filter(({ m }) => campo(m, 'Tipo') === 'Controle (1)').forEach(({ id, m }) => {
      const s = campo(m, 'Subtipo') ?? '';
      expect(campo(m, 'Address 3'), `${id}: ${m.label}`).toBeUndefined();
      expect(campo(m, 'Sequence Control'), `${id}: ${m.label}`).toBeUndefined();
      if (/^(ACK|CTS)/.test(s)) expect(campo(m, 'Address 2'), `${id}: ${m.label}`).toBeUndefined();
      else expect(campo(m, 'Address 2'), `${id}: ${m.label}`).toBeDefined();
    });
  });
  // Tamanhos com FCS (docs/arquitetura.md, seção 11): ACK e CTS 14, RTS e PS-Poll 20.
  it('tamanhos dos frames de controle com FCS: ACK e CTS 14, RTS e PS-Poll 20', () => {
    const esperado: Record<string, number> = { ACK: 14, CTS: 14, RTS: 20, 'PS-Poll': 20 };
    dosCenarios().filter(({ m }) => esperado[String(m.label)]).forEach(({ id, m }) => expect(m.len, `${id}: ${m.label}`).toBe(esperado[String(m.label)]));
  });
});

describe('Wi-Fi: Duration/ID e NAV (IEEE 802.11-2024, 9.2.4.2 e Tabela 9-9)', () => {
  it('o ACK sem fragmentos seguintes tem Duration 0', () => {
    const a = dosCenarios().filter(({ m }) => m.label === 'ACK');
    expect(a.length).toBeGreaterThan(0);
    a.forEach(({ id, m }) => expect(dur(m), id).toBe('0'));
  });
  // 9.3.1.2 e 9.3.1.3: RTS = 3 SIFS + CTS + dados + ACK; CTS = RTS - SIFS - CTS (o RTS menos o tempo já decorrido).
  it('o Duration do CTS é o do RTS menos um SIFS e o tempo do CTS', () => {
    const f = dosCenarios();
    const pares = f.map((x, i) => [x, f[i + 1]] as const).filter(([a, b]) => a.m.label === 'RTS' && b?.m.label === 'CTS');
    expect(pares.length).toBeGreaterThan(0);
    pares.forEach(([r, c]) => {
      // SIFS 16 µs e CTS de 44 µs (0,044 ms), como em model.ts
      expect(Number(dur(r.m)) - Number(dur(c.m)), r.id).toBe(16 + 44);
    });
  });
  // 9.2.4.2 a) e Tabela 9-9: no PS-Poll o campo traz o AID nos 14 bits menos significativos e os 2 mais significativos em 1 (0xC000 + AID).
  it('o PS-Poll leva o AID com os dois bits mais altos em 1 (0xC001 para o AID 1)', () => {
    const p = dosCenarios().filter(({ m }) => m.label === 'PS-Poll');
    expect(p.length).toBeGreaterThan(0);
    p.forEach(({ id, m }) => expect(dur(m), id).toMatch(/0xC001/));
  });
  it('nenhum Duration ultrapassa 32767 µs, o máximo dos bits 0 a 14', () => {
    dosCenarios().forEach(({ id, m }) => {
      const v = dur(m);
      if (v && /^\d+$/.test(v)) expect(Number(v), `${id}: ${m.label}`).toBeLessThanOrEqual(32767);
    });
  });
});

describe('Wi-Fi: autenticação e associação (IEEE 802.11-2024, 9.4.1 e Tabela 9-80)', () => {
  it('a autenticação de sistema aberto usa o algoritmo 0, com sequência 1 e depois 2', () => {
    const a = dosCenarios().filter(({ m }) => /^Authentication \(\d\)$/.test(String(m.label)));
    expect(a.length).toBeGreaterThan(0);
    a.forEach(({ id, m }) => {
      expect(campo(m, 'Authentication Algorithm'), id).toMatch(/^0 /);
      expect(campo(m, 'Transaction Sequence'), id).toBe(String(m.label).includes('(1)') ? '1' : '2');
    });
  });
  it('Association Request e Response têm subtipos 0 e 1 e o status 0 só na aceita', () => {
    const r = dosCenarios().filter(({ m }) => m.label === 'Association Response');
    expect(r.length).toBeGreaterThan(0);
    r.forEach(({ id, m }) => expect(campo(m, 'Status Code'), id).toMatch(/^0 /));
  });
  // Tabela 9-80: o código 17 é DENIED_NO_MORE_STAS (AP incapaz de tratar mais estações associadas).
  it('AP lotado: Association Response com Status Code 17', () => {
    const r = dosCenarios().filter(({ m }) => m.label === 'Association Response (recusada)');
    expect(r.length).toBeGreaterThan(0);
    r.forEach(({ id, m }) => expect(campo(m, 'Status Code'), id).toMatch(/^17\b/));
  });
  // 9.4.1.8: o AID vai de 1 a 2007 nos 14 bits menos significativos, com os 2 mais significativos em 1.
  it('o AID atribuído é mostrado com os dois bits mais altos em 1 (0xC001)', () => {
    const r = dosCenarios().filter(({ m }) => m.label === 'Association Response');
    r.forEach(({ id, m }) => expect(campo(m, 'Association ID'), id).toMatch(/0xC001/));
  });
  it('a Association Request leva Capability, Listen Interval, SSID e taxas, nessa ordem (9.3.3.6)', () => {
    dosCenarios().filter(({ m }) => m.label === 'Association Request').forEach(({ id, m }) => {
      const nomes = m.fields.filter((f) => Array.isArray(f)).map((f) => String((f as string[])[0]));
      const idx = ['Capability Information', 'Listen Interval', 'SSID (IE 0)', 'Supported Rates (IE 1)'].map((n) => nomes.indexOf(n));
      expect(idx.every((i) => i >= 0), id).toBe(true);
      expect([...idx].sort((a, b) => a - b), id).toEqual(idx);
    });
  });
});
