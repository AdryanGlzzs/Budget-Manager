import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldCheck, AlertTriangle } from "lucide-react";
import Logo from "../images/logo.png";

const Privacy = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#050510] text-white flex flex-col">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -left-40 -top-40 w-120 h-120 bg-emerald-600/15 rounded-full blur-[120px]" />
        <div className="absolute -right-40 -bottom-40 w-120 h-120 bg-purple-600/15 rounded-full blur-[120px]" />
      </div>

      <header className="relative z-10 w-full border-b border-white/10 py-5 bg-[#050510]/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 hover:opacity-85 transition-opacity">
            <img src={Logo} alt="Budget Manager" className="h-8 w-auto" />
            <span className="font-bold text-lg tracking-tight bg-linear-to-r from-white to-gray-400 bg-clip-text text-transparent">
              Budget Manager
            </span>
          </Link>
          <button
            onClick={() => navigate(-1)}
            className="text-sm font-medium text-gray-300 hover:text-white transition-colors flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-4xl mx-auto px-6 py-12 w-full">
        <div className="mb-10 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            Privacidade & Segurança
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3 tracking-tight">
            Política de Privacidade
          </h1>
          <p className="text-gray-400 text-sm">Versão 2026-12-29</p>
        </div>

        <aside className="mb-8 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-300" />
            <p>
              <strong>Minuta para revisão antes de produção.</strong> O responsável pelo serviço deve
              preencher a identificação e o canal do controlador, confirmar fornecedores, localização
              de armazenamento e prazos legais de retenção com assessoria jurídica. Esta página não
              certifica conformidade legal.
            </p>
          </div>
        </aside>

        <div className="space-y-8 bg-white/[0.02] border border-white/10 rounded-2xl p-6 sm:p-10 backdrop-blur-sm text-gray-300 text-sm sm:text-base leading-relaxed">
          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">1. Quem trata seus dados</h2>
            <p>
              Controlador: <strong>[informar razão social ou nome, CNPJ/CPF e endereço]</strong>.
              Canal para privacidade e solicitações LGPD: <strong>[configurar e-mail ou canal oficial]</strong>.
              Esses dados de identificação precisam ser preenchidos e verificados pelo operador do serviço.
            </p>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">2. Dados tratados</h2>
            <ul className="list-disc pl-5 space-y-1 text-gray-400">
              <li>Cadastro e perfil: nome, e-mail, telefone, data de nascimento, endereço e foto, quando fornecidos.</li>
              <li>Dados financeiros incluídos no workspace: transações, categorias, importações OFX/CSV, recorrências, orçamentos, metas, dívidas e parcelas.</li>
              <li>Conta e segurança: sessões, endereço IP, dispositivo/navegador, autenticação em duas etapas e preferências de comunicação.</li>
              <li>Consentimentos e avisos legais: finalidade, versão apresentada, decisão e data/hora.</li>
              <li>Assinatura: plano, ciclo, faturas e identificadores do Mercado Pago; o aplicativo não solicita nem armazena número completo ou código de segurança do cartão.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">3. Finalidades e bases legais</h2>
            <p>
              Os dados são usados para criar e proteger a conta, oferecer recursos financeiros solicitados,
              manter o workspace, enviar notificações escolhidas, atender solicitações do titular e
              processar assinaturas. A base legal deve ser definida por finalidade pelo controlador
              (por exemplo, execução do serviço, obrigação legal/regulatória, legítimo interesse com
              avaliação aplicável ou consentimento quando necessário). Marcar que leu esta política
              registra ciência do aviso; não é, por si só, consentimento para todo tratamento.
            </p>
            <p className="mt-3">
              E-mails promocionais são opcionais, desmarcados por padrão e podem ser desativados em
              Configurações &gt; Notificações. A concessão ou revogação dessa preferência é registrada
              com data e versão.
            </p>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">4. Compartilhamento e transferências</h2>
            <p>
              Para operar as funcionalidades, o serviço integra-se com autenticação Firebase, proteção
              anti-robô Cloudflare Turnstile, processamento de pagamentos Mercado Pago e o provedor de
              e-mail/infraestrutura configurado pelo operador. Cada fornecedor pode tratar dados segundo
              seus próprios termos. Antes da publicação, o controlador deve confirmar a lista real de
              fornecedores, contratos, local de hospedagem e eventual transferência internacional, e
              informar os mecanismos aplicáveis.
            </p>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">5. Segurança e retenção</h2>
            <p>
              Os dados do workspace permanecem armazenados enquanto a conta estiver ativa e são removidos
              do sistema quando a conta/workspace é excluído, ressalvados dados compartilhados com outros
              membros. A exclusão atual não implementa retenção excepcional de documentos financeiros;
              o controlador deve confirmar antes da operação se alguma obrigação legal exige retenção
              mínima e implementar esse fluxo, se aplicável. O serviço remove
              registros operacionais de entrega de e-mail após 90 dias e metadados de sessões após 7 dias
              da criação. O provedor de pagamento pode manter seus próprios registros de acordo com suas
              obrigações e políticas.
            </p>
            <p className="mt-3">
              A configuração de HTTPS, criptografia e backups depende do ambiente de hospedagem. O
              operador deve confirmar e documentar os controles efetivamente ativos; não se presume
              criptografia em repouso ou prazo de retenção de backups sem essa verificação.
            </p>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">6. Seus direitos e como exercê-los</h2>
            <p>
              Conforme aplicável, você pode solicitar confirmação e acesso, correção, portabilidade,
              informação sobre compartilhamento, revisão de decisões automatizadas, oposição ou
              anonimização/bloqueio/eliminação. Use as ferramentas após entrar na conta ou contate o
              canal de privacidade indicado acima. O controlador poderá solicitar informações para
              verificar sua identidade e responder nos prazos legais.
            </p>
            <ul className="list-disc pl-5 mt-2 space-y-1 text-gray-400">
              <li>“Exportar dados” em Perfil gera um arquivo JSON com os dados do perfil, workspace, cobrança, preferências e sessões, sem senhas ou segredos de autenticação.</li>
              <li>“Excluir conta” cancela uma assinatura recorrente ativa antes de apagar dados do sistema.</li>
              <li>Se outras pessoas ainda usam o workspace, os dados financeiros compartilhados permanecem para elas; o cadastro e os dados pessoais da conta excluída são removidos.</li>
              <li>A revogação de comunicações promocionais está disponível em Configurações &gt; Notificações e não afeta notificações necessárias à operação do serviço.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-3">7. Atualizações desta política</h2>
            <p>
              Alterações materiais devem receber nova versão e data, ser apresentadas aos titulares
              quando necessário e ter sua ciência ou consentimento registrados conforme a finalidade e
              a base legal aplicável. O controlador deve manter versões anteriores para prestação de
              contas.
            </p>
          </section>
        </div>

        <div className="mt-10 flex items-center justify-between text-xs text-gray-500">
          <span>&copy; {new Date().getFullYear()} Budget Manager.</span>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="hover:text-gray-300 underline">Termos de Serviço</Link>
            <Link to="/login" className="hover:text-gray-300 underline">Fazer Login</Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Privacy;
