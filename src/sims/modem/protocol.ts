import type { ProtocolDef } from '../../sim-core/ui';
import { controls } from './content/controls';
import { explain, setup } from './content/explain';
import { fundamentacao } from './content/fundamentacao';
import { reference } from './content/reference';
import { groupDoc, scenDoc, scenarios, stageTitles } from './content/scenarios';
import { tabs } from './content/tabs';
import { buildModem, C, fmtTempo, type ModemParams } from './engine';

/** Simulador de modem discado nativo: motor TypeScript puro, alinhado à gravação real de uma conexão V.90. */
export const modemProtocol: ProtocolDef = {
  id: 'modem',
  label: 'Modem discado (V.90 e PPP)',
  stateTitle: 'Estado do modem',
  rfcs: [[1661, 'PPP'], [1662, 'PPP em quadros HDLC'], [1334, 'PAP'], [1994, 'CHAP'], [1332, 'IPCP'], [1877, 'DNS no IPCP']],
  subs: [{ key: 'dis', label: 'Conexão discada', default: 'c-pap' }],
  controls,
  scenarios,
  groupDoc,
  scenDoc,
  tabs,
  stageTitle: (sub) => stageTitles[sub],
  timeLabel: fmtTempo,
  legend: [
    { color: C.at, label: 'Comando AT e resultado' },
    { color: C.tom, label: 'Tom na linha' },
    { color: C.neg, label: 'Identificação e treinamento' },
    { color: C.ppp, label: 'Quadro PPP' },
    { color: C.dados, label: 'Datagrama IP' },
    { color: C.falha, label: 'Falha ou senha em claro' },
  ],
  build: (P, sub) => buildModem(P as unknown as ModemParams, sub),
  explain: (tr) => explain(tr),
  reference,
  fundamentacao,
  setup,
};

export default modemProtocol;
