import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eraser, RotateCcw } from 'lucide-react';
import type { Move } from 'cubing/alg';
import {
  colorNames,
  colors,
  createStickers,
  CubeInputError,
  faceNames,
  faces,
  solveCube,
  type Color,
  type CubeSolution,
  type Face,
  type Stickers,
} from '../shared/cube-solver';
import './cube-solver.css';

function CubeNet({
  stickers,
  onPaint,
  busy,
}: {
  stickers: Stickers;
  onPaint?: (face: Face, index: number) => void;
  busy?: boolean;
}) {
  return (
    <div className="solver-net" role="group" aria-label="Dibujo del cubo">
      {faces.map((face) => (
        <div key={face} className={`solver-face solver-face-${face}`}>
          <span className="solver-face-label">
            {faceNames[face]} <b>{face}</b>
          </span>
          <div className="solver-face-grid">
            {stickers[face].map((color, i) => {
              const position =
                i === 4 ? 'centro' : `fila ${Math.floor(i / 3) + 1}, columna ${(i % 3) + 1}`;
              const label = `${faceNames[face]}, ${position}, ${color ? colorNames[color].toLowerCase() : 'sin color'}`;
              const attributes = {
                className: 'solver-sticker',
                'data-color': color ?? 'empty',
                'data-sticker': `${face}${i + 1}`,
                'aria-label': label,
                'data-center': i === 4 || undefined,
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

function describeMove(move: Move): string {
  const face = move.quantum.family as Face;
  const turn =
    Math.abs(move.amount) === 2
      ? '180°'
      : move.amount > 0
        ? '90° en sentido horario'
        : '90° en sentido antihorario';
  return `Gira la cara ${faceNames[face].toLowerCase()} ${turn}, mirándola de frente.`;
}

export default function CubeSolver() {
  const [stickers, setStickers] = useState(createStickers);
  const [brush, setBrush] = useState<Color | null>('white');
  const [solution, setSolution] = useState<CubeSolution | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const entered = faces.flatMap((face) => stickers[face]);
  const uncolored = entered.filter((color) => color === null).length;

  const paint = (face: Face, index: number) => {
    setStickers((current) => ({
      ...current,
      [face]: current[face].map((color, i) => (i === index ? brush : color)),
    }));
    setError('');
  };
  const reset = () => {
    setStickers(createStickers());
    setBrush('white');
    setError('');
  };
  const calculate = async () => {
    setError('');
    setBusy(true);
    try {
      setSolution(await solveCube(stickers));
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
    <section className="cube-solver" aria-labelledby="cube-solver-title">
      <header className="solver-heading">
        <h1 id="cube-solver-title">Resolver 3×3</h1>
        <p>Copia los colores de tu cubo y sigue la solución giro a giro.</p>
      </header>
      <div className="solver-layout">
        <section className="solver-panel solver-board" aria-labelledby="solver-board-title">
          <div className="solver-board-heading">
            <h2 id="solver-board-title">{solution ? 'Estado del cubo' : 'Colores del cubo'}</h2>
            {solution ? (
              total > 0 && (
                <span className="solver-count">
                  Giro {step} de {total}
                </span>
              )
            ) : (
              <span className="solver-count">{54 - uncolored} de 54 pegatinas</span>
            )}
          </div>
          {!solution && (
            <>
              <p>
                Empieza con el centro blanco arriba y el verde al frente. Elige un color y toca las
                pegatinas. Si usas otro agarre, cambia los centros.
              </p>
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
                    <small>{entered.filter((sticker) => sticker === color).length}/9</small>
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
          <CubeNet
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
                  <p>{describeMove(next)}</p>
                </>
              ) : (
                <p>{total === 0 ? 'El cubo ya está resuelto.' : 'Cubo resuelto.'}</p>
              )}
            </div>
            {total > 0 && (
              <>
                <p>Haz cada giro en tu cubo y avanza en el dibujo.</p>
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
            <p>
              Lee cada cara mirándola de frente. La primera fila de la cara superior toca la
              trasera. La primera fila de la inferior toca la frontal.
            </p>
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
    </section>
  );
}
