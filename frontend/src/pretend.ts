import type { EntityEntry, EntityState, Hass } from "./types";

/** A pretend home, for development and tests. No real device is involved. */
export function pretendHome(language = "en", onChange?: (hass: Hass) => void): Hass {
  const states: Record<string, EntityState> = {};
  const entities: Record<string, EntityEntry> = {};
  const add = (entity_id: string, state: string, attributes = {}, entry: Partial<EntityEntry> = {}) => {
    states[entity_id] = { entity_id, state, attributes };
    entities[entity_id] = { entity_id, ...entry };
  };
  const color = ["color_temp", "rgb"];
  const white = ["color_temp"];
  add("light.ceiling", "off", { friendly_name: "Ceiling", supported_color_modes: ["brightness"] }, { area_id: "living" });
  add("light.floor_lamp", "on", { friendly_name: "Floor lamp", supported_color_modes: color, brightness: 166, rgb_color: [255, 180, 92] }, { area_id: "living" });
  add("light.worktop", "on", { friendly_name: "Worktop", supported_color_modes: white, brightness: 217, rgb_color: [255, 240, 220] }, { device_id: "worktop" });
  add("light.table", "on", { friendly_name: "Table", supported_color_modes: ["brightness"], brightness: 178 }, { area_id: "kitchen" });
  add("light.bedside", "off", { friendly_name: "Bedside", supported_color_modes: color }, { area_id: "bedroom" });
  add("light.desk", "off", { friendly_name: "Desk", supported_color_modes: ["onoff"] }, { area_id: "study" });
  add("light.porch", "on", { friendly_name: "Porch", supported_color_modes: ["brightness"], brightness: 120 });
  add("climate.bedroom", "heat", { current_temperature: 19.6 }, { area_id: "bedroom" });
  add("climate.bathroom", "heat", { current_temperature: 22.3 }, { area_id: "bathroom" });
  add("sensor.living", "21.4");
  add("weather.home", "rainy", { temperature: 11, temperature_unit: "°C" });
  add("sensor.garden", "9.8", { unit_of_measurement: "°C" });
  add("sun.sun", "below_horizon", { elevation: 1 });
  const stored: Record<string, unknown> = {};
  const hass: Hass = {
    states,
    entities,
    devices: { worktop: { area_id: "kitchen" } },
    areas: Object.fromEntries(
      [
        ["living", "Living room"],
        ["kitchen", "Kitchen"],
        ["bedroom", "Bedroom"],
        ["study", "Study"],
        ["bathroom", "Bathroom"],
      ].map(([area_id, name]) => [
        area_id,
        { area_id, name, temperature_entity_id: area_id === "living" ? "sensor.living" : null },
      ]),
    ),
    language,
    user: { is_admin: true },
    config: { unit_system: { temperature: "°C" } },
    async callWS<T>(message: Record<string, unknown>): Promise<T> {
      const key = String(message.key);
      if (message.type === "frontend/set_user_data") stored[key] = message.value;
      return { value: stored[key] ?? null } as T;
    },
    async callService(_domain, service, data = {}, target) {
      const next = { ...hass.states };
      for (const id of target?.entity_id ?? []) {
        const light = next[id];
        const attributes = { ...light.attributes };
        if (typeof data.brightness_pct === "number") attributes.brightness = Math.round(data.brightness_pct * 2.55);
        if (data.rgb_color) attributes.rgb_color = data.rgb_color;
        next[id] = { ...light, state: service === "turn_on" ? "on" : "off", attributes };
      }
      hass.states = next;
      onChange?.(hass);
    },
  };
  return hass;
}
