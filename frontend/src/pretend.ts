import type { EntityEntry, EntityState, Hass } from "./types";

/** A pretend home, for development and tests. No real device is involved. */
export function pretendHome(language = "en"): Hass {
  const states: Record<string, EntityState> = {};
  const entities: Record<string, EntityEntry> = {};
  const add = (entity_id: string, state: string, attributes = {}, entry: Partial<EntityEntry> = {}) => {
    states[entity_id] = { entity_id, state, attributes };
    entities[entity_id] = { entity_id, ...entry };
  };
  add("light.ceiling", "off", {}, { area_id: "living" });
  add("light.floor_lamp", "on", { brightness: 166, rgb_color: [255, 180, 92] }, { area_id: "living" });
  add("light.worktop", "on", { brightness: 217, rgb_color: [255, 240, 220] }, { device_id: "worktop" });
  add("light.table", "on", { brightness: 178 }, { area_id: "kitchen" });
  add("light.bedside", "off", {}, { area_id: "bedroom" });
  add("light.desk", "off", {}, { area_id: "study" });
  add("light.porch", "on", { brightness: 120 });
  add("weather.home", "rainy", { temperature: 11, temperature_unit: "°C" });
  add("sensor.garden", "9.8", { unit_of_measurement: "°C" });
  add("sun.sun", "below_horizon", { elevation: 1 });
  const stored: Record<string, unknown> = {};
  return {
    states,
    entities,
    devices: { worktop: { area_id: "kitchen" } },
    areas: Object.fromEntries(
      [
        ["living", "Living room"],
        ["kitchen", "Kitchen"],
        ["bedroom", "Bedroom"],
        ["study", "Study"],
      ].map(([area_id, name]) => [area_id, { area_id, name }]),
    ),
    language,
    config: { unit_system: { temperature: "°C" } },
    async callWS<T>(message: Record<string, unknown>): Promise<T> {
      const key = String(message.key);
      if (message.type === "frontend/set_user_data") stored[key] = message.value;
      return { value: stored[key] ?? null } as T;
    },
  };
}
