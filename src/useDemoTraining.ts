import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { caseGroupsByEvent, getPracticeCase } from '../shared/case-practice.js';
import type { EventId, Penalty } from './types';
import { useCaseSelection } from './useCaseSelection';
import { useTimer } from './useTimer';

type GenerateScramble = (event: EventId, signal: AbortSignal) => Promise<string>;

/** A public training session keeps just the current attempt in memory. */
export function useDemoTraining(
  generateScramble: GenerateScramble,
  keyboardScope?: RefObject<HTMLElement | null>,
) {
  const [linkedCase] = useState(() =>
    getPracticeCase(new URLSearchParams(window.location.search).get('caso')),
  );
  const [event, setEvent] = useState<EventId>(linkedCase?.event ?? '333');
  const [byCase, setByCase] = useState(!!linkedCase);
  const { casePractice, selectCase, setShowingAlgorithm } = useCaseSelection(
    event,
    byCase,
    linkedCase?.id,
  );
  const [scramble, setScramble] = useState<string | null>(null);
  const [generating, setGenerating] = useState(true);
  const [error, setError] = useState('');
  const [inspection, setInspection] = useState(false);
  const [result, setResult] = useState<{ timeCs: number; penalty: Penalty } | null>(null);
  const request = useRef<AbortController | null>(null);
  const alg = casePractice?.preparation ?? scramble;
  const loading = !byCase && generating;
  const timer = useTimer({
    disabled: loading || !alg,
    inspection,
    onFinish: (timeCs, penalty) => setResult({ timeCs, penalty }),
    keyboardScope,
  });
  const resetTimer = timer.reset;
  const cancel = useCallback(() => {
    resetTimer();
    setResult(null);
    setShowingAlgorithm(false);
  }, [resetTimer, setShowingAlgorithm]);
  const generate = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setGenerating(true);
    setError('');
    setScramble(null);
    cancel();
    try {
      const next = await generateScramble(event, controller.signal);
      if (!controller.signal.aborted) setScramble(next);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo generar la mezcla.');
    } finally {
      if (!controller.signal.aborted) setGenerating(false);
    }
  }, [event, cancel, generateScramble]);

  useEffect(() => {
    if (byCase) return;
    void generate();
    return () => request.current?.abort();
  }, [byCase, generate]);

  const restart = useCallback(() => {
    if (byCase) cancel();
    else void generate();
  }, [byCase, cancel, generate]);

  function changeSetup() {
    request.current?.abort();
    cancel();
    setScramble(null);
    setError('');
    setGenerating(true);
  }

  function chooseEvent(next: EventId) {
    if (timer.active || next === event) return;
    changeSetup();
    if (!caseGroupsByEvent[next].length) setByCase(false);
    setEvent(next);
  }

  function chooseMode(nextByCase: boolean) {
    if (timer.active || byCase === nextByCase) return;
    changeSetup();
    setByCase(nextByCase);
  }

  function chooseCase(id: string) {
    if (!timer.active && selectCase(id)) cancel();
  }

  return {
    event,
    chooseEvent,
    casePractice,
    chooseMode,
    chooseCase,
    setShowingAlgorithm,
    alg,
    loading,
    error,
    inspection,
    setInspection,
    result,
    restart,
    timer: { ...timer, reset: cancel },
  };
}
