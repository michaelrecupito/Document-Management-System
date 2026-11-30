"use client";

import { useState } from "react";
import {
  ACCESS_LEVEL_DESCRIPTIONS,
  ACCESS_LEVEL_LABELS,
  ACCESS_LEVELS,
  needsScope,
  type AccessLevel,
  type OversightScope,
} from "@/lib/auth/access";
import { inputClass, labelClass } from "./ui";

export type GroupOption = { id: string; name: string };

/** Access level + (for Manager/Support) Global or Group scope with the groups to oversee. */
export function AccessFields({
  groups,
  defaultLevel = "user",
  defaultScope = null,
  defaultScopeGroupIds = [],
}: {
  groups: GroupOption[];
  defaultLevel?: AccessLevel;
  defaultScope?: OversightScope | null;
  defaultScopeGroupIds?: string[];
}) {
  const [level, setLevel] = useState<AccessLevel>(defaultLevel);
  const [scope, setScope] = useState<OversightScope>(defaultScope ?? "global");

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="accessLevel" className={labelClass}>
          Access level
        </label>
        <select
          id="accessLevel"
          name="accessLevel"
          className={inputClass}
          value={level}
          onChange={(e) => setLevel(e.target.value as AccessLevel)}
        >
          {ACCESS_LEVELS.map((l) => (
            <option key={l} value={l}>
              {ACCESS_LEVEL_LABELS[l]}
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-500">{ACCESS_LEVEL_DESCRIPTIONS[level]}</p>
      </div>

      {needsScope(level) && (
        <fieldset className="space-y-2 rounded-md border border-slate-200 p-3">
          <legend className="px-1 text-sm font-medium text-slate-700">Whose records can they see?</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="oversightScope" value="global" checked={scope === "global"} onChange={() => setScope("global")} />
            Global: every employee
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="oversightScope" value="groups" checked={scope === "groups"} onChange={() => setScope("groups")} />
            Only members of selected groups
          </label>
          {scope === "groups" && (
            <GroupCheckboxes name="scopeGroupIds" groups={groups} defaultChecked={defaultScopeGroupIds} />
          )}
        </fieldset>
      )}
    </div>
  );
}

export function GroupCheckboxes({
  name,
  groups,
  defaultChecked = [],
}: {
  name: string;
  groups: GroupOption[];
  defaultChecked?: string[];
}) {
  if (groups.length === 0) return <p className="text-sm text-slate-500">No groups yet. An Admin can create them under Groups.</p>;
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      {groups.map((g) => (
        <label key={g.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name={name} value={g.id} defaultChecked={defaultChecked.includes(g.id)} />
          {g.name}
        </label>
      ))}
    </div>
  );
}
