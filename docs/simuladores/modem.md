# Modem discado (V.90 e PPP)

Uma conexão discada do comando AT ao primeiro datagrama IP, alinhada à gravação real de um modem V.90: tom de discagem e DTMF, identificação V.8bis e V.8, treinamento, CONNECT e o PPP com LCP, PAP ou CHAP e IPCP, com osciloscópio das amostras reais, LEDs do modem e as falhas BUSY, NO DIALTONE e NO CARRIER.

- **Categoria:** Modem
- **Motor:** nativo (TypeScript puro, apresentado pela bancada genérica)
- **Código-fonte:** `src/sims/modem/`
- **RFCs e padrões:** [RFC 1661](https://www.rfc-editor.org/rfc/rfc1661) (PPP), [RFC 1662](https://www.rfc-editor.org/rfc/rfc1662) (PPP em quadros HDLC), [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334) (PAP), [RFC 1994](https://www.rfc-editor.org/rfc/rfc1994) (CHAP), [RFC 1332](https://www.rfc-editor.org/rfc/rfc1332) (IPCP), [RFC 1877](https://www.rfc-editor.org/rfc/rfc1877) (DNS no IPCP)
- **Tópicos:** Comandos AT e códigos de resultado; Tom de discagem e DTMF; Identificação V.8bis e V.8; Treinamento V.34 e V.90; PPP: LCP, PAP, CHAP e IPCP; Osciloscópio com a gravação real

## 1. Modos

| Modo | Cenário inicial | Cenários |
| --- | --- | --- |
| Conexão discada | V.90 e PAP (gravação real) | 6.1.1 a 6.1.9 |

## 2. Fundamentação

### 2.1 Por que um modem

A linha telefônica do assinante foi feita para voz: leva sinais entre cerca de 300 e 3400 Hz, e a central converte a voz em amostras digitais (PCM, 8000 amostras por segundo) para atravessar a rede. Um modem precisa caber nessa faixa. Por isso usa tons (DTMF para discar, V.21 para as primeiras mensagens) e, depois do treinamento, modulações que aproveitam toda a banda.

```mermaid
flowchart LR
  PC[Computador] -- serial: AT e bytes --> M[Modem V.90]
  M -- par telefônico analógico --> CT[Central]
  CT -- rede digital PCM --> ISP[Modem digital do provedor]
  ISP --> NAS[Servidor de acesso PPP]
```

### 2.2 Por que 56 000 bit/s

No V.90, o provedor está ligado à rede de forma digital, e o sentido do provedor para o assinante usa modulação PCM a 8000 símbolos por segundo (ITU-T V.90). O modem digital escolhe diretamente os níveis que a central vai converter em tensão na linha do assinante. As taxas vão de 28 000 a 56 000 bit/s em passos de 8000/6 bit/s (seção 5.1). No outro sentido, o sinal do assinante passa pela conversão analógico-digital da central, e a modulação é a do V.34 (seção 6.1).

### 2.3 O que vem depois do CONNECT

O modem passa ao estado de dados e repassa os bytes. O computador e o servidor de acesso conversam em PPP ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)): o LCP abre o enlace, o PAP ([RFC 1334](https://www.rfc-editor.org/rfc/rfc1334)) ou o CHAP ([RFC 1994](https://www.rfc-editor.org/rfc/rfc1994)) autentica o assinante e o IPCP ([RFC 1332](https://www.rfc-editor.org/rfc/rfc1332)) configura o endereço IP. Cada quadro leva um FCS-16 ([RFC 1662](https://www.rfc-editor.org/rfc/rfc1662)) para detectar erros de transmissão.

## 3. Como ler os diagramas

Este documento usa até dois tipos de diagrama. Cada figura traz uma legenda com o tipo, o que mostra e a que modo ou cenário se refere.

| Tipo | O que é | Vale para | Equivale, no simulador, a |
| --- | --- | --- | --- |
| B, sequência | As mensagens na ordem do tempo, entre os participantes. É dinâmico. | Um único cenário, com a configuração indicada | Ao diagrama de sequência e à aba Captura |

### 3.1 Legenda dos diagramas

**Tipo B (sequência)**

- Cada coluna é um participante (cliente, servidor, roteador ou outro). O tempo corre de cima para baixo.
- Seta cheia: mensagem enviada. Seta com X: mensagem perdida.
- `[cifrado]` no início do rótulo: a mensagem viaja cifrada.
- Faixa horizontal com texto: início de uma fase do cenário.
- A ordem é a da aba Captura; os intervalos de tempo não são desenhados em escala.

### 3.2 Lista de figuras

**Tipo B (sequência)**

- [Figura 6.1.1](#611-v90-e-pap-gravação-real): sequência de "V.90 e PAP (gravação real)"
- [Figura 6.1.2](#612-autenticação-chap): sequência de "Autenticação CHAP"
- [Figura 6.1.3](#613-linha-ruidosa-taxa-menor): sequência de "Linha ruidosa: taxa menor"
- [Figura 6.1.4](#614-sem-v90-retorno-ao-v34): sequência de "Sem V.90: retorno ao V.34"
- [Figura 6.1.5](#615-ocupado-busy): sequência de "Ocupado (BUSY)"
- [Figura 6.1.6](#616-sem-tom-de-discagem): sequência de "Sem tom de discagem"
- [Figura 6.1.7](#617-ninguém-atende): sequência de "Ninguém atende"
- [Figura 6.1.8](#618-linha-com-defeito): sequência de "Linha com defeito"
- [Figura 6.1.9](#619-senha-errada): sequência de "Senha errada"

## 4. Abas da bancada

Cenário, Captura, Mensagem, Modem, Osciloscópio, Áudio, Fases do PPP, Experimento, Referência e Log.

## 5. Configurações (campos do painel)

### 5.1 Chamada

- **O que acontece na chamada**. Valores: O provedor atende; Linha do provedor ocupada; Linha sem tom de discagem; O provedor não atende. Padrão: O provedor atende. Modos: todos.
  - O que a rede telefônica devolve depois que o modem sai do gancho.
  - **Atende:** a chamada segue para a identificação e o treinamento dos modems.
  - **Ocupada:** a central devolve o tom de ocupado e o modem informa `BUSY` (código 7 da V.250).
  - **Sem tom:** a central não oferece o tom de discagem, e o modem informa `NO DIALTONE` (código 6).
  - **Não atende:** a linha toca até esgotar o tempo S7 (30 s neste cenário), e o modem informa `NO CARRIER` (código 3).

### 5.2 Linha

- **Qualidade da linha**. Valores: Boa: V.90 a 49 333 bit/s; Ruidosa: V.90 a 42 666 bit/s; Ruim: sem V.90, segue no V.34; Com defeito: o treinamento falha. Padrão: Boa: V.90 a 49 333 bit/s. Modos: todos.
  - Decide a taxa acertada no treinamento.
  - O treinamento mede atenuação, ruído e distorção e escolhe a maior taxa que a linha suporta. No V.90, a taxa no sentido do provedor para o assinante vai de 28 000 a 56 000 bit/s em passos de 8000/6 bit/s (V.90, seção 5.1).
  - **Ruim:** sem o modo PCM, os modems voltam ao V.34, que chega a 33 600 bit/s.
  - **Com defeito:** o treinamento não converge e o modem informa `NO CARRIER`.
  - As taxas são exemplos: numa linha real dependem de cada conexão.

### 5.3 PPP

- **Autenticação**. Valores: PAP (senha em claro); CHAP com MD5 (desafio e resposta). Padrão: PAP (senha em claro). Modos: todos.
  - O protocolo que o provedor exige na opção Authentication-Protocol do LCP.
  - **PAP** ([RFC 1334](https://www.rfc-editor.org/rfc/rfc1334)): o computador envia usuário e senha em texto. A [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334) foi tornada obsoleta pela [RFC 1994](https://www.rfc-editor.org/rfc/rfc1994), que só manteve o CHAP; o PAP continuou em uso.
  - **CHAP** ([RFC 1994](https://www.rfc-editor.org/rfc/rfc1994)): o provedor envia um desafio e o computador devolve o MD5 do identificador, do segredo e do desafio. A senha não trafega.
- **Senha digitada**. Valores: Correta; Errada. Padrão: Correta. Modos: todos.
  - A senha que o discador usa.
  - Com a senha errada, o provedor recusa a autenticação (Authenticate-Nak no PAP, Failure no CHAP), encerra o LCP com Terminate-Request e desliga a chamada.
- **Pedir os servidores DNS no IPCP** (ajuste avançado). Valores: caixa de seleção. Padrão: sim. Modos: todos.
  - Opções 129 e 131 do IPCP ([RFC 1877](https://www.rfc-editor.org/rfc/rfc1877)).
  - Marcado, o computador pede também os endereços dos servidores DNS primário e secundário, enviando zeros, e o provedor os sugere no Configure-Nak.
  - Desmarcado, o IPCP negocia só o endereço IP.

## 6. Cenários

### 6.1 Modo: Conexão discada

> **Grupo:** Conexão completa

Uma conexão discada tem duas partes. Na primeira, os modems transformam a linha de voz em um canal de dados: discagem, identificação (V.8bis e V.8) e treinamento (V.34 e V.90). Na segunda, o PPP usa esse canal para estabelecer o enlace (LCP), autenticar o assinante (PAP ou CHAP) e configurar o IP (IPCP).

#### 6.1.1 V.90 e PAP (gravação real)

*Da discagem ao primeiro datagrama IP, com PAP.*

**Configuração aplicada:** O que acontece na chamada = atende; Qualidade da linha = boa; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

A conexão inteira: comandos AT, tom de discagem, DTMF, identificação V.8bis e V.8, treinamento V.90, **CONNECT 49333** e o PPP com LCP, **PAP** e IPCP. A parte analógica acompanha a **gravação real**: abra as abas Osciloscópio e Áudio.

**Conceito.** O computador comanda o modem com comandos AT (V.250). O modem sai do gancho, recebe o tom de discagem, disca em DTMF (Q.23) e é atendido. Os modems se identificam (V.8bis e V.8), treinam a linha (fases 2 a 4 do V.90) e o modem informa CONNECT. A partir daí o PPP estabelece o enlace (LCP, [RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)), autentica o assinante (PAP, [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334)) e configura o IP (IPCP, [RFC 1332](https://www.rfc-editor.org/rfc/rfc1332)).

**O que observar**

- Na aba Osciloscópio, a forma de onda real de cada trecho: dois tons no tom de discagem, pares de tons no DTMF, o tom de 2100 Hz do ANSam e o chiado do treinamento.
- O LED CD só acende no CONNECT, e o alto-falante desliga nesse momento: a gravação acaba aí.
- No PAP, a senha aparece em claro na aba Mensagem.
- No IPCP, o computador pede 0.0.0.0 e o provedor responde com um Configure-Nak que traz o endereço a usar.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  Note over n_pc,n_isp: 4. Identificação (V.8bis e V.8)
  n_isp ->> n_mdm: CRe
  n_mdm ->> n_isp: CRd
  n_isp ->> n_mdm: Mensagem V.8bis
  n_mdm ->> n_isp: Mensagem V.8bis
  n_isp ->> n_mdm: Mensagem V.8bis
  n_isp ->> n_mdm: ANSam
  n_mdm ->> n_isp: CM
  n_isp ->> n_mdm: JM
  n_mdm ->> n_isp: CJ
  Note over n_pc,n_isp: 5. Treinamento da linha
  n_isp ->> n_mdm: Fase 2: sondagem
  n_mdm ->> n_isp: Fase 2: sondagem
  n_isp ->> n_mdm: Fase 3: treino
  n_mdm ->> n_isp: Fase 3: treino
  n_isp ->> n_mdm: Fase 3: DIL
  n_isp ->> n_mdm: Fase 4: treino final
  n_mdm ->> n_isp: Fase 4: treino final
  Note over n_pc,n_isp: 6. PPP: LCP
  n_mdm ->> n_pc: CONNECT 49333
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  n_pc ->> n_isp: Configure-Ack
  Note over n_pc,n_isp: 7. Autenticação (PAP)
  n_pc ->> n_isp: Authenticate-Request
  n_isp ->> n_pc: Authenticate-Ack
  Note over n_pc,n_isp: 8. PPP: IPCP
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_pc ->> n_isp: Configure-Ack
  n_isp ->> n_pc: Configure-Nak
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  Note over n_pc,n_isp: 9. IP sobre PPP
  n_pc ->> n_isp: IPv4
```

*Figura 6.1.1 (Tipo B, sequência).* Mensagens do cenário "V.90 e PAP (gravação real)", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 39 mensagens, numeradas de 1 a 39 na ordem da comunicação (em 9 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| ATZ, AT&F, ATDT | comandos AT | computador para modem |
| CRe, CRd, ANSam, CM, JM, CJ | identificação V.8bis e V.8 | entre os modems |
| Fases 2, 3 e 4 | treinamento | entre os modems |
| CONNECT 49333 | resultado | modem para computador |
| Configure-Request e Ack | LCP e IPCP | computador e provedor |
| Authenticate-Request e Ack | PAP | computador e provedor |

**Por que importa.** Mostra que o acesso discado é uma pilha: um canal analógico negociado pelos modems e, por cima, um enlace PPP que leva o IP. A mesma divisão vale para o ADSL e para o PPPoE.

#### 6.1.2 Autenticação CHAP

*A autenticação por desafio e resposta do CHAP.*

**Configuração aplicada:** O que acontece na chamada = atende; Qualidade da linha = boa; Autenticação = chap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

A mesma chamada, mas o provedor exige **CHAP**: envia um desafio, e o computador responde com um hash MD5. A senha não atravessa a linha.

**Conceito.** O provedor pede CHAP na opção Authentication-Protocol do LCP (0xc223, algoritmo 5). Depois do LCP, envia um Challenge com um valor que ele escolhe. O computador calcula o MD5 do identificador, do segredo e do desafio, nessa ordem, e devolve o resultado no Response ([RFC 1994](https://www.rfc-editor.org/rfc/rfc1994), seção 4.1). O provedor faz a mesma conta e responde Success.

**O que observar**

- A opção 3 do Configure-Request do provedor traz 0xc223 e o algoritmo 5.
- O Response leva um valor de 16 bytes, e não a senha.
- O simulador calcula o MD5 de verdade: o valor mostrado é o que um servidor real calcularia com o mesmo segredo e o mesmo desafio.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  Note over n_pc,n_isp: 4. Identificação (V.8bis e V.8)
  n_isp ->> n_mdm: CRe
  n_mdm ->> n_isp: CRd
  n_isp ->> n_mdm: Mensagem V.8bis
  n_mdm ->> n_isp: Mensagem V.8bis
  n_isp ->> n_mdm: Mensagem V.8bis
  n_isp ->> n_mdm: ANSam
  n_mdm ->> n_isp: CM
  n_isp ->> n_mdm: JM
  n_mdm ->> n_isp: CJ
  Note over n_pc,n_isp: 5. Treinamento da linha
  n_isp ->> n_mdm: Fase 2: sondagem
  n_mdm ->> n_isp: Fase 2: sondagem
  n_isp ->> n_mdm: Fase 3: treino
  n_mdm ->> n_isp: Fase 3: treino
  n_isp ->> n_mdm: Fase 3: DIL
  n_isp ->> n_mdm: Fase 4: treino final
  n_mdm ->> n_isp: Fase 4: treino final
  Note over n_pc,n_isp: 6. PPP: LCP
  n_mdm ->> n_pc: CONNECT 49333
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  n_pc ->> n_isp: Configure-Ack
  Note over n_pc,n_isp: 7. Autenticação (CHAP)
  n_isp ->> n_pc: Challenge
  n_pc ->> n_isp: Response
  n_isp ->> n_pc: Success
  Note over n_pc,n_isp: 8. PPP: IPCP
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_pc ->> n_isp: Configure-Ack
  n_isp ->> n_pc: Configure-Nak
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  Note over n_pc,n_isp: 9. IP sobre PPP
  n_pc ->> n_isp: IPv4
```

*Figura 6.1.2 (Tipo B, sequência).* Mensagens do cenário "Autenticação CHAP", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 40 mensagens, numeradas de 1 a 40 na ordem da comunicação (em 9 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| Challenge | desafio de 16 bytes | provedor para computador |
| Response | MD5(Identificador, segredo, desafio) | computador para provedor |
| Success | autenticação aceita | provedor para computador |

**Por que importa.** O CHAP não expõe a senha na linha, mas exige que o servidor guarde o segredo de forma que consiga refazer a conta. Mostra também que o MD5 de um segredo fraco pode ser atacado por dicionário a partir de um desafio e de uma resposta capturados.

#### 6.1.3 Linha ruidosa: taxa menor

*O treinamento escolhe uma taxa menor.*

**Configuração aplicada:** O que acontece na chamada = atende; Qualidade da linha = ruidosa; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

O treinamento encontra mais ruído e acerta uma taxa menor: **CONNECT 42666**. A sequência de sinais é a mesma.

**Conceito.** A sequência é a mesma, mas o treinamento encontra mais ruído e o modem escolhe uma taxa menor no sentido do provedor para o assinante. No V.90, as taxas vão de 28 000 a 56 000 bit/s em passos de 8000/6 bit/s (V.90, seção 5.1); 42 666 é um desses passos.

**O que observar**

- O CONNECT informa 42666 e o estado Taxa mostra também a taxa no outro sentido.
- O PPP não muda: ele não sabe a taxa do modem.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  Note over n_pc,n_isp: 4. Identificação (V.8bis e V.8)
  n_isp ->> n_mdm: CRe
  n_mdm ->> n_isp: CRd
  n_isp ->> n_mdm: Mensagem V.8bis
  n_mdm ->> n_isp: Mensagem V.8bis
  n_isp ->> n_mdm: Mensagem V.8bis
  n_isp ->> n_mdm: ANSam
  n_mdm ->> n_isp: CM
  n_isp ->> n_mdm: JM
  n_mdm ->> n_isp: CJ
  Note over n_pc,n_isp: 5. Treinamento da linha
  n_isp ->> n_mdm: Fase 2: sondagem
  n_mdm ->> n_isp: Fase 2: sondagem
  n_isp ->> n_mdm: Fase 3: treino
  n_mdm ->> n_isp: Fase 3: treino
  n_isp ->> n_mdm: Fase 3: DIL
  n_isp ->> n_mdm: Fase 4: treino final
  n_mdm ->> n_isp: Fase 4: treino final
  Note over n_pc,n_isp: 6. PPP: LCP
  n_mdm ->> n_pc: CONNECT 42666
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  n_pc ->> n_isp: Configure-Ack
  Note over n_pc,n_isp: 7. Autenticação (PAP)
  n_pc ->> n_isp: Authenticate-Request
  n_isp ->> n_pc: Authenticate-Ack
  Note over n_pc,n_isp: 8. PPP: IPCP
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_pc ->> n_isp: Configure-Ack
  n_isp ->> n_pc: Configure-Nak
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  Note over n_pc,n_isp: 9. IP sobre PPP
  n_pc ->> n_isp: IPv4
```

*Figura 6.1.3 (Tipo B, sequência).* Mensagens do cenário "Linha ruidosa: taxa menor", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 39 mensagens, numeradas de 1 a 39 na ordem da comunicação (em 9 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| Fase 4 | treino final e taxa | entre os modems |
| CONNECT 42666 | resultado | modem para computador |

**Por que importa.** A taxa "56K" é um limite. Cada linha tem a sua, e ela é decidida a cada chamada.

#### 6.1.4 Sem V.90: retorno ao V.34

*Os modems anunciam o V.90, mas ficam no V.34.*

**Configuração aplicada:** O que acontece na chamada = atende; Qualidade da linha = ruim; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

Os dois modems anunciam o V.90, mas a linha não admite o modo PCM. Não há a sequência DIL, e a conexão fica no **V.34** a 26 400 bit/s nos dois sentidos.

**Conceito.** O V.90 combina um modem digital no provedor, que envia níveis PCM, e um modem analógico no assinante. Quando a análise da linha não permite o modo PCM, os modems seguem com o V.34 (V.90, seção 6), que chega a 33 600 bit/s.

**O que observar**

- O JM mostra V.90 e V.34 em comum, mas não há a sequência DIL na fase 3.
- O CONNECT informa 26400, e o LED HS fica apagado.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  Note over n_pc,n_isp: 4. Identificação (V.8bis e V.8)
  n_isp ->> n_mdm: CRe
  n_mdm ->> n_isp: CRd
  n_isp ->> n_mdm: Mensagem V.8bis
  n_mdm ->> n_isp: Mensagem V.8bis
  n_isp ->> n_mdm: Mensagem V.8bis
  n_isp ->> n_mdm: ANSam
  n_mdm ->> n_isp: CM
  n_isp ->> n_mdm: JM
  n_mdm ->> n_isp: CJ
  Note over n_pc,n_isp: 5. Treinamento da linha
  n_isp ->> n_mdm: Fase 2: sondagem
  n_mdm ->> n_isp: Fase 2: sondagem
  n_isp ->> n_mdm: Fase 3: treino
  n_mdm ->> n_isp: Fase 3: treino
  n_isp ->> n_mdm: Fase 3: treino V.34
  n_isp ->> n_mdm: Fase 4: treino final
  n_mdm ->> n_isp: Fase 4: treino final
  Note over n_pc,n_isp: 6. PPP: LCP
  n_mdm ->> n_pc: CONNECT 26400
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  n_pc ->> n_isp: Configure-Ack
  Note over n_pc,n_isp: 7. Autenticação (PAP)
  n_pc ->> n_isp: Authenticate-Request
  n_isp ->> n_pc: Authenticate-Ack
  Note over n_pc,n_isp: 8. PPP: IPCP
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_pc ->> n_isp: Configure-Ack
  n_isp ->> n_pc: Configure-Nak
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  Note over n_pc,n_isp: 9. IP sobre PPP
  n_pc ->> n_isp: IPv4
```

*Figura 6.1.4 (Tipo B, sequência).* Mensagens do cenário "Sem V.90: retorno ao V.34", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 39 mensagens, numeradas de 1 a 39 na ordem da comunicação (em 9 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| JM | modos comuns | provedor para modem |
| Fase 3: treino V.34 | sem DIL | entre os modems |
| CONNECT 26400 | resultado | modem para computador |

**Por que importa.** Explica por que muitos usuários de 56K conectavam a 26 400 ou 28 800 bit/s: a linha, e não o modem, limitava a taxa.

> **Grupo:** Falhas

Cada falha aparece em um ponto diferente da sequência e o modem a informa ao computador com um código de resultado da V.250: NO DIALTONE, BUSY ou NO CARRIER. A senha errada é diferente: o modem conecta, e quem recusa é o servidor de acesso, no PPP.

#### 6.1.5 Ocupado (BUSY)

*A central devolve o tom de ocupado.*

**Configuração aplicada:** O que acontece na chamada = ocupado; Qualidade da linha = boa; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

Todas as linhas do provedor estão em uso. A central devolve o **tom de ocupado** e o modem informa **BUSY**.

**Conceito.** Depois do DTMF, a central encontra o número ocupado e devolve o tom de ocupado. O modem o detecta e informa BUSY, código 7 da V.250 (seção 5.7.1).

**O que observar**

- Não há gravação do tom de ocupado: o osciloscópio avisa.
- O LED OH apaga quando o modem volta ao gancho.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_mdm: Tom de ocupado
  n_mdm ->> n_pc: BUSY
```

*Figura 6.1.5 (Tipo B, sequência).* Mensagens do cenário "Ocupado (BUSY)", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 10 mensagens, numeradas de 1 a 10 na ordem da comunicação (em 3 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| Tom de ocupado | sinal da central | rede para modem |
| BUSY | resultado | modem para computador |

**Por que importa.** O discador decide o que fazer com o código: tentar de novo, tentar outro número ou avisar o usuário.

#### 6.1.6 Sem tom de discagem

*O modem não ouve o tom de discagem.*

**Configuração aplicada:** O que acontece na chamada = sem-tom; Qualidade da linha = boa; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

O modem sai do gancho e espera o tom de discagem, que não vem. Ele informa **NO DIALTONE** e volta ao gancho.

**Conceito.** O modem sai do gancho e espera o tom de discagem. Sem ele, desiste e informa NO DIALTONE, código 6 (V.250, seção 5.7.1).

**O que observar**

- Não há DTMF: o modem nem chega a discar.
- O LED OH acende e apaga.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_mdm ->> n_pc: NO DIALTONE
```

*Figura 6.1.6 (Tipo B, sequência).* Mensagens do cenário "Sem tom de discagem", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 7 mensagens, numeradas de 1 a 7 na ordem da comunicação (em 2 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| ATDT | comando de discagem | computador para modem |
| NO DIALTONE | resultado | modem para computador |

**Por que importa.** É o primeiro diagnóstico de uma conexão discada: fio desligado, linha cortada ou extensão em uso.

#### 6.1.7 Ninguém atende

*A linha toca e ninguém atende até o tempo S7.*

**Configuração aplicada:** O que acontece na chamada = nao-atende; Qualidade da linha = boa; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

A linha do provedor toca e ninguém atende. Ao fim do tempo **S7**, o modem desiste e informa **NO CARRIER**.

**Conceito.** O S7 é o tempo que o modem espera entre o fim da discagem e o estabelecimento da conexão (V.250, seção 6.3.10). Esgotado o tempo, o modem desliga e informa NO CARRIER, código 3.

**O que observar**

- O diagrama tem um intervalo longo: o S7 deste cenário é de 30 s.
- Sem o modificador @ no comando de discagem, a falta de atendimento é informada como NO CARRIER, e não como NO ANSWER.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  n_rede ->> n_isp: Sinal de chamada
  n_mdm ->> n_pc: NO CARRIER
```

*Figura 6.1.7 (Tipo B, sequência).* Mensagens do cenário "Ninguém atende", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 11 mensagens, numeradas de 1 a 11 na ordem da comunicação (em 3 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| Sinal de chamada | a linha do provedor toca | rede para provedor |
| NO CARRIER | resultado | modem para computador |

**Por que importa.** Mostra que um mesmo código (NO CARRIER) pode ter causas diferentes, e que o tempo S7 é configurável.

#### 6.1.8 Linha com defeito

*O treinamento não converge e a portadora cai.*

**Configuração aplicada:** O que acontece na chamada = atende; Qualidade da linha = falha; Autenticação = pap; Senha digitada = ok; Pedir os servidores DNS no IPCP = sim

A identificação funciona, mas o **treinamento** não converge: o modem perde a portadora e informa **NO CARRIER**.

**Conceito.** A identificação funcionou, mas a linha tem ruído ou distorção demais. O equalizador não converge na fase 3, o modem perde a portadora e informa NO CARRIER.

**O que observar**

- A sequência é igual à da conexão completa até a fase 3.
- O LED CD nunca acende.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  Note over n_pc,n_isp: 4. Identificação (V.8bis e V.8)
  n_isp ->> n_mdm: CRe
  n_mdm ->> n_isp: CRd
  n_isp ->> n_mdm: Mensagem V.8bis
  n_mdm ->> n_isp: Mensagem V.8bis
  n_isp ->> n_mdm: Mensagem V.8bis
  n_isp ->> n_mdm: ANSam
  n_mdm ->> n_isp: CM
  n_isp ->> n_mdm: JM
  n_mdm ->> n_isp: CJ
  Note over n_pc,n_isp: 5. Treinamento da linha
  n_isp ->> n_mdm: Fase 2: sondagem
  n_mdm ->> n_isp: Fase 2: sondagem
  n_isp ->> n_mdm: Fase 3: treino
  n_mdm ->> n_isp: Fase 3: treino
  n_mdm ->> n_pc: NO CARRIER
```

*Figura 6.1.8 (Tipo B, sequência).* Mensagens do cenário "Linha com defeito", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 23 mensagens, numeradas de 1 a 23 na ordem da comunicação (em 5 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| Fase 2: sondagem | medição da linha | entre os modems |
| Fase 3: treino | não converge | entre os modems |
| NO CARRIER | resultado | modem para computador |

**Por que importa.** Separa o problema da linha (camada física) dos problemas de autenticação e configuração (PPP).

#### 6.1.9 Senha errada

*O modem conecta, mas o PPP recusa a autenticação.*

**Configuração aplicada:** O que acontece na chamada = atende; Qualidade da linha = boa; Autenticação = pap; Senha digitada = errada; Pedir os servidores DNS no IPCP = sim

O modem conecta, mas o provedor **recusa a autenticação** PAP, encerra o LCP e desliga a chamada.

**Conceito.** O LCP abre normalmente. Na fase de autenticação, o provedor recebe uma senha que não confere e responde Authenticate-Nak ([RFC 1334](https://www.rfc-editor.org/rfc/rfc1334), seção 2.2.2). Pela [RFC 1661](https://www.rfc-editor.org/rfc/rfc1661) (seção 3.5), a falha leva à fase de encerramento: Terminate-Request, Terminate-Ack, e o provedor desliga.

**O que observar**

- O CONNECT acontece: a falha não é do modem.
- A senha errada aparece em claro no Authenticate-Request.
- A fase do PPP passa a Terminate e volta a Dead, e o modem informa NO CARRIER.

```mermaid
sequenceDiagram
  autonumber
  participant n_pc as Computador<br/>DTE: discador e PPP
  participant n_mdm as Modem<br/>DCE analógico V.90
  participant n_rede as Rede telefônica<br/>central e PSTN
  participant n_isp as Provedor<br/>modem digital e servidor de acesso
  Note over n_pc,n_isp: 1. Comandos AT
  n_pc ->> n_mdm: ATZ
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: AT&F
  n_mdm ->> n_pc: OK
  n_pc ->> n_mdm: ATDT5550123
  n_mdm ->> n_rede: Fora do gancho
  Note over n_pc,n_isp: 2. Discagem
  n_rede ->> n_mdm: Tom de discagem
  n_mdm ->> n_rede: DTMF 5550123
  Note over n_pc,n_isp: 3. Chamada em curso
  n_rede ->> n_isp: Sinal de chamada
  Note over n_pc,n_isp: 4. Identificação (V.8bis e V.8)
  n_isp ->> n_mdm: CRe
  n_mdm ->> n_isp: CRd
  n_isp ->> n_mdm: Mensagem V.8bis
  n_mdm ->> n_isp: Mensagem V.8bis
  n_isp ->> n_mdm: Mensagem V.8bis
  n_isp ->> n_mdm: ANSam
  n_mdm ->> n_isp: CM
  n_isp ->> n_mdm: JM
  n_mdm ->> n_isp: CJ
  Note over n_pc,n_isp: 5. Treinamento da linha
  n_isp ->> n_mdm: Fase 2: sondagem
  n_mdm ->> n_isp: Fase 2: sondagem
  n_isp ->> n_mdm: Fase 3: treino
  n_mdm ->> n_isp: Fase 3: treino
  n_isp ->> n_mdm: Fase 3: DIL
  n_isp ->> n_mdm: Fase 4: treino final
  n_mdm ->> n_isp: Fase 4: treino final
  Note over n_pc,n_isp: 6. PPP: LCP
  n_mdm ->> n_pc: CONNECT 49333
  n_pc ->> n_isp: Configure-Request
  n_isp ->> n_pc: Configure-Request
  n_isp ->> n_pc: Configure-Ack
  n_pc ->> n_isp: Configure-Ack
  Note over n_pc,n_isp: 7. Autenticação (PAP)
  n_pc ->> n_isp: Authenticate-Request
  n_isp ->> n_pc: Authenticate-Nak
  Note over n_pc,n_isp: 8. Encerramento
  n_isp ->> n_pc: Terminate-Request
  n_pc ->> n_isp: Terminate-Ack
  n_mdm ->> n_pc: NO CARRIER
```

*Figura 6.1.9 (Tipo B, sequência).* Mensagens do cenário "Senha errada", na ordem do tempo, entre Computador, Modem, Rede telefônica, Provedor: 35 mensagens, numeradas de 1 a 35 na ordem da comunicação (em 8 fases). Corresponde ao diagrama de sequência e à aba Captura, no modo "Conexão discada", com a configuração aplicada acima.

**Mensagens**

| Mensagem | Significado | Origem |
| --- | --- | --- |
| Authenticate-Request | usuário e senha errada | computador para provedor |
| Authenticate-Nak | recusa | provedor para computador |
| Terminate-Request e Ack | encerramento do LCP | provedor e computador |
| NO CARRIER | o provedor desligou | modem para computador |

**Por que importa.** Um NO CARRIER logo depois do CONNECT costuma ser um erro de autenticação, e não da linha. O registro do PPP mostra a diferença.

## 7. Referência

### 7.1 As duas partes de uma conexão discada

O **modem** (modulador e demodulador) transforma a linha telefônica, feita para voz, em um canal de dados. O computador o comanda pela porta serial com os comandos AT da ITU-T V.250. Depois do `CONNECT`, o modem só repassa bytes, e o **PPP** ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)) estabelece o enlace entre o computador e o servidor de acesso do provedor, autentica o assinante e configura o IP.

### 7.2 Sinais na linha

| Sinal | Valores da norma | Norma |
| --- | --- | --- |
| DTMF | um tom de 697, 770, 852 ou 941 Hz somado a um de 1209, 1336, 1477 ou 1633 Hz | ITU-T Q.23 |
| CRe e CRd | segmento 1: 1375 + 2002 Hz (quem inicia) ou 1529 + 2225 Hz (quem responde); segmento 2: 400 Hz (CRe) ou 1900 Hz (CRd) | ITU-T V.8bis, seção 7.1, Tabelas 1 e 2 |
| Mensagens V.8bis | V.21 a 300 bit/s: canal baixo para quem inicia, canal alto para quem responde | ITU-T V.8bis, seção 7.2 |
| V.21 | canal 1: 1180 e 980 Hz; canal 2: 1850 e 1650 Hz | ITU-T V.21 |
| ANSam | 2100 Hz modulado em amplitude a 15 Hz, com inversão de fase a cada 450 ms | ITU-T V.8, seção 7.2 |
| CM, JM e CJ | CM e CJ em V.21(L), de quem chama; JM em V.21(H), de quem atende; CJ são três octetos de zeros | ITU-T V.8, seções 3.4 a 3.6, 7.3 e 7.4 |
| INFO, L1 e L2 | INFO em DPSK a 600 bit/s (portadora 2400 Hz de quem atende, 1200 Hz de quem chama); L1 e L2 com tons de 150 a 3750 Hz, espaçados de 150 Hz | ITU-T V.34, seções 10.1.2.3 e 10.1.2.4 |
| Fases do treinamento | 1: interação com a rede; 2: sondagem e medição de distância; 3: equalizador, cancelador de eco e DIL; 4: treinamento final | ITU-T V.90, seção 9 |

A **V.90** combina um modem digital, no provedor, e um modem analógico, no assinante. Para o assinante, a modulação é PCM a 8000 símbolos por segundo, com taxas de 28 000 a 56 000 bit/s em passos de 8000/6 bit/s (seção 5.1). Para o provedor, a modulação é a da V.34, de 4800 a 28 800 bit/s, com 31 200 e 33 600 bit/s opcionais (seção 6.1).

### 7.3 Comandos e códigos de resultado (ITU-T V.250)

| Texto | Código | Significado |
| --- | --- | --- |
| OK | 0 | comando executado |
| CONNECT | 1 | conexão estabelecida; o modem passa ao estado de dados |
| NO CARRIER | 3 | a conexão caiu ou não pôde ser estabelecida |
| NO DIALTONE | 6 | sem tom de discagem |
| BUSY | 7 | tom de ocupado detectado |

Os códigos estão na seção 5.7.1. Comandos usados: `Z` (seção 6.1.1), `&F` (seção 6.1.2), `D` (seção 6.3.1), o modificador `T` (seção 6.3.1.3) e o tempo limite `S7` (seção 6.3.10). O texto que acompanha o CONNECT (por exemplo, a taxa) depende do fabricante e do comando X.

### 7.4 PPP

| Protocolo | Campo Protocolo | Função | RFC |
| --- | --- | --- | --- |
| LCP | 0xc021 | estabelece, configura e encerra o enlace | [RFC 1661](https://www.rfc-editor.org/rfc/rfc1661), seção 5 |
| PAP | 0xc023 | usuário e senha em texto | [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334), seção 2 |
| CHAP | 0xc223 | desafio e resposta com MD5 | [RFC 1994](https://www.rfc-editor.org/rfc/rfc1994), seção 4 |
| IPCP | 0x8021 | endereço IP e, com a [RFC 1877](https://www.rfc-editor.org/rfc/rfc1877), os servidores DNS | [RFC 1332](https://www.rfc-editor.org/rfc/rfc1332), seção 3.3; [RFC 1877](https://www.rfc-editor.org/rfc/rfc1877) |
| IPv4 | 0x0021 | datagramas IP | [RFC 1332](https://www.rfc-editor.org/rfc/rfc1332), seção 2.1 |

- **Fases** ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661), seção 3.2): Dead, Establish (LCP), Authenticate, Network (IPCP) e Terminate. Uma falha de autenticação leva à fase Terminate (seção 3.5).
- **Opções do LCP:** ACCM, tipo 2 ([RFC 1662](https://www.rfc-editor.org/rfc/rfc1662), seção 7.1); Authentication-Protocol, tipo 3; Magic-Number, tipo 5; Protocol-Field-Compression, tipo 7; Address-and-Control-Field-Compression, tipo 8 ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661), seção 6).
- **Configure-Nak** ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661), seção 5.3): no IPCP, o provedor recusa o endereço 0.0.0.0 e devolve o valor que o computador deve pedir.
- **Quadro** ([RFC 1662](https://www.rfc-editor.org/rfc/rfc1662), seção 3.1): Endereço 0xff, Controle 0x03, Protocolo, pacote e FCS-16 (apêndice C.2), entre flags 0x7e.
- **CHAP:** o valor de resposta é o MD5 do Identificador, do segredo e do desafio, nessa ordem ([RFC 1994](https://www.rfc-editor.org/rfc/rfc1994), seção 4.1).
- **Situação das RFCs:** a [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334) foi tornada obsoleta pela [RFC 1994](https://www.rfc-editor.org/rfc/rfc1994), que só manteve o CHAP; o PAP continua definido apenas na [RFC 1334](https://www.rfc-editor.org/rfc/rfc1334). A [RFC 1661](https://www.rfc-editor.org/rfc/rfc1661) foi atualizada pela [RFC 2153](https://www.rfc-editor.org/rfc/rfc2153), a [RFC 1994](https://www.rfc-editor.org/rfc/rfc1994) pela [RFC 2484](https://www.rfc-editor.org/rfc/rfc2484) e a [RFC 1332](https://www.rfc-editor.org/rfc/rfc1332) pela [RFC 3241](https://www.rfc-editor.org/rfc/rfc3241), sem mudança no que o simulador mostra.

### 7.5 Segurança

- O **PAP** envia a senha em texto: quem tiver acesso à linha ou ao servidor de acesso a lê. Prefira o CHAP, ou um túnel cifrado por cima do enlace.
- O **CHAP** com MD5 não envia a senha, mas um desafio e a resposta capturados permitem testar senhas fracas por dicionário fora da linha. Use segredos longos e aleatórios.

### 7.6 A gravação

O áudio é a gravação de uma conexão V.90 real (27 s), fornecida pelo autor. Os instantes da parte analógica do simulador foram alinhados a ela por análise espectral, e as frequências medidas conferem com as normas: 350 + 440 Hz no tom de discagem, pares DTMF, 1375 + 2002 Hz e 400 Hz (CRe), 1529 + 2225 Hz e 1900 Hz (CRd), 2100 Hz (ANSam), 1650 a 1850 Hz (JM, em V.21 alto), tons múltiplos de 150 Hz (L1 e L2) e espectro largo no treinamento. As mensagens V.8bis, a sequência DIL e as fases 3 e 4 foram associadas aos trechos de forma didática: o espectro não basta para identificá-las com certeza. O número discado na gravação não é o mostrado no simulador. O alto-falante do modem desliga no CONNECT, e a gravação não contém o PPP.

### 7.7 Limitações do simulador

Os sinais analógicos aparecem como mensagens sem tamanho (0 na Captura), pois não são quadros. As taxas são exemplos fixos por qualidade de linha, e o treinamento não é simulado sinal a sinal. Os bits das mensagens V.8bis, V.8 e INFO não são decodificados. Os quadros PPP têm bytes reais com o FCS-16 calculado, mas são mostrados sem as flags 0x7e e sem o byte stuffing, e os campos Endereço, Controle e Protocolo vão sempre sem compressão, mesmo depois de negociadas a PFC e a ACFC. O V.42 (controle de erros) e a compressão de dados não aparecem nos bytes. O desafio do CHAP e os números mágicos são fixos e ilustrativos; num servidor real são imprevisíveis. O datagrama IP final tem os checksums zerados. Os endereços são de documentação ([RFC 5737](https://www.rfc-editor.org/rfc/rfc5737)) e o número de telefone é fictício. Os tempos do PPP (75 ms por sentido) e o S7 de 30 s são valores do cenário. Os tons de ocupado e o sinal de chamada variam de país para país e não estão na gravação. Os valores do tom de discagem foram medidos na gravação, e não conferidos na norma de cada país.


## 8. Glossário

Significado e finalidade das siglas usadas neste documento.

| Sigla | Significado | Para que serve |
| --- | --- | --- |
| **AT** | Attention (comandos Hayes, ITU-T V.250), comandos AT | conjunto de comandos de texto iniciados por AT com que o computador configura o modem, manda discar (ATDT) e recebe códigos de resultado como OK e CONNECT |
| **CHAP** | Challenge-Handshake Authentication Protocol | autenticação por desafio e resposta com hash, sem enviar a senha em claro; base do MSCHAPv2 |
| **DNS** | Domain Name System, sistema de nomes de domínio | traduz nomes (www.exemplo.org) em endereços IP e guarda outros registros do domínio |
| **DTMF** | Dual-Tone Multi-Frequency, multifrequência de dois tons | discagem por tons (ITU-T Q.23): cada dígito é a soma de uma frequência baixa e uma alta, reconhecida pela central telefônica |
| **IP** | Internet Protocol, protocolo de internet | endereça e encaminha pacotes entre redes, de origem a destino |
| **IPCP** | Internet Protocol Control Protocol, protocolo de controle do IP | protocolo de controle de rede do PPP ([RFC 1332](https://www.rfc-editor.org/rfc/rfc1332)) que configura o endereço IP do assinante e, com a [RFC 1877](https://www.rfc-editor.org/rfc/rfc1877), os servidores DNS |
| **L2** | Layer 2, camada 2 (enlace) | indica que o equipamento encaminha por endereço MAC, como um switch |
| **LCP** | Link Control Protocol, protocolo de controle de enlace | parte do PPP ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)) que abre, configura, testa e encerra o enlace, negociando opções como o protocolo de autenticação |
| **MD5** | Message Digest 5 | função de hash antiga, considerada insegura para assinaturas; ainda aparece em protocolos legados |
| **PAP** | Password Authentication Protocol, protocolo de autenticação por senha | autenticação do PPP ([RFC 1334](https://www.rfc-editor.org/rfc/rfc1334)) em que o computador envia usuário e senha em texto, sem proteção |
| **PPP** | Point-to-Point Protocol, protocolo ponto a ponto | protocolo de enlace ([RFC 1661](https://www.rfc-editor.org/rfc/rfc1661)) que leva datagramas IP pela linha discada, com abertura do enlace, autenticação e configuração da camada de rede |
| **RFC** | Request for Comments, pedido de comentários | documento numerado do IETF que define ou descreve um protocolo da Internet; cada documento do projeto cita as RFCs com link para o RFC Editor |


---

*Simul-Net é um projeto mantido pelo Prof. Dr. Laerte Peotta de Melo, com apoio de IA generativa no processo de desenvolvimento, com sua estrita supervisão, revisão técnica e responsabilidade. Uso exclusivo para fins de ensino e pesquisa. Universidade de Brasília (UnB) - Departamento de Engenharia Elétrica. Código aberto (licença MIT).*
