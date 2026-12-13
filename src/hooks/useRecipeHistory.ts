import { useCallback, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PRESET_ID,
  cloneRecipe,
  getPresetById,
} from '../engine/presets';
import type { AsciiRecipe, PresetId } from '../engine/types';

const MAX_HISTORY = 40;
const EDIT_COALESCE_MS = 300;

export interface RecipeHistoryState {
  activePresetId: PresetId;
  recipe: AsciiRecipe;
  isModified: boolean;
  canUndo: boolean;
  canRedo: boolean;
  updateRecipe: (updater: (prev: AsciiRecipe) => AsciiRecipe) => void;
  selectPreset: (id: PresetId) => void;
  resetActivePreset: () => void;
  undo: () => void;
  redo: () => void;
}

/**
 * Manages the active ASCII recipe, preset selection, and bounded undo/redo history
 * with 300 ms coalescing so continuous slider drags collapse into one history step.
 */
export function useRecipeHistory(
  initialPresetId: PresetId = DEFAULT_PRESET_ID
): RecipeHistoryState {
  const [activePresetId, setActivePresetId] = useState<PresetId>(initialPresetId);
  const [recipe, setRecipe] = useState<AsciiRecipe>(() =>
    cloneRecipe(getPresetById(initialPresetId).recipe)
  );
  const [past, setPast] = useState<AsciiRecipe[]>([]);
  const [future, setFuture] = useState<AsciiRecipe[]>([]);

  const recipeRef = useRef(recipe);
  const lastEditAtRef = useRef(0);
  recipeRef.current = recipe;

  const isModified = useMemo(() => {
    const base = getPresetById(activePresetId).recipe;
    return JSON.stringify(recipe) !== JSON.stringify(base);
  }, [activePresetId, recipe]);

  const updateRecipe = useCallback(
    (updater: (prev: AsciiRecipe) => AsciiRecipe) => {
      const current = recipeRef.current;
      const next = updater(current);
      if (JSON.stringify(next) === JSON.stringify(current)) return;

      const now = performance.now();
      if (now - lastEditAtRef.current > EDIT_COALESCE_MS) {
        setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)]);
        setFuture([]);
      }
      lastEditAtRef.current = now;
      setRecipe(next);
    },
    []
  );

  const selectPreset = useCallback((id: PresetId) => {
    const preset = getPresetById(id);
    const next = cloneRecipe(preset.recipe);
    const current = recipeRef.current;
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)]);
      setFuture([]);
    }
    lastEditAtRef.current = 0;
    setActivePresetId(preset.id);
    setRecipe(next);
  }, []);

  const resetActivePreset = useCallback(() => {
    const preset = getPresetById(activePresetId);
    const next = cloneRecipe(preset.recipe);
    const current = recipeRef.current;
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)]);
      setFuture([]);
    }
    lastEditAtRef.current = 0;
    setRecipe(next);
  }, [activePresetId]);

  const undo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [
        cloneRecipe(recipeRef.current),
        ...f.slice(0, MAX_HISTORY - 1),
      ]);
      lastEditAtRef.current = 0;
      setRecipe(previous);
      return prev.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [
        ...p.slice(-(MAX_HISTORY - 1)),
        cloneRecipe(recipeRef.current),
      ]);
      lastEditAtRef.current = 0;
      setRecipe(next);
      return prev.slice(1);
    });
  }, []);

  return {
    activePresetId,
    recipe,
    isModified,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    updateRecipe,
    selectPreset,
    resetActivePreset,
    undo,
    redo,
  };
}
