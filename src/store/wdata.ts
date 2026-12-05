import { useCallback } from 'react';
import { mutate, useData } from './store';
import { WidgetInst } from './schema';

export function useWData<T>(id: string, init: T): readonly [T, (p: T | ((t: T) => T)) => void] {
  const v = useData((d) => d.wdata[id] as T | undefined) ?? init;
  const set = useCallback((p: T | ((t: T) => T)) => mutate((d) => {
    const cur = (d.wdata[id] as T | undefined) ?? init;
    const next = typeof p === 'function' ? (p as (t: T) => T)(cur) : p;
    return { ...d, wdata: { ...d.wdata, [id]: next } };
  }), [id, init]);
  return [v, set] as const;
}
export const isPreview = (inst: WidgetInst) => inst.id === 'preview';
export const useInit = <T,>(inst: WidgetInst, empty: T, sample: T): T => (isPreview(inst) ? sample : empty);
