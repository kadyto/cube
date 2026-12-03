import { useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import { Grouping } from 'cubing/alg';
import { colorNames, colors, CubeInputError, type Color, type Face } from '../shared/cube-solver';
import {
  solveSquare1,
  square1Layer,
  square1Pieces,
  square1Wedges,
  type Square1Move,
} from '../shared/square1';
import SolverSolution from './SolverSolution';

type Layer = 'U' | 'D';
type Scheme = Record<Face, Color>;
type DraftLayer = { pieces: number[]; turn: number };
const layers = ['U', 'D'] as const;
const layerNames = { U: 'Capa superior', D: 'Capa inferior' };
const defaultScheme: Scheme = {
  U: 'yellow',
  D: 'white',
  F: 'red',
  R: 'green',
  B: 'orange',
  L: 'blue',
};
const emptyLayers = (): Record<Layer, DraftLayer> => ({
  U: { pieces: [], turn: 0 },
  D: { pieces: [], turn: 0 },
});
const widthOf = (id: number) => square1Pieces[id].wedges.length;

function Square1Face({
  layer,
  wedges,
  scheme,
  nextSlot,
}: {
  layer: Layer;
  wedges: (number | null)[];
  scheme: Scheme;
  nextSlot?: number;
}) {
  const point = (slot: number, radius: number) => {
    const angle = ((30 * slot + (layer === 'U' ? 105 : 75)) * Math.PI) / 180;
    return `${90 + Math.cos(angle) * radius},${90 + Math.sin(angle) * radius}`;
  };
  return (
    <figure className="sq1-face" data-layer={layer}>
      <figcaption>{layer === 'U' ? 'Vista desde arriba' : 'Vista desde abajo'}</figcaption>
      <svg viewBox="0 0 180 180" role="img" aria-label={layerNames[layer]}>
        <circle cx="90" cy="90" r="55" className="sq1-guide" />
        {wedges.map((id, slot) => {
          if (id === null) return null;
          const { piece, part } = square1Wedges[id];
          if (part > 0) return null;
          const { sides, pole } = square1Pieces[piece];
          const radii = sides.length === 2 ? [54, 74, 54] : [54, 54];
          const border = radii.map((radius, step) => point(slot + step, radius));
          return (
            <g key={id} data-slot={slot} data-piece={piece} className="sq1-tile">
              <polygon data-color={scheme[pole]} points={['90,90', ...border].join(' ')} />
              {sides.map((face, i) => (
                <polygon
                  key={face}
                  data-color={scheme[face]}
                  points={[
                    border[i],
                    border[i + 1],
                    point(slot + i + 1, radii[i + 1] + 8),
                    point(slot + i, radii[i] + 8),
                  ].join(' ')}
                />
              ))}
            </g>
          );
        })}
        <polyline points={`${point(0, 85)} ${point(6, 85)}`} className="sq1-cut" />
        {nextSlot !== undefined && (
          <polygon
            points={[
              point(nextSlot, 66),
              point(nextSlot - 0.2, 80),
              point(nextSlot + 0.2, 80),
            ].join(' ')}
            className="sq1-next"
          />
        )}
      </svg>
      <span>Frente</span>
    </figure>
  );
}

function describeSquare1(move?: Square1Move) {
  if (!move) return '';
  if (!(move instanceof Grouping)) return 'Gira 180° la mitad derecha por la línea del corte.';
  const turns = move.experimentalAsSquare1Tuple();
  return (
    turns
      ?.map(({ amount }, i) => {
        if (amount === 0) return '';
        const direction = amount > 0 ? 'horario' : 'antihorario';
        const view = i === 0 ? 'arriba' : 'abajo';
        return `Gira la capa ${i === 0 ? 'superior' : 'inferior'} ${Math.abs(amount) * 30}° en sentido ${direction}, mirando desde ${view}.`;
      })
      .filter(Boolean)
      .join(' ') ?? ''
  );
}

export default function Square1Solver() {
  const [draft, setDraft] = useState(emptyLayers);
  const [layer, setLayer] = useState<Layer>('U');
  const [scheme, setScheme] = useState(defaultScheme);
  const [flipped, setFlipped] = useState(false);
  const [solution, setSolution] = useState<Awaited<ReturnType<typeof solveSquare1>> | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const used = new Set([...draft.U.pieces, ...draft.D.pieces]);
  const filled = (side: Layer) => draft[side].pieces.reduce((sum, id) => sum + widthOf(id), 0);
  const position = {
    wedges: layers.flatMap((side) => square1Layer(draft[side].pieces, draft[side].turn)),
    flipped,
  };
  const shown = solution?.states[step] ?? position;

  function updateLayer(next: DraftLayer) {
    setDraft({ ...draft, [layer]: next });
    setError('');
  }

  function addPiece(id: number) {
    updateLayer({ ...draft[layer], pieces: [...draft[layer].pieces, id] });
    if (layer === 'U' && filled('U') + widthOf(id) === 12 && filled('D') < 12) setLayer('D');
  }

  function changeColor(face: Face, color: Color) {
    const previous = (Object.keys(scheme) as Face[]).find((side) => scheme[side] === color)!;
    setScheme({ ...scheme, [previous]: scheme[face], [face]: color });
  }

  function reset() {
    setDraft(emptyLayers());
    setLayer('U');
    setFlipped(false);
    setError('');
  }

  async function calculate() {
    setBusy(true);
    setError('');
    try {
      setSolution(await solveSquare1(position));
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
  }

  return (
    <div className="solver-layout">
      <section className="solver-panel solver-board" aria-labelledby="solver-board-title">
        <div className="solver-board-heading">
          <h2 id="solver-board-title">{solution ? 'Estado' : 'Piezas y forma'}</h2>
          <span className="solver-count">
            {solution ? `Giro ${step} de ${solution.moves.length}` : `${used.size} de 16 piezas`}
          </span>
        </div>
        {!solution && (
          <>
            <p>
              Mantén el {colorNames[scheme.F].toLowerCase()} de la mitad fija de la franja central
              delante. Empieza por la pieza que señala la flecha y copia cada capa en sentido
              horario, mirándola desde fuera.
            </p>
            <div className="sq1-layer-tabs" role="group" aria-label="Capa que estás copiando">
              {layers.map((side) => (
                <button
                  key={side}
                  type="button"
                  className="solver-brush"
                  aria-pressed={side === layer}
                  disabled={busy}
                  onClick={() => setLayer(side)}
                >
                  {layerNames[side]}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="sq1-diagrams" role="group" aria-label="Dibujo del puzzle">
          {layers.map((side, i) => (
            <Square1Face
              key={side}
              layer={side}
              wedges={shown.wedges.slice(i * 12, (i + 1) * 12)}
              scheme={scheme}
              nextSlot={
                !solution && layer === side && filled(side) < 12
                  ? (draft[side].turn + filled(side)) % 12
                  : undefined
              }
            />
          ))}
        </div>
        <div
          className="sq1-belt"
          role="img"
          aria-label={`Franja central ${shown.flipped ? 'girada' : 'alineada'}`}
        >
          <span data-color={scheme.F} />
          <span data-color={scheme[shown.flipped ? 'B' : 'F']} />
        </div>
        {!solution && (
          <>
            <div className="sq1-layer-actions solver-actions">
              {[-1, 1].map((turn) => (
                <button
                  key={turn}
                  type="button"
                  className="solver-button solver-secondary"
                  aria-label={`Ajustar ${layerNames[layer].toLowerCase()} ${turn < 0 ? '−' : '+'}30°`}
                  disabled={busy}
                  onClick={() =>
                    updateLayer({ ...draft[layer], turn: (draft[layer].turn + turn + 12) % 12 })
                  }
                >
                  {turn < 0 ? '−' : '+'}30°
                </button>
              ))}
              <button
                type="button"
                className="solver-button solver-secondary"
                disabled={busy || draft[layer].pieces.length === 0}
                onClick={() =>
                  updateLayer({ ...draft[layer], pieces: draft[layer].pieces.slice(0, -1) })
                }
              >
                <Undo2 size={16} /> Quitar última pieza
              </button>
            </div>
            {[
              ['Aristas', 1],
              ['Esquinas', 2],
            ].map(([label, width]) => (
              <div className="sq1-piece-group" key={label}>
                <h3>{label}</h3>
                <div className="sq1-pieces" role="group" aria-label={String(label)}>
                  {square1Pieces.map(({ pole, sides }, id) => {
                    if (sides.length !== width) return null;
                    const pieceColors = [pole, ...sides].map((face) => scheme[face]);
                    return (
                      <button
                        key={id}
                        type="button"
                        className="solver-brush"
                        data-piece={id}
                        disabled={busy || used.has(id) || filled(layer) + sides.length > 12}
                        aria-label={pieceColors.map((color) => colorNames[color]).join(', ')}
                        onClick={() => addPiece(id)}
                      >
                        {pieceColors.map((color) => (
                          <span key={color} className="solver-swatch" data-color={color} />
                        ))}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </section>
      {solution ? (
        <SolverSolution
          moves={solution.moves.map(String)}
          step={step}
          description={describeSquare1(solution.moves[step])}
          puzzle="Square-1"
          editLabel="Editar posición"
          onStep={setStep}
          onEdit={() => setSolution(null)}
        />
      ) : (
        <section className="solver-panel solver-controls" aria-labelledby="solver-controls-title">
          <h2 id="solver-controls-title">Franja central</h2>
          <p>Indica el color de la pegatina derecha que queda visible de frente.</p>
          <div className="sq1-layer-tabs" role="group" aria-label="Posición de la franja central">
            {[false, true].map((turned) => (
              <button
                key={String(turned)}
                type="button"
                className="solver-brush"
                aria-pressed={flipped === turned}
                disabled={busy}
                onClick={() => {
                  setFlipped(turned);
                  setError('');
                }}
              >
                <span className="solver-swatch" data-color={scheme[turned ? 'B' : 'F']} />
                {turned ? 'Girada' : 'Alineada'}
              </button>
            ))}
          </div>
          <p>Usa −30° o +30° para ajustar el dibujo a la orientación de tu capa.</p>
          <details className="sq1-scheme">
            <summary>Cambiar esquema de colores</summary>
            <div className="solver-face-picker sq1-colors">
              {Object.entries({
                U: 'Arriba',
                D: 'Abajo',
                F: 'Frente',
                B: 'Detrás',
                L: 'Izquierda',
                R: 'Derecha',
              }).map(([face, name]) => (
                <label key={face}>
                  {name}
                  <select
                    disabled={busy}
                    value={scheme[face as Face]}
                    onChange={(e) => changeColor(face as Face, e.target.value as Color)}
                  >
                    {colors.map((color) => (
                      <option key={color} value={color}>
                        {colorNames[color]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </details>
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
              <RotateCcw size={16} /> Reiniciar posición
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
