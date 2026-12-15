import catalog from './catalog.json';
export const languages = ['en','ar','ru','uk','es','pt','fr','de'] as const;
export type UiLanguage = typeof languages[number];
let language: UiLanguage = 'en';
const listeners = new Set<() => void>();
export const getUiLanguage = () => language;
export const subscribeUiLanguage = (listener: () => void) => {listeners.add(listener);return () => {listeners.delete(listener);};};
export function setUiLanguage(value: string | undefined) {const next = languages.includes(value as UiLanguage) ? value as UiLanguage : 'en';if(next!==language){language=next;listeners.forEach(listener=>listener());}}
export function translateUI(value: string) {if(language==='en')return value;return (catalog as Record<string,Partial<Record<UiLanguage,string>>>)[value]?.[language] || value;}
export function directionalIcon(value: string) {if(language!=='ar')return value;return ({'chevron-left':'chevron-right','chevron-right':'chevron-left','arrow-left':'arrow-right','arrow-right':'arrow-left'} as Record<string,string>)[value] || value;}
