import { describe, expect, it } from "vitest";
import { gateService, gatesOf } from "./gates";
import { isHomePage, setHomePage } from "./homepage";
import { momentOf, outdoors, windowGlows } from "./model";
import { pretendHome } from "./pretend";
import { callsFor, colorCall, glowsOf, lightsOn, roomsOf, swatchesFor, SWATCHES } from "./rooms";

describe("rooms", () => {
  it("leaves out status LEDs, hidden lights and groups of listed lights", () => {
    const hass = pretendHome();
    const add = (id: string, entry = {}, attributes = {}) => {
      hass.states[id] = { entity_id: id, state: "on", attributes };
      hass.entities[id] = { entity_id: id, ...entry };
    };
    add("light.led", { entity_category: "config" });
    add("light.secret", { hidden: true });
    add("light.group", { area_id: "kitchen" }, { entity_id: ["light.worktop", "light.table"] });
    expect(roomsOf(hass)).toEqual(roomsOf(pretendHome()));
  });

  it("finds the area through the device and puts lights without one last", () => {
    const rooms = roomsOf(pretendHome());
    expect(rooms.map((room) => room.name)).toEqual(["Bathroom", "Bedroom", "Kitchen", "Living room", "Study", ""]);
    expect(rooms.map((room) => room.temperature)).toEqual([22.3, 19.6, null, 21.4, null, null]);
    expect(rooms[2].lights.map((light) => light.name)).toEqual(["Table", "Worktop"]);
    expect(lightsOn(rooms)).toBe(4);
    const glows = glowsOf(rooms);
    expect(glows.map((glow) => glow.level > 0)).toEqual([false, true, true, false, true]);
    expect(glows[1].color).toBe("rgb(255, 240, 220)");
  });

  it("keeps an unavailable light in its room but never calls it", () => {
    const hass = pretendHome();
    hass.states["light.desk"].state = "unavailable";
    const study = roomsOf(hass).find((room) => room.id === "study")!;
    expect(study.lights[0].available).toBe(false);
    expect(callsFor(study.lights, "on")).toEqual([]);
  });

  it("shares windows when there are more rooms than windows", () => {
    const glow = (level: number) => ({ level, color: "x" });
    expect(windowGlows([glow(0), glow(0.2), glow(0.9)], 2).map((w) => w.level)).toEqual([0.9, 0.2]);
    expect(windowGlows([], 3).map((w) => w.level)).toEqual([0, 0, 0]);
  });
});

describe("light calls", () => {
  const room = (id: string) => roomsOf(pretendHome()).find((room) => room.id === id)!.lights;

  it("dims only the lights that are on", () => {
    expect(callsFor(room("living"), 40)).toEqual([
      { service: "turn_on", data: { brightness_pct: 40 }, ids: ["light.floor_lamp"] },
    ]);
  });

  it("turns on a dark room, without a brightness for lights that have none", () => {
    expect(callsFor(room("bedroom"), 40)[0].data).toEqual({ brightness_pct: 40 });
    expect(callsFor(room("study"), 40)).toEqual([{ service: "turn_on", data: {}, ids: ["light.desk"] }]);
    expect(callsFor(room("living"), "on")[0].ids).toEqual(["light.ceiling", "light.floor_lamp"]);
    expect(callsFor(room("living"), 0)).toEqual([{ service: "turn_off", data: {}, ids: ["light.floor_lamp"] }]);
  });

  it("offers each light only the colours it has", () => {
    const [table, worktop] = room("kitchen");
    const lamp = room("living")[1];
    expect([table, worktop, lamp].map((light) => swatchesFor(light).length)).toEqual([0, 4, 8]);
    expect(colorCall(worktop, SWATCHES[0]).data).toEqual({ color_temp_kelvin: 2700 });
    expect(colorCall(lamp, SWATCHES[6]).data).toEqual({ rgb_color: [50, 110, 255] });
  });
});

describe("gates", () => {
  const gate = (id: string, state: string, supported_features = 0) => {
    const hass = pretendHome();
    hass.states[id] = { entity_id: id, state, attributes: { supported_features } };
    const [found] = gatesOf(hass, { gate: id });
    return { ...found, service: gateService(hass, found) };
  };

  it("shows only the gates that were chosen", () => {
    const hass = pretendHome();
    expect(gatesOf(hass, {})).toEqual([]);
    expect(gatesOf(hass, { pedestrian_gate: "lock.intercom" }).map((g) => g.kind)).toEqual(["ped"]);
  });

  it("opens, closes and stops a cover, if it can", () => {
    expect(gate("cover.a", "closed", 11).service).toEqual({ domain: "cover", service: "open_cover" });
    expect(gate("cover.a", "open", 11).service).toEqual({ domain: "cover", service: "close_cover" });
    expect(gate("cover.a", "opening", 11).service).toEqual({ domain: "cover", service: "stop_cover" });
    expect(gate("cover.a", "opening", 3).service).toBeNull();
    expect(gate("cover.a", "open", 1).action).toBeNull();
  });

  it("sends the right impulse to everything else", () => {
    expect(gate("lock.a", "locked").service?.service).toBe("unlock");
    expect(gate("lock.a", "locked", 1).service?.service).toBe("open");
    expect(gate("button.a", "unknown").service?.service).toBe("press");
    expect(gate("switch.a", "off").service?.service).toBe("turn_on");
    expect(gate("script.a", "off").service?.service).toBe("turn_on");
  });

  it("does nothing with a gate that does not answer", () => {
    expect(gate("lock.a", "unavailable").service).toBeNull();
  });
});

describe("outdoors", () => {
  it("prefers the chosen sensor and falls back to the weather service", () => {
    const hass = pretendHome();
    const config = { outdoor_temperature: "sensor.garden" };
    expect(outdoors(hass, config)).toMatchObject({ condition: "rain", temperature: 9.8 });
    hass.states["sensor.garden"].state = "unavailable";
    expect(outdoors(hass, config).temperature).toBe(11);
  });

  it("converts Fahrenheit for the temperature effects", () => {
    const hass = pretendHome();
    hass.states["weather.home"].attributes = { temperature: 32, temperature_unit: "°F" };
    expect(outdoors(hass, {})).toMatchObject({ temperature: 32, unit: "°F", celsius: 0 });
  });

  it("does without weather", () => {
    const hass = pretendHome();
    delete hass.states["weather.home"];
    expect(outdoors(hass, {})).toMatchObject({ condition: null, temperature: null, celsius: null });
  });

  it("tells day, dusk and night from the sun", () => {
    const hass = pretendHome();
    const at = (elevation: number) => {
      hass.states["sun.sun"].attributes.elevation = elevation;
      return momentOf(hass, 12);
    };
    expect([at(40), at(0), at(-30)]).toEqual(["day", "dusk", "night"]);
    delete hass.states["sun.sun"];
    expect(momentOf(hass, 23)).toBe("night");
  });
});

describe("home page", () => {
  it("keeps the other preferences", async () => {
    const hass = pretendHome();
    await hass.callWS({ type: "frontend/set_user_data", key: "core", value: { showEntityIdPicker: true } });
    await setHomePage(hass, true);
    expect(await isHomePage(hass)).toBe(true);
    await setHomePage(hass, false);
    const stored = await hass.callWS({ type: "frontend/get_user_data", key: "core" });
    expect(stored).toEqual({ value: { showEntityIdPicker: true } });
  });

  it("does not undo another home page", async () => {
    const hass = pretendHome();
    await hass.callWS({ type: "frontend/set_user_data", key: "core", value: { default_panel: "energy" } });
    await setHomePage(hass, false);
    expect(await hass.callWS({ type: "frontend/get_user_data", key: "core" })).toEqual({
      value: { default_panel: "energy" },
    });
  });
});
