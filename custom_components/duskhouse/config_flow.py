"""Setup and options for Duskhouse."""

from __future__ import annotations

from typing import Any

import probatio

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback
from homeassistant.helpers.selector import (
    EntityFilterSelectorConfig,
    EntitySelector,
    EntitySelectorConfig,
)

from .const import (
    CONF_GATE,
    CONF_OUTDOOR_TEMPERATURE,
    CONF_PEDESTRIAN_GATE,
    CONF_WEATHER,
    DOMAIN,
    PANEL_TITLE,
)

# What can open a gate. All but covers are used as an impulse.
GATE_SELECTOR = EntitySelector(
    EntitySelectorConfig(
        filter=EntityFilterSelectorConfig(
            domain=["cover", "lock", "button", "input_button", "switch", "script"]
        )
    )
)

OPTIONS_SCHEMA = probatio.Schema(
    {
        probatio.Optional(CONF_GATE): GATE_SELECTOR,
        probatio.Optional(CONF_PEDESTRIAN_GATE): GATE_SELECTOR,
        probatio.Optional(CONF_WEATHER): EntitySelector(
            EntitySelectorConfig(filter=EntityFilterSelectorConfig(domain="weather"))
        ),
        probatio.Optional(CONF_OUTDOOR_TEMPERATURE): EntitySelector(
            EntitySelectorConfig(
                filter=EntityFilterSelectorConfig(
                    domain="sensor", device_class="temperature"
                )
            )
        ),
    }
)


class DuskhouseConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add Duskhouse with a single confirmation."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> DuskhouseOptionsFlow:
        """Return the options flow."""
        return DuskhouseOptionsFlow()

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Ask for the confirmation."""
        if user_input is not None:
            return self.async_create_entry(title=PANEL_TITLE, data={})
        return self.async_show_form(step_id="user")


class DuskhouseOptionsFlow(OptionsFlow):
    """Choose the gates and where the weather comes from."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the options."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                OPTIONS_SCHEMA, self.config_entry.options
            ),
        )
