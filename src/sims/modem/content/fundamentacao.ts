// Fundamentação do simulador de modem (só para a documentação gerada).
export const fundamentacao = `### Por que um modem

A linha telefônica do assinante foi feita para voz: leva sinais entre cerca de 300 e 3400 Hz, e a central converte a voz em amostras digitais (PCM, 8000 amostras por segundo) para atravessar a rede. Um modem precisa caber nessa faixa. Por isso usa tons (DTMF para discar, V.21 para as primeiras mensagens) e, depois do treinamento, modulações que aproveitam toda a banda.

\`\`\`mermaid
flowchart LR
  PC[Computador] -- serial: AT e bytes --> M[Modem V.90]
  M -- par telefônico analógico --> CT[Central]
  CT -- rede digital PCM --> ISP[Modem digital do provedor]
  ISP --> NAS[Servidor de acesso PPP]
\`\`\`

### Por que 56 000 bit/s

No V.90, o provedor está ligado à rede de forma digital, e o sentido do provedor para o assinante usa modulação PCM a 8000 símbolos por segundo (ITU-T V.90). O modem digital escolhe diretamente os níveis que a central vai converter em tensão na linha do assinante. As taxas vão de 28 000 a 56 000 bit/s em passos de 8000/6 bit/s (seção 5.1). No outro sentido, o sinal do assinante passa pela conversão analógico-digital da central, e a modulação é a do V.34 (seção 6.1).

### O que vem depois do CONNECT

O modem passa ao estado de dados e repassa os bytes. O computador e o servidor de acesso conversam em PPP (RFC 1661): o LCP abre o enlace, o PAP (RFC 1334) ou o CHAP (RFC 1994) autentica o assinante e o IPCP (RFC 1332) configura o endereço IP. Cada quadro leva um FCS-16 (RFC 1662) para detectar erros de transmissão.
`;
