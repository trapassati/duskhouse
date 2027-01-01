/** The parts of Home Assistant's `hass` object that Duskhouse uses. */
export interface EntityState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

export interface EntityEntry {
  entity_id: string;
  device_id?: string | null;
  area_id?: string | null;
  hidden?: boolean;
  entity_category?: string | null;
}

export interface Hass {
  states: Record<string, EntityState>;
  entities: Record<string, EntityEntry>;
  devices: Record<string, { area_id?: string | null }>;
  areas: Record<string, { area_id: string; name: string }>;
  language: string;
  dockedSidebar?: "docked" | "always_hidden" | "auto";
  config: { unit_system: { temperature: string } };
  callWS<T>(message: Record<string, unknown>): Promise<T>;
}

/** What the integration passes to the panel: the options of the entry. */
export interface PanelConfig {
  weather?: string;
  outdoor_temperature?: string;
}
