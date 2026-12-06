import {
  caseGroupNames,
  caseGroups,
  caseGroupsByEvent,
  getCaseOrientation,
} from '../shared/case-practice.js';
import { EVENTS } from '../shared/domain.js';
import { SkewbNotation } from './TrainingWidgets';
import type { useCaseSelection } from './useCaseSelection';
import type { EventId } from './types';
import './case-practice.css';

type CaseSelection = ReturnType<typeof useCaseSelection>;
type Group = keyof typeof caseGroups;
const setupNotes: Partial<Record<Group, string>> = {
  f2l: ' Practica el par de la ranura delantera derecha.',
  eg1: ' La barra de la capa inferior queda delante.',
  l4e: ' Las dos aristas laterales de la base forman la V.',
  'skewb-si': ' Termina con las esquinas inferiores y el centro amarillo resueltos.',
};

export function PracticeMode({
  event,
  byCase,
  disabled,
  onChange,
}: {
  event: EventId;
  byCase: boolean;
  disabled: boolean;
  onChange: (byCase: boolean) => void;
}) {
  if (!caseGroupsByEvent[event].length) return null;
  return (
    <div className="case-practice-mode" role="group" aria-label="Modo de práctica">
      <button
        type="button"
        disabled={disabled}
        aria-pressed={!byCase}
        onClick={() => onChange(false)}
      >
        Mezcla completa
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={byCase}
        onClick={() => onChange(true)}
      >
        Por casos
      </button>
    </div>
  );
}

export function CaseSetup({
  practice,
  disabled,
  onChooseCase,
  onShowAlgorithm,
}: {
  practice: NonNullable<CaseSelection['casePractice']>;
  disabled: boolean;
  onChooseCase: (id: string) => void;
  onShowAlgorithm: (visible: boolean) => void;
}) {
  const { entry, preparation, showingAlgorithm } = practice;
  const { event, group } = entry;
  const puzzle = event === '333' || event === '222' ? 'cubo' : EVENTS[event].name;
  return (
    <section className="panel case-setup">
      <CaseSelectors entry={entry} disabled={disabled} onChooseCase={onChooseCase} />
      <h2>Prepara el caso</h2>
      <p className="case-orientation">
        Resuelve el {puzzle} y colócalo con {getCaseOrientation(event)}. Aplica estos movimientos.
        {setupNotes[group]}
      </p>
      {event === 'skewb' && (
        <details className="help">
          <summary>Cómo se leen los giros</summary>
          <SkewbNotation />
          <p>
            <b>y</b> pone la derecha delante, <b>y′</b> pone la izquierda y <b>y2</b> pone la
            trasera. Conserva el blanco arriba en esos giros de todo el Skewb.
          </p>
        </details>
      )}
      <div className="case-sequence" role="group" aria-label="Preparación del caso">
        <code>{preparation}</code>
      </div>
      <button
        className="text-button"
        type="button"
        disabled={disabled}
        aria-expanded={showingAlgorithm}
        onClick={() => onShowAlgorithm(!showingAlgorithm)}
      >
        {showingAlgorithm ? 'Ocultar algoritmo' : 'Ver algoritmo'}
      </button>
      {showingAlgorithm && (
        <div className="case-sequence" role="group" aria-label="Algoritmo del caso">
          <code>{entry.algorithm}</code>
        </div>
      )}
    </section>
  );
}

export function CaseSelectors({
  entry,
  disabled = false,
  onChooseCase,
}: {
  entry: NonNullable<CaseSelection['casePractice']>['entry'];
  disabled?: boolean;
  onChooseCase: (id: string) => void;
}) {
  return (
    <div className="case-selectors">
      <label>
        Grupo
        <select
          value={entry.group}
          disabled={disabled}
          onChange={(event) => onChooseCase(caseGroups[event.target.value as Group][0].id)}
        >
          {caseGroupsByEvent[entry.event].map((id) => (
            <option key={id} value={id}>
              {caseGroupNames[id]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Caso
        <select
          value={entry.id}
          disabled={disabled}
          onChange={(event) => onChooseCase(event.target.value)}
        >
          {caseGroups[entry.group].map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
