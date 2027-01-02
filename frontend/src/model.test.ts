import { describe, expect, it } from "vitest";
import { alarmsOf, setAlarm } from "./alarms";
import { alertsOf, hideAlert } from "./alerts";
import { gateService, gatesOf, openersOf } from "./gates";
import { daysFrom, forecasterOf, hoursFrom, momentAt } from "./forecast";
import { dayFrom, liveOf, metersOf, readDay } from "./energy";
import { camerasOf } from "./cameras";
import { isHomePage, setHomePage } from "./homepage";
import { momentOf, outdoors, windowGlows } from "./model";
import { planFor, saveRooms, saveZones, undoRooms } from "./areas";
import { climateOf, stepped, type Thermostat } from "./climate";
import { likelySwitches, orderFrom, roomsFrom } from "./dashboard";
import { pretendDashboard, pretendHome, pretendSources } from "./pretend";
import { litOf, litPath, moonAt, nextMoon, phaseOf } from "./moon";
import { insist } from "./insist";
import { barOf, barWith, changePrefs, mergeHome, orderOf, readPrefs } from "./prefs";
import { peopleOf, presenceOf, type Person } from "./people";
import { inUse, mainAction, nowOn, playerOf } from "./players";
import { readSeries, scaleOf, seriesFrom } from "./readings";
import { shadeCall, shadeOf } from "./shades";
import { planScene, shownScenes, wantOf, type SceneConfig } from "./scenes";
import { callsFor, cardLights, colorCall, glowsOf, lightsOn, placeable, roomsOf, swatchesFor, SWATCHES, withDomain, type OwnRooms } from "./rooms";
import type { Hass } from "./types";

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

  it("shows on a card the chosen light, or all of them when it is gone", () => {
    const kitchen = roomsOf(pretendHome())[2];
    const ids = (chosen?: Record<string, string>) => cardLights(kitchen, chosen).map(({ id }) => id);
    expect(ids()).toEqual(["light.table", "light.worktop"]);
    expect(ids({ kitchen: "light.worktop" })).toEqual(["light.worktop"]);
    expect(ids({ kitchen: "light.gone", study: "light.table" })).toEqual(["light.table", "light.worktop"]);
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

describe("rooms from a dashboard", () => {
  const hass = pretendHome();
  const ids = placeable(hass).map((state) => state.entity_id);
  const found = roomsFrom(pretendDashboard, ids, hass);

  it("reads sections, headings, cards and views, but not kinds of device", () => {
    expect(found).toEqual({
      rooms: { "room:porch": { name: "Porch" } },
      entities: {
        "light.ceiling": "living",
        "light.porch": "room:porch",
        "light.desk": "study",
        "light.bedside": "bedroom",
      },
    });
  });

  it("finds an area even when another card shows the same device elsewhere", () => {
    const config = {
      views: [
        { title: "Favourites of Ada", cards: [{ entity: "light.porch" }] },
        { title: "Kitchen", cards: [{ type: "grid", cards: [{ entities: ["light.porch"] }] }] },
      ],
    };
    expect(roomsFrom(config, ids, hass).entities).toEqual({ "light.porch": "kitchen" });
  });

  it("hides devices and falls back to the area when a saved one is gone", () => {
    const rooms = roomsOf(hass, { entities: { "light.table": null, "light.desk": "gone", "light.worktop": "" } });
    expect(rooms.map((room) => room.name)).toEqual(["Bathroom", "Bedroom", "Kitchen", "Living room", "Study", ""]);
    // Only its window is left in the kitchen.
    expect(rooms[2].lights).toEqual([]);
    expect(rooms[4].lights.map((light) => light.id)).toEqual(["light.desk"]);
  });

  it("puts a device in the tab with its name, wherever else it is", () => {
    const states = Object.fromEntries(
      [
        ["switch.hall", "Hallway"],
        ["switch.closet", "Closet"],
        ["light.lamp", "Study lamp"],
        ["light.spot", "Spot"],
      ].map(([id, friendly_name]) => [id, { entity_id: id, state: "on", attributes: { friendly_name } }]),
    );
    const config = {
      views: [
        { title: "Kitchen", cards: [{ title: "Spot", entities: ["switch.hall", "light.spot", "light.lamp"] }] },
        { title: "Hallway", icon: "mdi:home", cards: [{ entity: "switch.hall" }] },
        { title: "Bedroom", cards: [{ entity: "switch.closet" }] },
        { path: "closet", icon: "mdi:wardrobe", cards: [] },
        { title: "Study", cards: [{ entity: "light.lamp" }] },
      ],
    };
    expect(roomsFrom(config, Object.keys(states), { areas: hass.areas, states })).toEqual({
      rooms: { "room:hallway": { name: "Hallway" }, "room:closet": { name: "Closet" } },
      entities: {
        "switch.hall": "room:hallway",
        "switch.closet": "room:closet",
        "light.lamp": "study",
        "light.spot": "kitchen",
      },
    });
  });

  it("does without a dashboard", () => {
    expect(roomsFrom({ strategy: { type: "home" } }, ids, hass).entities).toEqual({});
  });
});

describe("writing the areas", () => {
  it("changes as little as possible", () => {
    const hass = pretendHome();
    hass.devices.lamp = {};
    hass.devices.strip = {};
    hass.entities["light.porch"].device_id = "lamp";
    for (const id of ["light.strip_a", "light.strip_b"]) {
      hass.states[id] = { entity_id: id, state: "off", attributes: {} };
      hass.entities[id] = { entity_id: id, device_id: "strip" };
    }
    hass.states["light.yaml"] = { entity_id: "light.yaml", state: "off", attributes: {} };
    const plan = planFor(hass, null, {
      "light.ceiling": "living",
      "light.desk": "bedroom",
      "light.porch": "study",
      "light.strip_a": "study",
      "light.strip_b": "living",
      "light.worktop": "",
      "light.table": null,
      "light.yaml": "kitchen",
    });
    expect(plan).toEqual({
      devices: { lamp: "study" },
      entities: { "light.desk": "bedroom", "light.strip_a": "study", "light.strip_b": "living" },
      own: { "light.worktop": "", "light.table": null, "light.yaml": "kitchen" },
      lights: [],
    });
  });

  it("moves the device of a nameless entity, or keeps its room here", () => {
    const hass = pretendHome();
    hass.devices.unit = { area_id: "kitchen" };
    for (const id of ["climate.unit", "light.unit"]) {
      hass.states[id] = { entity_id: id, state: "off", attributes: {} };
      hass.entities[id] = { entity_id: id, device_id: "unit" };
    }
    const nameless = new Set(["climate.unit"]);
    expect(planFor(hass, null, { "climate.unit": "study", "light.unit": "study" }, nameless).devices).toEqual({ unit: "study" });
    const apart = planFor(hass, null, { "climate.unit": "study", "light.unit": "kitchen" }, nameless);
    expect(apart).toMatchObject({ devices: {}, entities: {}, own: { "climate.unit": "study" } });
  });

  it("moves a nameless entity that already has an area through its device", async () => {
    const hass = pretendHome();
    hass.devices.relay = { area_id: "kitchen" };
    hass.states["switch.relay"] = { entity_id: "switch.relay", state: "on", attributes: {} };
    // As the registry lists it: no name, and nothing that says why.
    hass.entities["switch.relay"] = { entity_id: "switch.relay", device_id: "relay", original_name: null } as never;
    const own = { entities: {}, lights: ["switch.relay"] };
    await saveRooms(hass, own, { "switch.relay": "study" }, {}, () => undefined);
    expect(hass.devices.relay.area_id).toBe("study");
    expect(hass.entities["switch.relay"].area_id).toBeUndefined();
  });

  it("creates the missing room and puts everything back", async () => {
    const hass = pretendHome();
    const before = roomsOf(hass, null, ["cover.gate"]);
    let own: OwnRooms | null = null;
    const kept = (next: OwnRooms) => (own = next);
    await saveRooms(hass, null, { "light.porch": "room:porch", "light.desk": null }, { "room:porch": { name: "Porch" } }, kept);
    expect(roomsOf(hass, own, ["cover.gate"]).map((room) => room.name)).toEqual(["Bathroom", "Bedroom", "Kitchen", "Living room", "Porch", "Study"]);
    await undoRooms(hass, own!, kept);
    expect(roomsOf(hass, own, ["cover.gate"])).toEqual(before);
  });
});

describe("switches that turn on a light", () => {
  const home = () => {
    const hass = pretendHome();
    const add = (id: string, device_id: string, attributes = {}) => {
      hass.states[id] = { entity_id: id, state: "on", attributes };
      hass.entities[id] = { entity_id: id, device_id };
      hass.devices[device_id] ??= {};
    };
    add("switch.bathroom", "relay");
    add("switch.plug", "plug", { device_class: "outlet", friendly_name: "Freezer" });
    add("switch.garland", "garland", { device_class: "outlet", friendly_name: "Garden lights" });
    add("switch.receiver_power", "receiver");
    add("switch.receiver_direct", "receiver");
    return hass;
  };

  it("proposes relays and sockets, never settings", () => {
    const hass = home();
    expect(likelySwitches(hass, Object.keys(hass.states))).toEqual(["switch.bathroom", "switch.plug", "switch.garland"]);
  });

  it("keeps sockets apart from the lights, unless someone says otherwise", () => {
    const hass = home();
    hass.states["light.pump"] = { entity_id: "light.pump", state: "on", attributes: { supported_color_modes: ["onoff"] } };
    const lights = ["switch.plug", "switch.garland"];
    const where = Object.fromEntries([...lights, "light.pump"].map((id) => [id, "bathroom"]));
    const ids = (kinds?: OwnRooms["kinds"]) => {
      const room = roomsOf(hass, { entities: where, lights, kinds }).find(({ id }) => id === "bathroom")!;
      return [room.lights.map(({ id }) => id), room.plugs.map(({ id }) => id)];
    };
    expect(ids()).toEqual([["switch.garland", "light.pump"], ["switch.plug"]]);
    expect(ids({ "switch.plug": "light", "switch.garland": "plug", "light.pump": "plug" })).toEqual([["switch.plug"], ["switch.garland", "light.pump"]]);
    const rooms = roomsOf(hass, { entities: where, lights });
    expect(planScene({}, "away", rooms).calls.flatMap((call) => call.ids)).not.toContain("switch.plug");
    const plan = planScene({ wants: { away: { "switch.plug": "off" } } }, "away", rooms);
    expect(plan.plugs).toBe(1);
    expect(plan.undo).toContainEqual({ service: "turn_on", data: {}, ids: ["switch.plug"] });
  });

  it("saves what a switch is shown as, and keeps the last change to undo", async () => {
    const hass = home();
    const undo = { entities: { "light.desk": null }, devices: {}, own: {} };
    let kept: OwnRooms | undefined;
    const own: OwnRooms = { entities: {}, lights: ["switch.plug"], undo };
    await saveRooms(hass, own, { "switch.plug": "" }, {}, (next) => (kept = next), { "switch.plug": "light" });
    expect(kept).toEqual({ ...own, kinds: { "switch.plug": "light" } });
  });

  it("shows motion and presence in their room, but not helpers without one", () => {
    const hass = home();
    const add = (id: string, state: string, device_class: string, entry?: object) => {
      hass.states[id] = { entity_id: id, state, attributes: { device_class } };
      if (entry) hass.entities[id] = { entity_id: id, ...entry };
    };
    add("binary_sensor.stairs", "off", "occupancy", { area_id: "bathroom" });
    add("binary_sensor.radar", "unavailable", "presence", { area_id: "bathroom" });
    add("binary_sensor.everyone", "on", "presence");
    add("binary_sensor.loose", "on", "motion", { device_id: "loose" });
    const rooms = roomsOf(hass);
    const seen = (room: string) => rooms.find(({ id }) => id === room)?.motions.map(({ id, seen }) => [id, seen]);
    expect(seen("bathroom")).toEqual([["binary_sensor.radar", null], ["binary_sensor.stairs", false]]);
    expect(seen("")).toEqual([["binary_sensor.loose", true]]);
    expect(placeable(hass).map(({ entity_id }) => entity_id)).toContain("binary_sensor.loose");
  });

  it("never takes the switch of an amplifier for a light, even once chosen", () => {
    const hass = home();
    hass.entities["media_player.amplifier"] = { entity_id: "media_player.amplifier", device_id: "relay" };
    const rooms = roomsOf(hass, { entities: { "switch.bathroom": "bathroom" }, lights: ["switch.bathroom"] });
    expect(rooms.flatMap(({ lights }) => lights).some(({ id }) => id === "switch.bathroom")).toBe(false);
  });

  it("shows a switch only once it is chosen, and sends it its own service", () => {
    const hass = home();
    expect(roomsOf(hass)).toEqual(roomsOf(pretendHome()));
    const plan = planFor(hass, null, { "switch.bathroom": "bathroom", "switch.plug": null });
    expect(plan).toEqual({ entities: {}, devices: { relay: "bathroom" }, own: {}, lights: ["switch.bathroom"] });
    hass.devices.relay = { area_id: "bathroom" };
    const lights = roomsOf(hass, { entities: {}, lights: plan.lights })[0].lights;
    expect(lights).toMatchObject([{ id: "switch.bathroom", on: true, level: 100, dims: false }]);
    const calls = withDomain([{ service: "turn_off", data: {}, ids: ["light.a", "switch.bathroom", "light.b"] }]);
    expect(calls.map(({ domain, ids }) => [domain, ids])).toEqual([
      ["light", ["light.a", "light.b"]],
      ["switch", ["switch.bathroom"]],
    ]);
  });
});

describe("climate", () => {
  const bedroom = (hass = pretendHome()) => roomsOf(hass).find((room) => room.id === "bedroom")!;

  it("tells a thermostat from ventilation and puts its temperature first", () => {
    const room = bedroom();
    expect(room.climates.map((climate) => climate.kind)).toEqual(["thermostat", "ventilation"]);
    expect(room.temperature).toBe(19.6);
  });

  it("does not take an air conditioner for ventilation while it only moves air", () => {
    const hass = pretendHome();
    hass.states["climate.bedroom"] = {
      entity_id: "climate.bedroom",
      state: "fan_only",
      attributes: { supported_features: 9, hvac_modes: ["off", "cool", "fan_only"] },
    };
    expect(climateOf(hass, hass.states["climate.bedroom"])).toMatchObject({ kind: "thermostat", target: null });
  });

  it("finds the filter, its button and the panel of a known unit only", () => {
    const hass = pretendHome();
    const unit = () => climateOf(hass, hass.states["climate.air"]);
    expect(unit()).toMatchObject({ air: "Good", panel: "/ambientika", filter: { reset: "button.air_filter" } });
    hass.states["sensor.air_filter"].state = "medium";
    expect(unit()).toMatchObject({ filter: null });
    hass.states["sensor.air_filter"].state = "bad";
    hass.entities["climate.air"].platform = "other";
    expect(unit()).toMatchObject({ filter: null, air: null, panel: null });
  });

  it("steps the target on the half degrees and within the limits", () => {
    const thermostat = bedroom().climates[0] as Thermostat;
    expect(stepped(thermostat, 19, 1)).toBe(19.5);
    expect(stepped(thermostat, 19.3, -1)).toBe(19);
    expect(stepped(thermostat, 30, 1)).toBe(30);
    expect(stepped({ ...thermostat, step: 0.1 }, 19.2, 1)).toBe(19.3);
  });
});

describe("homes unlike ours", () => {
  it("shows a camera that is not in the registry, but not a hidden one", () => {
    const hass = pretendHome();
    delete hass.entities["camera.garden"];
    hass.entities["camera.driveway"].hidden = true;
    expect(camerasOf(hass).map(({ id }) => id)).toEqual(["camera.garden"]);
  });

  it("does not take a thermostat that is gone for ventilation", () => {
    const hass = pretendHome();
    expect(climateOf(hass, { entity_id: "climate.gone", state: "unavailable", attributes: {} }).kind).toBe("thermostat");
  });

  it("puts room 2 before room 10", () => {
    const hass = pretendHome();
    hass.areas = Object.fromEntries(["10", "2"].map((n) => [n, { area_id: n, name: `Room ${n}`, temperature_entity_id: "sensor.living" }]));
    expect(roomsOf(hass).map(({ name }) => name).filter(Boolean)).toEqual(["Room 2", "Room 10"]);
  });
});

describe("the air of the rooms", () => {
  const sensor = (hass: Hass, id: string, state: string, device_class: string, entry = {}) => {
    hass.states[id] = { entity_id: id, state, attributes: { device_class, state_class: "measurement" } };
    hass.entities[id] = { entity_id: id, ...entry };
  };
  const readings = (hass: Hass, id: string) => roomsOf(hass).find((room) => room.id === id)?.readings;

  it("takes the thermostat first, then the device that measures more", () => {
    const hass = pretendHome();
    sensor(hass, "sensor.a", "25", "temperature", { area_id: "bedroom", device_id: "x" });
    sensor(hass, "sensor.b", "55", "humidity", { area_id: "bedroom", device_id: "x" });
    expect(readings(hass, "bedroom")).toEqual({
      temperature: { id: "climate.bedroom", attribute: "current_temperature", value: 19.6 },
      humidity: { id: "sensor.b", attribute: null, value: 55 },
    });
    hass.states["climate.bedroom"] = { ...hass.states["climate.bedroom"], attributes: { supported_features: 1 }, state: "unavailable" };
    expect(readings(hass, "bedroom")?.temperature?.id).toBe("sensor.a");
  });

  it("does not read the fridge, a dew point or a diagnostic", () => {
    const hass = pretendHome();
    sensor(hass, "sensor.fridge", "4", "temperature", { area_id: "kitchen", device_id: "fridge" });
    sensor(hass, "sensor.freezer", "-18", "temperature", { area_id: "kitchen", device_id: "fridge" });
    sensor(hass, "sensor.plug", "40", "temperature", { area_id: "kitchen", device_id: "plug" });
    hass.entities["switch.plug"] = { entity_id: "switch.plug", device_id: "plug" };
    sensor(hass, "sensor.dew", "9", "temperature", { area_id: "kitchen", platform: "thermal_comfort" });
    sensor(hass, "sensor.chip", "50", "temperature", { area_id: "kitchen", entity_category: "diagnostic" });
    expect(readings(hass, "kitchen")).toEqual({});
    sensor(hass, "sensor.wall", "20", "temperature", { area_id: "kitchen", device_id: "wall" });
    expect(readings(hass, "kitchen")?.temperature?.id).toBe("sensor.wall");
  });

  it("lets the sensors follow a unit that was moved without them", () => {
    const hass = pretendHome();
    hass.areas.old = { area_id: "old", name: "Old" };
    hass.devices.air = { area_id: "old" };
    sensor(hass, "sensor.air_humidity", "46", "humidity", { device_id: "air" });
    expect(readings(hass, "bedroom")?.humidity?.id).toBe("sensor.air_humidity");
    expect(roomsOf(hass).some(({ id }) => id === "old")).toBe(false);
  });

  const now = Date.parse("2027-01-01T12:10:00Z");
  it("weighs each value by how long it held and leaves gaps", () => {
    const at = (time: string) => Date.parse(`2027-01-01T${time}:00Z`);
    const { start, size, values } = seriesFrom(
      [
        { from: at("11:30"), to: at("11:35"), value: 10 },
        { from: at("11:35"), to: at("11:45"), value: 40 },
        { from: at("11:45"), to: at("12:00"), value: null },
        { from: at("12:00"), to: at("23:00"), value: 7 },
      ],
      "day",
      now,
    );
    expect(values).toHaveLength(96);
    expect(start + 95 * size).toBe(at("12:00"));
    expect(values.slice(-4)).toEqual([null, 30, null, 7]);
  });

  it("reads statistics, and the history of what has none", async () => {
    const hass = pretendHome();
    const asked: unknown[] = [];
    hass.callWS = async (message: Record<string, unknown>) => {
      asked.push(message.type);
      return (message.type === "history/history_during_period"
        ? { "climate.bedroom": [{ s: "heat", a: { current_temperature: 19 }, lu: now / 1000 - 7200 }, { s: "unavailable", a: {}, lu: now / 1000 - 3600 }], "sensor.living": [{ s: "21", lu: now / 1000 - 600 }] }
        : {}) as never;
    };
    const climate = await readSeries(hass, { id: "climate.bedroom", attribute: "current_temperature", value: 19 }, "day", now);
    expect(climate.values.at(-6)).toBe(19);
    expect(climate.values.at(-1)).toBeNull();
    const living = await readSeries(hass, { id: "sensor.living", attribute: null, value: 21 }, "week", now);
    expect(living.values.at(-1)).toBe(21);
    expect(asked).toEqual(["history/history_during_period", "recorder/statistics_during_period", "history/history_during_period"]);
  });

  it("does not make small changes look large", () => {
    expect(scaleOf("temperature", [20.1, 20.3])).toEqual([19, 23]);
    expect(scaleOf("humidity", [97, 99])).toEqual([80, 100]);
    expect(scaleOf("co2", [480, 2610])).toEqual([400, 2700]);
  });
});

describe("shutters, fans and alarms", () => {
  const cover = (attributes: Record<string, unknown>, state = "open") => shadeOf({ entity_id: "cover.x", state, attributes });

  it("puts shades and fans in their rooms, but never a gate", () => {
    const hass = pretendHome();
    hass.states["cover.garage"] = { entity_id: "cover.garage", state: "closed", attributes: { device_class: "garage" } };
    const rooms = roomsOf(hass, null, ["cover.gate"]);
    expect(rooms.flatMap(({ shades }) => shades.map(({ id }) => id))).toEqual(["cover.shutter", "cover.blind"]);
    expect(rooms.flatMap(({ fans }) => fans.map(({ id }) => id))).toEqual(["fan.desk"]);
  });

  it("offers only the ways a shade can still move", () => {
    expect(cover({ supported_features: 15, current_position: 100 }).can).toMatchObject({ open: false, close: true, position: true });
    expect(cover({ supported_features: 3 }, "closed").can).toMatchObject({ open: true, close: false, stop: false, position: false });
    expect(cover({ supported_features: 3, assumed_state: true }, "closed").can).toMatchObject({ open: true, close: true });
    const pergola = cover({ supported_features: 240, current_tilt_position: 60 });
    expect(shadeCall(pergola, "close").service).toBe("close_cover_tilt");
    expect(pergola.can).toMatchObject({ open: true, close: true, stop: true, position: false, tilt: true });
  });

  it("knows the alarm and passes the code only when there is one", async () => {
    const hass = pretendHome();
    hass.states["alarm_control_panel.b"] = { entity_id: "alarm_control_panel.b", state: "triggered", attributes: { supported_features: 0 } };
    expect(alarmsOf(hass).map(({ id, code, modes }) => [id, code, modes])).toEqual([
      ["alarm_control_panel.b", null, []],
      ["alarm_control_panel.home", "number", ["away", "home", "night"]],
    ]);
    expect(alertsOf(hass, [], null)[0]).toMatchObject({ kind: "intrusion", id: "alarm_control_panel.b" });
    const sent: unknown[] = [];
    hass.callService = async (...message) => sent.push(message);
    await setAlarm(hass, "x", "away", "");
    await setAlarm(hass, "x", "disarm", "1234");
    expect(sent).toEqual([
      ["alarm_control_panel", "alarm_arm_away", {}, { entity_id: ["x"] }],
      ["alarm_control_panel", "alarm_disarm", { code: "1234" }, { entity_id: ["x"] }],
    ]);
  });

  it("moves shades in a scene only if asked, and puts them back where they were", () => {
    const rooms = roomsOf(pretendHome(), null, ["cover.gate"]);
    expect(planScene({}, "night", rooms)).toMatchObject({ shades: 0, fans: 0 });
    const plan = planScene({ wants: { away: { "cover.shutter": "close" } } }, "away", rooms);
    expect(plan).toMatchObject({ shades: 1, fans: 1 });
    expect(plan.undo).toContainEqual({ domain: "cover", service: "set_cover_position", data: { position: 60 }, ids: ["cover.shutter"] });
    expect(plan.undo).toContainEqual({ domain: "fan", service: "turn_on", data: { percentage: 50 }, ids: ["fan.desk"] });
  });
});

describe("windows and doors", () => {
  it("are in their rooms, the open ones first, and make no card without a room", () => {
    const hass = pretendHome();
    delete hass.entities["light.porch"];
    delete hass.states["light.porch"];
    hass.states["binary_sensor.attic"] = { entity_id: "binary_sensor.attic", state: "on", attributes: { device_class: "window" } };
    hass.states["binary_sensor.a"] = { entity_id: "binary_sensor.a", state: "off", attributes: { device_class: "window" } };
    const rooms = roomsOf(hass, { entities: { "binary_sensor.a": "living" } }, ["cover.gate"]);
    expect(rooms.find(({ id }) => id === "living")?.openings.map(({ id, open }) => [id, open])).toEqual([
      ["binary_sensor.balcony", true],
      ["binary_sensor.a", false],
    ]);
    expect(rooms.some(({ id }) => id === "")).toBe(false);
    expect(placeable(hass).map(({ entity_id }) => entity_id)).toContain("binary_sensor.attic");
    expect(placeable(hass).map(({ entity_id }) => entity_id)).not.toContain("binary_sensor.leak");
  });
});

describe("preferences", () => {
  it("does not lose one of two changes made together", async () => {
    const hass = pretendHome();
    await Promise.all([
      hideAlert(hass, "sensor.a", true),
      changePrefs(hass, (prefs) => ({ ...prefs, home: { hidden: ["music"] } })),
    ]);
    expect(await readPrefs(hass)).toEqual({ hidden_alerts: ["sensor.a"], home: { hidden: ["music"] } });
  });

  it("goes on after a write that failed", async () => {
    const hass = pretendHome();
    const broken = { ...hass, callWS: () => Promise.reject(new Error("gone")) };
    await expect(changePrefs(broken, (prefs) => prefs)).rejects.toThrow("gone");
    expect(await changePrefs(hass, () => ({ home: {} }))).toEqual({ home: {} });
  });

  it("fills the bar with what is chosen and present, up to four", () => {
    const has = ["cameras", "lights", "climate", "energy", "music", "alerts"] as const;
    expect(barOf({}, [...has])).toEqual(["cameras", "lights", "climate", "energy"]);
    expect(barOf({ bar: ["music", "gates", "lights", "music"] }, [...has])).toEqual(["music", "lights"]);
    expect(barOf({ bar: [] }, [...has])).toEqual([]);
    expect(barWith({ bar: ["gates", "lights"] }, [...has], ["lights", "alerts"])).toEqual(["lights", "alerts", "gates"]);
  });

  it("keeps every block, whatever was saved", () => {
    expect(orderOf({})).toEqual(["weather", "scenes", "music", "rooms", "cameras"]);
    expect(orderOf({ order: ["cameras", "cameras", "gone" as never, "rooms"] })).toEqual(["weather", "cameras", "rooms", "scenes", "music"]);
  });
});

describe("players", () => {
  it("puts players in their rooms, without those that are gone and have none", () => {
    const rooms = roomsOf(pretendHome());
    expect(rooms.flatMap(({ id, players }) => players.map((player) => `${id} ${player.id}`))).toEqual([
      "bedroom media_player.tv",
      "living media_player.stereo",
    ]);
  });

  it("offers only what a player can do", () => {
    const hass = pretendHome();
    const player = (state: string, supported_features: number, attributes = {}) =>
      playerOf(hass, { entity_id: "media_player.x", state, attributes: { supported_features, ...attributes } });
    // A receiver on a source that is not music: nothing to play or pause.
    const receiver = player("on", 200588, { source: "AV1", volume_level: 0.6237 });
    expect(receiver).toMatchObject({ on: true, playing: false, volume: 62, can: { turnOff: true, volume: true, pause: false } });
    expect([mainAction(receiver), nowOn(receiver)]).toEqual([null, "AV1"]);
    expect(mainAction(player("playing", 1 | 16384))).toBe("media_pause");
    expect(mainAction(player("playing", 4096))).toBe("media_stop");
    expect(mainAction(player("paused", 1 | 16384))).toBe("media_play");
    expect(player("off", 0, { media_title: "Old" }).title).toBeNull();
  });

  it("names what plays before what is only on", () => {
    const all = roomsOf(pretendHome()).flatMap(({ players }) => players);
    const on = { ...all[0], on: true, source: "HDMI 1" };
    expect(inUse([on, all[1]]).map(({ name }) => name)).toEqual(["Stereo", "TV"]);
    expect(inUse([{ ...on, source: null }])).toEqual([]);
  });

  it("turns players off when leaving, not at night", () => {
    const rooms = roomsOf(pretendHome());
    expect(planScene({}, "night", rooms).players).toBe(0);
    const { players, undo } = planScene({}, "away", rooms);
    expect(players).toBe(1);
    expect(undo).toContainEqual({ service: "turn_on", data: {}, ids: ["media_player.stereo"] });
  });
});

describe("quick scenes", () => {
  const rooms = (change?: (hass: ReturnType<typeof pretendHome>) => void) => {
    const hass = pretendHome();
    change?.(hass);
    return roomsOf(hass);
  };

  it("turns the lights off and picks the modes that suit, and can put all back", () => {
    const plan = planScene({}, "away", rooms());
    expect(plan).toMatchObject({ lightsOff: 4, lightsOn: 0, climates: 3 });
    expect(plan.calls[0]).toMatchObject({ service: "turn_off" });
    expect(plan.calls.filter(({ domain }) => domain === "climate").map(({ ids, data }) => [ids[0], data.preset_mode]).sort()).toEqual([
      ["climate.air", "AwayHome"],
      ["climate.bathroom", "away"],
      ["climate.bedroom", "away"],
    ]);
    expect(plan.undo).toContainEqual({ service: "turn_on", data: { brightness_pct: 65 }, ids: ["light.floor_lamp"] });
    expect(plan.undo).toContainEqual({ domain: "climate", service: "set_preset_mode", data: { preset_mode: "Smart" }, ids: ["climate.air"] });
  });

  it("leaves thermostats without a night mode alone, and what is off stays off", () => {
    expect(planScene({}, "night", rooms()).climates).toBe(1);
    const off = rooms((hass) => {
      hass.states["climate.air"].state = "off";
      hass.states["light.table"].state = "unavailable";
    });
    expect(planScene({}, "night", off)).toMatchObject({ climates: 0, lightsOff: 3 });
  });

  it("does nothing when all is in place", () => {
    expect(planScene({}, "home", rooms())).toMatchObject({ calls: [], undo: [] });
  });

  it("follows what was chosen, and hides what has nothing to do", () => {
    const config: SceneConfig = {
      hidden: ["night"],
      wants: { away: { "light.porch": "leave", "light.desk": "on", "climate.air": "mode:Gone" } },
    };
    const home = rooms();
    const plan = planScene(config, "away", home);
    expect(plan).toMatchObject({ lightsOff: 3, lightsOn: 1, climates: 2 });
    expect(plan.calls.flatMap(({ ids }) => ids)).not.toContain("light.porch");
    expect(wantOf(config, "away", home[0].climates[0])).toBe("mode:away");
    expect(shownScenes(config, home)).toEqual(["away", "home"]);
    expect(shownScenes({}, home.map((room) => ({ ...room, climates: [] })))).toEqual(["night", "away"]);
  });
});

describe("alerts", () => {
  const home = () => {
    const hass = pretendHome();
    const set = (id: string, state: string, attributes = {}, entry = {}) => {
      hass.states[id] = { entity_id: id, state, attributes: { ...hass.states[id]?.attributes, ...attributes } };
      hass.entities[id] = { ...hass.entities[id], entity_id: id, ...entry };
    };
    const kinds = (weather: "rain" | "clear" | null = "clear") =>
      alertsOf(hass, roomsOf(hass), weather).map(({ kind, id }) => `${kind} ${id}`);
    return { hass, set, kinds };
  };
  const battery = { device_class: "battery", unit_of_measurement: "%" };

  it("puts dangers first and tells of stale air and filters", () => {
    const { set, kinds, hass } = home();
    set("binary_sensor.leak", "on");
    expect(kinds()).toEqual(["water binary_sensor.leak", "air sensor.living_co2", "filter climate.air"]);
    expect(alertsOf(hass, [], null)[1]).toMatchObject({ room: "living", place: "Living room", value: 1720 });
    set("sensor.living_co2", "900");
    set("binary_sensor.leak", "unavailable");
    expect(kinds()).toEqual(["filter climate.air"]);
  });

  it("minds an open window only in bad weather", () => {
    const { set, kinds } = home();
    set("binary_sensor.window", "on");
    expect(kinds("clear")).not.toContain("window binary_sensor.window");
    expect(kinds("rain")).toContain("window binary_sensor.window");
  });

  it("minds an open window while its room is heated", () => {
    const { set, kinds } = home();
    const heat = "heat binary_sensor.bath";
    set("binary_sensor.bath", "on", { device_class: "window" }, { area_id: "bathroom" });
    set("binary_sensor.window", "on");
    expect(kinds().filter((kind) => /^(heat|window)/.test(kind))).toEqual([heat]);
    expect(kinds("rain")).toContain("window binary_sensor.bath");
    expect(kinds("rain")).not.toContain(heat);
    set("climate.bathroom", "heat", { hvac_action: "idle" });
    expect(kinds()).not.toContain(heat);
    set("climate.bathroom", "heat", { hvac_action: undefined });
    expect(kinds()).toContain(heat);
    set("climate.bathroom", "off");
    expect(kinds()).not.toContain(heat);
  });

  it("minds the windows of all the rooms that a thermostat heats", async () => {
    const { set, hass } = home();
    set("binary_sensor.window", "on");
    const told = (own: OwnRooms | null) => alertsOf(hass, roomsOf(hass, own), "clear").filter(({ kind }) => kind === "heat").map(({ room }) => room);
    expect(told(null)).toEqual([]);
    const own = await saveZones(hass, { entities: {}, order: ["study"] }, { "climate.bathroom": ["kitchen"], "climate.bedroom": [] });
    expect(own).toEqual({ entities: {}, order: ["study"], zones: { "climate.bathroom": ["kitchen"] } });
    expect(told(own)).toEqual(["kitchen"]);
    let kept: OwnRooms | undefined;
    await saveRooms(hass, own, { "light.desk": "kitchen" }, {}, (next) => (kept = next));
    expect(kept?.zones).toEqual(own.zones);
    set("climate.bathroom", "heat", { hvac_action: "idle" });
    expect(told(own)).toEqual([]);
  });

  it("names a low battery once, and not those that are recharged", () => {
    const { set, kinds } = home();
    set("sensor.button", "8", battery, { device_id: "button" });
    set("binary_sensor.button", "on", { device_class: "battery" }, { device_id: "button" });
    set("sensor.phone", "5", battery, { device_id: "phone", platform: "mobile_app" });
    set("sensor.store", "5", battery, { device_id: "store" });
    set("sensor.store_power", "5", { device_class: "power" }, { device_id: "store" });
    set("sensor.silent", "unknown", battery);
    set("sensor.secret", "3", battery, { hidden: true });
    expect(kinds().filter((kind) => kind.startsWith("battery"))).toEqual(["battery sensor.button"]);
  });

  it("remembers what a person does not want to be told", async () => {
    const { hass } = home();
    await hideAlert(hass, "sensor.a", true);
    await hideAlert(hass, "sensor.b", true);
    expect(await hideAlert(hass, "sensor.a", false)).toEqual({ hidden_alerts: ["sensor.b"] });
  });
});

describe("the forecast", () => {
  const now = Date.parse("2027-01-02T09:11:00Z");
  const hour = (i: number, more = {}) => ({ datetime: new Date(Date.parse("2027-01-02T09:00:00Z") + i * 3_600_000).toISOString(), condition: "rainy", temperature: i, ...more });

  it("starts after the hour under way and ends in a day", () => {
    const hours = hoursFrom([...Array(48).keys()].map((i) => hour(i)), now, "mm", "en");
    expect([hours.length, hours[0].temperature, hours.at(-1)!.temperature]).toEqual([24, 1, 24]);
  });

  it("tells how likely the rain is, or how much", () => {
    const wet = (more: object) => hoursFrom([hour(1, more)], now, "mm", "it")[0].wet;
    expect([wet({ precipitation_probability: 48, precipitation: 2 }), wet({ precipitation_probability: 0, precipitation: 0.2 })]).toEqual(["48%", ""]);
    expect([wet({ precipitation: 0.23 }), wet({ precipitation: 0 }), wet({})]).toEqual(["0,2 mm", "", ""]);
  });

  it("joins the days and the nights that come apart, and leaves out yesterday", () => {
    const at = (day: number, hours: number) => new Date(2027, 0, day, hours).toISOString();
    const half = (day: number, is_daytime: boolean, temperature: number) => ({ datetime: at(day, is_daytime ? 8 : 20), condition: "sunny", temperature, is_daytime });
    const days = daysFrom([half(1, true, 9), half(2, true, 8), half(2, false, 1), half(3, true, 7)], new Date(2027, 0, 2, 10).getTime(), "mm", "en");
    expect(days.map(({ temperature, low }) => [temperature, low])).toEqual([[8, 1], [7, null]]);
  });

  it("completes a day whose night comes first, as after midnight", () => {
    const at = (hours: number) => new Date(2027, 0, 2, hours).toISOString();
    const entries = [
      { datetime: at(0), condition: "clear-night", temperature: 2, is_daytime: false },
      { datetime: at(8), condition: "rainy", temperature: 9, precipitation_probability: 60, is_daytime: true },
      { datetime: at(20), condition: "cloudy", temperature: 1, is_daytime: false },
    ];
    expect(daysFrom(entries, new Date(2027, 0, 2, 1).getTime(), "mm", "en")).toMatchObject([
      { condition: "rain", temperature: 9, low: 1, wet: "60%" },
    ]);
  });

  it("asks a service that has forecasts", () => {
    const hass = pretendHome();
    expect(forecasterOf(hass, {})).toEqual({ id: "weather.home", features: 3 });
    hass.states["weather.a"] = { entity_id: "weather.a", state: "sunny", attributes: {} };
    expect(forecasterOf(hass, { weather: "weather.a" })?.id).toBe("weather.home");
    hass.states["weather.home"].attributes.supported_features = 0;
    expect(forecasterOf(hass, {})).toBeNull();
  });

  it("knows day, dusk and night at another hour", () => {
    const at = (time: string) => momentAt(pretendHome(), Date.parse(time));
    expect([at("2027-01-02T11:30:00Z"), at("2027-01-02T15:45:00Z"), at("2027-01-02T22:00:00Z")]).toEqual(["day", "dusk", "night"]);
    expect([at("2027-06-21T18:30:00Z"), at("2027-06-21T17:00:00Z")]).toEqual(["dusk", "day"]);
  });
});

describe("who is home", () => {
  it("knows the people and where they are, without the users of services", () => {
    expect(peopleOf(pretendHome()).map(({ name, where, zone }) => [name, where, zone])).toEqual([
      ["Alex", "home", null],
      ["Robin", "away", "Office"],
      ["Sam", "home", null],
    ]);
  });

  it("keeps a person whose phone is silent and leaves out a hidden one", () => {
    const hass = pretendHome();
    hass.states["person.alex"].state = "unknown";
    hass.states["person.sam"].state = "not_home";
    hass.entities["person.robin"] = { entity_id: "person.robin", hidden: true };
    expect(peopleOf(hass).map(({ name, where, zone }) => [name, where, zone])).toEqual([
      ["Alex", null, null],
      ["Sam", "away", null],
    ]);
  });

  it("says it in few words and never guesses", () => {
    const people = (...where: Person["where"][]) =>
      where.map((where, i): Person => ({ id: `${i}`, name: "ABCDE"[i], picture: null, where, zone: null }));
    expect(presenceOf(people("home", "home"))).toEqual({ kind: "all" });
    expect(presenceOf(people("home"))).toEqual({ kind: "names", names: ["A"] });
    expect(presenceOf(people("away", "home", null))).toEqual({ kind: "names", names: ["B"] });
    expect(presenceOf(people("home", "home", "home", "away"))).toEqual({ kind: "count", home: 3, of: 4 });
    expect(presenceOf(people("away", "away"))).toEqual({ kind: "none" });
    expect(presenceOf(people("away", null))).toEqual({ kind: "unknown" });
  });
});

describe("the order of the rooms", () => {
  it("follows the chosen one, then the names, with the roomless last", () => {
    const own = { entities: {}, order: ["study", "gone", "kitchen"] };
    expect(roomsOf(pretendHome(), own).map(({ id }) => id)).toEqual(["study", "kitchen", "bathroom", "bedroom", "living", ""]);
  });

  it("can be that of the tabs", () => {
    const config = { views: [{ title: "Study" }, { title: "Home" }, { path: "living-room" }, { title: "Study" }] };
    expect(orderFrom(config, pretendHome().areas)).toEqual(["study", "living"]);
  });

  it("survives a change of the rooms and its undo", async () => {
    let own: OwnRooms = { entities: {}, order: ["study"] };
    const kept = (next: OwnRooms) => (own = next);
    const hass = pretendHome();
    await saveRooms(hass, own, { "light.desk": "kitchen" }, {}, kept);
    expect(own.order).toEqual(["study"]);
    await undoRooms(hass, own, kept);
    expect(own.order).toEqual(["study"]);
  });
});

describe("energy", () => {
  it("adds the sources up, whatever their unit", () => {
    expect(liveOf(pretendHome(), pretendSources)).toEqual({
      flows: [
        { kind: "solar", power: 40 },
        { kind: "battery", power: 600 },
        { kind: "grid", power: 0 },
      ],
      home: 640,
      charge: 72,
      silent: [],
    });
  });

  it("takes what goes out away, and does not guess a source without power", () => {
    const hass = pretendHome();
    hass.states["sensor.sun_power"].state = "3";
    hass.states["sensor.battery_power"].state = "-1000";
    hass.states["sensor.grid_power"].state = "-1500";
    expect(liveOf(hass, pretendSources).home).toBe(500);
    const silent = pretendSources.map((source) => (source.type === "solar" ? { ...source, stat_rate: undefined } : source));
    expect(liveOf(hass, silent)).toMatchObject({ home: null, silent: ["solar"] });
    hass.states["sensor.home"] = { entity_id: "sensor.home", state: "0.7", attributes: { unit_of_measurement: "kW" } };
    expect(liveOf(hass, [...silent, { type: "home", stat_rate: "sensor.home" }]).home).toBe(700);
  });

  it("puts a day together hour by hour", () => {
    const at = (hour: number, minute = 0) => new Date(2027, 0, 1, hour, minute).getTime();
    const rows = {
      "sensor.meter_in": [{ start: at(0), change: 0.2 }, { start: at(1), change: 0.1 }, { start: at(1, 5), change: 0.1 }],
      "sensor.meter_out": [{ start: at(1), change: 0.5 }],
      "sensor.sun_energy": [{ start: at(1), change: 2 }],
      "sensor.battery_in": [{ start: at(1), change: 1 }],
      "sensor.battery_out": [{ start: at(0), change: null }],
    };
    const day = dayFrom(rows, metersOf(pretendSources), new Date(2027, 0, 1, 2, 30));
    expect(day.hours.map((energy) => Number(energy.toFixed(3)))).toEqual([0.2, 0.7, 0]);
    expect(day.used).toBeCloseTo(0.9);
    expect(day).toMatchObject({ solar: 2, toBattery: 1, fromBattery: 0, toGrid: 0.5 });
    expect(dayFrom({}, metersOf(pretendSources), new Date()).used).toBeNull();
  });

  it("asks for whole hours only for meters without finer readings", async () => {
    const hass = pretendHome();
    const asked: unknown[] = [];
    hass.callWS = async (message) => {
      asked.push([message.period, message.statistic_ids]);
      return (message.period === "hour" ? { "sensor.meter_in": [{ start: Date.now(), change: 1 }] } : {}) as never;
    };
    const day = await readDay(hass, [{ type: "grid", stat_energy_from: "sensor.meter_in" }], new Date());
    expect(asked).toEqual([["5minute", ["sensor.meter_in"]], ["hour", ["sensor.meter_in"]]]);
    expect(day.used).toBe(1);
  });
});

describe("gates", () => {
  it("lists what can open one, the likely ones marked, without settings", () => {
    const hass = pretendHome();
    hass.states["switch.led"] = { entity_id: "switch.led", state: "on", attributes: {} };
    hass.entities["switch.led"] = { entity_id: "switch.led", entity_category: "config" };
    hass.states["script.night"] = { entity_id: "script.night", state: "off", attributes: { friendly_name: "Close the gate" } };
    const openers = openersOf(hass);
    expect(openers.find(({ id }) => id === "lock.intercom")?.likely).toBe(true);
    expect(openers.find(({ id }) => id === "script.night")?.likely).toBe(false);
    expect(openers.some(({ id }) => id === "switch.led")).toBe(false);
  });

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

describe("more devices of the same person", () => {
  it("keeps what another one changed", () => {
    const before = { hidden: ["music" as const], rooms: ["attic"] };
    const saved = { ...before, bar: ["lights" as const], rooms: ["attic", "cellar"] };
    expect(mergeHome(saved, before, { hidden: [], rooms: ["attic"] })).toEqual({ ...saved, hidden: [] });
    expect(mergeHome(saved, before, { hidden: ["music"] }).rooms).toBeUndefined();
    expect(mergeHome(undefined, {}, { hidden: ["dog"] })).toEqual({ hidden: ["dog"] });
  });

  it("asks again when the connection drops, but not for what is unknown", async () => {
    let asked = 0;
    const ask = (error: unknown) => () => (++asked < 3 ? Promise.reject(error) : Promise.resolve("here"));
    expect(await insist(ask(3), "nothing", 0)).toBe("here");
    asked = 0;
    expect(await insist(ask({ code: "unknown_command" }), "nothing", 0)).toBe("nothing");
    expect(asked).toBe(1);
    expect(await insist(() => Promise.reject(3), "nothing", 0)).toBe("nothing");
  });
});

describe("the moon", () => {
  const near = (at: number, when: string) => expect(Math.abs(at - Date.parse(when)) / 3_600_000).toBeLessThan(2);

  it("has the phase of the almanac", () => {
    const now = Date.parse("2027-01-02T14:28:00Z");
    expect([litOf(moonAt(now)), phaseOf(moonAt(now))]).toEqual([23, "waningCrescent"]);
    near(nextMoon(0, now), "2027-01-07T20:24:00Z");
    near(nextMoon(90, now), "2027-01-15T20:34:00Z");
    near(nextMoon(180, now), "2027-01-22T12:17:00Z");
    near(nextMoon(270, now), "2027-01-29T10:55:00Z");
    near(nextMoon(180, Date.parse("2027-01-22T20:00:00Z")), "2027-02-20T23:24:00Z");
  });

  it("names the exact phases around their day", () => {
    expect([2, 45, 90, 135, 180, 225, 271, 300, 358].map(phaseOf)).toEqual([
      "new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent", "new",
    ]);
  });

  it("is lit from the right while it grows, and the other way round in the south", () => {
    expect(litPath(60, 10)).toBe("M0 -10A10 10 0 0 1 0 10A5 10 0 0 0 0 -10Z");
    expect(litPath(300, 10)).toBe("M0 -10A10 10 0 0 0 0 10A5 10 0 0 1 0 -10Z");
    expect(litPath(300, 10, true)).toBe(litPath(60, 10));
    expect(litPath(120, 10)).toBe("M0 -10A10 10 0 0 1 0 10A5 10 0 0 1 0 -10Z");
  });
});
