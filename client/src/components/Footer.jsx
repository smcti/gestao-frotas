// Rodapé institucional, aparece em todas as páginas (fica no App.jsx).
// Usa o azul escuro da paleta do sistema (brand-700) pra combinar com os botões e a navbar.
export default function Footer() {
  return (
    <footer className="bg-brand-700 text-white">
      <div className="max-w-[95%] sm:max-w-[80%] mx-auto px-4 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <h3 className="font-semibold mb-3">Contatos</h3>
            <a href="mailto:contato@patobranco.tec.br" className="block text-sm text-white/90 hover:text-white mb-2">
              contato@patobranco.tec.br
            </a>
            <a href="tel:+554632206080" className="block text-sm text-white/90 hover:text-white">
              +55 46 3220-6080
            </a>
          </div>

          <div>
            <h3 className="font-semibold mb-3">Informações legais</h3>
            {/* Links oficiais da Prefeitura (abrem em outra aba) */}
            <a
              href="https://patobranco.pr.gov.br/politica-de-privacidade/"
              target="_blank"
              rel="noopener noreferrer"
              className="block text-sm text-white/90 hover:text-white mb-2"
            >
              Política de Privacidade
            </a>
            <a
              href="https://patobranco.pr.gov.br/lgpd-lei-geral-de-protecao-de-dados/"
              target="_blank"
              rel="noopener noreferrer"
              className="block text-sm text-white/90 hover:text-white"
            >
              Proteção de Dados (LGPD)
            </a>
          </div>
        </div>

        <div className="border-t border-white/20 mt-6 pt-5 text-center text-sm text-white/90">
          Todos os direitos reservados, {new Date().getFullYear()} Secretaria de Ciência, Tecnologia e Inovação de Pato
          Branco - PR
          <p>Desenvolvido pelo Parque Tecnológico de Pato Branco</p>
        </div>
      </div>
    </footer>
  );
}
