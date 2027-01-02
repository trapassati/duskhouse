# Changelog

## 0.22.0

Heating by zones.

- **More > Heating zones** lists the thermostats: for each one, choose the other rooms it heats, as with underfloor heating. A window open in any of them while the thermostat heats is told on the card of its room, in the alerts and in the notifications.

## 0.21.0

Windows open with the heating on.

- When a window is open while the thermostat of its room is heating, the card of the room and the alerts say so. Who gets notifications for the windows is told after 5 minutes.
- It needs a window sensor and a thermostat in the same room. Doors do not count, and a thermostat that is on but not heating does not either.

## 0.20.0

Notifications on the phone.

- **More > Notifications** lists the devices with the Home Assistant app: for each one, choose which alerts it gets, among dangers, stale air, windows open in bad weather, filters and batteries. Home Assistant sends them, also with Duskhouse closed. Nothing is sent until you choose.
- Dangers are sent at once. An alarm, smoke, carbon monoxide and gas sound even when the phone is silent. The rest must last a while first, waits for the morning at night, and leaves the phone when it is over.
- Each alert is sent once, also after a restart, and not to the devices of a person who has hidden it.
- A button sends a test to a device.

## 0.19.0

The real moon.

- At night the moon takes the place of the sun, with its phase of that day, seen from the side of the world where the home is. Its light follows the phase, and the slider of the forecast moves it too.
- The weather panel tells the phase, how much of the moon is lit, and the days of the next full and new moon. Duskhouse works them out by itself, without other integrations.

## 0.18.0

Motion and presence in the rooms.

- Every room lists its motion and presence sensors, and its card shows a small figure while one detects something.
- A sensor without a room gets one in **More > Rooms and devices**, like every other device.

## 0.17.0

Sockets are no longer lights.

- Sockets have their own list in their room, with a switch for each. They are not counted among the lights, do not light the house, and **Turn all off** and the scenes leave them alone. A scene can still switch one if you choose it.
- Duskhouse recognises the sockets by itself, and takes one for a light only if its name says so, such as "Garden lights". Where it is wrong, choose **Light** or **Socket** in **More > Rooms and devices**. This works for every switch, and for the lights that are only turned on and off.

## 0.16.1

A review of all the code.

- Preferences, rooms and scenes changed on one device reach the others without reloading the page, and a page left open no longer puts older choices back over newer ones.
- The page no longer stays locked when the device shown in an open panel is removed.
- A connection that drops while the page opens no longer leaves the rooms and scenes unread, and the weather forecast is asked again if it fails.
- After midnight, services that tell days and nights apart show the temperature and the weather of the day too.
- In homes with thousands of entities, each update takes less than half the time.

## 0.16.0

The house stands on the ground.

- The house, the trees and the kennel stand on a hill as wide as the page, with other hills behind, grass along the walls, a step and a path at the door. When it snows, the hill turns white.
- A camera opens in the shape of its picture: no more pieces of the still at the sides of a 4:3 video. Its name is written once.

## 0.15.0

Space and proportions on tablets and computers.

- Every panel opens in the middle, like the rooms, and uses the width: lights, climate, cameras, music, covers, energy, weather, **More** and **Customize** have columns. On phones they stay as they were.
- The weather card is a low band, about half as tall, and the room cards are lower: the house gets the space.
- The switch of an amplifier or a television is no longer shown among the lights, and **Turn all off** leaves it alone.

## 0.14.0

Rooms make better use of tablets and computers.

- A room opens in a large window in the middle: lights, climate, covers, music and windows side by side, and the charts in a row below. Rooms with little in them have a smaller window.
- The number of columns follows the space: three on a computer or a tablet on its side, two on an upright tablet. On phones nothing changes.

## 0.13.0

The sky of the coming hours.

- A card shows the forecast for the next 24 hours. Slide along it and the house shows the weather and the light of that hour; it goes back to now by itself after half a minute.
- **Details** opens the hours and the days, with temperatures, rain, wind and humidity. A line under the greeting tells how warm and how cold today will be.
- Move the card or turn it off under **More > Customize**. **Weather** can also have a button in the bar.
- The forecast comes from the weather service that Duskhouse already uses, or from another one in your Home Assistant if that has none.

## 0.12.0

Your own bar.

- Choose the buttons of the bar at the bottom and their order, under **More > Customize**: cameras, gates, lights, climate, energy, music, shutters, alarm, people and alerts. Up to four fit, and **More** always stays. Each person has their own.
- In a home without some of the usual ones, such as gates, the next ones take their place.

## 0.11.0

Cards that do not switch a light by accident.

- On the card of a room, only the round icon switches the lights. A tap anywhere else opens the room, and a drag still dims.
- In a room with more lights, choose under **On the card** which one its card shows, switches and dims. Each person has their own choice. A small bulb tells when that light is off and another is on.

## 0.10.1

- On computers and tablets the house stands above the alerts and the quick scenes, which no longer hide its foot and the dog.
- The state of each light is at the right edge, and the colours are in a column beside it.

## 0.10.0

Who is home.

- A line under the greeting shows the people of Home Assistant, with their photos, and tells who is home. Touch it to see where each one is, with the name of the zone.
- Each person chooses whom to see, or hides the line, under **More > Customize**.
- Those whom no phone or tracker follows are left out, such as the users made for a service. Duskhouse only shows where people are: it turns nothing on or off.

## 0.9.0

A dog in the garden.

- There is a kennel under the trees. Every few minutes its dog comes out, walks past the house and goes back in. With rain, a storm or snow it stays in the kennel, and it keeps still if your device asks for less motion.
- The trees are taller.
- To hide the dog and its kennel, open **More > Customize**.

## 0.8.0

Shutters, blinds, fans and the alarm.

- Shutters, blinds, curtains and awnings are in their rooms, with position and tilt where they have them. **More > Shutters and blinds** has all of them, and opens or closes them together. Gates and garage doors stay out: choose those as gates.
- Fans are in their rooms, with speed, modes, swing and direction.
- The alarm is on the page, under the energy: arm and disarm it with its code, which is never kept. An alarm that goes off is the first of the alerts.
- **Leaving home** also turns off the fans. Shutters and blinds move in a scene only if you choose it, under **More > Quick scenes**.

## 0.7.0

Charts, windows and doors in the rooms.

- Each room shows how its temperature, humidity and CO₂ went in the last 24 hours or 7 days, where a sensor or a thermostat measures them. Touch a chart to read a moment.
- Windows and doors with a sensor are in their rooms, open or closed, and the card of a room shows when one is open. Give them a room in Home Assistant or under **More > Rooms and devices**.
- Closing a section of **More** leads back to **More**.
- A room without a thermostat shows the temperature of its sensor by itself.

## 0.6.1

Tried on homes of many kinds: empty, very large, without rooms, with devices that do not answer, and with people who are not administrators.

- Rooms can be created in **More > Rooms and devices**, for homes that have no areas yet.
- Fixed: cameras set up in YAML were missing.
- Fixed: a thermostat that does not answer could be listed as ventilation.
- Fixed: on small phones the greeting covered the house and the page moved sideways.
- Room 2 comes before room 10. An empty home says what to add.

## 0.6.0

Customize.

- Under **More > Customize** each person chooses what the page shows: energy, gate buttons, quick scenes, what is playing, cameras, weather effects and the card of each room.
- Scenes, music, rooms and cameras can be put in order. On phones the cameras can come first.
- The choices follow each person on all their devices, and do not change the page of the others.

## 0.5.0

Music, and a new house.

- Players are in their rooms, and together under **More > Music**: what plays, play and pause, tracks, volume, source, and the media browser of Home Assistant. Each shows only what it can do.
- What plays at home is above the rooms, with pause at hand.
- **Leaving home** also turns off the players. Change it under **More > Quick scenes**.
- A new house with crisp lines, real windows and a garden, in the light of the hour and under the snow.

## 0.4.0

Quick scenes.

- **Night**, **Leaving home** and **Back home** are above the rooms. They work at once: night and leaving turn the lights off, and ventilation and thermostats go to the mode that suits, if they have one. Climate devices that are off stay off.
- After a tap you read what changed, and can undo it.
- Choose what each scene does with every device under **More > Quick scenes**, and show the scenes and scripts of Home Assistant there too.

## 0.3.0

Alerts.

- What needs attention shows beside the rooms, and on the card of its room: smoke, gas, water leaks, stale air (CO2 from 1500 ppm), windows open in the rain or snow, filters to clean and low batteries (15% or less).
- Everything is found by itself from the sensors you have. Phones, vacuums, cars and home batteries are left out of the low batteries.
- Any alert can be hidden for you alone, except smoke and gas, and shown again under **More > Alerts**.

## 0.2.0

Energy.

- What the home uses now is under the greeting. Tap it for where it comes from (sun, battery and grid), and for today hour by hour.
- Everything is read from the energy dashboard of Home Assistant: there is nothing to set up twice. Sources without a power sensor are named, with a link to choose it.
- The house has softer edges.

## 0.1.1

- Rooms can be put in order, under **More > Order of the rooms**: drag them, or take the order of the tabs of your dashboard.
- On large screens the rooms rest just above the bar, and the house takes the space that was empty.

## 0.1.0

The first complete version: rooms, lights, climate, ventilation, gates, cameras, a house that follows the weather, and a guided first run.

## 0.0.8

- Fixed: a device that already had a room could not be moved to another one when its entity has no name of its own, as with Tasmota switches.

## 0.0.7

- A device that is in more tabs of a dashboard goes to the room that has its name, instead of the first one. Tabs with only an icon are read too.

## 0.0.6

A guided first run.

- The first time an administrator opens Duskhouse, three steps set the rooms, the gates and the home page. Each can be skipped, and **More > Start the guide again** brings them back.
- Gates can be chosen inside Duskhouse, with the likely ones first. They are still in the options of the integration too.
- A switch chosen as a gate is never treated as a light.

## 0.0.5

Climate, ventilation and wall switches.

- Wall switches that turn on a light can be shown as lights, so rooms that only have a switch appear too. Open **More > Rooms and devices**: the likely ones on your dashboard are proposed. Sockets and the settings of other devices are left out, and can be added by hand.
- Thermostats in their room: target temperature, mode and what they are doing.
- Ventilation units in their room, with mode, speed, humidity and a fan that turns on the card. Units of the Ambientika integration also show the air quality and a filter that needs cleaning.
- A **Climate** panel with all of them.
- Saving rooms no longer stops at devices whose main entity cannot have an area of its own.

## 0.0.4

Rooms from your dashboard.

- **Rooms and devices**, under More, reads the rooms from your dashboards and proposes one for each device. After you confirm, it writes them in the areas of Home Assistant and creates the missing ones.
- The last change can be undone. Areas it created stay.
- A device can be left out of Duskhouse without hiding it in Home Assistant.
- Lights set up in YAML are shown too.

## 0.0.3

Gates and cameras.

- Choose a driveway gate and a pedestrian gate in the options. Covers show whether they are open; locks, buttons, switches and scripts send an impulse.
- Cameras on the page as stills, and live when you open them.
- A bar at the bottom for cameras, gates, lights and settings.
- The temperature of a room comes from its thermostat before other climate devices.

## 0.0.2

Rooms and lights.

- A card for each room, with its temperature. Tap it to switch the lights, drag it to dim them.
- A panel for each room with every light, its brightness and its colour.
- A panel with all the lights of the home and a button to turn everything off.
- Lights without an area are shown together, so none goes missing.

## 0.0.1

First technical preview.

- Duskhouse in the sidebar, added with one confirmation.
- A house whose windows light up with the lights of your rooms.
- Weather and temperature effects around the house.
- A button that makes Duskhouse the home page of Home Assistant.
- English and Italian.
