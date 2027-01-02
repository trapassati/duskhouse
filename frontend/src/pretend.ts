import type { EntityEntry, EntityState, Hass } from "./types";

/** Rooms as people often write them: one by section, one by heading, one by card. */
export const pretendDashboard = {
  views: [
    {
      title: "Home",
      sections: [
        {
          cards: [
            { type: "heading", heading: "Living room" },
            { type: "tile", entity: "light.ceiling" },
            { type: "heading", heading: "Porch \u{1F33F}" },
            { type: "tile", entity: "light.porch", tap_action: { target: { entity_id: "light.desk" } } },
          ],
        },
        { title: "Lights", cards: [{ type: "entities", title: "Study", entities: ["light.desk"] }] },
      ],
    },
    { title: "Bedroom", cards: [{ type: "vertical-stack", cards: [{ type: "light", entity: "light.bedside" }] }] },
    { title: "Lights", cards: [{ type: "entities", entities: [{ entity: "light.table" }] }] },
  ],
};

export const pretendSources = [
  { type: "grid", stat_energy_from: "sensor.meter_in", stat_energy_to: "sensor.meter_out", stat_rate: "sensor.grid_power" },
  { type: "solar", stat_energy_from: "sensor.sun_energy", stat_rate: "sensor.sun_power" },
  {
    type: "battery",
    stat_energy_from: "sensor.battery_out",
    stat_energy_to: "sensor.battery_in",
    stat_rate: "sensor.battery_power",
    stat_soc: "sensor.battery_charge",
  },
];

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const hourOf = (time: number) => new Date(time).getHours() + new Date(time).getMinutes() / 60;
/** How the air of the living room goes in a day. */
const pretendWaves: Record<string, (hour: number) => number> = {
  "sensor.living": (hour) => 20.3 + 1.3 * Math.sin(((hour - 12) / 24) * 2 * Math.PI),
  "sensor.living_humidity": (hour) => 51 + 6 * Math.cos((hour / 24) * 2 * Math.PI),
  "sensor.living_co2": (hour) => 620 + (hour > 17 ? (hour - 17) * 520 : hour < 2 ? 900 - hour * 400 : hour > 7 && hour < 9 ? 380 : 0),
};

const SKIES = ["partlycloudy", "partlycloudy", "cloudy", "cloudy", "rainy", "rainy", "pouring", "rainy", "cloudy", "cloudy", "partlycloudy", "sunny"];
/** From the hour under way, or from today. */
function pretendForecast(hourly: boolean) {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  return Array.from({ length: hourly ? 48 : 7 }, (_, i) => {
    const at = new Date(start);
    if (hourly) at.setHours(start.getHours() + i);
    else at.setDate(start.getDate() + i);
    const condition = hourly ? SKIES[Math.floor(i / 2) % 12] : ["rainy", "cloudy", "partlycloudy", "sunny", "sunny", "snowy", "windy"][i];
    return {
      datetime: at.toISOString(),
      condition,
      temperature: hourly ? Math.round(60 + 40 * Math.sin(((at.getHours() - 9) / 12) * Math.PI)) / 10 : [10, 9, 11, 12, 10, 3, 6][i],
      templow: hourly ? undefined : [2, 3, 1, -1, -2, -3, 0][i],
      precipitation_probability: ["rainy", "pouring", "snowy"].includes(condition) ? 70 : 0,
    };
  });
}

/** A pretend home, for development and tests. No real device is involved. */
const pretendPhones = [
  { id: "one", name: "Anna's phone", groups: ["danger", "air"] },
  { id: "two", name: "Marco's phone", groups: ["danger"] },
  { id: "three", name: "Living room tablet", groups: [] as string[] },
];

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
  const power = (id: string, value: string, unit = "W") => add(id, value, { unit_of_measurement: unit });
  power("sensor.grid_power", "0");
  power("sensor.sun_power", "0.04", "kW");
  power("sensor.battery_power", "600");
  power("sensor.battery_charge", "72", "%");
  const thermostat = (current_temperature: number, temperature: number, hvac_action: string) => ({
    friendly_name: "Radiator",
    supported_features: 1,
    hvac_modes: ["off", "heat", "auto"],
    min_temp: 7,
    max_temp: 30,
    target_temp_step: 0.5,
    current_temperature,
    temperature,
    hvac_action,
    preset_modes: ["none", "away"],
    preset_mode: "none",
  });
  add("climate.bedroom", "heat", thermostat(19.6, 19, "idle"), { area_id: "bedroom" });
  add("climate.bathroom", "heat", thermostat(22.3, 23, "heating"), { area_id: "bathroom" });
  add(
    "climate.air",
    "fan_only",
    {
      friendly_name: "Air",
      supported_features: 412,
      hvac_modes: ["off", "fan_only"],
      preset_modes: ["Smart", "Auto", "ManualHeatRecovery", "Night", "AwayHome", "Expulsion", "Intake", "Off"],
      preset_mode: "Smart",
      fan_modes: ["low", "medium", "high"],
      fan_mode: "medium",
      current_temperature: 20.4,
      current_humidity: 48,
    },
    { area_id: "bedroom", device_id: "air", platform: "ambientika" },
  );
  const part = (id: string, translation_key: string, state: string) =>
    add(id, state, {}, { device_id: "air", platform: "ambientika", translation_key });
  part("sensor.air_quality", "air_quality", "good");
  part("sensor.air_filter", "filter_status", "bad");
  part("button.air_filter", "filter_reset", "unknown");
  const sensor = (id: string, state: string, device_class: string, friendly_name: string, area_id: string) =>
    add(id, state, { device_class, friendly_name, state_class: id.startsWith("sensor.") ? "measurement" : undefined, unit_of_measurement: id.startsWith("sensor.") ? (device_class === "battery" ? "%" : "ppm") : undefined }, { area_id });
  sensor("sensor.living_co2", "1720", "carbon_dioxide", "Living room CO2", "living");
  sensor("sensor.motion_battery", "64", "battery", "Motion sensor", "study");
  sensor("binary_sensor.window", "off", "window", "Kitchen window", "kitchen");
  sensor("binary_sensor.balcony", "on", "door", "Balcony door", "living");
  sensor("binary_sensor.motion", "on", "motion", "Kitchen motion", "kitchen");
  sensor("binary_sensor.leak", "off", "moisture", "Sink", "kitchen");
  const cover = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M0 0h100v100H0z" fill="#F0A37E"/><circle cx="62" cy="40" r="24" fill="#FFE3C2"/><path d="M0 74q30-20 55-6t45-8v40H0z" fill="#8A4F9E"/></svg>')}`;
  add(
    "media_player.stereo",
    "playing",
    {
      friendly_name: "Stereo",
      supported_features: 1 | 4 | 8 | 16 | 32 | 128 | 256 | 2048 | 16384 | 131072,
      media_title: "Evening walk",
      media_artist: "The Porch Lights",
      entity_picture: cover,
      volume_level: 0.35,
      is_volume_muted: false,
      source: "Radio",
      source_list: ["Radio", "HDMI 1", "HDMI 2"],
    },
    { area_id: "living" },
  );
  add("media_player.tv", "off", { friendly_name: "TV", supported_features: 128 | 256 | 1024 }, { area_id: "bedroom" });
  add("media_player.gone", "unavailable", { friendly_name: "Old speaker", supported_features: 0 });
  add("scene.film", "unknown", { friendly_name: "Film" });
  add("lock.intercom", "locked", { supported_features: 0 }, { area_id: "living" });
  add("cover.shutter", "open", { friendly_name: "Shutter", device_class: "shutter", supported_features: 15, current_position: 60 }, { area_id: "bedroom" });
  add("cover.blind", "open", { friendly_name: "Blind", device_class: "blind", supported_features: 255, current_position: 100, current_tilt_position: 40 }, { area_id: "study" });
  add(
    "fan.desk",
    "on",
    { friendly_name: "Fan", supported_features: 63, percentage: 50, percentage_step: 25, preset_modes: ["auto", "sleep"], preset_mode: null, oscillating: true, direction: "forward" },
    { area_id: "study" },
  );
  const face = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#F2B48A"/><circle cx="32" cy="26" r="12" fill="#FFE3C8"/><path d="M10 64C10 46 20 41 32 41S54 46 54 64Z" fill="#5B3FA8"/><path d="M19 26C17 10 47 10 45 26C40 22 30 24 27 19C26 23 22 24 19 26Z" fill="#4A2A22"/></svg>')}`;
  add("person.alex", "home", { friendly_name: "Alex", entity_picture: face, device_trackers: ["device_tracker.alex"] });
  add("person.robin", "Office", { friendly_name: "Robin", device_trackers: ["device_tracker.robin"] });
  add("person.sam", "home", { friendly_name: "Sam", device_trackers: ["device_tracker.sam"] });
  add("person.broker", "unknown", { friendly_name: "Broker", device_trackers: [] });
  add("alarm_control_panel.home", "armed_night", { friendly_name: "Alarm", supported_features: 7, code_format: "number", code_arm_required: false });
  add("cover.gate", "closed", { supported_features: 11 });
  const view = (sky: string, ground: string, high = 180) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="${high}" viewBox="0 ${180 - high} 320 ${high}"><path d="M0 -90h320v270H0z" fill="${sky}"/><path d="M0 84l70-26 80 22 80-30 90 28v102H0z" fill="#3D4A9C"/><path d="M0 118h320v62H0z" fill="${ground}"/><path d="M130 118h60l60 62H70z" fill="#A7B1E4"/></svg>`)}#`;
  add("camera.driveway", "idle", { friendly_name: "Driveway", entity_picture: view("#6F7CCB", "#283272", 240) });
  add("camera.garden", "idle", { friendly_name: "Garden", entity_picture: view("#8792DA", "#2B3A6E") });
  add("sensor.living", "21.4", { device_class: "temperature", state_class: "measurement", unit_of_measurement: "°C" }, { area_id: "living", device_id: "station" });
  add("sensor.living_humidity", "52", { device_class: "humidity", state_class: "measurement", unit_of_measurement: "%" }, { area_id: "living", device_id: "station" });
  add("weather.home", "rainy", { temperature: 11, temperature_unit: "°C", apparent_temperature: 7, humidity: 84, wind_speed: 12, wind_speed_unit: "km/h", precipitation_unit: "mm", supported_features: 3 });
  add("sensor.garden", "9.8", { unit_of_measurement: "°C" });
  add("sun.sun", "below_horizon", { elevation: 1 });
  const stored: Record<string, unknown> = {};
  const hass: Hass = {
    states,
    entities,
    devices: { worktop: { area_id: "kitchen" }, air: {}, station: {} },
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
    panels: { ambientika: {} },
    formatEntityState: (state, value = state.state) => capital(value),
    formatEntityAttributeValue: (_state, _attribute, value) => capital(String(value)),
    config: { unit_system: { temperature: "°C" }, latitude: 45, longitude: 9 },
    async callWS<T>(message: Record<string, unknown>): Promise<T> {
      const key = String(message.key);
      if (message.type === "duskhouse/rooms/get") return (stored.rooms ?? null) as T;
      if (message.type === "duskhouse/scenes/get") return (stored.scenes ?? null) as T;
      if (message.type === "duskhouse/scenes/save") return (stored.scenes = message.config) as T;
      if (message.type === "duskhouse/notifications/get") return (stored.phones ?? pretendPhones) as T;
      if (message.type === "duskhouse/notifications/save") {
        const phones = (stored.phones ?? pretendPhones) as typeof pretendPhones;
        return (stored.phones = phones.map((phone) => (phone.id === message.phone ? { ...phone, groups: message.groups } : phone))) as T;
      }
      if (message.type === "duskhouse/notifications/test") return null as T;
      if (message.type === "duskhouse/gates/save") return null as T;
      if (message.type === "duskhouse/rooms/save") return (stored.rooms = message.config) as T;
      if (message.type === "config/entity_registry/list") return Object.values(hass.entities).map((entry) => ({ original_name: "Light", ...entry })) as never;
      if (message.type === "config/area_registry/create") {
        const area_id = String(message.name).toLowerCase();
        hass.areas = { ...hass.areas, [area_id]: { area_id, name: String(message.name) } };
        return { area_id } as T;
      }
      const registry = String(message.type).match(/^config\/(entity|device)_registry\/update$/)?.[1];
      if (registry) {
        const area_id = message.area_id as string | null;
        const id = String(message[`${registry}_id`]);
        if (registry === "entity") hass.entities = { ...hass.entities, [id]: { ...hass.entities[id], area_id } };
        else hass.devices = { ...hass.devices, [id]: { area_id } };
        onChange?.(hass);
        return null as T;
      }
      if (message.type === "energy/get_prefs") return { energy_sources: pretendSources } as T;
      if (message.type === "recorder/statistics_during_period") {
        const start = Date.parse(String(message.start_time));
        if ((message.types as string[]).includes("mean")) {
          const [id] = message.statistic_ids as string[];
          const size = message.period === "hour" ? 3_600_000 : 300_000;
          const count = Math.floor((Date.now() - start) / size);
          const wave = pretendWaves[id] ?? (() => 20);
          return { [id]: Array.from({ length: count }, (_, i) => ({ start: start + i * size, end: start + (i + 1) * size, mean: wave(hourOf(start + i * size)) })) } as T;
        }
        const shapes: Record<string, (hour: number) => number> = {
          "sensor.meter_in": (hour) => (hour < 7 ? 0.15 : hour > 20 ? 0.4 : 0.02),
          "sensor.meter_out": (hour) => (hour > 10 && hour < 15 ? 0.5 : 0),
          "sensor.sun_energy": (hour) => Math.max(0, 1.6 * Math.sin(((hour - 7) / 10) * Math.PI)) * (hour > 7 && hour < 17 ? 1 : 0),
          "sensor.battery_out": (hour) => (hour > 16 && hour < 21 ? 0.55 : hour === 7 ? 0.3 : 0),
          "sensor.battery_in": (hour) => (hour > 8 && hour < 12 ? 0.6 : 0),
        };
        const now = Date.now();
        const rows = (id: string) =>
          Array.from({ length: 24 }, (_, hour) => ({ start: start + hour * 3_600_000, change: shapes[id](hour) })).filter(
            (row) => row.start < now,
          );
        return Object.fromEntries((message.statistic_ids as string[]).map((id) => [id, rows(id)])) as T;
      }
      if (message.type === "history/history_during_period") {
        const start = Date.parse(String(message.start_time));
        const [id] = message.entity_ids as string[];
        const climate = id.startsWith("climate.");
        return {
          [id]: Array.from({ length: Math.ceil((Date.now() - start) / 1_200_000) }, (_, i) => {
            const at = start + i * 1_200_000;
            const wave = 1.4 * Math.sin(((hourOf(at) - 12) / 24) * 2 * Math.PI);
            const near = (value: unknown) => (typeof value === "number" ? value + wave : undefined);
            const { current_temperature, current_humidity } = hass.states[id].attributes;
            return {
              s: climate ? "heat" : String(50 + wave),
              a: { current_temperature: near(current_temperature), current_humidity: near(current_humidity) },
              lu: at / 1000,
            };
          }),
        } as T;
      }
      if (message.type === "lovelace/dashboards/list") return [] as T;
      if (message.type === "lovelace/config") return pretendDashboard as T;
      if (message.type === "camera/capabilities") return { frontend_stream_types: [] } as T;
      if (message.type === "frontend/set_user_data") stored[key] = message.value;
      return { value: stored[key] ?? null } as T;
    },
    connection: {
      async subscribeMessage(callback, message) {
        if (message.type !== "weather/subscribe_forecast") throw new Error("Not in the pretend home");
        callback({ forecast: pretendForecast(message.forecast_type === "hourly") } as never);
        return async () => undefined;
      },
    },
    async callService(domain, service, data = {}, target) {
      const put = (id: string, state: string, attributes: Record<string, unknown> = {}) => {
        hass.states = { ...hass.states, [id]: { ...hass.states[id], state, attributes: { ...hass.states[id].attributes, ...attributes } } };
        onChange?.(hass);
      };
      if (domain === "alarm_control_panel") {
        if (service === "alarm_disarm" && data.code !== "1234") throw new Error("Wrong code");
        put(target!.entity_id[0], service === "alarm_disarm" ? "disarmed" : service.replace("alarm_arm", "armed"));
      }
      if (domain === "fan") {
        const { percentage, preset_mode, oscillating, direction } = data;
        const attributes = Object.fromEntries(Object.entries({ percentage, preset_mode, oscillating, direction }).filter(([, value]) => value !== undefined));
        put(target!.entity_id[0], service === "turn_off" ? "off" : "on", attributes);
      }
      if (domain === "cover" && target!.entity_id[0] !== "cover.gate") {
        for (const id of target!.entity_id) {
          const at = (service === "open_cover" ? 100 : service === "close_cover" ? 0 : (data.position ?? hass.states[id].attributes.current_position)) as number;
          put(id, at ? "open" : "closed", { current_position: at, ...(data.tilt_position !== undefined && { current_tilt_position: data.tilt_position }) });
        }
      } else if (domain === "cover") {
        const id = target!.entity_id[0];
        const to = (state: string) => {
          hass.states = { ...hass.states, [id]: { ...hass.states[id], state } };
          onChange?.(hass);
        };
        to(service === "open_cover" ? "opening" : "closing");
        setTimeout(() => to(service === "open_cover" ? "open" : "closed"), 1600);
      }
      if (domain === "climate" || domain === "button") {
        const id = domain === "button" ? "sensor.air_filter" : target!.entity_id[0];
        const { hvac_mode, ...attributes } = data;
        const before = hass.states[id];
        const state = domain === "button" ? "good" : String(hvac_mode ?? before.state);
        hass.states = { ...hass.states, [id]: { ...before, state, attributes: { ...before.attributes, ...attributes } } };
        onChange?.(hass);
      }
      if (domain === "media_player") {
        const id = target!.entity_id[0];
        const before = hass.states[id];
        const to: Record<string, string> = { turn_on: "on", turn_off: "off", media_play: "playing", media_pause: "paused" };
        hass.states = { ...hass.states, [id]: { ...before, state: to[service] ?? before.state, attributes: { ...before.attributes, ...data } } };
        onChange?.(hass);
      }
      if (domain !== "light") return;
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
