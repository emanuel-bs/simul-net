// Texto da aba Experimento e da configuração do cenário do simulador de modem.
import type { Trace } from '../../../sim-core';
import type { ScenarioDef } from '../../../sim-core/ui';
import { IP_CLIENTE } from '../model';
import type { ModemParams } from '../engine';

const LINHA: Record<string, string> = { boa: 'linha boa', ruidosa: 'linha ruidosa', ruim: 'linha sem V.90', falha: 'linha com defeito' };
const CHAMADA: Record<string, string> = { atende: 'o provedor atende', ocupado: 'linha ocupada', 'sem-tom': 'sem tom de discagem', 'nao-atende': 'ninguém atende' };

/** Texto "Configuração do cenário": só o que o cenário define. */
export function setup(s: ScenarioDef): string {
  const V = (s.set || {}) as Partial<ModemParams>;
  return [CHAMADA[V.chamada || 'atende'], LINHA[V.linha || 'boa'], (V.auth === 'chap' ? 'CHAP' : 'PAP') + (V.senha === 'errada' ? ' com senha errada' : '')].join(', ');
}

export function explain(tr: Trace): string {
  const R = tr.raw;
  const P = R.P as ModemParams;
  let h = '<ul>';
  switch (R.result) {
    case 'sem-tom':
      h += '<li>O modem saiu do gancho e não recebeu o <b>tom de discagem</b>. Informou <b>NO DIALTONE</b> e voltou ao gancho: nenhum dígito foi discado.</li>';
      break;
    case 'ocupado':
      h += '<li>O número foi discado em DTMF, mas a central devolveu o <b>tom de ocupado</b>. O modem informou <b>BUSY</b>.</li>';
      break;
    case 'nao-atende':
      h += '<li>A linha do provedor tocou por <b>30 s</b> (o S7 do cenário) sem atendimento. O modem informou <b>NO CARRIER</b>.</li>';
      break;
    case 'portadora':
      h += '<li>Os modems se identificaram (V.8bis e V.8) e sondaram a linha, mas o <b>treinamento falhou</b> na fase 3. Sem portadora, o modem informou <b>NO CARRIER</b>.</li>';
      break;
    default:
      h += '<li>Os modems se identificaram, treinaram a linha e conectaram em <b>' + R.modo + '</b>: <b>' + R.taxa + ' bit/s</b> para o assinante e <b>' + R.up + ' bit/s</b> para o provedor.</li>';
      if (R.modo === 'V.34') h += '<li>Os dois lados conheciam o V.90, mas a linha não admitiu o modo PCM: a conexão ficou no V.34.</li>';
      h += '<li>O PPP abriu o enlace com o LCP e autenticou com <b>' + (P.auth === 'chap' ? 'CHAP' : 'PAP') + '</b>' + (P.auth === 'pap' ? ', com a senha em claro na linha' : ', sem enviar a senha') + '.</li>';
      if (R.result === 'senha') h += '<li>A senha não conferiu: o provedor recusou, encerrou o LCP (Terminate-Request) e desligou. O modem informou <b>NO CARRIER</b>, embora a linha estivesse boa.</li>';
      else h += '<li>O IPCP atribuiu o endereço <b>' + IP_CLIENTE + '</b>' + (P.dns ? ' e os servidores DNS' : '') + ' com um Configure-Nak, e o primeiro datagrama IP atravessou o enlace.</li>';
  }
  h += '<li>Lição: o modem cuida do canal analógico e informa o resultado ao computador com os códigos da V.250. O que vem depois do CONNECT é o PPP, entre o computador e o servidor de acesso: o modem só repassa os bytes.</li></ul>';
  return h;
}
