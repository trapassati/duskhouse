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
  platform?: string;
  translation_key?: string;
}

export interface Hass {
  states: Record<string, EntityState>;
  entities: Record<string, EntityEntry>;
  devices: Record<string, { area_id?: string | null; name?: string | null; name_by_user?: string | null }>;
  areas: Record<
    string,
    { area_id: string; name: string; icon?: string | null; temperature_entity_id?: string | null; humidity_entity_id?: string | null }
  >;
  language: string;
  panels?: Record<string, unknown>;
  /** Names of states and attributes in the language of the person. */
  formatEntityState?(state: EntityState, value?: string): string;
  formatEntityAttributeValue?(state: EntityState, attribute: string, value?: unknown): string;
  user?: { is_admin: boolean };
  dockedSidebar?: "docked" | "always_hidden" | "auto";
  config: { unit_system: { temperature: string }; latitude?: number; longitude?: number };
  callWS<T>(message: Record<string, unknown>): Promise<T>;
  connection: {
    subscribeMessage<T>(callback: (event: T) => void, message: Record<string, unknown>): Promise<() => Promise<void>>;
  };
  /** Shows a message by itself when the service fails. */
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: { entity_id: string[] },
  ): Promise<unknown>;
}

/** What the integration passes to the panel: the options of the entry. */
export interface PanelConfig {
  weather?: string;
  outdoor_temperature?: string;
  gate?: string;
  pedestrian_gate?: string;
}
