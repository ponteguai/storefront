import type { LegalConfig } from "@/lib/legal/config";
import { CompanyIdentity, DataTable, LegalDocument, PrivacyContact, type LegalSection } from "./document";

/**
 * Template for review by a lawyer: it describes what the platform does today (see the API and infra READMEs) and takes the
 * company's identity from the configuration. Edit LEGAL_LAST_UPDATED in lib/legal/config.ts with every change.
 */
export function privacySections(config: LegalConfig): LegalSection[] {
  return [
    {
      id: "quem-somos",
      title: "Quem somos e quais são os nossos papéis",
      body: (
        <>
          <p>
            A Ponteguai é uma plataforma que permite a empresas (“empresas” ou “lojistas”) abrir lojas virtuais, gerir catálogo, pedidos e envios, receber pagamentos pelo
            próprio gateway e atender clientes pelo WhatsApp com um agente de inteligência artificial. Ela é operada por <CompanyIdentity config={config} /> (“Ponteguai”,
            “nós”).
          </p>
          <p>Esta política explica como tratamos dados pessoais, em conformidade com a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018). Atuamos em dois papéis diferentes:</p>
          <ul>
            <li>
              <strong>Controladora</strong> dos dados das próprias empresas que contratam a plataforma: cadastro, equipe, login, cobrança da assinatura e uso do painel. Nós
              decidimos como e por que esses dados são tratados.
            </li>
            <li>
              <strong>Operadora</strong> dos dados dos clientes e compradores das empresas (nome, telefone, e-mail, endereço, pedidos, conversas). Nesse caso a{" "}
              <strong>loja é a controladora</strong>: é ela quem decide a finalidade do tratamento, e nós tratamos esses dados em nome dela e conforme as suas instruções,
              segundo os Termos de Uso.
            </li>
          </ul>
          <p>
            Se você comprou em uma loja que usa a Ponteguai, a loja é a responsável pelos seus dados e a pessoa a quem você deve dirigir os pedidos sobre eles (veja a seção{" "}
            <a href="#direitos">Direitos dos titulares</a>).
          </p>
        </>
      ),
    },
    {
      id: "dados",
      title: "Quais dados tratamos",
      body: (
        <>
          <DataTable
            caption="Categorias de dados tratados"
            head={["Categoria", "Quais dados", "De quem"]}
            rows={[
              [
                "Conta e equipe",
                "Nome, e-mail, identificador do usuário, empresa(s) a que pertence e função (proprietário, administrador, operador, suporte). O login e a senha são tratados pelo Clerk.",
                "Pessoas da empresa",
              ],
              [
                "Cobrança da assinatura",
                "Plano, situação da assinatura, faturas e a taxa sobre vendas. Os dados de pagamento (cartão) são informados ao Stripe e não ficam conosco.",
                "Empresa e quem a representa",
              ],
              [
                "Lojas e catálogo",
                "Nome e descrição da loja, logotipo, contato público (telefone, e-mail), domínio próprio, produtos, preços e imagens.",
                "Empresa",
              ],
              [
                "Clientes e compradores",
                "Nome, telefone, e-mail, endereço de entrega, observações do pedido, itens, valores, situação do pagamento, envios e rastreio, reembolsos.",
                "Clientes e compradores da loja",
              ],
              [
                "Conversas de WhatsApp",
                "Número de telefone, nome de contato, mensagens enviadas e recebidas (texto) e pedidos sob consulta feitos pela conversa.",
                "Clientes que falam com a loja",
              ],
              [
                "Dados técnicos e de segurança",
                "Endereço IP, navegador (user agent), identificador da requisição, registros de acesso e de erro e o registro de atividade (quem fez o quê e quando).",
                "Todos os usuários",
              ],
            ]}
          />
          <p>
            Os dados de pagamento das vendas (cartão, Pix, boleto) são informados no ambiente do gateway de pagamento escolhido pela loja (Pagar.me), e não passam a ser
            guardados por nós. Recebemos do gateway apenas a situação do pagamento. Não tratamos dados pessoais sensíveis de propósito: orientamos as lojas a não os
            colocar em campos livres, como observações.
          </p>
        </>
      ),
    },
    {
      id: "finalidades",
      title: "Para que usamos os dados e em quais bases legais",
      body: (
        <>
          <DataTable
            caption="Finalidades e bases legais do tratamento"
            head={["Finalidade", "Base legal (LGPD, art. 7º)"]}
            rows={[
              ["Criar e manter a conta, autenticar usuários, prestar o serviço contratado (lojas, pedidos, envios, agente de IA)", "Execução de contrato (inciso V)"],
              ["Cobrar a assinatura e a taxa sobre vendas e emitir faturas", "Execução de contrato (V) e cumprimento de obrigação legal ou regulatória (II)"],
              ["Tratar dados de clientes e compradores em nome da loja, para receber e entregar pedidos e atender o cliente", "Definida pela loja como controladora (em geral execução de contrato, V); nós atuamos como operadora"],
              ["Avisos do serviço: convites, confirmações, alertas de pedidos, manutenção e mudanças nas regras", "Execução de contrato (V) e legítimo interesse (IX)"],
              ["Segurança, prevenção a fraude e abuso, limites de uso, registros de atividade e diagnóstico de falhas", "Legítimo interesse (IX) e exercício regular de direitos (VI)"],
              ["Cumprir obrigações fiscais, contábeis e ordens de autoridades", "Cumprimento de obrigação legal ou regulatória (II)"],
              ["Defender-nos em processos e exercer direitos", "Exercício regular de direitos (VI)"],
              ["Situações em que a lei exigir o consentimento, como o envio de mensagens promocionais, quando a loja ou nós as fizermos", "Consentimento (I), que pode ser revogado a qualquer momento"],
            ]}
          />
          <p>
            Não vendemos dados pessoais, não os usamos para publicidade de terceiros e não usamos dados de clientes das lojas para finalidades próprias além das descritas
            aqui.
          </p>
        </>
      ),
    },
    {
      id: "ia",
      title: "Agente de inteligência artificial no WhatsApp",
      body: (
        <>
          <p>
            A empresa decide se quer ativar um agente de IA no seu número de WhatsApp. Com o agente ativo, o texto da conversa com o cliente, junto com as instruções da
            empresa e os dados do catálogo necessários para responder (produtos, preços, situação de um pedido), é enviado a um provedor de modelo de linguagem, por meio do
            Vercel AI Gateway, para gerar a resposta.
          </p>
          <ul>
            <li>Nós não usamos dados de clientes para treinar modelos de IA.</li>
            <li>O agente só enxerga a loja, o contato e a conversa em que está atendendo, e as regras da plataforma vêm antes das instruções da empresa.</li>
            <li>As respostas podem conter erros. A empresa acompanha as conversas e pode assumir o atendimento a qualquer momento.</li>
            <li>
              Se a empresa ligar o acesso por IA ao painel (assistentes como Claude, Cursor ou VS Code conectados pelo MCP), o assistente lê os dados que a função de quem
              entrou já enxerga. Esse acesso vem desligado e só o proprietário o liga.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "compartilhamento",
      title: "Com quem compartilhamos os dados",
      body: (
        <>
          <p>
            Usamos prestadores de serviço (suboperadores) para funcionar. Eles recebem apenas os dados necessários para a sua função e ficam sujeitos a obrigações de
            confidencialidade e segurança. Por categoria:
          </p>
          <DataTable
            caption="Prestadores de serviço por categoria"
            head={["Categoria", "Quem", "Para quê"]}
            rows={[
              ["Hospedagem", "Servidor virtual (VPS) em São Paulo para a API e a ponte com o WhatsApp; Vercel para o painel, a loja virtual e este site", "Executar a aplicação"],
              ["Banco de dados e arquivos", "Supabase (Postgres e Storage, região de São Paulo)", "Guardar os dados da plataforma e as imagens públicas de produtos e logotipos"],
              ["Login e identidade", "Clerk", "Autenticar as pessoas da empresa"],
              ["Cobrança da assinatura", "Stripe", "Assinaturas, cartões e faturas da empresa"],
              ["Pagamento das vendas", "Pagar.me, conta da própria loja", "Processar o pagamento dos pedidos; a chave é da loja e fica criptografada"],
              ["E-mail", "Provedores de envio como Brevo, Mailjet e Resend (com outros provedores SMTP de reserva)", "Convites, confirmações e avisos de pedido, envio e reembolso"],
              ["WhatsApp", "Evolution API (conexão) e WhatsApp, da Meta", "Receber e enviar mensagens pelo número da loja"],
              ["Inteligência artificial", "Vercel AI Gateway e o provedor do modelo de linguagem", "Gerar as respostas do agente"],
              ["Monitoramento de erros", "Sentry", "Detectar falhas; os relatórios não levam corpos de requisições, cookies nem consultas de URL"],
              ["DNS e domínios", "Cloudflare (DNS e e-mail de entrada) e Vercel (domínios próprios das lojas)", "Resolver endereços e servir as lojas"],
              ["Consulta de CEP", "Serviços públicos como ViaCEP e BrasilAPI", "Preencher o endereço a partir do CEP (só o CEP é enviado)"],
            ]}
          />
          <p>
            Também podemos compartilhar dados quando a lei, uma ordem judicial ou uma autoridade competente exigir, e em operações societárias (como fusão ou aquisição),
            com o mesmo nível de proteção. Os dados de um cliente ficam visíveis para a loja onde ele comprou e para a equipe dela, conforme a função de cada pessoa. A equipe
            da Ponteguai não lê clientes nem pedidos das lojas no uso normal do serviço.
          </p>
        </>
      ),
    },
    {
      id: "transferencia",
      title: "Transferência internacional de dados",
      body: (
        <p>
          Parte dos prestadores acima (por exemplo, Vercel, Clerk, Stripe, Sentry, o gateway e o provedor de IA, os provedores de e-mail e a Meta) pode tratar dados em
          servidores fora do Brasil. Nesses casos, a transferência acontece com base em um dos mecanismos do art. 33 da LGPD, como cláusulas contratuais com garantias
          adequadas, países com grau de proteção adequado ou o seu consentimento específico, quando exigido. O banco de dados e os arquivos principais ficam em São Paulo.
        </p>
      ),
    },
    {
      id: "retencao",
      title: "Por quanto tempo guardamos os dados",
      body: (
        <>
          <ul>
            <li>
              <strong>Conta e dados da empresa</strong>: enquanto a conta existir. Ao excluir a empresa, a plataforma apaga lojas, catálogo, clientes, pedidos, conversas,
              agentes, números de WhatsApp, domínios, imagens, equipe, assinatura e o registro de atividade. Ficam apenas o registro de que a exclusão aconteceu (identificador e
              nome da empresa, quem pediu e quando) e as faturas mantidas pelo Stripe por obrigação fiscal. As contas de login das pessoas não são apagadas por isso, porque
              elas podem participar de outras empresas.
            </li>
            <li>
              <strong>Pedidos e pagamentos</strong>: pelo tempo que a empresa precisar e que as obrigações legais e fiscais exigirem. Quando a empresa apaga os dados pessoais
              de um cliente, os pedidos continuam, sem nome, telefone, e-mail, endereço, observações ou conversas.
            </li>
            <li>
              <strong>Mensagens de conversas</strong>: até a empresa apagá-las (apagando os dados do cliente) ou a empresa ser excluída. A fila interna de respostas do agente
              guarda tarefas já concluídas por poucos dias.
            </li>
            <li>
              <strong>Registro de atividade</strong>: por padrão, 2 anos (730 dias), podendo ser ajustado pela operação da plataforma. Não guarda senhas, chaves, mensagens
              nem dados de contato dos clientes.
            </li>
            <li>
              <strong>Registros técnicos (logs)</strong>: pelo tempo necessário para segurança e diagnóstico, com mascaramento de chaves, códigos e dados pessoais. O Marco Civil da
              Internet pode exigir a guarda de registros de acesso por prazos legais.
            </li>
            <li>
              <strong>Cópias de segurança</strong>: dados apagados podem permanecer por um período limitado nas cópias de segurança dos prestadores antes de serem
              sobrescritos.
            </li>
          </ul>
          <p>Depois desses prazos, os dados são apagados ou anonimizados, salvo quando a lei permitir ou exigir a guarda por mais tempo.</p>
        </>
      ),
    },
    {
      id: "seguranca",
      title: "Como protegemos os dados",
      body: (
        <ul>
          <li>Isolamento entre empresas no banco de dados (segurança em nível de linha): a aplicação não consegue ler dados de outra empresa.</li>
          <li>Chaves de gateways de pagamento e credenciais do WhatsApp são guardadas criptografadas; senhas de webhook e códigos de acompanhamento são guardados só em forma de hash.</li>
          <li>Comunicação protegida por HTTPS e conexão com o banco de dados exigindo TLS.</li>
          <li>Permissões por função (proprietário, administrador, operador, suporte) e registro de atividade das mudanças importantes, que só cresce e não pode ser editado.</li>
          <li>Limites de uso por pessoa nas ações públicas, para barrar abuso.</li>
          <li>Mascaramento de chaves, códigos e dados pessoais em registros técnicos e nos relatórios de erro.</li>
        </ul>
      ),
    },
    {
      id: "cookies",
      title: "Cookies e armazenamento no navegador",
      body: (
        <>
          <p>Usamos apenas o que é estritamente necessário para o funcionamento. Não usamos cookies de publicidade nem ferramentas de análise de comportamento.</p>
          <ul>
            <li>
              <strong>Painel</strong>: cookies de sessão do Clerk, para manter o login, e um cookie com a empresa ativa (por até 1 ano), para lembrar qual empresa você estava
              usando.
            </li>
            <li>
              <strong>Loja virtual</strong>: não define cookies. Guarda no navegador do comprador, por loja: o carrinho, o rascunho do endereço de entrega, o link do último
              pedido (para acompanhar o pedido) e, enquanto a aba estiver aberta, uma chave que evita pedido em duplicidade. Isso permanece no aparelho do comprador até ele
              limpar os dados do navegador ou a compra ser concluída.
            </li>
            <li>
              <strong>Documentação e manual</strong>: guardam só a preferência de tema claro ou escuro.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "direitos",
      title: "Direitos dos titulares e como exercê-los",
      body: (
        <>
          <p>
            Pela LGPD (art. 18), você pode pedir: confirmação de que tratamos dados seus; acesso; correção de dados incompletos ou desatualizados; anonimização, bloqueio ou
            eliminação de dados desnecessários ou tratados em desacordo com a lei; portabilidade; eliminação dos dados tratados com consentimento; informação sobre com quem
            os dados foram compartilhados; informação sobre a possibilidade de não consentir e suas consequências; e a revogação do consentimento. Você também pode se opor a
            um tratamento e pedir a revisão de decisões tomadas apenas de forma automatizada.
          </p>
          <h3 id="direitos-compradores">Se você é cliente ou comprador de uma loja</h3>
          <p>
            Peça diretamente à <strong>loja</strong>, que é a controladora dos seus dados. Os dados de contato estão na página da loja. A loja tem no painel, na página de cada
            cliente (menu Clientes), ferramentas para <strong>exportar</strong> os dados pessoais do cliente e para <strong>apagá-los</strong>. Pedidos e pagamentos ficam
            guardados sem os dados pessoais, para cumprir obrigações fiscais e legais, e a eliminação é recusada enquanto houver pedidos em andamento. Se você escrever para
            nós, encaminhamos o pedido à loja e ajudamos a atendê-lo dentro do que a lei e o contrato permitirem.
          </p>
          <h3 id="direitos-empresas">Se você é uma empresa ou pessoa da equipe de uma empresa</h3>
          <p>
            Dados da sua conta e da sua empresa: escreva para <PrivacyContact email={config.privacyEmail} />. Para excluir a empresa inteira, peça a mesma equipe: a
            plataforma suspende a empresa e faz a exclusão completa e definitiva.
          </p>
          <p>
            Respondemos dentro dos prazos da lei. Podemos pedir informações para confirmar a sua identidade, para não entregar dados a quem não deve recebê-los.
          </p>
        </>
      ),
    },
    {
      id: "criancas",
      title: "Crianças e adolescentes",
      body: (
        <p>
          O painel e a contratação da plataforma são destinados a pessoas maiores de 18 anos, que representam empresas. As lojas podem vender para qualquer pessoa, e a loja,
          como controladora, deve observar o art. 14 da LGPD quando tratar dados de crianças e adolescentes. Se você acredita que dados de uma criança foram tratados sem o
          consentimento de um responsável, avise a loja ou o nosso contato de privacidade.
        </p>
      ),
    },
    {
      id: "alteracoes",
      title: "Mudanças nesta política",
      body: (
        <p>
          Podemos atualizar esta política para refletir mudanças no serviço ou na lei. A data da última atualização está no topo da página. Em mudanças relevantes, avisaremos
          os responsáveis das empresas por e-mail ou pelo painel.
        </p>
      ),
    },
    {
      id: "contato",
      title: "Contato, encarregado e ANPD",
      body: (
        <>
          <p>
            <strong>Contato de privacidade (Encarregado pelo tratamento de dados pessoais):</strong> <PrivacyContact email={config.privacyEmail} />.
          </p>
          <p>
            Se achar que o tratamento dos seus dados viola a lei, você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em{" "}
            <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer">
              gov.br/anpd<span className="sr-only"> (abre em uma nova aba)</span>
            </a>
            .
          </p>
        </>
      ),
    },
  ];
}

export function PrivacyDocument({ config }: { config: LegalConfig }) {
  return (
    <LegalDocument
      current="privacidade"
      title="Política de Privacidade"
      lead="Como a Ponteguai trata dados pessoais: o que coletamos, por quê, com quem compartilhamos, por quanto tempo guardamos e como você exerce os seus direitos."
      sections={privacySections(config)}
    />
  );
}
