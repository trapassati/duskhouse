"""What Duskhouse remembers about rooms, beside the areas."""

from __future__ import annotations

from typing import Any

import probatio

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import DOMAIN

STORAGE_VERSION = 1

# The areas say where devices are. This keeps only what they cannot say.
# "entities": the area of a device without a registry entry, "" for no room
# although its device has an area, None for a device that is not shown.
# "lights": the switches that turn on a light, which only people can tell.
# "undo": the areas from before the last change, by entity and by device.
AREAS = {str: probatio.Any(str, None)}
LIGHTS = [str]
ROOMS_SCHEMA = probatio.Schema(
    {
        probatio.Required("entities"): AREAS,
        probatio.Optional("lights"): LIGHTS,
        probatio.Optional("undo"): {
            probatio.Required("entities"): AREAS,
            probatio.Required("devices"): AREAS,
            probatio.Required("own"): AREAS,
            probatio.Optional("lights"): LIGHTS,
        },
    }
)


def rooms_store(hass: HomeAssistant) -> Store[dict[str, Any]]:
    """Return the file the rooms are kept in."""
    return Store(hass, STORAGE_VERSION, f"{DOMAIN}.rooms")


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    """Let the app read and save the rooms."""
    websocket_api.async_register_command(hass, ws_get_rooms)
    websocket_api.async_register_command(hass, ws_save_rooms)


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
    connection.send_result(msg["id"])
