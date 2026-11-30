import {afterEach, beforeEach, expect, vi} from "vitest";

import Chan from "../../server/models/chan";
import Network from "../../server/models/network";
import User from "../../server/models/user";
import {
	applyBeeWho,
	beeBotFromTags,
	beeWhoChannel,
	beeWhoForgetChannel,
	beeWhoForgetNetwork,
	beeWhoLateJoin,
} from "../../server/plugins/beeWho";

// One WHO on join tells the people list who is away, signed in, a bot or an
// IRC operator, so it is right before any profile card is opened.
describe("BeeRoom WHO on join", function () {
	it("copies away, account, bot and operator from a WHOX line", function () {
		const user = new User({nick: "Eko"});
		const changed = applyBeeWho(user, {
			nick: "Eko",
			away: true,
			operator: true,
			bot: true,
			account: "eko",
		});

		expect(changed).to.equal(true);
		expect(user.gone).to.equal(true);
		expect(user.oper).to.equal(true);
		expect(user.bot).to.equal(true);
		expect(user.account).to.equal("eko");
		expect(user.toJSON()).to.include({gone: true, oper: true, bot: true, account: "eko"});
	});

	it("uses the B flag when the server has no BOT letter", function () {
		const user = new User({nick: "HiveBot"});
		applyBeeWho(user, {nick: "HiveBot", unparsed_flags: ["B"]});
		expect(user.bot).to.equal(true);
	});

	it("keeps the account on plain WHO and clears away when back", function () {
		const user = new User({nick: "Mei", away: "lunch", account: "mei"});
		const changed = applyBeeWho(user, {nick: "Mei", away: false});

		expect(changed).to.equal(true);
		expect(user.away).to.equal("");
		expect(user.gone).to.equal(false);
		expect(user.account).to.equal("mei");
	});

	it("leaves the JSON lean for an ordinary user", function () {
		const user = new User({nick: "Kai"});
		expect(applyBeeWho(user, {nick: "Kai", account: ""})).to.equal(false);
		expect(user.toJSON()).to.not.have.any.keys("gone", "oper", "bot", "account");
	});

	it("sends one WHO and reports the channel when something changed", function () {
		const chan = new Chan({name: "#hive"});
		chan.setUser(new User({nick: "Eko"}));
		chan.setUser(new User({nick: "Kai"}));

		const calls: string[] = [];
		const network = {
			irc: {
				who(target: string, cb: (event: unknown) => void) {
					calls.push(target);
					cb({target, users: [{nick: "eko", away: true}, {nick: "Kai"}]});
				},
			},
			getChannel: (name: string) => (name === "#hive" ? chan : undefined),
		} as unknown as Network;

		const reported: Chan[] = [];
		beeWhoChannel(network, "#hive", (c) => reported.push(c));

		expect(calls).to.deep.equal(["#hive"]);
		expect(reported).to.deep.equal([chan]);
		expect(chan.findUser("Eko")?.gone).to.equal(true);
		expect(chan.findUser("Kai")?.gone).to.equal(false);
	});
});

describe("BeeRoom WHO for late joiners", function () {
	const setup = () => {
		const chan = new Chan({name: "#hive"});
		const calls: string[] = [];
		const network = {
			irc: {
				who(target: string, cb: (event: unknown) => void) {
					calls.push(target);
					const users = target.startsWith("#")
						? [...chan.users.values()].map((u) => ({nick: u.nick, operator: true}))
						: [{nick: target, bot: true, account: "acc"}];
					cb({target, users});
				},
			},
			getChannel: (name: string) => (name.toLowerCase() === "#hive" ? chan : undefined),
		} as unknown as Network;
		const reported: Chan[] = [];

		const join = (nick: string) => {
			if (!chan.findUser(nick)) {
				chan.setUser(new User({nick}));
			}

			beeWhoLateJoin(network, chan, nick, (c) => reported.push(c), 4000);
		};

		return {chan, calls, network, reported, join};
	};

	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("waits for the last join, then asks per nick for a few joiners", function () {
		const {chan, calls, join} = setup();
		join("Bot1");
		vi.advanceTimersByTime(3000);
		join("Eko");
		vi.advanceTimersByTime(3999);
		expect(calls).to.deep.equal([]);
		vi.advanceTimersByTime(2);
		expect(calls).to.deep.equal(["Bot1", "Eko"]);
		expect(chan.findUser("Bot1")?.bot).to.equal(true);
		expect(chan.findUser("Eko")?.account).to.equal("acc");
	});

	it("sends one channel WHO for a mass join, and only one more after the cooldown", function () {
		const {calls, join} = setup();

		for (let i = 0; i < 50; i++) {
			join("n" + i);
		}

		vi.advanceTimersByTime(4001);
		expect(calls).to.deep.equal(["#hive"]);

		// a second wave right after is held back by the channel cooldown
		for (let i = 0; i < 50; i++) {
			join("m" + i);
		}

		vi.advanceTimersByTime(4001);
		expect(calls).to.deep.equal(["#hive"]);
		vi.advanceTimersByTime(40000);
		expect(calls).to.deep.equal(["#hive", "#hive"]);
	});

	it("skips nicks that left or were already described", function () {
		const {chan, calls, join} = setup();
		join("Gone");
		join("Kai");
		chan.removeUser(chan.findUser("Gone")!);
		vi.advanceTimersByTime(4001);
		expect(calls).to.deep.equal(["Kai"]);

		join("Kai");
		vi.advanceTimersByTime(4001);
		expect(calls).to.deep.equal(["Kai"]);
	});

	it("clears timers on part and on network removal", function () {
		const {calls, network, join} = setup();
		join("A");
		beeWhoForgetChannel(network, "#hive");
		vi.advanceTimersByTime(10000);
		join("B");
		beeWhoForgetNetwork(network);
		vi.advanceTimersByTime(10000);
		expect(calls).to.deep.equal([]);
	});

	it("reads the bot message tag", function () {
		expect(beeBotFromTags({bot: ""})).to.equal(true);
		expect(beeBotFromTags({"draft/bot": ""})).to.equal(true);
		expect(beeBotFromTags({msgid: "1"})).to.equal(false);
		expect(beeBotFromTags(undefined)).to.equal(false);
	});
});
