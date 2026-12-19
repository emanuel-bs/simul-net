# Simulador Dial-up 56K

A sequência de uma conexão discada 56K em treze etapas, da inicialização do modem à sessão PPP ativa, com o áudio real da gravação, osciloscópio da forma de onda, LEDs do modem, linha do tempo clicável e terminal de eventos.

- **Categoria:** Modem
- **Motor:** legado (página autônoma em `public/sims/modem-dialup-56k.html`, incorporada por `iframe`)
- **RFCs e padrões:** [RFC 1661](https://www.rfc-editor.org/rfc/rfc1661), [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334), [RFC 1332](https://www.rfc-editor.org/rfc/rfc1332), ITU-T V.90, ITU-T V.8
- **Tópicos:** Comandos Hayes AT e discagem DTMF; Negociação V.8 e treinamento V.90; PPP: LCP, PAP e IPCP; Áudio real e osciloscópio

## 1. Controles

- **Velocidade**. Valores: 1×; 2×; 4×. Padrão: 1×.
- **Áudio**. Valores: caixa de seleção. Padrão: sim.
- **Volume**. Valores: faixa de 0 a 100. Padrão: 35.

## 2. Etapas da linha do tempo

A página percorre as etapas em ordem ao clicar em Conectar; cada etapa também pode ser aberta diretamente na linha do tempo.

| Nº | Etapa | Protocolo | O que acontece | Terminal |
| --- | --- | --- | --- | --- |
| 1 | Inicialização do modem | AT / Hayes | O computador abre a porta serial e envia comandos Hayes AT. O modem responde OK. | `ATZ; OK; AT&F; OK` |
| 2 | Fora do gancho | PSTN / interface de linha | O modem ocupa a linha telefônica (off-hook), preparando-se para discar. | `ATDT 5551234; OFF-HOOK` |
| 3 | Tom de discagem | Sinalização telefônica | A central telefônica fornece o tom de discagem. Em um cenário norte-americano, são 350 Hz + 440 Hz; a frequência varia conforme o país. | `DIAL TONE DETECTED` |
| 4 | Discagem DTMF | DTMF / PSTN | O modem envia os pares de frequências DTMF correspondentes aos dígitos do número do provedor. | `DIALING 5551234` |
| 5 | Chamada em progresso | Sinalização PSTN | A rede encaminha a chamada ao banco de modems do provedor. Pode haver sinal de chamada (ringback). | `CALL PROGRESS / RINGBACK` |
| 6 | Atendimento do provedor | V.8 / início da negociação | O modem remoto atende, a linha de voz fica conectada e os equipamentos iniciam a identificação mútua. | `REMOTE ANSWER / CARRIER DETECT` |
| 7 | Negociação V.8 | ITU-T V.8 | Os modems anunciam suas capacidades (CM/JM) e selecionam uma família de modulação compatível. | `V.8 CM → JM → CJ` |
| 8 | Sinais de treinamento | ITU-T V.90 / treinamento | Os equipamentos medem o canal, equalização, ruído e características da linha. São emitidos sinais modulados e varreduras. | `TRAINING...; CHANNEL PROBING` |
| 9 | Taxa e parâmetros | V.90 / V.42 / V.42bis (opcionais) | É definida uma taxa suportada pelo canal; a taxa downstream nominal de V.90 é até 56 kbps, sujeita a restrições reais. | `CONNECT 49333; ERROR CONTROL ENABLED` |
| 10 | Enlace PPP: LCP | PPP / LCP ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)) | Após o estabelecimento do portador, PPP negocia opções de enlace usando LCP. | `LCP Configure-Request; LCP Configure-Ack` |
| 11 | Autenticação PPP | PAP ([RFC 1334](https://www.rfc-editor.org/rfc/rfc1334)) | O provedor autentica o assinante. Aqui é ilustrado PAP; CHAP é outra possibilidade. | `PAP Authenticate-Request; PAP Authenticate-Ack` |
| 12 | Configuração de IP | IPCP ([RFC 1332](https://www.rfc-editor.org/rfc/rfc1332)) | IPCP negocia endereços e parâmetros IPv4 sobre PPP. DNS pode ser informado por extensões IPCP. | `IPCP Configure-Request; IPCP Configure-Ack; IP: 198.51.100.23 (exemplo)` |
| 13 | Internet conectada | IP sobre PPP | A sessão PPP está aberta. Pacotes IP podem atravessar o enlace discado até o provedor. | `PPP UP; DEFAULT ROUTE INSTALLED; CONNECTED` |

## 3. Observações da página

Áudio: gravação fornecida pelo usuário (27 s). A correspondência entre os trechos sonoros e as etapas é didática e aproximada; o som não permite identificar sozinho cada evento PPP. Nota técnica: a ordem e a duração dos sinais de treinamento dependem da recomendação ITU-T e dos modems utilizados. Esta simulação representa o fluxo didático típico, não uma implementação bit a bit do V.90. O áudio começa após uma interação do usuário por restrições dos navegadores.


## 4. Glossário

Significado e finalidade das siglas usadas neste documento.

| Sigla | Significado | Para que serve |
| --- | --- | --- |
| **AT** | Attention (comandos Hayes, ITU-T V.250), comandos AT | conjunto de comandos de texto iniciados por AT com que o computador configura o modem, manda discar (ATDT) e recebe códigos de resultado como OK e CONNECT |
| **CHAP** | Challenge-Handshake Authentication Protocol | autenticação por desafio e resposta com hash, sem enviar a senha em claro; base do MSCHAPv2 |
| **DNS** | Domain Name System, sistema de nomes de domínio | traduz nomes (www.exemplo.org) em endereços IP e guarda outros registros do domínio |
| **DTMF** | Dual-Tone Multi-Frequency, multifrequência de dois tons | discagem por tons (ITU-T Q.23): cada dígito é a soma de uma frequência baixa e uma alta, reconhecida pela central telefônica |
| **IP** | Internet Protocol, protocolo de internet | endereça e encaminha pacotes entre redes, de origem a destino |
| **IPCP** | Internet Protocol Control Protocol, protocolo de controle do IP | protocolo de controle de rede do PPP ([RFC 1332](https://www.rfc-editor.org/rfc/rfc1332)) que configura o endereço IP do assinante e, com a [RFC 1877](https://www.rfc-editor.org/rfc/rfc1877), os servidores DNS |
| **LCP** | Link Control Protocol, protocolo de controle de enlace | parte do PPP ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)) que abre, configura, testa e encerra o enlace, negociando opções como o protocolo de autenticação |
| **PAP** | Password Authentication Protocol, protocolo de autenticação por senha | autenticação do PPP ([RFC 1334](https://www.rfc-editor.org/rfc/rfc1334)) em que o computador envia usuário e senha em texto, sem proteção |
| **PPP** | Point-to-Point Protocol, protocolo ponto a ponto | protocolo de enlace ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)) que leva datagramas IP pela linha discada, com abertura do enlace, autenticação e configuração da camada de rede |


---

*Simul-Net é um projeto mantido pelo Prof. Dr. Laerte Peotta de Melo, com apoio de IA generativa no processo de desenvolvimento, com sua estrita supervisão, revisão técnica e responsabilidade. Uso exclusivo para fins de ensino e pesquisa. Universidade de Brasília (UnB) - Departamento de Engenharia Elétrica. Código aberto (licença MIT).*
