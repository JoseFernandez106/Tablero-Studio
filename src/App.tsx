import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { OpeningExplorerView } from './components/OpeningExplorerView';
import { PgnAnalyzerView } from './components/PgnAnalyzerView';
import { PlayerLookupView } from './components/PlayerLookupView';
import { SAMPLE_GAMES } from './data/openings';
import { stockfishEngine } from './services/stockfishEngine';
import type { AnalyzedMove, GameAnalysisSummary, ParsedGame } from './types/chess';
import {
  buildGameSummary,
  detectOpeningFromMoves,
  parsePgnGame,
} from './utils/chessHelpers';
import { exportGameAnalysisToPdf } from './utils/pdfExporter';

type WorkspaceView = 'analyzer' | 'players' | 'explorer';

export default function App() {
  const initialParsed = useMemo(() => parsePgnGame(SAMPLE_GAMES[0].pgn), []);

  const [activeView, setActiveView] = useState<WorkspaceView>('analyzer');
  const [parsedGame, setParsedGame] = useState<ParsedGame>(initialParsed);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [summary, setSummary] = useState<GameAnalysisSummary | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);

  // Quick PDF export prompt if user clicks Export PDF before analyzing
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [quickPdfLoading, setQuickPdfLoading] = useState<boolean>(false);

  const handleLoadPgn = (pgn: string, _autoAnalyze = false, flipBoard = false) => {
    try {
      const next = parsePgnGame(pgn);
      setParsedGame(next);
      setAnalyzedMoves([]);
      setSummary(null);
      setFlipped(flipBoard);
      setPdfNotice(null);
      setActiveView('analyzer');
    } catch (err) {
      setPdfNotice((err as Error).message || 'No se pudo cargar la partida PGN.');
    }
  };

  const handleExportPdf = () => {
    if (summary && analyzedMoves.length > 0) {
      setPdfNotice(null);
      exportGameAnalysisToPdf(parsedGame.headers, analyzedMoves, summary);
      return;
    }

    setActiveView('analyzer');
    setPdfNotice('Para incluir precisión, errores y diagramas tácticos en el PDF, analiza primero la partida con Stockfish 19.');
  };

  const handleQuickAnalyzeAndExport = async () => {
    if (quickPdfLoading) return;
    setQuickPdfLoading(true);
    setPdfNotice('Generando análisis rápido con Stockfish 19 para tu informe PDF…');

    try {
      const openingInfo = detectOpeningFromMoves(parsedGame.moves);
      const results = await stockfishEngine.analyzeFullGame(
        parsedGame.moves,
        10,
        () => {}
      );
      const finalSummary = buildGameSummary(results, parsedGame.headers, openingInfo);
      setAnalyzedMoves(results);
      setSummary(finalSummary);
      setPdfNotice(null);
      exportGameAnalysisToPdf(parsedGame.headers, results, finalSummary);
    } catch (err) {
      setPdfNotice((err as Error).message || 'Error al generar el informe PDF.');
    } finally {
      setQuickPdfLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0E1116] text-[#F1F5F9]">
      {/* Top Bar Contract: 3 Zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#0E1116]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('analyzer');
            }}
            className="font-display font-bold text-lg tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Tablero Studio
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'analyzer', label: 'Analizador PGN' },
                { id: 'players', label: 'Chess.com / Lichess' },
                { id: 'explorer', label: 'Explorador FEN' },
              ] as const
            ).map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-slate-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* PDF Notice Banner when unanalyzed */}
      {pdfNotice && (
        <div className="bg-[#161B22] border-b border-emerald-500/30">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-200">{pdfNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={quickPdfLoading}
                onClick={handleQuickAnalyzeAndExport}
                className="px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {quickPdfLoading ? 'Analizando…' : 'Analizar y descargar PDF'}
              </button>
              <button
                type="button"
                onClick={() => setPdfNotice(null)}
                className="px-2.5 py-1.5 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeView === 'analyzer' && (
          <PgnAnalyzerView
            parsedGame={parsedGame}
            analyzedMoves={analyzedMoves}
            summary={summary}
            flipped={flipped}
            onFlipChange={setFlipped}
            onLoadPgn={(pgn, auto) => handleLoadPgn(pgn, auto, false)}
            onAnalysisComplete={(moves, sum) => {
              setAnalyzedMoves(moves);
              setSummary(sum);
              setPdfNotice(null);
            }}
          />
        )}

        {activeView === 'players' && (
          <PlayerLookupView
            onSelectGame={(pgn, _player, playedAsBlack) => {
              handleLoadPgn(pgn, false, playedAsBlack);
            }}
          />
        )}

        {activeView === 'explorer' && <OpeningExplorerView />}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="border-t border-white/10 py-4 mt-8">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Tablero Studio · Motor táctico Stockfish 19 WASM</span>
          <span>Compatible con exportación estática en GitHub, Vercel y Netlify</span>
        </div>
      </footer>
    </div>
  );
}
