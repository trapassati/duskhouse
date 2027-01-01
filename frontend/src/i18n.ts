import type { Condition } from "./model";

const en = {
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  night: "Good night",
  lights: (n: number) => (n === 0 ? "All the lights are off." : n === 1 ? "1 light is on." : `${n} lights are on.`),
  outside: "Outside",
  menu: "Home Assistant menu",
  settings: "Settings",
  close: "Close",
  useHome: "Use as home page",
  dropHome: "Stop using as home page",
  homeHint: "When you open Home Assistant you will see Duskhouse first.",
  homeDone: "Done. Home Assistant now opens here, on all your devices.",
  homeError: "Home Assistant did not save the choice. Try again.",
  effects: "Weather effects",
  effectsHint: "Try an effect. It lasts until you close Duskhouse.",
  live: "Real weather",
  condition: {
    clear: "Clear",
    cloudy: "Cloudy",
    rain: "Rain",
    storm: "Storm",
    snow: "Snow",
    fog: "Fog",
    wind: "Wind",
    partly: "Partly cloudy",
  } satisfies Record<Condition, string>,
};

export type Strings = typeof en;

const it: Strings = {
  morning: "Buongiorno",
  afternoon: "Buon pomeriggio",
  evening: "Buonasera",
  night: "Buonanotte",
  lights: (n) => (n === 0 ? "Le luci sono tutte spente." : n === 1 ? "1 luce accesa." : `${n} luci accese.`),
  outside: "Fuori",
  menu: "Menu di Home Assistant",
  settings: "Impostazioni",
  close: "Chiudi",
  useHome: "Usa come pagina iniziale",
  dropHome: "Togli da pagina iniziale",
  homeHint: "Quando apri Home Assistant vedrai subito Duskhouse.",
  homeDone: "Fatto. Home Assistant ora si apre qui, su tutti i tuoi dispositivi.",
  homeError: "Home Assistant non ha salvato la scelta. Riprova.",
  effects: "Effetti del meteo",
  effectsHint: "Prova un effetto. Resta finché non chiudi Duskhouse.",
  live: "Meteo reale",
  condition: {
    clear: "Sereno",
    cloudy: "Nuvoloso",
    rain: "Pioggia",
    storm: "Temporale",
    snow: "Neve",
    fog: "Nebbia",
    wind: "Vento",
    partly: "Variabile",
  },
};

export const stringsFor = (language: string): Strings => (language.startsWith("it") ? it : en);
