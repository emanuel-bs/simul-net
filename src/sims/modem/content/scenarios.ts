// Cenários e documentação do simulador de modem discado (modo único: conexão discada).
import type { ScenarioDef, ScenarioDoc } from '../../../sim-core/ui';

const base = { chamada: 'atende', linha: 'boa', auth: 'pap', senha: 'ok', dns: true };
const CON = 'Conexão completa';
const FAL = 'Falhas';

export const scenarios: ScenarioDef[] = [
  { id: 'c-pap', g: CON, sub: 'dis', label: 'V.90 e PAP (gravação real)', set: { ...base }, what: '<p>A conexão inteira: comandos AT, tom de discagem, DTMF, identificação V.8bis e V.8, treinamento V.90, <b>CONNECT 49333</b> e o PPP com LCP, <b>PAP</b> e IPCP. A parte analógica acompanha a <b>gravação real</b>: abra as abas Osciloscópio e Áudio.</p>' },
  { id: 'c-chap', g: CON, sub: 'dis', label: 'Autenticação CHAP', set: { ...base, auth: 'chap' }, what: '<p>A mesma chamada, mas o provedor exige <b>CHAP</b>: envia um desafio, e o computador responde com um hash MD5. A senha não atravessa a linha.</p>' },
  { id: 'c-ruido', g: CON, sub: 'dis', label: 'Linha ruidosa: taxa menor', set: { ...base, linha: 'ruidosa' }, what: '<p>O treinamento encontra mais ruído e acerta uma taxa menor: <b>CONNECT 42666</b>. A sequência de sinais é a mesma.</p>' },
  { id: 'c-v34', g: CON, sub: 'dis', label: 'Sem V.90: retorno ao V.34', set: { ...base, linha: 'ruim' }, what: '<p>Os dois modems anunciam o V.90, mas a linha não admite o modo PCM. Não há a sequência DIL, e a conexão fica no <b>V.34</b> a 26 400 bit/s nos dois sentidos.</p>' },
  { id: 'f-ocupado', g: FAL, sub: 'dis', label: 'Ocupado (BUSY)', set: { ...base, chamada: 'ocupado' }, what: '<p>Todas as linhas do provedor estão em uso. A central devolve o <b>tom de ocupado</b> e o modem informa <b>BUSY</b>.</p>' },
  { id: 'f-sem-tom', g: FAL, sub: 'dis', label: 'Sem tom de discagem', set: { ...base, chamada: 'sem-tom' }, what: '<p>O modem sai do gancho e espera o tom de discagem, que não vem. Ele informa <b>NO DIALTONE</b> e volta ao gancho.</p>' },
  { id: 'f-nao-atende', g: FAL, sub: 'dis', label: 'Ninguém atende', set: { ...base, chamada: 'nao-atende' }, what: '<p>A linha do provedor toca e ninguém atende. Ao fim do tempo <b>S7</b>, o modem desiste e informa <b>NO CARRIER</b>.</p>' },
  { id: 'f-treino', g: FAL, sub: 'dis', label: 'Linha com defeito', set: { ...base, linha: 'falha' }, what: '<p>A identificação funciona, mas o <b>treinamento</b> não converge: o modem perde a portadora e informa <b>NO CARRIER</b>.</p>' },
  { id: 'f-senha', g: FAL, sub: 'dis', label: 'Senha errada', set: { ...base, senha: 'errada' }, what: '<p>O modem conecta, mas o provedor <b>recusa a autenticação</b> PAP, encerra o LCP e desliga a chamada.</p>' },
];

export const groupDoc: Record<string, string> = {
  [CON]: 'Uma conexão discada tem duas partes. Na primeira, os modems transformam a linha de voz em um canal de dados: discagem, identificação (V.8bis e V.8) e treinamento (V.34 e V.90). Na segunda, o PPP usa esse canal para estabelecer o enlace (LCP), autenticar o assinante (PAP ou CHAP) e configurar o IP (IPCP).',
  [FAL]: 'Cada falha aparece em um ponto diferente da sequência e o modem a informa ao computador com um código de resultado da V.250: NO DIALTONE, BUSY ou NO CARRIER. A senha errada é diferente: o modem conecta, e quem recusa é o servidor de acesso, no PPP.',
};

export const stageTitles: Record<string, string> = {
  dis: 'Conexão discada: computador, modem, rede telefônica e provedor',
};

export const scenDoc: Record<string, ScenarioDoc> = {
  'c-pap': {
    short: 'Da discagem ao primeiro datagrama IP, com PAP.',
    concept: 'O computador comanda o modem com comandos AT (V.250). O modem sai do gancho, recebe o tom de discagem, disca em DTMF (Q.23) e é atendido. Os modems se identificam (V.8bis e V.8), treinam a linha (fases 2 a 4 do V.90) e o modem informa CONNECT. A partir daí o PPP estabelece o enlace (LCP, RFC 1661), autentica o assinante (PAP, RFC 1334) e configura o IP (IPCP, RFC 1332).',
    observe: ['Na aba Osciloscópio, a forma de onda real de cada trecho: dois tons no tom de discagem, pares de tons no DTMF, o tom de 2100 Hz do ANSam e o chiado do treinamento.', 'O LED CD só acende no CONNECT, e o alto-falante desliga nesse momento: a gravação acaba aí.', 'No PAP, a senha aparece em claro na aba Mensagem.', 'No IPCP, o computador pede 0.0.0.0 e o provedor responde com um Configure-Nak que traz o endereço a usar.'],
    msgs: [['ATZ, AT&F, ATDT', 'comandos AT', 'computador para modem'], ['CRe, CRd, ANSam, CM, JM, CJ', 'identificação V.8bis e V.8', 'entre os modems'], ['Fases 2, 3 e 4', 'treinamento', 'entre os modems'], ['CONNECT 49333', 'resultado', 'modem para computador'], ['Configure-Request e Ack', 'LCP e IPCP', 'computador e provedor'], ['Authenticate-Request e Ack', 'PAP', 'computador e provedor']],
    why: 'Mostra que o acesso discado é uma pilha: um canal analógico negociado pelos modems e, por cima, um enlace PPP que leva o IP. A mesma divisão vale para o ADSL e para o PPPoE.',
  },
  'c-chap': {
    short: 'A autenticação por desafio e resposta do CHAP.',
    concept: 'O provedor pede CHAP na opção Authentication-Protocol do LCP (0xc223, algoritmo 5). Depois do LCP, envia um Challenge com um valor que ele escolhe. O computador calcula o MD5 do identificador, do segredo e do desafio, nessa ordem, e devolve o resultado no Response (RFC 1994, seção 4.1). O provedor faz a mesma conta e responde Success.',
    observe: ['A opção 3 do Configure-Request do provedor traz 0xc223 e o algoritmo 5.', 'O Response leva um valor de 16 bytes, e não a senha.', 'O simulador calcula o MD5 de verdade: o valor mostrado é o que um servidor real calcularia com o mesmo segredo e o mesmo desafio.'],
    msgs: [['Challenge', 'desafio de 16 bytes', 'provedor para computador'], ['Response', 'MD5(Identificador, segredo, desafio)', 'computador para provedor'], ['Success', 'autenticação aceita', 'provedor para computador']],
    why: 'O CHAP não expõe a senha na linha, mas exige que o servidor guarde o segredo de forma que consiga refazer a conta. Mostra também que o MD5 de um segredo fraco pode ser atacado por dicionário a partir de um desafio e de uma resposta capturados.',
  },
  'c-ruido': {
    short: 'O treinamento escolhe uma taxa menor.',
    concept: 'A sequência é a mesma, mas o treinamento encontra mais ruído e o modem escolhe uma taxa menor no sentido do provedor para o assinante. No V.90, as taxas vão de 28 000 a 56 000 bit/s em passos de 8000/6 bit/s (V.90, seção 5.1); 42 666 é um desses passos.',
    observe: ['O CONNECT informa 42666 e o estado Taxa mostra também a taxa no outro sentido.', 'O PPP não muda: ele não sabe a taxa do modem.'],
    msgs: [['Fase 4', 'treino final e taxa', 'entre os modems'], ['CONNECT 42666', 'resultado', 'modem para computador']],
    why: 'A taxa "56K" é um limite. Cada linha tem a sua, e ela é decidida a cada chamada.',
  },
  'c-v34': {
    short: 'Os modems anunciam o V.90, mas ficam no V.34.',
    concept: 'O V.90 combina um modem digital no provedor, que envia níveis PCM, e um modem analógico no assinante. Quando a análise da linha não permite o modo PCM, os modems seguem com o V.34 (V.90, seção 6), que chega a 33 600 bit/s.',
    observe: ['O JM mostra V.90 e V.34 em comum, mas não há a sequência DIL na fase 3.', 'O CONNECT informa 26400, e o LED HS fica apagado.'],
    msgs: [['JM', 'modos comuns', 'provedor para modem'], ['Fase 3: treino V.34', 'sem DIL', 'entre os modems'], ['CONNECT 26400', 'resultado', 'modem para computador']],
    why: 'Explica por que muitos usuários de 56K conectavam a 26 400 ou 28 800 bit/s: a linha, e não o modem, limitava a taxa.',
  },
  'f-ocupado': {
    short: 'A central devolve o tom de ocupado.',
    concept: 'Depois do DTMF, a central encontra o número ocupado e devolve o tom de ocupado. O modem o detecta e informa BUSY, código 7 da V.250 (seção 5.7.1).',
    observe: ['Não há gravação do tom de ocupado: o osciloscópio avisa.', 'O LED OH apaga quando o modem volta ao gancho.'],
    msgs: [['Tom de ocupado', 'sinal da central', 'rede para modem'], ['BUSY', 'resultado', 'modem para computador']],
    why: 'O discador decide o que fazer com o código: tentar de novo, tentar outro número ou avisar o usuário.',
  },
  'f-sem-tom': {
    short: 'O modem não ouve o tom de discagem.',
    concept: 'O modem sai do gancho e espera o tom de discagem. Sem ele, desiste e informa NO DIALTONE, código 6 (V.250, seção 5.7.1).',
    observe: ['Não há DTMF: o modem nem chega a discar.', 'O LED OH acende e apaga.'],
    msgs: [['ATDT', 'comando de discagem', 'computador para modem'], ['NO DIALTONE', 'resultado', 'modem para computador']],
    why: 'É o primeiro diagnóstico de uma conexão discada: fio desligado, linha cortada ou extensão em uso.',
  },
  'f-nao-atende': {
    short: 'A linha toca e ninguém atende até o tempo S7.',
    concept: 'O S7 é o tempo que o modem espera entre o fim da discagem e o estabelecimento da conexão (V.250, seção 6.3.10). Esgotado o tempo, o modem desliga e informa NO CARRIER, código 3.',
    observe: ['O diagrama tem um intervalo longo: o S7 deste cenário é de 30 s.', 'Sem o modificador @ no comando de discagem, a falta de atendimento é informada como NO CARRIER, e não como NO ANSWER.'],
    msgs: [['Sinal de chamada', 'a linha do provedor toca', 'rede para provedor'], ['NO CARRIER', 'resultado', 'modem para computador']],
    why: 'Mostra que um mesmo código (NO CARRIER) pode ter causas diferentes, e que o tempo S7 é configurável.',
  },
  'f-treino': {
    short: 'O treinamento não converge e a portadora cai.',
    concept: 'A identificação funcionou, mas a linha tem ruído ou distorção demais. O equalizador não converge na fase 3, o modem perde a portadora e informa NO CARRIER.',
    observe: ['A sequência é igual à da conexão completa até a fase 3.', 'O LED CD nunca acende.'],
    msgs: [['Fase 2: sondagem', 'medição da linha', 'entre os modems'], ['Fase 3: treino', 'não converge', 'entre os modems'], ['NO CARRIER', 'resultado', 'modem para computador']],
    why: 'Separa o problema da linha (camada física) dos problemas de autenticação e configuração (PPP).',
  },
  'f-senha': {
    short: 'O modem conecta, mas o PPP recusa a autenticação.',
    concept: 'O LCP abre normalmente. Na fase de autenticação, o provedor recebe uma senha que não confere e responde Authenticate-Nak (RFC 1334, seção 2.2.2). Pela RFC 1661 (seção 3.5), a falha leva à fase de encerramento: Terminate-Request, Terminate-Ack, e o provedor desliga.',
    observe: ['O CONNECT acontece: a falha não é do modem.', 'A senha errada aparece em claro no Authenticate-Request.', 'A fase do PPP passa a Terminate e volta a Dead, e o modem informa NO CARRIER.'],
    msgs: [['Authenticate-Request', 'usuário e senha errada', 'computador para provedor'], ['Authenticate-Nak', 'recusa', 'provedor para computador'], ['Terminate-Request e Ack', 'encerramento do LCP', 'provedor e computador'], ['NO CARRIER', 'o provedor desligou', 'modem para computador']],
    why: 'Um NO CARRIER logo depois do CONNECT costuma ser um erro de autenticação, e não da linha. O registro do PPP mostra a diferença.',
  },
};
