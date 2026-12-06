import { useEffect, useId, useMemo, useState } from 'react';
import { Clock3, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import type { KPattern } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';
import { getPracticeCase } from '../../shared/case-practice.js';
import { loadSolverEngine } from '../../shared/cube-solver';
import { EVENTS, formatTime } from '../../shared/domain.js';
import {
  goalReached,
  inverseTurn,
  moveForTurn,
  prepareAlgorithm,
  prepareVirtualCase,
  virtualEvents,
  virtualMoveNames,
  type VirtualEvent,
  type VirtualTurn,
  type PracticeGoal,
} from '../../shared/virtual-cube';
import { CaseSelectors } from '../CasePractice';
import { useCaseSelection } from '../useCaseSelection';
import PuzzleViewport, { type ApplyPuzzleTurn, type PuzzleAnimation } from './PuzzleViewport';
import { PracticeButton } from './PracticeButton';
import './virtual-cube.css';

const modes = {
  random: 'Mezcla completa',
  case: 'Por casos',
  algorithm: 'Algoritmo propio',
};
type Mode = keyof typeof modes;
const puzzleNames = { 333: '3×3', 222: '2×2', pyram: 'Pyraminx' };
type Attempt = {
  setup: KPattern;
  pattern: KPattern;
  turns: VirtualTurn[];
  startedAt: number;
  finishedAt: number | null;
  animation: PuzzleAnimation;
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
  const [linkedCase] = useState(() => {
    const entry = getPracticeCase(new URLSearchParams(window.location.search).get('caso'));
    const event = virtualEvents.find((id) => entry?.event === id);
    return entry && event ? { event, id: entry.id } : null;
  });
  const [event, setEvent] = useState<VirtualEvent>(linkedCase?.event ?? '333');
  const [mode, setMode] = useState<Mode>(linkedCase ? 'case' : 'random');
  const [withTime, setWithTime] = useState(true);

  return (
    <section className="virtual-cube" aria-labelledby={titleId}>
      <header className="vc-heading">
        <h1 id={titleId}>Cubo virtual</h1>
      </header>
      <div className="vc-puzzles" role="group" aria-label="Puzzle virtual">
        {virtualEvents.map((id) => (
          <PracticeButton key={id} aria-pressed={event === id} onActivate={() => setEvent(id)}>
            {puzzleNames[id]}
          </PracticeButton>
        ))}
      </div>
      <VirtualPractice
        key={event}
        event={event}
        initialCaseId={linkedCase?.event === event ? linkedCase.id : undefined}
        mode={mode}
        withTime={withTime}
        onChangeMode={setMode}
        onChangeClock={setWithTime}
      />
    </section>
  );
}

function VirtualPractice({
  event,
  initialCaseId,
  mode,
  withTime,
  onChangeMode,
  onChangeClock,
}: {
  event: VirtualEvent;
  initialCaseId?: string;
  mode: Mode;
  withTime: boolean;
  onChangeMode: (mode: Mode) => void;
  onChangeClock: (enabled: boolean) => void;
}) {
  const helpId = useId();
  const { casePractice, selectCase, setShowingAlgorithm } = useCaseSelection(
    event,
    mode === 'case',
    initialCaseId,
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
  const isPyraminx = event === 'pyram';
  const objectName = isPyraminx ? 'Pyraminx' : 'cubo';

  useEffect(() => {
    let active = true;
    void puzzles[EVENTS[event].puzzle].kpuzzle().then(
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
  }, [event]);

  useEffect(() => {
    if (mode !== 'random' || scramble) return;
    let active = true;
    setRandomError('');
    void Promise.all([import('cubing/scramble'), loadSolverEngine()])
      .then(async ([{ randomScrambleForEvent }]) => {
        if (!active) return;
        const alg = await randomScrambleForEvent(event);
        if (active) setScramble(alg.toString());
      })
      .catch(() => {
        if (active) setRandomError('No se pudo generar la mezcla. Vuelve a intentarlo.');
      });
    return () => {
      active = false;
    };
  }, [event, mode, scramble, requestNumber]);

  const preparation = casePractice?.preparation;
  const setup = useMemo(() => {
    if (!solved) return null;
    if (mode === 'case' && preparation) return prepareVirtualCase(solved, preparation, event);
    if (mode === 'random' && scramble) return solved.applyAlg(scramble);
    return mode === 'algorithm' ? (custom?.pattern ?? null) : null;
  }, [solved, mode, preparation, scramble, custom, event]);
  const group = casePractice?.entry.group;
  const goal: PracticeGoal = group === 'f2l' || group === 'oll' ? group : 'solve';
  const goalText = isPyraminx
    ? { instruction: 'Resuelve el Pyraminx.', result: 'Pyraminx resuelto.' }
    : goals[goal];
  const current = attempt?.setup === setup ? attempt : null;
  const count = current?.turns.length ?? 0;
  const finished = current?.finishedAt != null;
  const waitingForMix = mode === 'random' && !scramble && !randomError;

  const apply: ApplyPuzzleTurn = (turn, angle = 0, downAt) => {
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
        finishedAt: goalReached(pattern, goal, event) ? now : null,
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
    onChangeMode(next);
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
      setCustom(prepareAlgorithm(solved, draft, event));
      setAttempt(null);
      setAlgorithmError('');
    } catch (error) {
      setAlgorithmError(error instanceof Error ? error.message : 'Revisa el algoritmo.');
    }
  }

  const pattern = current?.pattern ?? setup ?? solved;
  const canTurn = !!setup && !finished;
  const buttonMoves = event === '333' ? virtualMoveNames['222'] : virtualMoveNames[event];
  return (
    <>
      <div className="vc-modes" role="group" aria-label="Modo de práctica">
        {(Object.entries(modes) as [Mode, string][]).map(([id, label]) => (
          <PracticeButton key={id} aria-pressed={mode === id} onActivate={() => changeMode(id)}>
            {label}
          </PracticeButton>
        ))}
      </div>
      <div className="vc-workspace" data-mode={mode}>
        <div className="vc-board">
          <div className="vc-score">
            <label>
              <input
                type="checkbox"
                checked={withTime}
                onChange={(change) => onChangeClock(change.target.checked)}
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
            <PuzzleViewport
              event={event}
              pattern={pattern}
              animation={current?.animation}
              canTurn={canTurn}
              descriptionId={helpId}
              onTurn={apply}
            />
          ) : (
            <div className="vc-stage vc-loading" role={loadError ? 'alert' : 'status'}>
              {loadError
                ? 'No se pudo cargar el puzzle. Recarga la página.'
                : `Cargando el ${objectName}…`}
            </div>
          )}
          <p id={helpId} className="vc-help">
            {isPyraminx
              ? 'Arrastra una punta para girarla o una pieza para girar la capa.'
              : 'Arrastra una pegatina para girar su capa.'}{' '}
            Arrastra «Mover vista» para cambiar el ángulo.
          </p>
          <div className="vc-actions">
            <PracticeButton className="vc-secondary" disabled={!count} onActivate={undo}>
              <Undo2 size={16} aria-hidden="true" /> Deshacer
            </PracticeButton>
            <PracticeButton
              className="vc-secondary"
              disabled={!setup}
              onActivate={() => {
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
            </PracticeButton>
            <span className="vc-result" role="status">
              {finished && goalText.result}
            </span>
          </div>
          <details className="vc-manual">
            <summary>Giros con botones o teclado</summary>
            <p>
              {isPyraminx
                ? 'Enfoca el Pyraminx y pulsa U, L, R o B. Las teclas 1 a 4 giran solo las puntas.'
                : `Enfoca el cubo y pulsa ${virtualMoveNames[event].join(', ')}.`}{' '}
              Mayús invierte el giro.
            </p>
            <div
              className="vc-turns"
              role="group"
              aria-label={`Giros del ${objectName}`}
              data-event={event}
            >
              {buttonMoves.map((name) => (
                <div key={name}>
                  {[false, true].map((inverse) => (
                    <PracticeButton
                      key={inverse ? 'inverse' : 'forward'}
                      disabled={!canTurn}
                      aria-label={`Girar ${name}${inverse ? '′' : ''}`}
                      onActivate={() => apply({ name, amount: inverse ? -1 : 1 })}
                    >
                      {name}
                      {inverse && '′'}
                    </PracticeButton>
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
              <PracticeButton
                className="vc-primary"
                disabled={waitingForMix}
                onActivate={newScramble}
              >
                <Shuffle size={17} aria-hidden="true" />{' '}
                {randomError ? 'Reintentar mezcla' : 'Nueva mezcla'}
              </PracticeButton>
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
              <p>{goalText.instruction}</p>
              <PracticeButton
                className="vc-secondary"
                aria-expanded={casePractice.showingAlgorithm}
                onActivate={() => setShowingAlgorithm(!casePractice.showingAlgorithm)}
              >
                {casePractice.showingAlgorithm ? 'Ocultar algoritmo' : 'Ver algoritmo'}
              </PracticeButton>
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
                  placeholder={isPyraminx ? 'R U R′ u' : 'R U R′ U′'}
                  rows={3}
                  spellCheck={false}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setAlgorithmError('');
                  }}
                />
              </label>
              <p>El {objectName} se prepara con la inversa del algoritmo que escribas.</p>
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
    </>
  );
}
