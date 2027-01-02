"""What people set in the app: the rooms, beside the areas, the gates and the scenes."""

from __future__ import annotations

from typing import Any

import probatio

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import CONF_GATE, CONF_PEDESTRIAN_GATE, DOMAIN
from .notifications import DATA_NOTIFIER

STORAGE_VERSION = 1

# The areas say where devices are. This keeps only what they cannot say.
# "entities": the area of a device without a registry entry, "" for no room
# although its device has an area, None for a device that is not shown.
# "lights": the switches that turn on a light, which only people can tell.
# "kinds": what a switch is shown as, where it is not what Duskhouse guesses.
# "zones": the other areas that each thermostat heats, beside its own.
# "order": the areas in the order of their cards; the others follow.
# "undo": the areas from before the last change, by entity and by device.
AREAS = {str: probatio.Any(str, None)}
LIGHTS = [str]
ROOMS_SCHEMA = probatio.Schema(
    {
        probatio.Required("entities"): AREAS,
        probatio.Optional("lights"): LIGHTS,
        probatio.Optional("kinds"): {str: probatio.Any("light", "plug")},
        probatio.Optional("zones"): {str: [str]},
        probatio.Optional("order"): [str],
        probatio.Optional("undo"): {
            probatio.Required("entities"): AREAS,
            probatio.Required("devices"): AREAS,
            probatio.Required("own"): AREAS,
            probatio.Optional("lights"): LIGHTS,
        },
    }
)


# "hidden": the scenes that are not shown.
# "wants": what each scene does with a device, where it is not the default.
# "entities": the scenes and scripts of Home Assistant that are shown too.
SCENES_SCHEMA = probatio.Schema(
    {
        probatio.Optional("hidden"): [str],
        probatio.Optional("wants"): {str: {str: str}},
        probatio.Optional("entities"): [str],
    }
)


def scenes_store(hass: HomeAssistant) -> Store[dict[str, Any]]:
    """Return the file the scenes are kept in."""
    return Store(hass, STORAGE_VERSION, f"{DOMAIN}.scenes")


def rooms_store(hass: HomeAssistant) -> Store[dict[str, Any]]:
    """Return the file the rooms are kept in."""
    return Store(hass, STORAGE_VERSION, f"{DOMAIN}.rooms")


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    """Let the app read and save the rooms."""
    websocket_api.async_register_command(hass, ws_get_rooms)
    websocket_api.async_register_command(hass, ws_save_rooms)
    websocket_api.async_register_command(hass, ws_save_gates)
    websocket_api.async_register_command(hass, ws_get_scenes)
    websocket_api.async_register_command(hass, ws_save_scenes)


@websocket_api.websocket_command({probatio.Required("type"): "duskhouse/rooms/get"})
@websocket_api.async_response
async def ws_get_rooms(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the saved rooms, or nothing if there are none."""
    connection.send_result(msg["id"], await rooms_store(hass).async_load())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "duskhouse/rooms/save",
        probatio.Required("config"): ROOMS_SCHEMA,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_rooms(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Save the rooms for everyone."""
    await rooms_store(hass).async_save(msg["config"])
    if notifier := hass.data.get(DATA_NOTIFIER):
        notifier.zones = msg["config"].get("zones", {})
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "duskhouse/gates/save",
        probatio.Required(CONF_GATE): probatio.Any(str, None),
        probatio.Required(CONF_PEDESTRIAN_GATE): probatio.Any(str, None),
    }
)
@websocket_api.require_admin
@callback
def ws_save_gates(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Save the gates in the options, where they can also be changed."""
    entry = next(iter(hass.config_entries.async_entries(DOMAIN)), None)
    if entry is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Duskhouse is not set up"
        )
        return
    gates = {key: msg[key] for key in (CONF_GATE, CONF_PEDESTRIAN_GATE)}
    options = {key: value for key, value in entry.options.items() if key not in gates}
    options |= {key: value for key, value in gates.items() if value}
    hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {probatio.Required("type"): "duskhouse/scenes/get"}
)
@websocket_api.async_response
async def ws_get_scenes(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the saved scenes, or nothing if there are none."""
    connection.send_result(msg["id"], await scenes_store(hass).async_load())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "duskhouse/scenes/save",
        probatio.Required("config"): SCENES_SCHEMA,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_scenes(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Save the scenes for everyone."""
    await scenes_store(hass).async_save(msg["config"])
    connection.send_result(msg["id"])
