import {expect, vi} from "vitest";
import {
	beeGroupPeople,
	beeIdleText,
	beePeopleGroupKey,
	beeRankTag,
	isBeeService,
} from "../../../../client/js/helpers/beeTheme";

// The helpers are pure; the theme hook in the same file needs the store
vi.mock("../../../../client/js/store", () => ({useStore: () => ({})}));

const person = (nick: string, mode = "") => ({nick, modes: mode ? [mode] : []});

describe("Bee people list helpers", () => {
	it("groups people by rank in a fixed order, A-Z inside each group", () => {
		const groups = beeGroupPeople([
			person("omar"),
			person("Rafiq", "@"),
			person("Belon", "~"),
			person("eko", "+"),
			person("Aisyah", "+"),
			person("Kai", "%"),
			person("ChanServ", "@"),
			person("ijat"),
		]);

		expect(groups.map((group) => group.key)).to.deep.equal([
			"owner",
			"op",
			"halfop",
			"voice",
			"member",
		]);
		expect(groups[1].users.map((user) => user.nick)).to.deep.equal(["ChanServ", "Rafiq"]);
		expect(groups[3].users.map((user) => user.nick)).to.deep.equal(["Aisyah", "eko"]);
		expect(groups[4].users.map((user) => user.nick)).to.deep.equal(["ijat", "omar"]);
	});

	it("shows the admin symbol the network uses", () => {
		const groups = beeGroupPeople([person("Zed", "!")]);

		expect(groups[0].key).to.equal("admin");
		expect(groups[0].symbol).to.equal("!");
		expect(beePeopleGroupKey("&")).to.equal("admin");
	});

	it("works on wrapped items", () => {
		const groups = beeGroupPeople(
			[{user: person("b")}, {user: person("a", "@")}],
			(item) => item.user
		);

		expect(groups.map((group) => group.users[0].user.nick)).to.deep.equal(["a", "b"]);
	});

	it("puts unknown or missing modes under Members", () => {
		expect(beePeopleGroupKey()).to.equal("member");
		expect(beePeopleGroupKey("x")).to.equal("member");
	});

	it("builds the card rank tag", () => {
		expect(beeRankTag("@")).to.equal("@op");
		expect(beeRankTag("~")).to.equal("~owner");
		expect(beeRankTag("")).to.equal("");
	});

	it("knows network services by nick", () => {
		expect(isBeeService("ChanServ")).to.equal(true);
		expect(isBeeService("Rafiq")).to.equal(false);
	});

	it("writes idle time in plain words", () => {
		expect(beeIdleText(undefined)).to.equal("");
		expect(beeIdleText(12)).to.equal("just now");
		expect(beeIdleText(150)).to.equal("2 min");
		expect(beeIdleText(3 * 3600 + 5 * 60)).to.equal("3 h 5 min");
		expect(beeIdleText(7200)).to.equal("2 h");
		expect(beeIdleText(3 * 86400)).to.equal("3 d");
	});
});
