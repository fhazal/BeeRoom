// BeeRoom: the channel's own modes (+n, +t, +k, +m...), kept up to date so the
// Bee chat header can show them as chips. List modes (bans, excepts, invites)
// and member ranks (+o, +v) are not channel modes and are left out. The key
// itself is never stored here, only that +k is set.
import type Network from "../models/network";
import type Chan from "../models/chan";

export type BeeModeChange = {mode: string; param?: string};

// "nt" plus [+k, -t] gives "kn"; letters in `skip` are ignored
export const beeApplyModes = (current: string, changes: BeeModeChange[], skip: string) => {
	const set = new Set(current.split(""));

	for (const change of changes) {
		const char = change.mode[1];

		if (!char || skip.includes(char)) {
			continue;
		}

		if (change.mode[0] === "+") {
			set.add(char);
		} else {
			set.delete(char);
		}
	}

	return [...set].sort().join("");
};

// List modes (CHANMODES type A) and rank modes (PREFIX) of this network
export const beeModeSkip = (network: Network) => {
	const options = network.irc?.network.options;
	const chanmodes = options?.CHANMODES as unknown as string[] | undefined;
	const lists = chanmodes?.[0] ?? "beI";
	const prefix = (options?.PREFIX || []) as {mode: string}[];
	return lists + prefix.map((p) => p.mode).join("");
};

// Ask for a channel's modes on a rejoin without printing the answer in it
export const beeRequestModes = (network: Network, chan: Chan) => {
	chan.beeQuietModes = true;
	network.irc?.raw("MODE", chan.name);
};
