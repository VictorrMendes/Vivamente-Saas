"use client";

import { useEffect, useSyncExternalStore } from "react";

// O topo fica no layout e só conhece a URL; quem sabe que o perfil não existe é a tela de não encontrado.
let missing = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function setMissing(value: boolean) {
  missing = value;
  listeners.forEach((listener) => listener());
}

export const useProfileMissing = () => useSyncExternalStore(subscribe, () => missing, () => false);

export function MissingProfile() {
  useEffect(() => {
    setMissing(true);
    return () => setMissing(false);
  }, []);
  return null;
}
