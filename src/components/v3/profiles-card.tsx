import { useState } from "react";
import { AddRegular, DeleteRegular, XboxControllerRegular } from "@fluentui/react-icons";
import type { GameProfile } from "../../types";
import { useSys, value } from "../../lib/useSystemData";
import { useSettings } from "../../lib/settings";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Select } from "../ui/select";
import { Dialog } from "../ui/dialog";
import { IconTile } from "../ui/viz";
import { PRESET_OPTIONS, hasVanguard, type Profile } from "./gaming-parts";

const MAX_PROFILES = 20;
const newId = () => globalThis.crypto?.randomUUID?.() ?? `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const fileName = (exe: string) => exe.split(/[\\/]/).pop() || exe;

/**
 * User-made game profiles. A profile is a name, an optional .exe path (kept as text only) and one of the three presets.
 * Activating one only stages its preset on this page; nothing is applied without the Review flow. Focus id "game-profiles".
 */
export function GameProfilesCard({ onPreset }: { onPreset: (p: Profile) => void }) {
  const { data } = useSys();
  const { settings, update } = useSettings();
  const profiles = settings.gameProfiles;
  const active = settings.activeProfile;
  const vanguard = hasVanguard(value(data.get_anticheat));

  const [name, setName] = useState("");
  const [exe, setExe] = useState("");
  const [preset, setPreset] = useState<Profile>("balanced");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<GameProfile | null>(null);

  const save = async (patch: Parameters<typeof update>[0]) => {
    const err = await update(patch);
    setError(err);
    return !err;
  };

  const activate = async (p: GameProfile) => {
    if (await save({ activeProfile: p.id })) onPreset(p.preset);
  };

  /** Adds a profile. The first one becomes the active profile, which the Dashboard shows. */
  const add = async (p: GameProfile) => {
    const first = profiles.length === 0 && active === null;
    const ok = await save({ gameProfiles: [...profiles, p], ...(first ? { activeProfile: p.id } : {}) });
    if (ok && first) onPreset(p.preset);
    return ok;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const path = exe.trim().replace(/^"+|"+$/g, "").trim();
    if (!n) return setError("Give the profile a name.");
    if (n.length > 40) return setError("The name can be at most 40 characters.");
    if (path && !/\.exe$/i.test(path)) return setError("The game path must end in .exe.");
    if (path.length > 260) return setError("The game path can be at most 260 characters.");
    if (profiles.length >= MAX_PROFILES) return setError(`You can have at most ${MAX_PROFILES} profiles.`);
    // Clear the form now, not after the save returns, so typing the next profile is never wiped.
    setName("");
    setExe("");
    if (!(await add({ id: newId(), name: n, exe: path || null, preset }))) {
      setName((cur) => cur || name);
      setExe((cur) => cur || exe);
    }
  };

  const remove = async () => {
    if (!confirm) return;
    const gone = confirm;
    setConfirm(null);
    await save({ gameProfiles: profiles.filter((p) => p.id !== gone.id), ...(active === gone.id ? { activeProfile: null } : {}) });
  };

  return (
    <Card role="region" aria-labelledby="profiles-title" data-focus-id="game-profiles">
      <div className="flex items-center gap-2.5 px-5 pt-5 pb-3">
        <XboxControllerRegular fontSize={22} className="text-accent" aria-hidden />
        <h2 id="profiles-title" className="text-[1.0625rem] font-semibold">
          Game profiles
        </h2>
        <Badge tone="neutral" className="ml-auto">
          {profiles.length} of {MAX_PROFILES}
        </Badge>
      </div>

      {profiles.length === 0 ? (
        <div className="border-t border-line px-5 py-4">
          <p className="text-body text-muted">No profiles yet. A profile is a name and one of the three presets above. Picking one only stages its changes for review.</p>
          {vanguard && (
            <div className="mt-3 flex items-center gap-3 rounded-[12px] border border-line bg-raised p-3" data-testid="suggested-profile">
              <IconTile icon={XboxControllerRegular} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-card font-semibold">VALORANT</div>
                <div className="text-secondary text-muted">Suggested because Riot Vanguard is installed. Competitive preset.</div>
              </div>
              <Button variant="outline" size="sm" aria-label="Add VALORANT profile" onClick={() => void add({ id: newId(), name: "VALORANT", exe: null, preset: "competitive" })}>
                <AddRegular fontSize={16} aria-hidden />
                Add
              </Button>
            </div>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-line border-t border-line" aria-label="Game profiles">
          {profiles.map((p) => (
            <li key={p.id} data-testid={`profile-${p.name}`} className="flex min-h-[4.25rem] flex-wrap items-center gap-3 px-5 py-3">
              <IconTile icon={XboxControllerRegular} size="sm" />
              <div className="min-w-0 flex-1 basis-40">
                <div className="flex items-center gap-2">
                  <span className="truncate text-card font-semibold">{p.name}</span>
                  {active === p.id && <Badge tone="success">Active</Badge>}
                </div>
                {p.exe && (
                  <code className="block truncate font-code text-caption text-muted" title={p.exe}>
                    {fileName(p.exe)}
                  </code>
                )}
              </div>
              <Select<Profile>
                label={`Preset for ${p.name}`}
                value={p.preset}
                options={PRESET_OPTIONS}
                className="min-w-[10rem]"
                onChange={async (v) => {
                  if ((await save({ gameProfiles: profiles.map((x) => (x.id === p.id ? { ...x, preset: v } : x)) })) && active === p.id) onPreset(v);
                }}
              />
              {active !== p.id && (
                <Button variant="outline" size="sm" aria-label={`Set ${p.name} as active`} onClick={() => void activate(p)}>
                  Set active
                </Button>
              )}
              <Button variant="ghost" size="icon" aria-label={`Delete ${p.name}`} onClick={() => setConfirm(p)} className="size-9">
                <DeleteRegular fontSize={18} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(e) => void submit(e)} noValidate className="border-t border-line px-5 py-4" aria-label="Add profile">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-[10rem] flex-1 basis-44">
            <span className="block text-secondary font-medium">Name</span>
            <input
              type="text"
              value={name}
              maxLength={40}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="For example Apex Legends"
              aria-label="Profile name"
              className="mt-1.5 h-9 w-full rounded-[10px] border border-line bg-surface px-3 text-body placeholder:text-muted"
            />
          </label>
          <label className="block min-w-[12rem] flex-[2] basis-56">
            <span className="block text-secondary font-medium">Game .exe path (optional)</span>
            <input
              type="text"
              value={exe}
              onChange={(e) => {
                setExe(e.target.value);
                setError(null);
              }}
              placeholder="C:\Games\Game\game.exe"
              aria-label="Game .exe path"
              className="mt-1.5 h-9 w-full rounded-[10px] border border-line bg-surface px-3 font-code text-secondary placeholder:font-sans placeholder:text-muted"
            />
          </label>
          <Select<Profile> label="New profile preset" value={preset} options={PRESET_OPTIONS} onChange={setPreset} className="min-w-[10rem]" />
          <Button type="submit" variant="outline">
            <AddRegular fontSize={16} aria-hidden />
            Add profile
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-[10px] bg-danger-soft px-3 py-2 text-secondary text-danger">
            {error}
          </p>
        )}
        <p className="mt-3 text-caption text-muted">The path is only saved as text. Lagsmith never opens, runs or changes the game or its anti-cheat.</p>
      </form>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title="Delete profile" className="w-[26rem]">
        {confirm && (
          <div className="p-6">
            <h2 className="text-h2 font-semibold">Delete "{confirm.name}"?</h2>
            <p className="mt-1 text-body text-muted">The profile is removed from Lagsmith. Your Windows settings and the game are not touched.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void remove()}>
                Delete profile
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </Card>
  );
}
