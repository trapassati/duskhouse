import { useState } from "react";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { presenceOf, type Person } from "./people";
import { Sheet } from "./Sheet";

/** The photo of a person, or the first letter; faded when not at home. */
export function Face({ person, size, faded }: { person: Person; size: number; faded?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  const { name, picture } = person;
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-[#3a4bb8] font-semibold text-white text-shadow-none ${faded ? "border-white/35" : "border-white/85"}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {picture && picture !== broken ? (
        <img
          src={picture}
          alt=""
          onError={() => setBroken(picture)}
          className={`size-full object-cover ${faded ? "opacity-45 grayscale" : ""}`}
        />
      ) : (
        <span className={faded ? "opacity-60" : ""}>{[...name.trim()][0]?.toUpperCase()}</span>
      )}
    </span>
  );
}

const MOST = 4;

/** Who is home, as a line under the greeting. */
export function PeopleLine({ people, t, onOpen }: { people: Person[]; t: Strings; onOpen: () => void }) {
  // Those at home come first, so that they are never among the ones left out.
  const faces = [...people].sort((a, b) => Number(b.where === "home") - Number(a.where === "home")).slice(0, MOST);
  return (
    <button onClick={onOpen} className="-mb-2 flex min-h-11 max-w-full items-center gap-2 text-left text-base font-medium">
      <span className="flex -space-x-2">
        {faces.map((person) => (
          <Face key={person.id} person={person} size={28} faded={person.where !== "home"} />
        ))}
      </span>
      <span className="min-w-0 truncate">{t.presence(presenceOf(people))}</span>
      <Icon path="M9 6l6 6-6 6" size={16} />
    </button>
  );
}

export const whereIs = ({ where, zone }: Person, t: Strings): string =>
  where === null ? t.notKnown : where === "home" ? t.atHome : (zone ?? t.away);

export function PeopleSheet({ people, t, onClose }: { people: Person[]; t: Strings; onClose: () => void }) {
  return (
    <Sheet title={t.people} t={t} onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {people.map((person) => (
          <li key={person.id} className="flex min-h-16 items-center gap-3 rounded-[20px] bg-white/12 px-4 py-2">
            <Face person={person} size={44} faded={person.where !== "home"} />
            <span className="min-w-0 flex-1 truncate text-base font-semibold">{person.name}</span>
            <span className="max-w-1/2 truncate text-base">{whereIs(person, t)}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
