import Link from "next/link";
import type { LegalConfig } from "@/lib/legal/config";
import { CompanyIdentity, LegalDocument, PrivacyContact, type LegalSection } from "./document";

/**
 * Template for review by a lawyer: it describes how the platform works today (see the API README, billing and tenant deletion)
 * and takes the company's identity from the configuration. Edit LEGAL_LAST_UPDATED in lib/legal/config.ts with every change.
 */
export function termsSections(config: LegalConfig): LegalSection[] {
  return [
    {
      id: "aceitacao",
      title: "Quem somos e aceitação",
      body: (
        <>
          <p>
            Estes Termos de Uso regem o uso da plataforma Ponteguai, operada por <CompanyIdentity config={config} /> (“Ponteguai”, “nós”), por empresas, lojistas e suas
            equipes (“você” ou “empresa”). Ao criar uma conta, convidar pessoas ou usar a plataforma, você declara que leu e aceita estes Termos e a{" "}
            <Link href="/privacidade">Política de Privacidade</Link>.
          </p>
          <p>
            Quem aceita em nome de uma empresa declara ter poderes para isso. A plataforma é destinada a pessoas maiores de 18 anos e juridicamente capazes. Se você não
            concorda com os Termos, não use a plataforma.
          </p>
        </>
      ),
    },
    {
      id: "servico",
      title: "O serviço",
      body: (
        <>
          <p>A Ponteguai é um serviço (SaaS) para abrir e operar lojas virtuais. Dependendo do plano, inclui:</p>
          <ul>
            <li>painel para gerir catálogo, pedidos, envios, clientes, equipe e lojas;</li>
            <li>loja virtual pública, no endereço da plataforma ou em domínio próprio, com carrinho, checkout e acompanhamento do pedido;</li>
            <li>recebimento de pagamentos pelo gateway da própria empresa (Pagar.me), com as chaves dela;</li>
            <li>conexão de números de WhatsApp e agentes de inteligência artificial para atender clientes;</li>
            <li>API pública, servidor MCP e acesso por IA para integrar ou operar a loja com assistentes.</li>
          </ul>
          <p>
            A Ponteguai fornece a tecnologia. <strong>A empresa é a vendedora</strong>: o contrato de compra é entre a empresa e o comprador, e nós não somos parte dele,
            não guardamos o dinheiro das vendas nem respondemos pela entrega ou pela qualidade dos produtos. Funcionalidades podem mudar, ser criadas ou retiradas, com aviso
            quando a mudança afetar o uso de forma relevante.
          </p>
        </>
      ),
    },
    {
      id: "conta",
      title: "Conta e equipe",
      body: (
        <ul>
          <li>O acesso é feito por login individual, tratado por um serviço de autenticação (Clerk). Cada pessoa usa a própria conta e não compartilha senha.</li>
          <li>
            A empresa define a função de cada pessoa (proprietário, administrador, operador, suporte) e responde pelos atos de quem convida, até remover o acesso. Remova
            quem saiu da empresa.
          </li>
          <li>As informações do cadastro devem ser verdadeiras e atualizadas. Mantenha ao menos um proprietário de confiança.</li>
          <li>Avise-nos sem demora se suspeitar de acesso indevido à conta, às chaves de pagamento ou ao número de WhatsApp.</li>
        </ul>
      ),
    },
    {
      id: "planos",
      title: "Planos, cobrança e taxa sobre vendas",
      body: (
        <>
          <ul>
            <li>
              Os planos, seus limites (lojas, pessoas da equipe, números de WhatsApp, agentes e respostas de IA por mês), o período de teste e os valores vigentes são mostrados
              no painel, em Assinatura, antes da contratação. Esta página não lista preços.
            </li>
            <li>A assinatura é cobrada de forma recorrente em reais pelo Stripe, por cartão, e pode ser gerida e cancelada pelo portal de cobrança, no painel.</li>
            <li>
              Além da mensalidade, cada plano pode ter uma <strong>taxa sobre vendas</strong>: um percentual do faturamento pago desde a renovação anterior, somado como uma
              linha na fatura de renovação. A primeira fatura não leva taxa, e pedidos de teste não entram na base. Pedidos que a loja marca como pagos manualmente contam
              como venda. Pedidos cancelados e valores reembolsados não entram.
            </li>
            <li>
              Mudanças de preço ou de taxa de um plano valem para as próximas renovações, e assinantes existentes mantêm o preço que já pagam até mudarem de plano. As
              mudanças de limites valem para novas adições; nada é apagado por causa de um limite.
            </li>
            <li>
              Ao cancelar ou se o pagamento falhar de forma definitiva, a empresa volta ao plano padrão, com os limites dele. A taxa sobre vendas do período em aberto é
              cobrada em uma fatura final. Não há reembolso proporcional da mensalidade já paga.
            </li>
            <li>Tributos que incidirem sobre a cobrança são de responsabilidade de cada parte, conforme a lei. Podemos conceder cortesias ou condições especiais por prazo determinado.</li>
          </ul>
        </>
      ),
    },
    {
      id: "responsabilidades",
      title: "Responsabilidades da empresa",
      body: (
        <>
          <p>A empresa é a única responsável por sua loja e por sua operação. Em especial, deve:</p>
          <ul>
            <li>vender apenas produtos e serviços lícitos, com descrições, preços, prazos e imagens verdadeiros, respeitando o Código de Defesa do Consumidor, inclusive o direito de arrependimento nas vendas à distância;</li>
            <li>ter os direitos sobre textos, marcas e imagens que publica;</li>
            <li>cumprir as obrigações fiscais, contábeis, trabalhistas e regulatórias de sua atividade, como emissão de nota fiscal;</li>
            <li>manter a conta do gateway de pagamento regular e guardar com segurança as chaves;</li>
            <li>
              <strong>só enviar mensagens de WhatsApp a quem tiver dado consentimento (opt-in)</strong> ou tiver uma relação legítima com a loja sobre aquele assunto, respeitar
              pedidos para parar de receber mensagens e seguir os termos e as regras contra spam do WhatsApp;
            </li>
            <li>escrever instruções corretas e completas para o agente de IA (preços, prazos, políticas de troca), sem pedir que ele minta ou colete dados desnecessários;</li>
            <li>acompanhar as conversas e os pedidos, e responder aos seus clientes.</li>
          </ul>
        </>
      ),
    },
    {
      id: "dados",
      title: "Proteção de dados dos compradores",
      body: (
        <>
          <p>
            Em relação aos dados pessoais dos clientes e compradores da loja, <strong>a empresa é a controladora</strong> e a Ponteguai é a operadora, nos termos da LGPD.
            Tratamos esses dados apenas para prestar o serviço, conforme as instruções da empresa expressas nestes Termos e no uso do painel, e não para finalidades próprias.
          </p>
          <ul>
            <li>
              A empresa responde por ter uma base legal para tratar esses dados, informar os compradores de forma clara (a Política de Privacidade da plataforma explica o
              nosso papel, mas não substitui o aviso da própria loja) e atender os pedidos dos titulares. O painel oferece exportação e exclusão dos dados de cada cliente.
            </li>
            <li>Adotamos medidas de segurança técnicas e administrativas, descritas na Política de Privacidade, e usamos suboperadores nas categorias ali listadas.</li>
            <li>Comunicaremos a empresa, sem demora, sobre incidente de segurança que afete dados pessoais da loja, para que ela cumpra seus deveres perante a ANPD e os titulares.</li>
          </ul>
          <p>
            Em relação aos dados da conta e da equipe da empresa, somos controladores, como descrito na <Link href="/privacidade">Política de Privacidade</Link>.
          </p>
        </>
      ),
    },
    {
      id: "ia",
      title: "Agente de inteligência artificial",
      body: (
        <>
          <p>
            Os agentes de IA geram respostas automáticas com modelos de linguagem. Eles podem errar: informar preços, estoque, prazos ou regras de forma incorreta, entender mal
            um pedido ou criar um texto inadequado. A resposta de um agente <strong>não é uma garantia, oferta ou compromisso da Ponteguai</strong>.
          </p>
          <ul>
            <li>A empresa decide se liga o agente, escolhe o que ele pode fazer, acompanha as conversas e pode assumir o atendimento. Ela responde pelo que o agente diz e faz em seu nome.</li>
            <li>Os agentes têm limites de uso por plano e de respostas por conversa; ao atingi-los, a conversa é encaminhada a uma pessoa.</li>
            <li>O acesso por IA ao painel vem desligado e só o proprietário o liga. A empresa responde por conferir as ações feitas por assistentes conectados.</li>
            <li>O texto das conversas é enviado ao provedor de IA, como explicado na Política de Privacidade.</li>
          </ul>
        </>
      ),
    },
    {
      id: "whatsapp",
      title: "Conexão de WhatsApp e seus riscos",
      body: (
        <>
          <p>
            A conexão do número pode ser feita por QR code com um número de WhatsApp comum, o que <strong>não é a API oficial do WhatsApp</strong> e não é aprovada ou
            garantida pela Meta. Por isso:
          </p>
          <ul>
            <li>o WhatsApp pode restringir, suspender ou banir o número, de forma temporária ou definitiva, especialmente em caso de mensagens em massa, denúncias ou envio sem opt-in;</li>
            <li>a conexão pode cair ou deixar de funcionar por mudanças do WhatsApp, e mensagens podem atrasar ou não ser entregues;</li>
            <li>a empresa assume o risco de usar um número e deve evitar usar um número que seja essencial ao seu negócio sem alternativa;</li>
            <li>a Ponteguai não responde por perdas decorrentes de restrição do número ou de falhas do WhatsApp.</li>
          </ul>
          <p>Se a empresa usar a integração oficial do WhatsApp (API de nuvem da Meta), valem também as condições da Meta.</p>
        </>
      ),
    },
    {
      id: "uso-aceitavel",
      title: "Uso aceitável",
      body: (
        <>
          <p>É proibido usar a plataforma para:</p>
          <ul>
            <li>vender ou divulgar produtos e serviços ilegais, falsificados, perigosos ou que violem direitos de terceiros;</li>
            <li>enviar spam, mensagens enganosas ou sem opt-in, fraude, phishing ou golpes;</li>
            <li>coletar dados pessoais de forma ilícita ou além do necessário;</li>
            <li>invadir, sobrecarregar, testar vulnerabilidades sem autorização, contornar limites de uso ou de plano, ou acessar dados de outra empresa;</li>
            <li>usar a API, o MCP ou a IA de forma automatizada que degrade o serviço para outros;</li>
            <li>se passar por outra pessoa ou empresa, ou revender o serviço sem acordo.</li>
          </ul>
          <p>Se encontrar uma falha de segurança, avise-nos de forma privada e não divulgue antes de corrigirmos.</p>
        </>
      ),
    },
    {
      id: "disponibilidade",
      title: "Disponibilidade e suporte",
      body: (
        <p>
          Trabalhamos para manter a plataforma disponível e segura, com esforços razoáveis, mas <strong>não prometemos disponibilidade ininterrupta nem um nível de serviço
          (SLA)</strong>. Pode haver manutenção, falhas e indisponibilidade de terceiros de que dependemos (hospedagem, pagamentos, WhatsApp, e-mail, IA). Avisos de serviço são
          enviados por e-mail aos responsáveis das empresas. O suporte é prestado pelos canais indicados no painel e no site, sem prazo garantido de resposta.
        </p>
      ),
    },
    {
      id: "suspensao",
      title: "Suspensão, encerramento e exclusão dos dados",
      body: (
        <>
          <ul>
            <li>
              <strong>Por você</strong>: a empresa pode cancelar a assinatura a qualquer momento pelo portal de cobrança e pode pedir o encerramento da conta e a exclusão dos seus
              dados pelo contato de privacidade (veja <a href="#contato">Contato</a>).
            </li>
            <li>
              <strong>Por nós</strong>: podemos suspender ou encerrar uma empresa em caso de violação destes Termos, abuso, risco à segurança, ordem de autoridade ou falta
              de pagamento. Sempre que possível, avisamos antes e mostramos o motivo no painel. A suspensão é reversível, até que a exclusão da empresa comece.
            </li>
            <li>
              <strong>Exclusão da empresa</strong>: depois de suspensa, a empresa é excluída de forma completa e <strong>irreversível</strong>: lojas, catálogo, clientes,
              pedidos, conversas, agentes, números de WhatsApp, domínios próprios, imagens, equipe, assinatura e registro de atividade. A assinatura é cancelada na hora, sem
              reembolso proporcional, e a taxa sobre vendas devida vem em uma fatura final. As contas de login das pessoas não são apagadas, apenas deixam de fazer parte da
              empresa, e guardamos o registro de que a exclusão ocorreu e as faturas exigidas por lei.
            </li>
            <li>Antes de pedir o encerramento, a empresa deve salvar o que precisar, por exemplo exportando pedidos e o registro de atividade pelo painel.</li>
          </ul>
        </>
      ),
    },
    {
      id: "propriedade-intelectual",
      title: "Propriedade intelectual",
      body: (
        <p>
          A plataforma, o código, a marca Ponteguai, o design e a documentação são nossos ou de nossos licenciantes. Estes Termos dão à empresa apenas o direito de usar o serviço
          durante a vigência da conta. O conteúdo da empresa (catálogo, textos, imagens, marca) continua sendo dela, e ela nos autoriza a hospedá-lo, processá-lo e exibi-lo
          apenas para prestar o serviço. Sugestões que a empresa nos enviar podem ser usadas por nós sem pagamento.
        </p>
      ),
    },
    {
      id: "responsabilidade",
      title: "Limitação de responsabilidade",
      body: (
        <>
          <p>
            O serviço é prestado “como está”, dentro do que a lei permite. A Ponteguai não responde por lucros cessantes, perda de vendas ou de oportunidades, nem por danos
            indiretos, nem por falhas de terceiros (gateway de pagamento, WhatsApp, provedores de IA, e-mail, hospedagem), por conteúdo e produtos das lojas, por ações da empresa
            ou de sua equipe, nem por respostas incorretas de agentes de IA.
          </p>
          <p>
            Na medida permitida pela lei, a nossa responsabilidade total perante a empresa por qualquer reclamação fica limitada ao valor pago pela empresa à Ponteguai nos 12
            meses anteriores ao fato que a originou. Nada nestes Termos limita responsabilidades que a lei não permite limitar, nem os direitos que a lei assegura aos
            consumidores.
          </p>
        </>
      ),
    },
    {
      id: "alteracoes",
      title: "Mudanças nos Termos",
      body: (
        <p>
          Podemos alterar estes Termos. A data da última atualização está no topo da página. Em mudanças relevantes, avisaremos os responsáveis das empresas por e-mail ou pelo
          painel, com antecedência razoável. Se continuar usando a plataforma depois que as mudanças passarem a valer, você as aceita; se não concordar, pode cancelar a conta.
        </p>
      ),
    },
    {
      id: "lei-e-foro",
      title: "Lei aplicável e foro",
      body: (
        <p>
          Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o <strong>{config.jurisdiction}</strong> para resolver as controvérsias que
          decorram deles, ressalvado o foro do consumidor quando a lei o assegurar.
        </p>
      ),
    },
    {
      id: "contato",
      title: "Contato",
      body: (
        <p>
          Dúvidas sobre estes Termos, pedidos de encerramento e assuntos de privacidade: <PrivacyContact email={config.privacyEmail} />.
        </p>
      ),
    },
  ];
}

export function TermsDocument({ config }: { config: LegalConfig }) {
  return (
    <LegalDocument
      current="termos"
      title="Termos de Uso"
      lead="As regras para usar a Ponteguai: o que o serviço oferece, como funciona a cobrança, o que cada parte deve fazer e o que acontece ao encerrar a conta."
      sections={termsSections(config)}
    />
  );
}
