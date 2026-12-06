import { useEffect, useId, useMemo, useState } from 'react';
import { Clock3, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import type { KPattern } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';
import { getPracticeCase } from '../../shared/case-practice.js';
import { loadSolverEngine } from '../../shared/cube-solver';
import { formatTime } from '../../shared/domain.js';
import {
  cubeTurn,
  goalReached,
  inverseTurn,
  moveForTurn,
  prepareAlgorithm,
  type CubeTurn,
  type PracticeGoal,
} from '../../shared/virtual-cube';
import { CaseSelectors } from '../CasePractice';
import { useCaseSelection } from '../useCaseSelection';
import CubeViewport, { type ApplyCubeTurn, type CubeAnimation } from './CubeViewport';
import './virtual-cube.css';

const modes = {
  random: 'Mezcla completa',
  case: 'Por casos',
  algorithm: 'Algoritmo propio',
};
type Mode = keyof typeof modes;
type Attempt = {
  setup: KPattern;
  pattern: KPattern;
  turns: CubeTurn[];
  startedAt: number;
  finishedAt: number | null;
  animation: CubeAnimation;
};

const goals = {
  solve: { instruction: 'Resuelve el cubo completo.', result: 'Cubo resuelto.' },
  f2l: { instruction: 'Completa las dos primeras capas.', result: 'Dos primeras capas resueltas.' },
  oll: {
    instruction: 'Orienta la cara amarilla conservando las dos primeras capas.',
    result: 'Última capa orientada.',
  },
};

function PracticeClock({ start, finish }: { start?: number; finish?: number | null }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (start === undefined || finish != null) return;
    const timer = window.setInterval(() => setNow(performance.now()), 33);
    return () => window.clearInterval(timer);
  }, [start, finish]);
  const elapsed = start === undefined ? 0 : Math.max(0, Math.floor(((finish ?? now) - start) / 10));
  return (
    <output aria-label="Tiempo de práctica" aria-live="off">
      {formatTime(elapsed)}
    </output>
  );
}

export default function VirtualCube() {
  const titleId = useId();
  const helpId = useId();
  const [linkedCase] = useState(() => {
    const entry = getPracticeCase(new URLSearchParams(window.location.search).get('caso'));
    return entry?.event === '333' ? entry : null;
  });
  const [mode, setMode] = useState<Mode>(linkedCase ? 'case' : 'random');
  const { casePractice, selectCase, setShowingAlgorithm } = useCaseSelection(
    '333',
    mode === 'case',
    linkedCase?.id,
  );
  const [solved, setSolved] = useState<KPattern | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [scramble, setScramble] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [randomError, setRandomError] = useState('');
  const [draft, setDraft] = useState('');
  const [custom, setCustom] = useState<ReturnType<typeof prepareAlgorithm> | null>(null);
  const [algorithmError, setAlgorithmError] = useState('');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [withTime, setWithTime] = useState(true);

  useEffect(() => {
    let active = true;
    void puzzles['3x3x3'].kpuzzle().then(
      (model) => {
        if (active) setSolved(model.defaultPattern());
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== 'random' || scramble) return;
    let active = true;
    setRandomError('');
    void Promise.all([import('cubing/scramble'), loadSolverEngine()])
      .then(async ([{ randomScrambleForEvent }]) => {
        if (!active) return;
        const alg = await randomScrambleForEvent('333');
        if (active) setScramble(alg.toString());
      })
      .catch(() => {
        if (active) setRandomError('No se pudo generar la mezcla. Vuelve a intentarlo.');
      });
    return () => {
      active = false;
    };
  }, [mode, scramble, requestNumber]);

  const preparation = casePractice?.preparation;
  const setup = useMemo(() => {
    if (!solved) return null;
    if (mode === 'case' && preparation) return solved.applyMove('z2').applyAlg(preparation);
    if (mode === 'random' && scramble) return solved.applyAlg(scramble);
    return mode === 'algorithm' ? (custom?.pattern ?? null) : null;
  }, [solved, mode, preparation, scramble, custom]);
  const group = casePractice?.entry.group;
  const goal: PracticeGoal = group === 'f2l' || group === 'oll' ? group : 'solve';
  const current = attempt?.setup === setup ? attempt : null;
  const count = current?.turns.length ?? 0;
  const finished = current?.finishedAt != null;
  const waitingForMix = mode === 'random' && !scramble && !randomError;

  const apply: ApplyCubeTurn = (turn, angle = 0, downAt) => {
    if (!setup) return;
    const now = performance.now();
    setAttempt((previous) => {
      const active = previous?.setup === setup ? previous : null;
      if (active?.finishedAt != null) return previous;
      const prior = active?.pattern ?? setup;
      const pattern = prior.applyMove(moveForTurn(turn));
      return {
        setup,
        pattern,
        turns: [...(active?.turns ?? []), turn],
        startedAt: active?.startedAt ?? downAt ?? now,
        finishedAt: goalReached(pattern, goal) ? now : null,
        animation: { prior, turn, angle },
      };
    });
  };

  function undo() {
    setAttempt((previous) => {
      const last = previous?.turns.at(-1);
      if (!previous || previous.setup !== setup || !last) return previous;
      const turn = inverseTurn(last);
      const pattern = previous.pattern.applyMove(moveForTurn(turn));
      return {
        ...previous,
        pattern,
        turns: previous.turns.slice(0, -1),
        finishedAt: null,
        animation: { prior: previous.pattern, turn, angle: 0 },
      };
    });
  }

  function changeMode(next: Mode) {
    if (mode === next) return;
    setAttempt(null);
    setShowingAlgorithm(false);
    setMode(next);
  }

  function newScramble() {
    setAttempt(null);
    setRandomError('');
    setScramble(null);
    setRequestNumber((previous) => previous + 1);
  }

  function prepareCustom() {
    if (!solved) return;
    try {
      setCustom(prepareAlgorithm(solved, draft));
      setAttempt(null);
      setAlgorithmError('');
    } catch (error) {
      setAlgorithmError(error instanceof Error ? error.message : 'Revisa el algoritmo.');
    }
  }

  const pattern = current?.pattern ?? setup ?? solved;
  const canTurn = !!setup && !finished;
  return (
    <section className="virtual-cube" aria-labelledby={titleId}>
      <header className="vc-heading">
        <h1 id={titleId}>Cubo virtual</h1>
      </header>
      <div className="vc-modes" role="group" aria-label="Modo de práctica">
        {(Object.entries(modes) as [Mode, string][]).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => changeMode(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="vc-workspace" data-mode={mode}>
        <div className="vc-board">
          <div className="vc-score">
            <label>
              <input
                type="checkbox"
                checked={withTime}
                onChange={(event) => setWithTime(event.target.checked)}
              />
              Cronómetro
            </label>
            {withTime && (
              <span className="vc-time">
                <Clock3 size={15} aria-hidden="true" />
                <PracticeClock start={current?.startedAt} finish={current?.finishedAt} />
              </span>
            )}
            <span className="vc-count">
              {count} {count === 1 ? 'giro' : 'giros'}
            </span>
          </div>
          {pattern ? (
            <CubeViewport
              pattern={pattern}
              animation={current?.animation}
              canTurn={canTurn}
              descriptionId={helpId}
              onTurn={apply}
            />
          ) : (
            <div className="vc-stage vc-loading" role={loadError ? 'alert' : 'status'}>
              {loadError ? 'No se pudo cargar el cubo. Recarga la página.' : 'Cargando el cubo…'}
            </div>
          )}
          <p id={helpId} className="vc-help">
            Arrastra una pegatina para girar una capa. Arrastra el fondo para cambiar la vista.
          </p>
          <div className="vc-actions">
            <button type="button" className="vc-secondary" disabled={!count} onClick={undo}>
              <Undo2 size={16} aria-hidden="true" /> Deshacer
            </button>
            <button
              type="button"
              className="vc-secondary"
              disabled={!setup}
              onClick={() => {
                setAttempt(null);
                setShowingAlgorithm(false);
              }}
            >
              <RotateCcw size={16} aria-hidden="true" />
              {mode === 'case'
                ? 'Repetir caso'
                : mode === 'algorithm'
                  ? 'Repetir algoritmo'
                  : 'Repetir mezcla'}
            </button>
            <span className="vc-result" role="status">
              {finished && goals[goal].result}
            </span>
          </div>
          <details className="vc-manual">
            <summary>Giros con botones o teclado</summary>
            <p>Enfoca el cubo y pulsa U, R, F, D, L, B, M, E o S. Mayús invierte el giro.</p>
            <div className="vc-turns" role="group" aria-label="Giros del cubo">
              {(['U', 'R', 'F', 'D', 'L', 'B'] as const).map((face) => (
                <div key={face}>
                  {[false, true].map((inverse) => (
                    <button
                      key={inverse ? 'inverse' : 'forward'}
                      type="button"
                      disabled={!canTurn}
                      aria-label={`Girar ${face}${inverse ? '′' : ''}`}
                      onClick={() => apply(cubeTurn(face, inverse))}
                    >
                      {face}
                      {inverse && '′'}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </details>
        </div>
        <div className="vc-config">
          {mode === 'random' && (
            <>
              <h2>Mezcla</h2>
              {waitingForMix && <p role="status">Preparando la mezcla…</p>}
              {scramble && (
                <code className="vc-sequence" aria-label="Mezcla actual">
                  {scramble}
                </code>
              )}
              {randomError && (
                <p className="vc-error" role="alert">
                  {randomError}
                </p>
              )}
              <button
                type="button"
                className="vc-primary"
                disabled={waitingForMix}
                onClick={newScramble}
              >
                <Shuffle size={17} aria-hidden="true" />{' '}
                {randomError ? 'Reintentar mezcla' : 'Nueva mezcla'}
              </button>
            </>
          )}
          {casePractice && (
            <>
              <h2>Caso</h2>
              <CaseSelectors
                entry={casePractice.entry}
                onChooseCase={(id) => {
                  if (selectCase(id)) {
                    setAttempt(null);
                    setShowingAlgorithm(false);
                  }
                }}
              />
              <p>{goals[goal].instruction}</p>
              <button
                type="button"
                className="vc-secondary"
                aria-expanded={casePractice.showingAlgorithm}
                onClick={() => setShowingAlgorithm(!casePractice.showingAlgorithm)}
              >
                {casePractice.showingAlgorithm ? 'Ocultar algoritmo' : 'Ver algoritmo'}
              </button>
              {casePractice.showingAlgorithm && (
                <code className="vc-sequence" aria-label="Algoritmo del caso">
                  {casePractice.entry.algorithm}
                </code>
              )}
            </>
          )}
          {mode === 'algorithm' && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                prepareCustom();
              }}
            >
              <label>
                <span>Tu algoritmo</span>
                <textarea
                  value={draft}
                  maxLength={500}
                  placeholder="R U R′ U′"
                  rows={3}
                  spellCheck={false}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setAlgorithmError('');
                  }}
                />
              </label>
              <p>El cubo se prepara con la inversa del algoritmo que escribas.</p>
              {algorithmError && (
                <p className="vc-error" role="alert">
                  {algorithmError}
                </p>
              )}
              <button type="submit" className="vc-primary" disabled={!solved}>
                Preparar algoritmo
              </button>
              {custom && (
                <code className="vc-sequence" aria-label="Algoritmo en práctica">
                  {custom.algorithm}
                </code>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
