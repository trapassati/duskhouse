import "./main";
import { pretendHome } from "./pretend";

const query = new URLSearchParams(location.search);
const hass = pretendHome(query.get("lang") ?? navigator.language, (hass) => setTimeout(() => Object.assign(panel, { hass }), 120));
// The guide opens by itself only when asked, with ?first.
if (!query.has("first")) void hass.callWS({ type: "duskhouse/rooms/save", config: { entities: {} } });
const weather = query.get("weather");
if (weather) hass.states["weather.home"].state = weather;
const temperature = query.get("temperature");
if (temperature) hass.states["sensor.garden"].state = temperature;
const sun = query.get("sun");
if (sun) hass.states["sun.sun"].attributes.elevation = Number(sun);

// Such as ?set=binary_sensor.leak:on
for (const pair of query.getAll("set")) {
  const [id, state] = pair.split(":");
  hass.states[id].state = state;
}

const config = {
  outdoor_temperature: "sensor.garden",
  gate: query.has("nogate") ? undefined : "cover.gate",
  pedestrian_gate: "lock.intercom",
};

const panel = document.createElement("duskhouse-panel");
Object.assign(panel, { hass, narrow: innerWidth < 870, panel: { config } });
document.body.append(panel);
