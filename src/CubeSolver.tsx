import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eraser, RotateCcw } from 'lucide-react';
import type { Move } from 'cubing/alg';
import { EVENTS, EVENT_IDS } from '../shared/domain.js';
import {
  colorNames,
  colors,
  createStickers,
  CubeInputError,
  faceNames,
  solverLayouts,
  solveCube,
  type Color,
  type CubeSolution,
  type Face,
  type SolverEvent,
  type Stickers,
} from '../shared/cube-solver';
import './cube-solver.css';

const pyraminxRows = {
  upright: [[2], [1, 2, 3], [0, 1, 2, 3, 4]],
  inverted: [[0, 1, 2, 3, 4], [1, 2, 3], [2]],
};
const pyraminxCells = {
  upright: pyraminxRows.upright.flatMap((cols, row) =>
    cols.map((col, i) => ({ col, row, i, pointsUp: (row + col) % 2 === 0 })),
  ),
  inverted: pyraminxRows.inverted.flatMap((cols, row) =>
    cols.map((col, i) => ({ col, row, i, pointsUp: (row + col) % 2 !== 0 })),
  ),
};
const skewbPositions = [
  'esquina superior izquierda',
  'esquina superior derecha',
  'esquina inferior izquierda',
  'esquina inferior derecha',
  'centro',
];
const grips = {
  333: 'Empieza con el centro blanco arriba y el verde al frente. Si usas otro agarre, cambia los centros.',
  222: 'Elige una cara como frontal y otra como superior. Mantén ese agarre mientras copias los colores.',
  pyram:
    'Coloca una punta arriba y una cara al frente, con la base abajo. Pinta también las puntas pequeñas.',
  skewb:
    'Elige una cara como frontal y otra como superior. Pinta las esquinas y el rombo central de cada cara.',
};
const cubeOrientation =
  'Lee cada cara mirándola de frente. La primera fila de la cara superior toca la trasera. La primera fila de la inferior toca la frontal.';
const pyraminxOrientation =
  'Las caras laterales se abren hacia los lados del frontal. En el dibujo, la fila ancha de la base toca el borde inferior del frontal.';

function PuzzleNet({
  event,
  stickers,
  onPaint,
  busy,
}: {
  event: SolverEvent;
  stickers: Stickers;
  onPaint?: (face: Face, index: number) => void;
  busy?: boolean;
}) {
  const { faces } = solverLayouts[event];
  const size = event === '222' ? 2 : 3;
  return (
    <div className={`solver-net solver-net--${event}`} role="group" aria-label="Dibujo del puzzle">
      {faces.map((face) => (
        <div key={face} className={`solver-face solver-face-${face}`}>
          <span className="solver-face-label">
            {faceNames[face]} <b>{face}</b>
          </span>
          <div className="solver-face-grid">
            {stickers[face].map((color, i) => {
              const triangle =
                event === 'pyram' ? pyraminxCells[face === 'F' ? 'upright' : 'inverted'][i] : null;
              const isCenter = (event === '333' || event === 'skewb') && i === 4;
              const position =
                event === 'skewb'
                  ? skewbPositions[i]
                  : isCenter
                    ? 'centro'
                    : `fila ${(triangle?.row ?? Math.floor(i / size)) + 1}, columna ${(triangle?.i ?? i % size) + 1}`;
              const label = `${faceNames[face]}, ${position}, ${color ? colorNames[color].toLowerCase() : 'sin color'}`;
              const attributes = {
                className: 'solver-sticker',
                'data-color': color ?? 'empty',
                'data-sticker': `${face}${i + 1}`,
                'aria-label': label,
                'data-center': isCenter || undefined,
                'data-triangle': triangle ? (triangle.pointsUp ? 'up' : 'down') : undefined,
                style: triangle
                  ? { left: `${(triangle.col * 100) / 6}%`, top: `${(triangle.row * 100) / 3}%` }
                  : undefined,
                title: label,
              };
              return onPaint ? (
                <button
                  key={i}
                  type="button"
                  {...attributes}
                  disabled={busy}
                  onClick={() => onPaint(face, i)}
                />
              ) : (
                <span key={i} {...attributes} role="img" />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const skewbVertices: Record<string, string> = {
  R: 'inferior trasero derecho',
  L: 'inferior frontal izquierdo',
  U: 'superior trasero izquierdo',
  B: 'inferior trasero izquierdo',
  F: 'superior frontal derecho',
  D: 'inferior frontal derecho',
  UL: 'superior frontal izquierdo',
  UR: 'superior trasero derecho',
};
const pyramidTips: Record<string, string> = {
  U: 'superior',
  L: 'izquierda',
  R: 'derecha',
  B: 'trasera',
};
const pyramidFaces: Record<string, string> = {
  F: 'frontal',
  BL: 'izquierda',
  BR: 'derecha',
  D: 'inferior',
};

function describeMove(event: SolverEvent, move: Move): string {
  const letter = move.quantum.family;
  const direction = move.amount > 0 ? 'horario' : 'antihorario';
  if (event === 'pyram') {
    const tip = pyramidTips[letter.toUpperCase()];
    if (tip) {
      const layers =
        letter === letter.toLowerCase() ? 'solo la punta' : 'las dos capas de la punta';
      return `Gira ${layers} ${tip} 120° en sentido ${direction}, mirando desde la punta.`;
    }
    if (letter === 'y') {
      return `Gira todo el Pyraminx 120° en sentido ${direction}, mirando desde arriba.`;
    }
    return `Gira la cara ${pyramidFaces[letter]} 120° en sentido ${direction}, mirándola de frente.`;
  }
  const turn = Math.abs(move.amount) === 2 ? '180°' : `90° en sentido ${direction}`;
  if (event === 'skewb') {
    if (letter === 'y') return `Gira todo el Skewb ${turn}, mirando desde arriba.`;
    return `Gira 120° en sentido ${direction} alrededor del vértice ${skewbVertices[letter]}, mirándolo de frente.`;
  }
  return `Gira la cara ${faceNames[letter as Face].toLowerCase()} ${turn}, mirándola de frente.`;
}

const puzzleName = (event: SolverEvent) => EVENTS[event].name.replace(/×[23]$/, '');

export default function CubeSolver() {
  const [event, setEvent] = useState<SolverEvent>('333');
  return (
    <section className="cube-solver" aria-labelledby="cube-solver-title">
      <header className="solver-heading">
        <h1 id="cube-solver-title">Resolver {puzzleName(event)}</h1>
        <p>Copia los colores de tu puzzle y sigue la solución giro a giro.</p>
        <div className="solver-puzzles" role="group" aria-label="Elige un puzzle">
          {EVENT_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={id === event} onClick={() => setEvent(id)}>
              {puzzleName(id)}
            </button>
          ))}
        </div>
      </header>
      <SolverBoard key={event} event={event} />
    </section>
  );
}

function SolverBoard({ event }: { event: SolverEvent }) {
  const initialBrush = event === 'pyram' ? 'green' : 'white';
  const [stickers, setStickers] = useState(() => createStickers(event));
  const [brush, setBrush] = useState<Color | null>(initialBrush);
  const [solution, setSolution] = useState<CubeSolution | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const layout = solverLayouts[event];
  const entered = layout.faces.flatMap((face) => stickers[face]);
  const uncolored = entered.filter((color) => color === null).length;
  const puzzle = event === '333' || event === '222' ? 'cubo' : puzzleName(event);

  const paint = (face: Face, index: number) => {
    setStickers((current) => ({
      ...current,
      [face]: current[face].map((color, i) => (i === index ? brush : color)),
    }));
    setError('');
  };
  const reset = () => {
    setStickers(createStickers(event));
    setBrush(initialBrush);
    setError('');
  };
  const calculate = async () => {
    setError('');
    setBusy(true);
    try {
      setSolution(await solveCube(stickers, event));
      setStep(0);
    } catch (e) {
      setError(
        e instanceof CubeInputError
          ? e.message
          : 'No se pudo calcular la solución. Recarga la página y vuelve a intentarlo.',
      );
    } finally {
      setBusy(false);
    }
  };
  const next = solution?.moves[step];
  const total = solution?.moves.length ?? 0;

  return (
    <div className="solver-layout">
      <section className="solver-panel solver-board" aria-labelledby="solver-board-title">
        <div className="solver-board-heading">
          <h2 id="solver-board-title">{solution ? 'Estado' : 'Colores'}</h2>
          {solution ? (
            total > 0 && (
              <span className="solver-count">
                Giro {step} de {total}
              </span>
            )
          ) : (
            <span className="solver-count">
              {entered.length - uncolored} de {entered.length} pegatinas
            </span>
          )}
        </div>
        {!solution && (
          <>
            <p>{grips[event]} Elige un color y toca las pegatinas.</p>
            <div className="solver-palette" role="group" aria-label="Colores de las pegatinas">
              {colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="solver-brush"
                  aria-label={colorNames[color]}
                  aria-pressed={brush === color}
                  disabled={busy}
                  onClick={() => setBrush(color)}
                >
                  <span className="solver-swatch" data-color={color} />
                  <span>{colorNames[color]}</span>
                  <small>
                    {entered.filter((sticker) => sticker === color).length}/{layout.perFace}
                  </small>
                </button>
              ))}
              <button
                type="button"
                className="solver-brush solver-erase"
                aria-pressed={brush === null}
                disabled={busy}
                onClick={() => setBrush(null)}
              >
                <Eraser size={16} /> Borrar pegatina
              </button>
            </div>
          </>
        )}
        <PuzzleNet
          event={event}
          stickers={solution?.states[step] ?? stickers}
          onPaint={solution ? undefined : paint}
          busy={busy}
        />
      </section>
      {solution ? (
        <section className="solver-panel solver-controls" aria-labelledby="solver-controls-title">
          <h2 id="solver-controls-title">Solución</h2>
          <div className="solver-current" role="status">
            {next ? (
              <>
                <strong className="solver-move">{next.toString()}</strong>
                <p>{describeMove(event, next)}</p>
              </>
            ) : (
              <p>
                {total === 0
                  ? 'La posición ya está resuelta.'
                  : `${puzzle[0].toUpperCase()}${puzzle.slice(1)} resuelto.`}
              </p>
            )}
          </div>
          {total > 0 && (
            <>
              <p>Haz cada giro y avanza en el dibujo.</p>
              <ol className="solver-moves" role="list" aria-label="Secuencia de giros">
                {solution.moves.map((move, index) => (
                  <li
                    key={index}
                    aria-current={index === step ? 'step' : undefined}
                    data-done={index < step || undefined}
                  >
                    {move.toString()}
                  </li>
                ))}
              </ol>
              <div className="solver-actions">
                <button
                  type="button"
                  className="solver-button solver-secondary"
                  disabled={step === 0}
                  onClick={() => setStep(step - 1)}
                >
                  <ArrowLeft size={16} /> Giro anterior
                </button>
                <button
                  type="button"
                  className="solver-button"
                  disabled={step === total}
                  onClick={() => setStep(step + 1)}
                >
                  Siguiente giro <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
          <button
            type="button"
            className="solver-button solver-secondary"
            onClick={() => setSolution(null)}
          >
            Editar colores
          </button>
        </section>
      ) : (
        <section className="solver-panel solver-controls" aria-labelledby="solver-controls-title">
          <h2 id="solver-controls-title">Orientación de las caras</h2>
          <p>{event === 'pyram' ? pyraminxOrientation : cubeOrientation}</p>
          {error && (
            <p className="solver-error" role="alert">
              {error}
            </p>
          )}
          <div className="solver-actions">
            <button
              type="button"
              className="solver-button"
              disabled={busy}
              onClick={() => void calculate()}
            >
              {busy ? 'Calculando…' : 'Calcular solución'}
            </button>
            <button
              type="button"
              className="solver-button solver-secondary"
              disabled={busy}
              onClick={reset}
            >
              <RotateCcw size={16} /> Reiniciar colores
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
