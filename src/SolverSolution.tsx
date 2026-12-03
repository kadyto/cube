import { ArrowLeft, ArrowRight } from 'lucide-react';

export default function SolverSolution({
  moves,
  step,
  description,
  puzzle,
  editLabel,
  onStep,
  onEdit,
}: {
  moves: string[];
  step: number;
  description: string;
  puzzle: string;
  editLabel: string;
  onStep: (step: number) => void;
  onEdit: () => void;
}) {
  const next = moves[step];
  const total = moves.length;
  return (
    <section className="solver-panel solver-controls" aria-labelledby="solver-controls-title">
      <h2 id="solver-controls-title">Solución</h2>
      <div className="solver-current" role="status">
        {next ? (
          <>
            <strong className="solver-move">{next}</strong>
            <p>{description}</p>
          </>
        ) : (
          <p>{total === 0 ? 'La posición ya está resuelta.' : `${puzzle} resuelto.`}</p>
        )}
      </div>
      {total > 0 && (
        <>
          <p>Haz cada giro y avanza en el dibujo.</p>
          <div className="solver-actions">
            <button
              type="button"
              className="solver-button solver-secondary"
              disabled={step === 0}
              onClick={() => onStep(step - 1)}
            >
              <ArrowLeft size={16} /> Giro anterior
            </button>
            <button
              type="button"
              className="solver-button"
              disabled={step === total}
              onClick={() => onStep(step + 1)}
            >
              Siguiente giro <ArrowRight size={16} />
            </button>
          </div>
          <ol className="solver-moves" role="list" aria-label="Secuencia de giros">
            {moves.map((move, index) => (
              <li
                key={index}
                aria-current={index === step ? 'step' : undefined}
                data-done={index < step || undefined}
              >
                {move}
              </li>
            ))}
          </ol>
        </>
      )}
      <button type="button" className="solver-button solver-secondary" onClick={onEdit}>
        {editLabel}
      </button>
    </section>
  );
}
