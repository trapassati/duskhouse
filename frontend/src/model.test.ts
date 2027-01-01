import { describe, expect, it } from "vitest";
import { isHomePage, setHomePage } from "./homepage";
import { momentOf, outdoors, roomGlows, windowGlows } from "./model";
import { pretendHome } from "./pretend";

describe("rooms", () => {
  it("leaves out status LEDs, hidden and unavailable lights", () => {
    const hass = pretendHome();
    hass.states["light.led"] = { entity_id: "light.led", state: "on", attributes: {} };
    hass.entities["light.led"] = { entity_id: "light.led", entity_category: "config" };
    hass.states["light.old"] = { entity_id: "light.old", state: "unavailable", attributes: {} };
    hass.entities["light.old"] = { entity_id: "light.old" };
    expect(roomGlows(hass)).toEqual(roomGlows(pretendHome()));
  });

  it("finds the area through the device and puts lights without one last", () => {
    const hass = pretendHome();
    const { glows, lightsOn } = roomGlows(hass);
    expect(lightsOn).toBe(4);
    // Bedroom, Kitchen, Living room, Study, then the lights without an area.
    expect(glows.map((glow) => glow.level > 0)).toEqual([false, true, true, false, true]);
    expect(glows[1].color).toBe("rgb(255, 240, 220)");
  });

  it("shares windows when there are more rooms than windows", () => {
    const glow = (level: number) => ({ level, color: "x" });
    expect(windowGlows([glow(0), glow(0.2), glow(0.9)], 2).map((w) => w.level)).toEqual([0.9, 0.2]);
    expect(windowGlows([], 3).map((w) => w.level)).toEqual([0, 0, 0]);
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
