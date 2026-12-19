import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useMatch } from 'react-router-dom';
import { CATEGORIES, findSim } from '../sims/registry';
import { useTheme } from '../hooks/useTheme';

const link = ({ isActive }: { isActive: boolean }) =>
  `shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-base font-semibold ${isActive ? 'bg-accent text-accent-ink' : 'hover:bg-surface2'}`;

const SHORT: Record<string, string> = {
  fundamentos: 'Fundamentos',
  'camada-de-enlace': 'Enlace',
  'camada-de-rede': 'Rede',
  transporte: 'Transporte',
  'protocolos-seguros': 'Protocolos seguros',
};

export function AppLayout() {
  const { theme, toggle } = useTheme();
  const simMatch = useMatch('/sim/:id');
  const found = findSim(simMatch?.params.id);
  // Em um simulador disponível a tela vira bancada de trabalho: sem rolagem da página e sem rodapé (o crédito está no simulador).
  // Tela cheia para a bancada nativa e para a página autônoma incorporada por iframe.
  const workbench = found?.status === 'available' && (found.engine === 'nativo' || found.engine === 'legado');
  // Cabeçalho travado no topo: a altura real (muda quando o menu quebra em mais linhas) vai para --header-h,
  // usada pelo índice lateral e pelos títulos da documentação para não ficarem escondidos atrás dele.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
    set();
    // Sem ResizeObserver (navegadores antigos, jsdom dos testes): acompanha o redimensionamento da janela.
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', set);
      return () => window.removeEventListener('resize', set);
    }
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={workbench ? 'flex h-dvh flex-col overflow-hidden' : 'flex min-h-screen flex-col'}>
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink">
        Pular para o conteúdo
      </a>
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-line bg-surface">
        <div className={`mx-auto flex flex-wrap items-center gap-x-2 gap-y-2 px-4 sm:gap-3 lg:flex-nowrap ${workbench ? 'max-w-none py-1' : 'max-w-7xl py-3'}`}>
          <NavLink to="/" className="shrink-0 whitespace-nowrap text-lg font-bold text-title sm:mr-4 sm:text-xl">
            Simul<span className="text-accent">-Net</span>
          </NavLink>
          {/* Telas estreitas: o menu fica numa linha própria, abaixo, rolando na horizontal. Telas largas: o cabeçalho nunca quebra
              (a bancada dos simuladores conta com a altura de uma linha) e, se faltar espaço, o menu rola na horizontal. */}
          <nav aria-label="Principal" className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 pb-1 lg:order-none lg:mx-0 lg:w-auto lg:min-w-0 lg:flex-1 lg:px-0 lg:pb-0">
            <NavLink to="/" end className={link}>
              Início
            </NavLink>
            {CATEGORIES.map((c) => (
              <NavLink key={c.id} to={`/categoria/${c.id}`} className={link}>
                {SHORT[c.id] ?? c.title}
              </NavLink>
            ))}
          </nav>
          <a
            href="https://peotta.github.io/"
            className="ml-auto shrink-0 whitespace-nowrap rounded-lg px-1 py-1 text-sm font-semibold text-accent sm:px-3 sm:text-base underline-offset-4 hover:underline"
          >
            peotta.github.io
          </a>
          <button
            type="button"
            onClick={toggle}
            aria-pressed={theme === 'dark'}
            className="min-h-9 shrink-0 whitespace-nowrap rounded-lg border border-line px-3 text-sm font-semibold sm:px-4 sm:text-base hover:bg-surface2"
          >
            Tema: {theme === 'dark' ? 'escuro' : 'claro'}
          </button>
        </div>
      </header>
      <main id="conteudo" className={workbench ? 'min-h-0 w-full flex-1' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-8'}>
        <Outlet />
      </main>
      {!workbench && (
      <footer className="border-t border-line bg-surface">
        <p className="mx-auto max-w-7xl px-4 py-4 text-center font-[ui-monospace,'Cascadia_Mono',Consolas,monospace] text-base text-muted">
          Simul-Net é um projeto mantido pelo <strong className="font-bold text-ink">Prof. Dr. Laerte Peotta de Melo</strong>, com apoio de IA generativa no processo de desenvolvimento, com sua estrita supervisão, revisão técnica e responsabilidade. Uso exclusivo para fins de ensino e pesquisa.
          Universidade de Brasília (UnB) - Departamento de Engenharia Elétrica. Código aberto (licença MIT).
        </p>
      </footer>
      )}
    </div>
  );
}
