import _ from "lodash";
import Prefix from "./prefix";

class User {
	modes!: string[];
	// Users in the channel have only one mode assigned
	mode!: string;
	away!: string;
	nick!: string;
	lastMessage!: number;
	// BeeRoom: from WHO on join (see plugins/beeWho.ts) for the people list.
	// gone = away with no known reason (WHO gives none); the reason is in away.
	gone!: boolean;
	account!: string;
	bot!: boolean;
	oper!: boolean;

	constructor(attr: Partial<User>, prefix?: Prefix) {
		_.defaults(this, attr, {
			modes: [],
			away: "",
			nick: "",
			lastMessage: 0,
			gone: false,
			account: "",
			bot: false,
			oper: false,
		});

		Object.defineProperty(this, "mode", {
			get() {
				// eslint-disable-next-line @typescript-eslint/no-unsafe-return
				return this.modes[0] || "";
			},
		});

		this.setModes(this.modes, prefix || new Prefix([]));
	}

	setModes(modes: string[], prefix: Prefix) {
		// irc-framework sets character mode, but The Lounge works with symbols
		this.modes = modes.map((mode) => prefix.modeToSymbol[mode]);
	}

	toJSON() {
		return {
			nick: this.nick,
			modes: this.modes,
			// BeeRoom: the people list shows who is away
			away: this.away,
			lastMessage: this.lastMessage,
			// BeeRoom: WHO facts, sent only when set so big rooms stay small
			...(this.gone ? {gone: true} : {}),
			...(this.account ? {account: this.account} : {}),
			...(this.bot ? {bot: true} : {}),
			...(this.oper ? {oper: true} : {}),
		};
	}
}

export default User;
