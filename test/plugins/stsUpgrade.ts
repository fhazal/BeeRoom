import {expect} from "vitest";

import {stsUpgradeAllowed} from "../../server/plugins/irc-events/cap";

describe("STS upgrade guard", () => {
	it("upgrades real hostnames", () => {
		expect(stsUpgradeAllowed("irc.skinternet.org")).to.equal(true);
		expect(stsUpgradeAllowed("Irc.Example.COM")).to.equal(true);
	});

	it("never upgrades local or IP links", () => {
		for (const h of [
			"127.0.0.1",
			"::1",
			"[::1]",
			"localhost",
			"LOCALHOST",
			"irc.localhost",
			"10.10.10.2",
			"",
			" ",
		]) {
			expect(stsUpgradeAllowed(h), h).to.equal(false);
		}
	});
});
