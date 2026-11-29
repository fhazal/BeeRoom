import {expect} from "vitest";

import Chan from "../../server/models/chan";
import Network from "../../server/models/network";
import User from "../../server/models/user";
import {applyBeeWho, beeWhoChannel} from "../../server/plugins/beeWho";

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
