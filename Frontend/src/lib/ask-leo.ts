const EVENT = "ask-leo";

/** Opens Leo's chat, which lives in the layout, with a question typed in. */
export function askLeo(question: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: question }));
}

export function onAskLeo(listener: (question: string) => void) {
  const handle = (e: Event) => listener((e as CustomEvent<string>).detail);
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
