import type { Hass } from "./types";

/** From the one to show first. */
const STATES = [
  "triggered",
  "pending",
  "arming",
  "disarming",
  "armed_away",
  "armed_vacation",
  "armed_night",
  "armed_home",
  "armed_custom_bypass",
  "disarmed",
] as const;
export type AlarmState = (typeof STATES)[number];

const MODES = { away: 2, home: 1, night: 4, vacation: 32, custom_bypass: 16 } as const;
export type ArmMode = keyof typeof MODES;

export interface Alarm {
  id: string;
  name: string;
  /** Null when it does not answer. */
  state: AlarmState | null;
  /** What its code is made of; null for those without one. */
  code: "number" | "text" | null;
  /** Whether the code is needed to arm too. */
  codeToArm: boolean;
  modes: ArmMode[];
}

/** The alarms of the home, the one that needs attention first. */
export const alarmsOf = (hass: Hass): Alarm[] =>
  Object.keys(hass.states)
    .filter((id) => id.startsWith("alarm_control_panel.") && !hass.entities[id]?.hidden)
    .map((id) => {
      const { state, attributes } = hass.states[id];
      const features = Number(attributes.supported_features ?? 0);
      const code = attributes.code_format;
      return {
        id,
        name: String(attributes.friendly_name ?? id),
        state: STATES.find((known) => known === state) ?? null,
        code: code === "number" || code === "text" ? (code as "number" | "text") : null,
        codeToArm: attributes.code_arm_required !== false,
        modes: (Object.keys(MODES) as ArmMode[]).filter((mode) => (features & MODES[mode]) !== 0),
      };
    })
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
const rank = ({ state }: Alarm): number => (state === null ? STATES.length : STATES.indexOf(state));

/** Whether Home Assistant has the code already, so that nobody has to write it. */
export const knowsCode = (hass: Hass, id: string): Promise<boolean> =>
  hass
    .callWS<{ options?: { alarm_control_panel?: { default_code?: string | null } } }>({
      type: "config/entity_registry/get",
      entity_id: id,
    })
    .then(
      ({ options }) => !!options?.alarm_control_panel?.default_code,
      // One set up in YAML may have no entry.
      () => false,
    );

/** Arms or disarms. The code is only passed on: it is never kept. */
export const setAlarm = (hass: Hass, id: string, to: ArmMode | "disarm", code: string): Promise<unknown> =>
  hass.callService("alarm_control_panel", to === "disarm" ? "alarm_disarm" : `alarm_arm_${to}`, code ? { code } : {}, {
    entity_id: [id],
  });
